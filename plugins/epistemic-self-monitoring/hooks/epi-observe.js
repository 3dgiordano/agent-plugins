#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Claude Code PostToolUse and PostToolUseFailure
 * hook (matcher: the tools whose result is a command's output, SHELL_TOOLS
 * below).
 *
 * The moment right after an observation is where a first explanation forms.
 *
 * The host names the tool, not the shell: on macOS and Linux zsh or bash runs
 * inside Claude Code's Bash tool, and Codex reports every shell command as
 * Bash. PowerShell is Claude Code's other shell tool (on by default on
 * Windows, opt-in on macOS and Linux with pwsh); Monitor runs a command in the
 * background and hands its output back line by line. BashOutput and
 * TaskOutput read a background command's output in older Claude Code versions
 * (TaskOutput was removed in 2.1.277; a background task's output file is now
 * read with Read, which this hook does not watch). The matcher in
 * hooks.json names the same tools; the check here keeps a looser matcher (a
 * regex that also matches a longer name) from bringing in another tool.
 * This hook injects the expectation-vs-observation nudge when a shell
 * command's output looks like a failure (lib/fail.js), on the second such
 * command of a turn and once (lib/cadence.js): after one failure the agent is
 * already acting on it, after two its first explanation has had its chance. A command that went as planned
 * draws nothing: a nudge after every few commands, whatever they showed, was
 * one the agent learned to read past.
 *
 * A result that comes after a claim the agent marked as a conjecture - in
 * this turn's text, or in the previous turn's close - draws the claim nudge
 * instead, once per mark (lib/conjecture.js): whether or not the command
 * failed, it is the result that can test the claim.
 *
 * A command that runs a script written in this session keeps the figures it
 * printed; the close is read against them (lib/newscript.js, hooks/epi-stop.js).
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
const { outputText, looksFailed, failureWindow } = require('../lib/fail.js');
const quiet = require('../lib/quiet.js');
const cadence = require('../lib/cadence.js');
const conjecture = require('../lib/conjecture.js');
const newscript = require('../lib/newscript.js');
const { cwdOf, context, actorOf } = require('../lib/host.js');

// Execute: Droid's shell. run_shell_command: Qwen Code's, which its matcher
// lets through under the alias Bash and which reports its own id.
const SHELL_TOOLS = /^(?:Bash|PowerShell|Monitor|BashOutput|TaskOutput|Execute|run_shell_command)$/;
const HOST = 'claude';

function outputOf(data) {
  return outputText(data.tool_output !== undefined ? data.tool_output : data.tool_response);
}

/*
 * PostToolUseFailure (Claude Code): a command that ran and exited non-zero
 * never reaches PostToolUse, which fires only for a call that succeeded. Its
 * `error` opens with `Exit code N` for Bash and PowerShell; the rest is the
 * command's output. Exit code 1 is also how a query answers "no": grep with no
 * match, test, diff with a difference - so it counts as a failure only when
 * the output looks like one; 2 and above always do. An abort (is_interrupt)
 * is not the command's result.
 */
const EXIT_LINE = /^Exit code (\d+)\s*(?:\r?\n|$)/;

/*
 * Output that reads as a failure and is no failed attempt (lib/quiet.js): a
 * command that only printed and exited 0, a program the shell cannot find, a
 * read-only command that found a path absent.
 */
function quietFailure(data, text, event) {
  const cmd = data.tool_input && typeof data.tool_input === 'object' ? String(data.tool_input.command || '') : '';
  return (event === 'PostToolUse' && quiet.printsOnly(cmd)) || quiet.explainedOnly(cmd, text);
}
function failureOf(data) {
  if (data.is_interrupt) return null;
  const text = typeof data.error === 'string' ? data.error : outputText(data.error);
  const m = EXIT_LINE.exec(text);
  const rest = m ? text.slice(m[0].length) : text;
  return { text: rest, failed: (m && Number(m[1]) >= 2) || looksFailed(failureWindow(rest)) };
}

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  if (data.tool_name !== undefined && !SHELL_TOOLS.test(String(data.tool_name))) return;
  const sid = data.session_id || 'nosession';
  // Each actor keeps its own cadence: a subagent's commands neither spend nor
  // fill the main agent's, and its nudge goes to the subagent that ran them.
  const actor = actorOf(data);
  const event = data.hook_event_name === 'PostToolUseFailure' ? 'PostToolUseFailure' : 'PostToolUse';
  const failure = event === 'PostToolUseFailure' ? failureOf(data) : null;
  if (event === 'PostToolUseFailure' && !failure) return;

  const text = failureWindow(failure ? failure.text : outputOf(data));
  const failed = (failure ? Boolean(failure.failed) : looksFailed(text)) && !quietFailure(data, text, event);
  const marked = conjecture.latestMarked(conjecture.transcriptOf(data, actor));
  // A script written in this session ran and did not fail: keep the figures it
  // printed, for the close to be read against (lib/newscript.js). Main agent only.
  const cmd = data.tool_input && typeof data.tool_input === 'object' ? String(data.tool_input.command || '') : '';
  const since = actor === state.MAIN && event === 'PostToolUse' && !failed && newscript.scriptsRun(cmd).length ? (state.load(HOST, sid).since || 0) : null;
  const fresh = since !== null && newscript.runsNewScript(cmd, cwdOf(data), since);
  let st;
  const fire = state.update(HOST, sid, (s) => {
    st = s;
    st.shell = (st.shell || 0) + 1;
    if (fresh) st.scriptFigs = newscript.keep(st.scriptFigs, outputOf(data));
    // The turn's second failure (lib/cadence.js); counted even when the claim nudge takes its place.
    const due = cadence.failureDue(st, st.turns, failed);
    if ((marked && marked !== st.conjSeen) || st.carry) {
      if (marked) st.conjSeen = marked;
      st.carry = false;
      return 'claim';
    }
    return due ? 'failure' : null;
  }, actor);

  logEvent(cwdOf(data), { event: 'observe', session: sid, actor, hook: event, shell: st.shell, failed: failed, newScript: fresh, emitted: !!fire, kind: fire || null });
  if (!fire) return;

  process.stdout.write(context(event, fire === 'claim' ? msg.CLAIM : msg.OBSERVE));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
