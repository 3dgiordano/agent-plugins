#!/usr/bin/env node
/*
 * Termination self-monitoring - Claude Code Stop hook (the termination gate).
 *
 * The Stop is the moment a state-shaped reason gets committed, so this is
 * where the scan runs: lib/lexicon.js reads the turn's final assistant
 * message for the persona artifacts ("running out of context", "long
 * session", "pick this up later", "not confident enough", "given the
 * complexity", a run of apologies) and for the [TERMINATION CHECK] block the
 * skill asks for when one is used. No hit and no block = nothing to judge.
 *
 * Default (non-strict): records the result -- to the opt-in log and to
 * session state, so the next prompt carries a one-line retrospective -- and
 * shows the user the finding as a one-line notice (systemMessage). Run
 * this mode first: it measures how often turns end on a state-shaped reason
 * before anyone decides a blocking gate is worth its cost.
 *
 * Strict (env TERMMON_STRICT truthy): blocks the stop once per turn (exit 2
 * with the reason on stderr) so the agent names the checkable reason - or
 * continues - before finishing. `stop_hook_active` guards against re-blocking
 * the continuation.
 *
 * Fails silent: any error lets the stop proceed.
 */
'use strict';
// TERMMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, strict, notices } = require('../lib/log.js');
const state = require('../lib/state.js');
const { scan } = require('../lib/lexicon.js');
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
    event: subagent ? 'subagent_stop' : 'stop', session: sid, actor: actorOf(data), agent: data.agent_type || null, hits: res.hits, apologies: res.apologies, blocks: res.blocks,
    violations: res.violations, strict: strict(), blocked: blocking
  });

  if (res.violations.length && !blocking && !subagent) {
    const st = state.load(HOST, sid);
    st.pending = res.violations;
    state.save(HOST, sid, st);
  }
  // The finding reaches the user now, the model on the next prompt (lib/host.js).
  if (res.violations.length && !blocking && !subagent && notices()) process.stdout.write(context('Stop', '', msg.notice(res.violations)));

  if (blocking) {
    require('../lib/host.js').hold('termination self-monitoring', msg.blockReason(res.violations));
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
