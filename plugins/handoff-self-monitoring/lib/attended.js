'use strict';
/*
 * Whether a person will read the close and can answer it.
 *
 * A close with options asks a person to choose, so by default the choice goes
 * to them and the close stands. Only a session nobody attends - a headless
 * run, a turn a schedule started - has no one to choose: there the Default is
 * what happens. So this reads what the host itself says about the session,
 * host by host, and a host that says nothing counts as attended.
 *
 * Returns why nobody attends ('headless', 'exec', 'scheduled'), or null.
 *
 *   Claude Code  CLAUDE_CODE_SESSION_ATTENDED=0 (it sets it for every child
 *                process: 0 for `-p`); a turn a schedule started (/loop) is
 *                `turnOrigin: "scheduled"` on the entry that opened it in the
 *                transcript, written before the Stop.
 *   Codex        the transcript's first line, session_meta: source "exec" for
 *                `codex exec`, "cli" in the terminal app.
 *   Grok Build   GROK_AGENT_HOST_RUN_KIND: "headless" for `grok -p`,
 *                "interactive" in the terminal app. A /loop tick there comes
 *                as a background task's turn, like any other: attended.
 *   Copilot CLI, Qwen Code, Droid: nothing a hook receives says it - attended.
 *   Cursor runs its own adapter (cursor/), and its CLI fires no stop headless.
 *
 * The other hosts are recognised first: a host started from a Claude Code
 * session inherits its variables, and they describe that session, not this one.
 */
const fs = require('fs');

const HEAD = 256 * 1024;
const TAIL = 1024 * 1024;
const SCAN_MAX = 16 * 1024 * 1024;

function slice(file, fromEnd, max) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const n = Math.min(size, max);
    const buf = Buffer.alloc(n);
    const read = fs.readSync(fd, buf, 0, n, fromEnd ? size - n : 0);
    return buf.slice(0, read).toString('utf8');
  } catch (_) {
    return '';
  } finally {
    if (fd !== null) try { fs.closeSync(fd); } catch (_) {}
  }
}

// Codex: the source of a rollout whose first line is session_meta, or null
// when the transcript is not one.
function codexSource(file) {
  const head = slice(file, false, HEAD);
  if (!/^\s*\{[^\n]*"type"\s*:\s*"session_meta"/.test(head)) return null;
  const nl = head.indexOf('\n');
  if (nl > 0) {
    try {
      const o = JSON.parse(head.slice(0, nl));
      const src = o && o.payload && o.payload.source;
      return typeof src === 'string' ? src : '';
    } catch (_) {}
  }
  // A first line longer than the slice: source comes before the instructions.
  const lead = head.split('"base_instructions"')[0];
  const m = lead.match(/"source"\s*:\s*"([^"]*)"/);
  return m ? m[1] : '';
}

// Claude Code: the origin of the entry that opened the current turn - the last
// one in the transcript that carries it, read backwards a chunk at a time, as
// a long turn's tool output can sit after it. Unescaped keys only: a
// transcript that quotes another transcript holds them escaped. None found
// within SCAN_MAX: null, read as attended.
const ORIGIN_RE = /"turnOrigin"\s*:\s*"([a-z_]+)"/g;
function lastTurnOrigin(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    const size = fs.fstatSync(fd).size;
    const OVERLAP = 64;
    let end = size;
    while (end > 0 && size - end < SCAN_MAX) {
      const start = Math.max(0, end - TAIL);
      const buf = Buffer.alloc(Math.min(size, end + OVERLAP) - start);
      const n = fs.readSync(fd, buf, 0, buf.length, start);
      let last = null;
      for (const m of buf.slice(0, n).toString('utf8').matchAll(ORIGIN_RE)) last = m[1];
      if (last) return last;
      end = start;
    }
    return null;
  } catch (_) {
    return null;
  } finally {
    if (fd !== null) try { fs.closeSync(fd); } catch (_) {}
  }
}

function unattended(data, env) {
  const e = env || process.env;
  const file = data && typeof data.transcript_path === 'string' ? data.transcript_path : '';
  if (e.COPILOT_CLI) return null;
  if (e.GROK_HOOK_EVENT) return e.GROK_AGENT_HOST_RUN_KIND === 'headless' ? 'headless' : null;
  if (e.QWEN_PROJECT_DIR || e.QWEN_CODE_CLI || e.DROID_PLUGIN_ROOT || e.DROID_PROJECT_DIR || e.FACTORY_PROJECT_DIR) return null;
  const codex = file ? codexSource(file) : null;
  if (codex !== null) return codex === 'exec' ? 'exec' : null;
  if (e.CLAUDECODE !== '1') return null;
  if (e.CLAUDE_CODE_SESSION_ATTENDED === '0') return 'headless';
  if (file && lastTurnOrigin(file) === 'scheduled') return 'scheduled';
  return null;
}

module.exports = { unattended, codexSource, lastTurnOrigin };
