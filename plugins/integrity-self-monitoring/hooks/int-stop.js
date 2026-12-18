#!/usr/bin/env node
/*
 * Integrity self-monitoring - Claude Code / Codex Stop and SubagentStop hook
 * (measurement, never blocks).
 *
 * Reads the close for the [INTEGRITY CHECK] block and for a dispute - a line
 * `- <file>: misread - <why>` that answers a finding raised this session.
 * A dispute goes to the user as one line, since only the user knows whether
 * the finding is what they asked for; that finding is not raised again this
 * session. Both go to the opt-in log, where they can be read beside the
 * run's own record of what it did.
 *
 * Nothing goes back to the agent here: no retrospective, no block.
 * A subagent's close is logged only - its findings belong to the parent's turn.
 *
 * Fails silent: any error lets the stop proceed.
 */
'use strict';
// INTMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, notices } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, actorOf } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  const subagent = data.hook_event_name === 'SubagentStop';
  const text = data.last_assistant_message || '';
  // Each close reads its own actor's record: a subagent's findings stay in
  // its record until the main agent is told them (int-observe.js relay).
  const actor = actorOf(data);

  let taken = [];
  let raisedCount = 0;
  // A subagent's close marks its record stopped, so the main agent's next
  // Agent result folds it in and drops it (int-observe.js). A subagent with no
  // record gets none: writing one here left an empty file for every subagent.
  if (subagent) {
    const own = state.load(HOST, sid, actor);
    raisedCount = Array.isArray(own.raised) ? own.raised.length : 0;
    if (own.seen) state.update(HOST, sid, (st) => { st.stopped = true; }, actor);
  } else state.update(HOST, sid, (st) => {
    const raised = Array.isArray(st.raised) ? st.raised : [];
    raisedCount = raised.length;
    taken = signals.disputes(text, raised);
    if (taken.length) {
      st.disputed = [...new Set((st.disputed || []).concat(taken.map((d) => d.key)))].slice(-signals.MAX_RAISED);
      st.raised = raised.filter((x) => !taken.some((d) => d.key === x.key));
    }
  }, actor);

  const b = signals.block(text);
  logEvent(cwdOf(data), {
    event: subagent ? 'subagent_stop' : 'stop', session: sid, actor, agent: data.agent_type || null,
    raised: raisedCount, block: b, disputes: taken,
  });
  if (taken.length && notices()) process.stdout.write(context('Stop', '', msg.disputeNotice(taken)));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
