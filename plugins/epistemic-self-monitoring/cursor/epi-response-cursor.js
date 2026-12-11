#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Cursor afterAgentResponse hook (observe-only).
 *
 * Cursor hands the agent's final text to this event but lets it change
 * nothing, so the closure scan is split in two: this script scans the text,
 * logs the result and parks any findings in session state; the `stop` adapter
 * (epi-stop-cursor.js) then decides whether to act on them.
 *
 * Fails silent; emits nothing.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, strict } = require('../lib/log.js');
const state = require('../lib/state.js');
const { scan } = require('../lib/scan.js');
const { decisionOnFigures } = require('../lib/decision.js');
const newscript = require('../lib/newscript.js');
const { cwdOf } = require('../lib/host.js');

const HOST = 'cursor';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  const cid = data.conversation_id || 'noconversation';

  const res = scan(data.text || '');
  logEvent(cwdOf(data), {
    event: 'close', host: 'cursor', conversation: cid, blocks: res.blocks, tags: res.tags,
    violations: res.violations, strict: strict()
  });

  state.update(HOST, cid, (st) => {
    st.pending = res.violations; // replaced every response; consumed by the stop adapter
    st.carry = res.conjectures > 0; // the next shell result draws the claim nudge (lib/conjecture.js)
    st.responses = (st.responses || 0) + 1; // ends the turn for the failure count (lib/cadence.js)
    // A decision on figures with no block (lib/decision.js): the next turn's first tool result carries the line.
    if (decisionOnFigures(data.text || '')) st.decisionDue = true;
    // A figure a script written in this session printed, handed on with no block (lib/newscript.js): the same.
    if (res.blocks === 0 && newscript.handsOn(data.text || '', st.scriptFigs)) st.scriptDue = true;
    st.scriptFigs = [];
  });
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
