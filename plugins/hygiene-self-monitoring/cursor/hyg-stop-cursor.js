#!/usr/bin/env node
/*
 * Hygiene self-monitoring - Cursor stop hook.
 *
 * Default: does nothing. The findings stay in the log. Cursor has no
 * non-blocking per-prompt injection point for the retrospective. One finding
 * is submitted once in this mode too: the block contradicting itself
 * (Outside named and kept, while the record shows a public function changed
 * that Request names does not name).
 *
 * Strict (HYGMON_STRICT): returns a followup_message once (loop_count === 0,
 * loop_limit 1), so the agent accounts for what its edits reached. Fails
 * silent.
 */
'use strict';
// HYGMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent, strict } = require('../lib/log.js');
const state = require('../lib/state.js');
const msg = require('../lib/messages.js');
const { cwdOf } = require('../lib/host.js');

const HOST = 'cursor';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  const cid = data.conversation_id || 'noconversation';

  let pending = [];
  let kept = false;
  state.update(HOST, cid, (st) => {
    pending = Array.isArray(st.pending) ? st.pending : [];
    kept = st.pendingBlock === true;
    st.pending = [];
    st.pendingBlock = false;
  });

  const firstStop = !data.loop_count;
  const blocking = (strict() ? pending.length > 0 : kept) && firstStop && data.status !== 'aborted';
  logEvent(cwdOf(data), { event: 'stop', host: 'cursor', conversation: cid, status: data.status, violations: pending.length, blocked: blocking });
  if (blocking) process.stdout.write(JSON.stringify({ followup_message: msg.blockReason(pending) }));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
