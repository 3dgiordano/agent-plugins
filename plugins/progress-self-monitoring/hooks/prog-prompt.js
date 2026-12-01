#!/usr/bin/env node
/*
 * Progress self-monitoring - Claude Code UserPromptSubmit hook (turn boundary).
 *
 * A user message is where a human re-enters the loop, so it is the turn
 * boundary: stamp the turn's start (the stop hook compares the ledger's mtime
 * against it), reset the edit counter, load the discipline once on the first
 * turn, and carry forward what the previous turn's close found - a turn that
 * edited files and left the ledger as it was - as a one-line retrospective.
 *
 * The sweep: what the agent wrote it would do later, two turns ago, handed
 * back as a question with the quote in it - once each. "Is there anything
 * you might be forgetting?" is only answerable with the inventory attached,
 * and this is the one inventory the agent cannot re-read.
 *
 * When the user's message says the work continues in a later session - the
 * one signal about residue that is decidable on arrival - it names the
 * ledger, so what this turn leaves open is written where that session will
 * find it.
 *
 * On the first turn it also says what SessionStart would have said, if
 * SessionStart did not run: some host modes fire one and not the other, and
 * a session that opens on an unread ledger is the failure this plugin is for.
 *
 * Output: stdout text is injected as context; empty output = nothing.
 * Fails silent: a hook error must never block a prompt.
 */
'use strict';
// PROGRESSMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, notices } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const ledger = require('../lib/ledger.js');
const claims = require('../lib/claims.js');
const commitments = require('../lib/commitments.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, notification } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  // A background task's completion is not a turn (lib/host.js notification).
  if (notification(data.prompt)) return;
  const cwd = cwdOf(data);

  let turns = 0;
  let reload = false;
  let pending = null;
  let flagged = null; // the ledger's mtime when the last Stop parked its finding (prog-stop.js)
  let announced = null;
  let sweep = [];
  let parked = null; // the ledger line SessionStart could not show (prog-session-start.js)
  let held = false;
  state.update(HOST, sid, (st) => {
    held = !!(st.claim && st.claim.held);
    parked = st.notice || null;
    st.notice = null;
    st.turns = (st.turns || 0) + 1;
    reload = !!st.reload; // a resumed or compacted session (prog-session-start.js)
    st.reload = false;
    st.turn = signals.freshTurn();
    st.turnStart = Date.now();
    turns = st.turns;
    pending = st.pending || null;
    flagged = typeof st.flagged === 'number' ? st.flagged : null;
    announced = st.announced === undefined ? null : st.announced;
    st.pending = null;
    // the sweep: commitments old enough to be handed back, once each
    const d = commitments.due(st.commitments, st.turns);
    sweep = d.ask;
    st.commitments = d.keep;
  });

  const out = [];
  const notes = []; // what the user sees: the ledger status and the sweep, not the load or the reminders
  if (parked) notes.push(parked);
  const mine = claims.token(sid);
  let ins = null;
  if (turns === 1 || reload) {
    ins = ledger.inspect(cwd);
    out.push(msg.load(ins));
    if (ins.exists && announced !== ins.mtimeMs) {
      out.push(msg.status(ins, mine, Date.now()));
      const note = msg.statusNotice(ins);
      if (note) notes.push(note);
      state.update(HOST, sid, (st) => { st.announced = ins.mtimeMs; });
    }
  }
  // A claim held across the wait for this prompt: the wait is where it runs
  // out, and where another session takes the item over (lib/claims.js).
  if (mine && held) {
    if (!ins) ins = ledger.inspect(cwd);
    const f = state.update(HOST, sid, (st) => claims.watch(st, ins, Date.now(), mine, false));
    if (f) {
      out.push(msg.claimWarning(f, ins, mine));
      const n = msg.claimNotice(f, ins);
      if (n) notes.push(n);
    }
  }
  // The ledger written after the Stop that parked "untouched" - a background
  // task's continuation, the owner's own edit - answers it: said now, it is false.
  if (pending && flagged !== null) {
    if (!ins) ins = ledger.inspect(cwd);
    if (ins.mtimeMs !== flagged) pending = null;
  }
  if (pending) out.push(msg.retrospective(pending));
  const spans = signals.spansSessions(data.prompt);
  if (spans) out.push(msg.spanning());
  if (sweep.length) { out.push(msg.sweep(sweep, turns)); notes.push(msg.sweepNotice(sweep)); }

  logEvent(cwd, { event: 'prompt', session: sid, turn: turns, open: ins ? ins.open : undefined, retrospective: !!pending, spans, swept: sweep.length });
  const note = notices() ? notes.join('\n') : '';
  if (out.length || note) process.stdout.write(context('UserPromptSubmit', out.join('\n'), note));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
