#!/usr/bin/env node
/*
 * executive-self-monitoring - Claude Code SessionStart hook (matcher: resume|compact).
 *
 * The cadence fires on a session's first prompt. A session that continues
 * after a compaction starts the count again, so its next prompt carries the
 * checkpoint. A resumed session keeps its count: its transcript comes back
 * whole, the last checkpoint in it (exec-session-end.js keeps the counter).
 *
 * Emits nothing, never blocks, fails silent.
 */
'use strict';
// EXECMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const fs = require('fs');
const os = require('os');
const path = require('path');
const statedir = require('../lib/statedir.js');

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  // A resume brings the transcript back whole, the earlier load in it: only a compaction loses it.
  if (data.source !== 'compact') return;
  const sid = typeof data.session_id === 'string' && data.session_id ? data.session_id : 'nosession';
  if (!statedir.ready()) return;
  const dir = statedir.DIR;
  try { fs.writeFileSync(path.join(dir, `execmon_claude_${sid.replace(/[^0-9A-Za-z_-]/g, '_')}.txt`), '0'); } catch (_) {}
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
