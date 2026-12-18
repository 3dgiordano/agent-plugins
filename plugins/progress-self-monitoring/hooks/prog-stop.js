#!/usr/bin/env node
/*
 * Progress self-monitoring - Claude Code Stop hook (close of the turn).
 *
 * Reads two things and compares them: the turn's counters (did it edit files,
 * did it write the ledger) and the ledger on disk (does it exist, how many
 * items are open, when was it last written). A turn that moved the work and
 * left a ledger with open items untouched is the finding. It is parked for
 * the next prompt, once per ledger version - see lib/signals.js - and shown
 * to the user now as a one-line notice.
 *
 * The final message is not scanned for "work was left open" - those phrases
 * belong to coverage, termination and handoff, which already read the close;
 * a fourth reader of the same sentence would fire four times on it. The
 * witness for the stale ledger is the file's mtime, which none of them has.
 * What IS read off the message is the one thing none of them collects: what
 * the agent said it would do later in this session (lib/commitments.js),
 * kept so the prompt hook can hand it back two turns on.
 *
 * Never blocks: there is no strict mode. The last turn of a session is
 * unreachable for a retrospective, and that is measured at SessionEnd rather
 * than gated - a gate is a decision to take with the numbers, not before.
 *
 * SubagentStop parks no stale finding: a subagent has no next prompt to carry
 * a retrospective, and its edits join the main agent's turn when it hands back
 * (prog-observe.js). What it promised is kept, in the main agent's list and
 * marked as a subagent's: the main agent ships the work, so the promise is its
 * to close, and the sweep hands it back on the main agent's prompt.
 */
'use strict';
// PROGRESSMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, notices } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const ledger = require('../lib/ledger.js');
const commitments = require('../lib/commitments.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, actorOf } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  const cwd = cwdOf(data);
  const subagent = data.hook_event_name === 'SubagentStop';
  const actor = actorOf(data);

  const ins = ledger.inspect(cwd);
  let res = { stale: false, fire: false };
  let parked = null;
  let unmentioned = false;
  let turn = null;
  let turns = 0;
  // What this message says the agent will do later: kept for the sweep.
  const promised = commitments.scan(data.last_assistant_message || '');
  if (subagent) {
    const own = state.load(HOST, sid, actor);
    turn = own.turn || signals.freshTurn();
    res = signals.stale(turn, ins, own.turnStart, own.flagged);
    // A subagent that stopped: its record goes once the main agent folds it
    // in (prog-observe.js). One with no record gets none.
    if (own.turn) state.update(HOST, sid, (s) => { s.stopped = true; }, actor);
  }
  state.update(HOST, sid, (st) => {
    turns = st.turns || 0;
    if (subagent) {
      if (promised.length) st.commitments = commitments.remember(st.commitments, promised, turns, 'subagent');
      return;
    }
    turn = st.turn || signals.freshTurn();
    res = signals.stale(turn, ins, st.turnStart, st.flagged);
    // `flagged` holds the mtime of the ledger version already reported; a
    // rewrite changes the mtime and so re-arms the signal by itself.
    if (res.fire) {
      st.pending = parked = { open: ins.open, edits: turn.edits };
      st.flagged = ins.mtimeMs;
    }
    if (promised.length) st.commitments = commitments.remember(st.commitments, promised, turns);
    // Decisions returned to the user wait in the ledger and this close does
    // not point at it: the user hears it here, once per ledger version
    // (lib/messages.js unmentioned). Whether the close points at the file is
    // the one thing read off the message for it.
    if (ins.exists && ins.returned > 0 && st.unmentioned !== ins.mtimeMs) {
      st.unmentioned = ins.mtimeMs;
      if (!mentionsLedger(data.last_assistant_message)) unmentioned = true;
    }
  });

  logEvent(cwd, Object.assign({
    event: subagent ? 'subagent_stop' : 'stop', session: sid, actor, agent: data.agent_type || null, turn: turns,
    exists: ins.exists, open: ins.open, ageMs: ins.ageMs, stale: res.stale, fired: !subagent && res.fire,
    commitments: promised.length
  }, signals.summary(turn)));

  // The finding reaches the user now, the model on the next prompt (lib/host.js).
  const notes = [parked ? msg.staleNotice(parked) : '', unmentioned ? msg.unmentionedNotice(ins) : ''].filter(Boolean);
  if (notes.length && notices()) process.stdout.write(context('Stop', '', notes.join('\n')));
}

// The close points at the ledger: names its file, or carries handoff's Your part
// field. A close with a [HANDOFF] block is handoff's to hold to the ledger, and
// handoff tells the user itself: a second line here would say the same thing.
function mentionsLedger(text) {
  return /\.agent[\\/]progress\.md|\[HANDOFF\]|^[ \t]*[-*]?[ \t]*(?:\*\*|__)?Your part(?:\*\*|__)?[ \t]*:/im.test(String(text || ''));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
