'use strict';
/*
 * The project's progress ledger, `.agent/progress.md`, read for the close: how
 * many open items it holds and how many of them are returned - decisions that
 * wait on the reader - and when it was last written.
 *
 * The file is host neutral and anyone may write it: the progress plugin, a
 * teammate, a session of another host. This reads it whether or not that
 * plugin is installed, and depends on none of its code: what is here is a
 * copy of how it finds the file (its lib/ledger.js ledgerPlace, mainCheckout)
 * and of the item rule (`- blocked:` / `- returned:` under `## Open`).
 *
 * Counts and a timestamp only. No text of the file leaves this module: a line
 * of it reaching the model with a hook's authority is what a cloned
 * repository could use to put an instruction there.
 *
 * Age hides nothing: an item stays open until someone closes it, so an old
 * ledger is counted like a new one, and its age is reported for the reader
 * to judge (the close says when it was last written).
 *
 * (Deliberately a per-plugin copy: each plugin installs on its own.)
 */

const fs = require('fs');
const path = require('path');

const LEDGER = '.agent/progress.md';
const MAX_BYTES = 64 * 1024;
const MAX_UP = 12;
const OPEN_RE = /^##[ \t]+Open[ \t]*$/;
const HEADING_RE = /^#{1,6}[ \t]+\S/;
const EM = '(?:\\*\\*|__|\\*|_)?';
const ITEM_RE = new RegExp('^[ \\t]*[-*+][ \\t]+(?:\\[[ xX]?\\][ \\t]+)?' + EM + '(blocked|returned)' + EM + '[ \\t]*:', 'i');

const exists = (p) => { try { fs.statSync(p); return true; } catch (_) { return false; } };

// A linked worktree's main checkout, read from the files (a hook spawns no git).
function mainCheckout(dir) {
  try {
    const dotgit = path.join(dir, '.git');
    if (!fs.statSync(dotgit).isFile()) return dir;
    const m = fs.readFileSync(dotgit, 'utf8').match(/^gitdir:[ \t]*(.+?)[ \t]*$/m);
    if (!m) return dir;
    const gitdir = path.resolve(dir, m[1]);
    const common = path.resolve(gitdir, fs.readFileSync(path.join(gitdir, 'commondir'), 'utf8').trim());
    if (path.basename(common) !== '.git') return dir;
    const main = path.dirname(common);
    return fs.statSync(main).isDirectory() ? main : dir;
  } catch (_) {
    return dir;
  }
}

// The directory whose `.agent/` holds the ledger: the repository's root (the main
// checkout from a worktree), else the nearest one up that has a ledger, else cwd.
function ledgerRoot(cwd) {
  if (!cwd) return null;
  let dir = path.resolve(cwd);
  for (let i = 0; i <= MAX_UP; i++) {
    if (exists(path.join(dir, '.git'))) return mainCheckout(dir);
    if (exists(path.join(dir, LEDGER))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return cwd;
}

function count(text) {
  const out = { blocked: 0, returned: 0 };
  let inOpen = false;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (OPEN_RE.test(line)) { inOpen = true; continue; }
    if (HEADING_RE.test(line)) { inOpen = false; continue; }
    const m = inOpen && line.match(ITEM_RE);
    if (m) out[m[1].toLowerCase()] += 1;
  }
  return out;
}

/*
 * read(cwd, now) -> { exists, blocked, returned, ageMs, version }
 * `version` changes when the file is written or its counts move: the close is
 * checked against the ledger once per version (hooks/hand-stop.js).
 */
function read(cwd, now) {
  const out = { exists: false, blocked: 0, returned: 0, ageMs: null, version: null };
  const root = ledgerRoot(cwd);
  if (!root) return out;
  const file = path.join(root, LEDGER);
  let st;
  try { st = fs.statSync(file); } catch (_) { return out; }
  if (!st.isFile()) return out;
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const buf = Buffer.alloc(Math.min(st.size, MAX_BYTES));
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      Object.assign(out, count(buf.toString('utf8', 0, n)));
    } finally { fs.closeSync(fd); }
  } catch (_) { return out; }
  out.exists = true;
  out.ageMs = Math.max(0, (typeof now === 'number' ? now : Date.now()) - st.mtimeMs);
  out.version = `${Math.round(st.mtimeMs)}:${out.blocked}:${out.returned}`;
  return out;
}

// "3 days ago", "5 hours ago", "just now" - for the message.
function ageText(ms) {
  if (typeof ms !== 'number' || ms < 0) return 'at an unknown time';
  const h = Math.floor(ms / 3600000);
  if (h < 1) return 'just now';
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  return `${Math.floor(h / 24)} days ago`;
}

module.exports = { LEDGER, read, count, ledgerRoot, ageText };
