#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Cursor postToolUse and postToolUseFailure hook.
 *
 * Same job as the Claude Code PostToolUse adapter: right after a shell
 * observation that looks like a failure, inject the expectation-vs-observation
 * nudge on the turn's second failure, once (lib/cadence.js). The first result after a response that marked a
 * conjecture draws the claim nudge instead (lib/conjecture.js); Cursor gives
 * a hook only the final text, so a mark earlier in the turn is not seen.
 *
 * Cursor's postToolUse has no tool-name matcher in hooks.json, so this script
 * filters itself: only tools whose name looks like a shell/terminal count -
 * and a subagent's result (Task), which gets the hand-back line instead, once
 * per turn (lib/handback.js). Cursor's subagentStop can only auto-continue,
 * and subagentStart adds no context, so the tool's result is the one moment.
 *
 * Output: JSON with `additional_context` (non-blocking). Fails silent.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const msg = require('../lib/messages.js');

const HOST = 'cursor';

const SHELL_TOOL_RE = /shell|terminal|bash|command|exec/i;
// Cursor's docs list Task among the tool types and postToolUse matchers; on
// Cursor Agent 2026.10.22 a subagent call fired this hook and the line reached
// the agent with the call's result.
const TASK_TOOL_RE = /^Task$/i;
const { outputText, looksFailed, failureWindow } = require('../lib/fail.js');
const { cwdOf } = require('../lib/host.js');
const quiet = require('../lib/quiet.js');
const cadence = require('../lib/cadence.js');
const newscript = require('../lib/newscript.js');

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  const cid = data.conversation_id || 'noconversation';
  // The last response offered a decision on figures with no block
  // (cursor/epi-response-cursor.js): the first tool result after it carries the
  // line - Cursor has no per-prompt injection point.
  // So does a response that handed on a figure a script written in this
  // session printed, with no block (lib/newscript.js).
  let decision = false;
  let scriptCount = false;
  try { const s0 = state.load(HOST, cid); decision = !!s0.decisionDue; scriptCount = !!s0.scriptDue; } catch (_) {}
  if (decision || scriptCount) {
    state.update(HOST, cid, (s) => { s.decisionDue = false; s.scriptDue = false; });
    if (decision) logEvent(cwdOf(data), { event: 'decision_on_figures', host: 'cursor', conversation: cid });
    if (scriptCount) logEvent(cwdOf(data), { event: 'script_count', host: 'cursor', conversation: cid });
  }
  const emit = (text) => {
    const all = [decision ? msg.DECISION : '', scriptCount ? msg.SCRIPT_COUNT : '', text || ''].filter(Boolean).join('\n');
    if (all) process.stdout.write(JSON.stringify({ additional_context: all }));
  };
  // A subagent's result (Cursor's subagent tool is Task): the hand-back line,
  // once per turn (lib/handback.js).
  if (TASK_TOOL_RE.test(String(data.tool_name || '')) && data.hook_event_name !== 'postToolUseFailure') {
    let begun = 0;
    try { begun = state.load(HOST, cadence.cursorStartKey(cwdOf(data))).at || 0; } catch (_) {}
    const due = state.update(HOST, cid, (s) => {
      const turn = cadence.cursorTurn(data, s, begun);
      if (s.handbackTurn === turn) return false;
      s.handbackTurn = turn;
      return true;
    });
    logEvent(cwdOf(data), { event: 'handback', host: 'cursor', conversation: cid, via: 'tool', emitted: !!due });
    emit(due ? msg.HANDBACK : '');
    return;
  }
  if (!SHELL_TOOL_RE.test(String(data.tool_name || ''))) { emit(''); return; }

  // A failed call comes as postToolUseFailure, with error_message and no
  // tool_output (postToolUse fires only for a call that succeeded): the host's
  // word is the failure, whatever the message looks like. An interrupt is not one.
  const hostFailed = data.hook_event_name === 'postToolUseFailure' && !data.is_interrupt && (!data.failure_type || data.failure_type === 'error');
  // Output that reads as a failure and is no failed attempt (lib/quiet.js), as on Claude Code.
  const cmd = data.tool_input && typeof data.tool_input === 'object' ? String(data.tool_input.command || '') : '';
  const text = failureWindow(hostFailed ? String(data.error_message || '') : outputText(data.tool_output));
  const failed = hostFailed ? !quiet.explainedOnly(cmd, text) : looksFailed(text) && !quiet.printsOnly(cmd) && !quiet.explainedOnly(cmd, text);
  let started = 0;
  try { started = state.load(HOST, cadence.cursorStartKey(cwdOf(data))).at || 0; } catch (_) {}
  // A script written since the session started ran and did not fail: keep its figures (lib/newscript.js).
  const fresh = !hostFailed && !failed && newscript.runsNewScript(cmd, cwdOf(data), started);
  let st;
  const fire = state.update(HOST, cid, (s) => {
    st = s;
    st.shell = (st.shell || 0) + 1;
    if (fresh) st.scriptFigs = newscript.keep(st.scriptFigs, outputText(data.tool_output));
    // The turn's second failure (lib/cadence.js cursorTurn: the generation, the
    // responses, the last session start).
    const due = cadence.failureDue(st, cadence.cursorTurn(data, st, started), failed);
    if (st.carry) {
      st.carry = false;
      return 'claim';
    }
    return due ? 'failure' : null;
  });

  logEvent(cwdOf(data), { event: 'observe', host: 'cursor', conversation: cid, shell: st.shell, failed: failed, newScript: fresh, emitted: !!fire, kind: fire || null });
  emit(fire ? (fire === 'claim' ? msg.CLAIM : msg.OBSERVE) : '');
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
