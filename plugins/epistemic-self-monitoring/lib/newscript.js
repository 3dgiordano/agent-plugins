'use strict';
/*
 * A count printed by a script written in this session.
 *
 * A script the agent has just written is an instrument nobody has checked:
 * a filter that reads the wrong field, a join that drops rows, a pattern that
 * matches half of what it should. Its output reads as a fact about the data.
 * Until one case has been traced by hand from the source to the output, a
 * figure it prints describes the script.
 *
 * The shell hook records, for a command that ran such a script and did not
 * fail, the figures its output printed (lib/figures.js). The close is then
 * read for the same figures: a close that hands one on, with no closure block,
 * draws one line on the next prompt.
 *
 * A script counts as written in this session when its file was created (or,
 * where the file system keeps no creation time, last written) after the
 * session started, or when the same command writes it with a heredoc
 * (`cat > x.py <<EOF`) and runs it. A path the shell expands from a variable
 * cannot be resolved here and is not counted.
 *
 * Counts only; nothing quoted.
 */
const fs = require('fs');
const path = require('path');
const { figures, telling } = require('./figures.js');

const EXT = '(?:js|mjs|cjs|ts|py|ps1|sh|rb|pl)';
const RUNNER = '(?:node|python3?|py|pwsh|powershell(?:\\.exe)?(?:\\s+-File)?|bash|sh|tsx|ts-node|deno\\s+run|uv\\s+run(?:\\s+python)?|\\S*python(?:\\.exe)?)';
const RUN_RE = new RegExp(`(?:^|[\\s;&|(])${RUNNER}\\s+(?:-[-\\w]+(?:\\s+\\S+)?\\s+)*["']?([^\\s"';|&]+\\.${EXT})(?![\\w.])`, 'gi');
const HEREDOC_RE = new RegExp(`(?:cat|tee)\\s*>\\s*["']?([^\\s"'<]+\\.${EXT})`, 'gi');
const CD_RE = /(?:^|[;&|(]\s*)cd\s+["']?([^\s"';|&]+)/g;
const MAX = 200;

const base = (p) => String(p).replace(/\\/g, '/').split('/').pop().toLowerCase();
// Git Bash on Windows writes C:\x as /c/x.
const native = (p) => (process.platform === 'win32' ? String(p).replace(/^\/([a-z])\//i, '$1:/') : String(p));

// The scripts a command runs, as written in it.
function scriptsRun(command) {
  return [...String(command || '').matchAll(RUN_RE)].map((m) => m[1]);
}

function writtenSince(file, since) {
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return false;
    const born = st.birthtimeMs > 0 ? st.birthtimeMs : st.mtimeMs;
    return born >= since;
  } catch (_) { return false; }
}

// Whether the command runs a script written since `since` (ms), with `cwd` as the shell's folder.
function runsNewScript(command, cwd, since) {
  const cmd = String(command || '');
  const runs = scriptsRun(cmd);
  if (!runs.length) return false;
  const heredoc = new Set([...cmd.matchAll(HEREDOC_RE)].map((m) => base(m[1])));
  if (runs.some((r) => heredoc.has(base(r)))) return true;
  if (!since) return false;
  const root = cwd ? native(cwd) : process.cwd();
  const dirs = [root, ...[...cmd.matchAll(CD_RE)].filter((m) => !/[$`~]/.test(m[1])).map((m) => path.resolve(root, native(m[1])))];
  return runs.filter((r) => !/[$`~]/.test(r)).some((r) => {
    const p = native(r);
    return path.isAbsolute(p) ? writtenSince(p, since) : dirs.some((d) => writtenSince(path.resolve(d, p), since));
  });
}

// Adds what a run printed to the figures already kept this turn (an array, capped).
function keep(kept, output) {
  const out = Array.isArray(kept) ? kept.slice() : [];
  for (const f of figures(output)) if (telling(f) && !out.includes(f) && out.length < MAX) out.push(f);
  return out;
}

// Whether the close hands on one of the kept figures.
function handsOn(close, kept) {
  if (!Array.isArray(kept) || !kept.length || typeof close !== 'string') return false;
  const said = figures(close.replace(/```[\s\S]*?```/g, ' '));
  return kept.some((f) => said.has(f));
}

module.exports = { runsNewScript, keep, handsOn, scriptsRun };
