#!/usr/bin/env node
/*
 * Handoff self-monitoring - Claude Code Stop hook (the handoff gate).
 *
 * The Stop is the only event that sees the final message, so this is where
 * the scan runs: lib/handoff.js reads the turn's last assistant message for
 * a decision named but not handed off (an offer, a fork, a closing question,
 * a `returned` coverage part) and for the [HANDOFF] block the skill asks for.
 * No hit and no block = nothing to judge.
 *
 * Default (non-strict): records the result -- to the opt-in log and to
 * session state, so the next prompt carries a one-line retrospective -- and
 * shows the user the finding as a one-line notice (systemMessage). Run
 * this mode first: it measures how often a close names a decision without
 * formulating it before anyone decides a blocking gate is worth its cost.
 * A close with options stands: a person chooses. Only in a session nobody
 * attends (lib/attended.js) does this mode hold, once: a needs-decision close,
 * whose Default is then taken, and a blocked close in a turn whose search
 * found nothing - with a person there that one is a finding like the others.
 *
 * Strict (env HANDMON_STRICT truthy): blocks the stop once per turn (exit 2
 * with the reason on stderr) so the agent writes the block before finishing.
 * `stop_hook_active` guards against re-blocking the continuation.
 *
 * Fails silent: any error lets the stop proceed.
 */
'use strict';
// HANDMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, strict, notices } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const { scan, stopHold, checkLedger, saysOut } = require('../lib/handoff.js');
const { unattended } = require('../lib/attended.js');
const background = require('../lib/background.js');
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
  // Each close is measured on its own actor's turn (hand-observe.js).
  const actor = actorOf(data);
  const st = state.load(HOST, sid, actor);
  // Where nobody attends, a close with options has no one to choose, and a
  // blocked close in a turn whose search found nothing (the limit may be only
  // that gap) has no next prompt to carry the finding: both are held, once, in
  // either mode. With a person there, the choice is theirs and the close
  // stands; the blocked one is a finding like the others.
  const nobody = !subagent && Boolean(unattended(data));
  const onClose = stopHold(res, data.last_assistant_message, st.turn && st.turn.fired, nobody);
  if (onClose) res.violations.push(onClose === 'blocked' ? msg.blockedOnNothing() : msg.askedUnattended());
  const holdKind = nobody ? onClose : null;
  // The project's ledger holds decisions returned to the reader and the block
  // has no Your part (lib/handoff.js ledgerGap). The main agent's close only: a
  // subagent's reader is the agent that started it, not the ledger's owner.
  // Once per ledger version - a close that named them, or one already told,
  // settles that version.
  const changedLedger = !subagent && checkLedger(res, st, cwdOf(data));
  // A command the main agent started in the background still running, and a
  // close that does not say something is out. Each task is raised once.
  if (!subagent) background.clear(st, background.endedIn(data.transcript_path, Array.isArray(st.bg) ? st.bg : []));
  const running = subagent ? [] : background.unsaid(st);
  const silentRun = running.length > 0 && !saysOut(res, data.last_assistant_message);
  if (silentRun) res.violations.push(msg.stillRunning(running.length));
  if (running.length) background.told(st, running);
  // The continuation of a held blocked close may hand the work back as a
  // question instead: that is held once more, and that is the last - two holds
  // in a turn, and only when the kind changes, so it never loops.
  const turn = st.turn || (st.turn = signals.freshTurn());
  const again = Boolean(data.stop_hook_active) && holdKind === 'asked' && turn.held === 'blocked';
  const blocking = Boolean((strict() ? res.violations.length > 0 : holdKind) && (!data.stop_hook_active || again) && !subagent);
  if (blocking && holdKind) {
    turn.held = again ? 'asked-after-blocked' : holdKind;
    state.save(HOST, sid, st, actor);
  }

  logEvent(cwdOf(data), Object.assign({
    event: subagent ? 'subagent_stop' : 'stop', session: sid, actor, agent: data.agent_type || null, hits: res.hits, blocks: res.blocks, status: res.status,
    violations: res.violations, background: running.length, strict: strict(), unattended: nobody, blocked: blocking
  }, signals.summary(st.turn || signals.freshTurn())));

  if (res.violations.length && !blocking && !subagent) {
    st.pending = res.violations;
    state.save(HOST, sid, st);
  } else if (changedLedger || running.length) state.save(HOST, sid, st, actor);
  else if (blocking && running.length) state.save(HOST, sid, st, actor);
  // The finding reaches the user now, the model on the next prompt (lib/host.js).
  if (res.violations.length && !blocking && !subagent && notices()) process.stdout.write(context('Stop', '', msg.notice(res.violations)));

  if (blocking) {
    require('../lib/host.js').hold('handoff self-monitoring', msg.blockReason(res.violations));
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
