'use strict';
/*
 * An edit carried as a patch - Codex's `apply_patch`, Droid's `ApplyPatch` -
 * names the files it touches only inside its text:
 *
 *   *** Begin Patch
 *   *** Add File: <path>          + lines, the new file
 *   *** Update File: <path>       @@ hunks of ' ' / '-' / '+' lines
 *   *** Move to: <path>           (optional, under an Update)
 *   *** Delete File: <path>
 *   *** End Patch
 *
 * patchFiles() returns one entry per file, at most MAX_FILES:
 * { op: 'add', file, content }, { op: 'update', file, edits: [{ old_string,
 * new_string }] } (one per hunk, the text it replaced and the text it wrote,
 * context included), or { op: 'delete', file }. The text is read from the
 * tool input - a string, or its `patch`, `input` or `command` field - only
 * when it holds a file header, so a shell command is never read as a patch.
 * Callers use it only when the tool input names no file itself: a host that
 * sends `file_path` is read as before. Nothing of it is emitted.
 *
 * The same file in every plugin that reads it; a test keeps the copies alike.
 */

const HEADER_RE = /^\*\*\* (Add|Update|Delete) File: (.+?)\s*$/;
const ANY_HEADER_RE = /^\*\*\* (?:Add|Update|Delete) File: /m;
const MOVE_RE = /^\*\*\* Move to: (.+?)\s*$/;
const PATCH_KEYS = ['patch', 'input', 'command'];
const MAX_FILES = 64;
const MAX_TEXT = 4 * 1024 * 1024;

function patchText(input) {
  const ok = (v) => typeof v === 'string' && v.length <= MAX_TEXT && ANY_HEADER_RE.test(v);
  if (ok(input)) return input;
  if (!input || typeof input !== 'object') return null;
  for (const k of PATCH_KEYS) if (ok(input[k])) return input[k];
  return null;
}

function patchFiles(input) {
  const text = patchText(input);
  if (!text) return [];
  const files = [];
  let cur = null;
  let hunk = null;
  const endHunk = () => {
    if (cur && hunk && (hunk.old.length || hunk.neu.length)) cur.edits.push({ old_string: hunk.old.join('\n'), new_string: hunk.neu.join('\n') });
    hunk = null;
  };
  for (const line of text.split(/\r?\n/)) {
    const h = line.match(HEADER_RE);
    if (h) {
      endHunk();
      if (files.length >= MAX_FILES) { cur = null; break; }
      cur = { op: h[1].toLowerCase(), file: h[2], content: [], edits: [] };
      files.push(cur);
      continue;
    }
    if (!cur) continue;
    if (/^\*\*\* (?:End|Begin) Patch\b/.test(line)) { endHunk(); cur = null; continue; }
    if (/^\*\*\* End of File\b/.test(line)) continue;
    if (cur.op === 'add') { if (line.startsWith('+')) cur.content.push(line.slice(1)); continue; }
    if (cur.op !== 'update') continue;
    const m = line.match(MOVE_RE);
    if (m) { cur.file = m[1]; continue; }
    if (line.startsWith('@@')) { endHunk(); hunk = { old: [], neu: [] }; continue; }
    const c = line[0];
    if (c !== ' ' && c !== '-' && c !== '+') continue;
    if (!hunk) hunk = { old: [], neu: [] };
    const body = line.slice(1);
    if (c !== '+') hunk.old.push(body);
    if (c !== '-') hunk.neu.push(body);
  }
  endHunk();
  return files.map((f) => (f.op === 'add' ? { op: 'add', file: f.file, content: f.content.join('\n') }
    : f.op === 'update' ? { op: 'update', file: f.file, edits: f.edits } : { op: 'delete', file: f.file }));
}

module.exports = { patchFiles, MAX_FILES };
