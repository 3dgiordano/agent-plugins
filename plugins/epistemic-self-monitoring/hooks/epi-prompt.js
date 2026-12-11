#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Claude Code UserPromptSubmit hook.
 *
 * Loads the discipline on the first turn of a session and re-states it every
 * Nth turn. If the previous turn's closure scan (epi-stop.js) left findings,
 * carries them forward as a one-line retrospective -- the non-blocking way to
 * surface a closure gap when strict mode is off -- and the same way the line
 * for a close that offered a decision on figures with no block.
 *
 * A background subagent's report arrives as a prompt nobody typed: it gets
 * the hand-back line (lib/handback.js) and is not counted as a turn.
 *
 * Output: stdout text is injected as context; empty output = nothing.
 * Fails silent: a hook error must never block a prompt.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, notification } = require('../lib/host.js');
const handback = require('../lib/handback.js');

const EVERY_N_TURNS = 10; // after the first turn, re-state the discipline every N turns
const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  // A background subagent's report: not a turn, but the moment its claims are
  // taken over (lib/handback.js).
  if (handback.backgroundReport(data.prompt)) {
    state.update(HOST, sid, (st) => { st.handbackAt = new Date().toISOString(); st.handbacks = (st.handbacks || 0) + 1; });
    logEvent(cwdOf(data), { event: 'handback', session: sid, actor: 'main', via: 'prompt' });
    process.stdout.write(context('UserPromptSubmit', msg.HANDBACK));
    return;
  }
  // A background task's completion is not a turn (lib/host.js notification).
  if (notification(data.prompt)) return;

  const st = state.load(HOST, sid);
  st.turns = (st.turns || 0) + 1;
  if (!st.since) st.since = Date.now(); // the session's start, for a script written in it (lib/newscript.js)
  const reload = !!st.reload; // a resumed or compacted session (hooks/*-session-start.js)
  st.reload = false;
  const pending = Array.isArray(st.pending) ? st.pending : [];
  st.pending = [];
  const decision = !!st.decisionDue; // the last close offered a decision on figures with no block (lib/decision.js)
  st.decisionDue = false;
  const scriptCount = !!st.scriptDue; // the last close handed on a new script's figure with no block (lib/newscript.js)
  st.scriptDue = false;
  state.save(HOST, sid, st);

  const load = st.turns === 1 || reload || st.turns % EVERY_N_TURNS === 0;
  const parts = [];
  if (load) parts.push(msg.LOAD);
  if (pending.length) parts.push(msg.retrospective(pending));
  if (decision) parts.push(msg.DECISION);
  if (scriptCount) parts.push(msg.SCRIPT_COUNT);

  logEvent(cwdOf(data), { event: 'prompt', session: sid, turn: st.turns, load: load, retrospective: pending.length, decision, scriptCount });
  if (parts.length) process.stdout.write(context('UserPromptSubmit', parts.join('\n')));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
