#!/usr/bin/env node
/*
 * Handoff self-monitoring - Claude Code PostToolUse hook (all tools).
 *
 * Watches for the first closing-shaped tool call of the turn (lib/signals.js:
 * a green test / build run, a commit or push, a PR opened) and, once per
 * turn, injects the handoff format at the moment the final message is about
 * to be written - the scaffold arrives when it is needed, not thirty calls
 * earlier at the prompt.
 *
 * Output: JSON with hookSpecificOutput.additionalContext (non-blocking).
 * Fails silent: never blocks or alters the tool result.
 */
'use strict';
// HANDMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, actorOf, MAIN_ACTOR } = require('../lib/host.js');
const ledger = require('../lib/ledger.js');
const background = require('../lib/background.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  // Each actor has its own close to prepare: a subagent's commit or green gate
  // is told to the subagent, and does not spend the main agent's one nudge.
  const actor = actorOf(data);

  const out = data.tool_response !== undefined ? data.tool_response : data.tool_output;
  let st;
  const fired = state.update(HOST, sid, (s) => {
    st = s;
    if (!st.turn) st.turn = signals.freshTurn();
    background.observe(st, data.tool_name, data.tool_input, out);
    return signals.observe(st.turn, data.tool_name, data.tool_input, out);
  }, actor);

  if (!fired.length) return;
  logEvent(cwdOf(data), { event: 'signal', session: sid, actor, tools: st.turn.tools, signals: fired });
  // The ledger's decisions are the main agent's reader's: a subagent's close goes to the agent that started it.
  const text = fired[0].kind === 'empty' ? msg.nothingFound(fired[0]) : msg.preclose(fired[0], actor === MAIN_ACTOR ? ledger.read(cwdOf(data)) : null);
  process.stdout.write(context('PostToolUse', text));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
