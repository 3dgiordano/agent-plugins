#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Claude Code PostToolUse hook (matcher: Agent|Task).
 *
 * A foreground subagent's report is the Agent tool's result: the moment its
 * claims are taken over by the agent that started it. This injects the
 * hand-back line (lib/messages.js HANDBACK) once per turn of that agent - a
 * turn that starts several subagents at once gets it once, with the first
 * result. A launch in the background returns only an acknowledgement; its
 * report comes later as a prompt (hooks/epi-prompt.js).
 *
 * The agent that started the subagent may itself be a subagent: the line goes
 * to whichever agent the result came back to (lib/host.js actorOf).
 *
 * Output: JSON with hookSpecificOutput.additionalContext (non-blocking).
 * Fails silent: never blocks or alters the tool result.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const msg = require('../lib/messages.js');
const { foregroundReport } = require('../lib/handback.js');
const { cwdOf, context, actorOf } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  if (data.hook_event_name && data.hook_event_name !== 'PostToolUse') return;
  if (!foregroundReport(data)) return;
  const sid = data.session_id || 'nosession';
  const actor = actorOf(data);
  // The main agent's turn is counted on its prompts; a subagent has one turn.
  const fire = state.update(HOST, sid, (st) => {
    st.handbackAt = st.handbackAt || new Date().toISOString();
    st.handbacks = (st.handbacks || 0) + 1;
    const turn = st.turns || 0;
    if (st.handbackTurn === turn) return false;
    st.handbackTurn = turn;
    return true;
  }, actor);
  logEvent(cwdOf(data), { event: 'handback', session: sid, actor, via: 'tool', emitted: !!fire });
  if (fire) process.stdout.write(context('PostToolUse', msg.HANDBACK));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
