'use strict';
/*
 * The documents the agent read in this session, and whether one changed on
 * disk since its last Read, Write or Edit of it.
 *
 * The plan is an artifact on disk, and the failure this plugin exists for is
 * quoting it from memory after it changed. What the agent lacks then is the
 * fact: the file changed. This keeps it - the path and the mtime of each
 * document read, moved on when the agent writes it through a file tool - and
 * hands it back as one line on the next prompt. The file's text is never read
 * here.
 *
 * A change made through the agent's own shell command is its own edit too: a
 * command that names a document read earlier moves that record to the file's
 * mtime after the command (shellRan), so the agent's `sed -i`, heredoc or
 * script is not news on the next prompt. A change made by someone else -
 * another session, the owner, a command that does not name the file - is
 * still reported.
 *
 * Documents only (.md, .markdown, .txt, .rst, .adoc): a plan, a spec, an ADR,
 * a ticket. Code changes under the agent all the time, by its own hand.
 *
 * One JSON file per session beside the cadence counter,
 * <the state dir, lib/statedir.js>/execmon_<host>_<session>.reads.json, swept
 * with it after a week (exec-session-end.js).
 *
 * Parallel tool calls run their PostToolUse hooks at the same time, so every
 * read-modify-write holds a lockfile: without it one hook's save can
 * overwrite another's, and a lost Write record would bring the agent's own
 * edit back on the next prompt as a change on disk.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { DIR, ready } = require('./statedir.js');
const { shown: asShown } = require('./shown.js');
const { patchFiles } = require('./patch.js');

const DOC_RE = /\.(?:md|markdown|txt|rst|adoc)$/i;
const MAX_FILES = 50;
const READ_TOOL_RE = /^(?:Read|read_file|view)$/;
// Create and ApplyPatch are Droid's; edit and write_file are Qwen Code's.
const WRITE_TOOL_RE = /^(?:Write|Edit|MultiEdit|NotebookEdit|edit_file|write|apply_patch|Create|ApplyPatch|edit|write_file)$/;

// The lock: `wx` create, a real sleep between tries, a bounded wait, and a
// stale-lock breaker for a process that died holding it. If it cannot be had
// in time the update goes ahead without it - the hook must never stall the host.
// 1500 ms fell short under load: 16 parallel reads with every core busy waited
// up to 1.9 s, and the ones that gave up wrote over the others' records.
const LOCK_WAIT_MS = 5000;
const LOCK_STEP_MS = 2;
const LOCK_STALE_MS = 1000;

/*
 * One record per actor, as lib/state.js keeps in the other plugins: the main
 * agent's file keeps its name, a subagent's adds `--<agent id>`.
 */
function file(host, sid, actor) {
  const safe = String(sid || 'nosession').replace(/[^0-9A-Za-z_-]/g, '_');
  return path.join(DIR, `execmon_${host}_${safe}${actor && actor !== 'main' ? `--${String(actor).replace(/[^0-9A-Za-z_-]/g, '_')}` : ''}.reads.json`);
}

function load(host, sid, actor) {
  if (!ready()) return { files: {} };
  try { const j = JSON.parse(fs.readFileSync(file(host, sid, actor), 'utf8')); return j && typeof j.files === 'object' ? j : { files: {} }; } catch (_) { return { files: {} }; }
}

