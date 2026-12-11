#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Claude Code Stop hook (the closure gate).
 *
 * Scans the turn's final assistant message for [EPISTEMIC CLOSE] blocks and
 * checks the closure rules (conjecture needs a falsifier, verified needs
 * "Verified by", every block needs a scope). No block = nothing to judge.
 *
 * Default (non-strict): records the result -- to the opt-in log and to
 * session state, so the next prompt carries a one-line retrospective -- and
 * shows the user the finding as a one-line notice (systemMessage). This is
 * the mode to run first: it measures how often closures come out unverified
 * before anyone decides a blocking gate is worth its cost.
 *
 * Strict (env EPIMON_STRICT truthy): blocks the stop once per turn (exit 2 with
 * the reason on stderr) so the agent fixes the block before finishing.
 * `stop_hook_active` guards against re-blocking the continuation.
 *
 * A close that marks a conjecture is carried to the next turn: its first shell
 * result draws the claim nudge (lib/conjecture.js). A close that hands the
 * reader a decision on figures with no block is carried too: the next prompt
 * asks for the block's Scope and Falsifier (lib/decision.js).
 *
 * When a subagent's report reached the agent during the turn, the opt-in log
 * records what the turn did after it - reads, runs, edits, agents started -
 * before the close (lib/handback.js). Counts only.
 *
 * Fails silent: any error lets the stop proceed.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, strict, notices, enabled } = require('../lib/log.js');
const { decisionOnFigures } = require('../lib/decision.js');
const newscript = require('../lib/newscript.js');
const { after } = require('../lib/handback.js');
const { transcriptOf } = require('../lib/conjecture.js');
const state = require('../lib/state.js');
const { scan } = require('../lib/scan.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, actorOf } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';

  // SubagentStop carries the same last_assistant_message as Stop, but a
  // subagent has no "next user prompt" for a retrospective to ride on:
  // parking `pending` here would deliver a SUBAGENT's close to the parent's
  // next turn, misattributing it. And blocking a subagent's stop stalls the
  // parent that is waiting on it. So a subagent close is measured and nothing
  // else - which is the order this collection prescribes anyway: find out how
  // often it happens before deciding a gate is worth its cost.
  const subagent = data.hook_event_name === 'SubagentStop';

  const res = scan(data.last_assistant_message || '');
  const blocking = strict() && res.violations.length > 0 && !data.stop_hook_active && !subagent;

  logEvent(cwdOf(data), {
    event: subagent ? 'subagent_close' : 'close', session: sid, actor: actorOf(data), agent: data.agent_type || null, blocks: res.blocks, tags: res.tags,
    violations: res.violations, strict: strict(), blocked: blocking
  });

  // A decision on figures with no block (lib/decision.js): the next prompt carries the line.
  const decision = !subagent && decisionOnFigures(data.last_assistant_message || '');
  const actor = actorOf(data);
  let scriptCount = false; // the close hands on a figure a new script printed, with no block (lib/newscript.js)
  let reportAt = null; // a subagent report that reached this actor during the turn (lib/handback.js)
  state.update(HOST, sid, (st) => {
    if (st.handbackAt) { reportAt = st.handbackAt; st.handbackAt = null; }
    if (subagent) return;
    st.carry = res.conjectures > 0;
    if (res.violations.length && !blocking) st.pending = res.violations;
    if (decision) st.decisionDue = true;
    scriptCount = res.blocks === 0 && newscript.handsOn(data.last_assistant_message || '', st.scriptFigs);
    if (scriptCount) st.scriptDue = true;
    st.scriptFigs = [];
  }, subagent ? actor : undefined);
  if (decision) logEvent(cwdOf(data), { event: 'decision_on_figures', session: sid });
  if (scriptCount) logEvent(cwdOf(data), { event: 'script_count', session: sid });
  // What the turn did after the report, for the opt-in log only.
  if (reportAt && enabled()) logEvent(cwdOf(data), Object.assign({ event: 'handback_close', session: sid, actor, closeBlocks: res.blocks }, after(transcriptOf(data, actor), reportAt)));
  // The finding reaches the user now, the model on the next prompt (lib/host.js).
  if (res.violations.length && !blocking && !subagent && notices()) process.stdout.write(context('Stop', '', msg.notice(res.violations)));

  if (blocking) {
    require('../lib/host.js').hold('epistemic self-monitoring', msg.blockReason(res.violations));
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
