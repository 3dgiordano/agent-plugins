#!/usr/bin/env node
/*
 * epistemic-self-monitoring - Claude Code SessionStart hook (matcher: resume|compact).
 *
 * A session that continues after a compaction gets the discipline loaded
 * again on its next prompt: what the compaction may have summarised away. A
 * resumed session does not: its transcript comes back whole, the earlier load
 * in it, as the skill injection already assumes. The state survives a resume
 * (the SessionEnd hook keeps it), so a retrospective the last Stop parked
 * still reaches the next prompt. The prompt hook says the load message.
 *
 * After a compaction the agent also gets one line now: what it holds about
 * the earlier work is a summary of it, and what the summary says is a
 * stand-in for the thing (lib/messages.js COMPACTED).
 *
 * Never blocks, fails silent.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const state = require('../lib/state.js');
const msg = require('../lib/messages.js');
const { context } = require('../lib/host.js');

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  // A resume brings the transcript back whole, the earlier load in it: only a compaction loses it.
  if (data.source !== 'compact') return;
  state.update('claude', data.session_id || 'nosession', (st) => { st.reload = true; });
  process.stdout.write(context('SessionStart', msg.COMPACTED));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
