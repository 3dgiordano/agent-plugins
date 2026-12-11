#!/usr/bin/env node
/*
 * Handoff self-monitoring - Claude Code UserPromptSubmit hook.
 *
 * Loads the discipline on the first turn of a session and re-states it every
 * Nth turn; resets the per-turn pre-close counter. If the previous turn's
 * stop scan (hand-stop.js) left findings, carries them forward as a one-line
 * retrospective -- the non-blocking way to surface a close that named a
 * decision without handing it off, when strict mode is off.
 *
 * Output: stdout text is injected as context; empty output = nothing.
 * Fails silent: a hook error must never block a prompt.
 */
'use strict';
// HANDMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const msg = require('../lib/messages.js');
const background = require('../lib/background.js');
const { cwdOf, context, notification } = require('../lib/host.js');

const EVERY_N_TURNS = 10; // after the first turn, re-state the discipline every N turns
const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  // A background task's notification ends it (lib/background.js), in a
  // prompt of its own or beside what the user typed.
  const ended = background.finished(data.prompt);
  if (ended.length) state.update(HOST, sid, (s) => { background.clear(s, ended); });
  // A background task's completion is not a turn (lib/host.js notification).
  if (notification(data.prompt)) return;

  const st = state.load(HOST, sid);
  st.turns = (st.turns || 0) + 1;
  const reload = !!st.reload; // a resumed or compacted session (hooks/*-session-start.js)
  st.reload = false;
  const pending = Array.isArray(st.pending) ? st.pending : [];
  st.pending = [];
  st.turn = signals.freshTurn();
  state.save(HOST, sid, st);

  const load = st.turns === 1 || reload || st.turns % EVERY_N_TURNS === 0;
  const parts = [];
  if (load) parts.push(msg.LOAD);
  if (pending.length) parts.push(msg.retrospective(pending));

  logEvent(cwdOf(data), { event: 'prompt', session: sid, turn: st.turns, load: load, retrospective: pending.length });
  if (parts.length) process.stdout.write(context('UserPromptSubmit', parts.join('\n')));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
