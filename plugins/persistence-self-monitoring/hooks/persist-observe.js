#!/usr/bin/env node
/*
 * Persistence self-monitoring - Claude Code PostToolUse hook (all tools).
 *
 * One hook for every tool call: records it into the turn's counters
 * (lib/signals.js) and, only when a threshold is crossed, injects a nudge
 * that carries the actual count -- the "feeling" the agent does not have.
 *
 * Output: JSON with hookSpecificOutput.additionalContext (non-blocking).
 * Fails silent: never blocks or alters the tool result.
 */
'use strict';
// PERSISTMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, notices } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, actorOf, MAIN_ACTOR } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  // A subagent's tool call goes to its own turn, and its nudge to the subagent.
  const actor = actorOf(data);

  const out = data.tool_output !== undefined ? data.tool_output : data.tool_response;
  let st;
  let fired = state.update(HOST, sid, (s) => {
    st = s;
    if (!st.turn) st.turn = signals.freshTurn();
    // A subagent at work again (resumed) is not stopped: its record stays.
    delete st.stopped;
    return signals.observe(st.turn, data.tool_name, data.tool_input, out);
  }, actor);

  // A subagent handed back: what its turn counted joins the main agent's turn.
  if (actor === MAIN_ACTOR && signals.SUBAGENT_TOOL_RE.test(String(data.tool_name || ''))) {
    const subs = state.actors(HOST, sid).map((a) => [a, state.load(HOST, sid, a)]);
    if (subs.length) {
      fired = fired.concat(state.update(HOST, sid, (s) => {
        st = s;
        if (!st.turn) st.turn = signals.freshTurn();
        if (!st.relayed || typeof st.relayed !== 'object') st.relayed = {};
        let all = [];
        for (const [a, sub] of subs) {
          if (!sub.turn) continue;
          if (!st.relayed[a]) st.relayed[a] = {};
          all = all.concat(signals.relay(st.turn, sub.turn, st.relayed[a]));
          // A subagent that stopped (hooks/persist-stop.js) and is folded in:
          // its record and its mark go, so neither grows with every subagent a
          // session runs. One still running keeps both - its record remembers
          // the lines it edited, which is how a retry is told from a first edit.
          if (sub.stopped) delete st.relayed[a];
        }
        return all;
      }));
      // Every stopped one goes, with a turn or without: a record left behind is
      // read again on every Agent result, and in a session that runs hundreds
      // of subagents the reads alone took seconds.
      for (const [a, sub] of subs) if (sub.stopped) state.remove(HOST, sid, a);
    }
  }

  if (!fired.length) return;
  logEvent(cwdOf(data), { event: 'signal', session: sid, actor, tools: st.turn.tools, signals: fired });
  process.stdout.write(context('PostToolUse', msg.nudge(fired), notices() && msg.notice(fired)));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