// Temp file + rename, so a reader never sees a torn file; in place if the
// rename fails (Windows, a scanner holding the target open).
function save(host, sid, st, actor) {
  const f = file(host, sid, actor);
  const names = Object.keys(st.files);
  // bounded: the oldest reads go first
  if (names.length > MAX_FILES) for (const n of names.sort((a, b) => st.files[a].seenAt - st.files[b].seenAt).slice(0, names.length - MAX_FILES)) delete st.files[n];
  const json = JSON.stringify(st);
  const tmp = `${f}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, json);
    fs.renameSync(tmp, f);
  } catch (_) {
    try { fs.unlinkSync(tmp); } catch (_2) {}
    try { fs.writeFileSync(f, json); } catch (_3) { /* a lost record, not a lost turn */ }
  }
}

function sleep(ms) {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (_) {}
}

const BUSY = new Set(['EEXIST', 'EPERM', 'EACCES', 'EBUSY']);
const DENIED_TRIES = 25;

function acquire(lock) {
  const deadline = Date.now() + LOCK_WAIT_MS;
  let denied = 0;
  for (;;) {
    try { fs.closeSync(fs.openSync(lock, 'wx')); return true; } catch (e) {
      // Held: EEXIST - and on Windows a lock another process is deleting
      // answers EPERM, EACCES or EBUSY. Denied again and again with no lock
      // there is a temp dir that cannot be written: waiting will not clear it.
      // Any other error (no directory, a full or read-only disk) gives up now.
      if (!e || !BUSY.has(e.code)) return false;
      if (e.code !== 'EEXIST' && ++denied > DENIED_TRIES && !fs.existsSync(lock)) return false;
    }
    try { if (Date.now() - fs.statSync(lock).mtimeMs > LOCK_STALE_MS) fs.unlinkSync(lock); } catch (_) {}
    if (Date.now() >= deadline) return false;
    sleep(LOCK_STEP_MS);
  }
}

// Read, let `fn` change the record (true: save it), under the lock when it can be had.
function update(host, sid, fn, actor) {
  const f = file(host, sid, actor);
  if (!ready()) return fn({ files: {} });
  const lock = f + '.lock';
  const locked = acquire(lock);
  try {
    const st = load(host, sid, actor);
    const out = fn(st);
    if (out) save(host, sid, st, actor);
    return out;
  } finally {
    if (locked) { try { fs.unlinkSync(lock); } catch (_) {} }
  }
}

function mtimeOf(p) {
  try { return fs.statSync(p).mtimeMs; } catch (_) { return null; }
}

function pathOf(input, cwd) {
  const p = input && (input.file_path || input.target_file || input.path || input.notebook_path);
  if (typeof p !== 'string' || !p) return null;
  return path.isAbsolute(p) ? p : (cwd ? path.join(cwd, p) : null);
}

// One document, one record: C:\p\PLAN.md, c:/p/plan.md and ./PLAN.md from c:\p are
// the same file. The record keeps the path it was first named by (`p`) for
// the message; a record from before the key (no `p`) is its own path.
const keyOf = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
const shown = (k, rec) => (rec && rec.p) || k;

/*
 * A tool call: a read of a document records its mtime; the agent's own write
 * to one records the new mtime, so its own edit is never news.
 */
function observe(host, sid, toolName, toolInput, cwd, actor) {
  const name = String(toolName || '');
  const read = READ_TOOL_RE.test(name);
  if (!read && !WRITE_TOOL_RE.test(name)) return;
  const named = pathOf(toolInput, cwd);
  // A patch that names its files only in its text (Codex's apply_patch,
  // lib/patch.js): each file it adds, updates or moves to is a write.
  const paths = named ? [named] : read ? [] : patchFiles(toolInput).filter((x) => x.op !== 'delete').map((x) => pathOf({ file_path: x.file }, cwd)).filter(Boolean);
  const docs = paths.filter((p) => DOC_RE.test(p));
  if (!docs.length) return;
  update(host, sid, (st) => {
    let moved = false;
    for (const p of docs) {
      const k = keyOf(p);
      if (!read && !st.files[k]) continue; // a document it never read: nothing to compare later
      const m = mtimeOf(p);
      if (m === null) continue;
      st.files[k] = { mtimeMs: m, seenAt: Date.now(), p: shown(p, st.files[k]) };
      moved = true;
    }
    return moved;
  }, actor);
}

/*
 * A shell command the agent ran: each document read earlier that the command
 * names (its file name, in any case) and that changed takes its new mtime.
 */
function shellRan(host, sid, command, actor) {
  const text = String(command || '').toLowerCase();
  if (!text) return;
  update(host, sid, (st) => {
    let moved = false;
    for (const [k, rec] of Object.entries(st.files)) {
      const p = shown(k, rec);
      if (!text.includes(path.basename(p).toLowerCase())) continue;
      const m = mtimeOf(p);
      if (m === null || m <= rec.mtimeMs) continue;
      st.files[k] = { mtimeMs: m, seenAt: rec.seenAt, p };
      moved = true;
    }
    return moved;
  }, actor);
}

/*
 * The documents read earlier that changed on disk since, each reported once:
 * the record moves to the new mtime, so the same change is not said twice.
 */
function changed(host, sid, actor) {
  const out = [];
  update(host, sid, (st) => {
    for (const [k, rec] of Object.entries(st.files)) {
      const p = shown(k, rec);
      const m = mtimeOf(p);
      if (m === null || m <= rec.mtimeMs) continue;
      out.push(p);
      st.files[k] = { mtimeMs: m, seenAt: rec.seenAt, p };
    }
    return out.length > 0;
  }, actor);
  return out;
}

/*
 * A tool call on a host that does not name its edit tool the way
 * WRITE_TOOL_RE does (Cursor): any call that is not a read and points at a
 * document read earlier is the agent's own write to it, and takes its mtime.
 */
function touched(host, sid, toolInput, cwd, actor) {
  const p = pathOf(toolInput, cwd);
  if (!p || !DOC_RE.test(p)) return;
  const k = keyOf(p);
  update(host, sid, (st) => {
    if (!st.files[k]) return false;
    const m = mtimeOf(p);
    if (m === null) return false;
    st.files[k] = { mtimeMs: m, seenAt: st.files[k].seenAt, p: shown(p, st.files[k]) };
    return true;
  }, actor);
}

// The line that says it, the same on every host: the paths, never the text.
function changedLine(paths) {
  if (!paths.length) return '';
  return `[executive self-monitoring] ${paths.slice(0, 3).map((p) => '`' + asShown(p) + '`').join(', ')}${paths.length > 3 ? ` and ${paths.length - 3} more` : ''} changed on disk since your last Read, Write or Edit of ${paths.length === 1 ? 'it' : 'them'}. ` +
    'Re-open before you go on: what you remember of it is not what it says now. If the change moves ' +
    'the work to another part, or drops one, quote the objective again and check that the gate still ' +
    'needs the part the objective names.';
}

module.exports = { observe, shellRan, touched, changed, changedLine, update, file, DOC_RE };
