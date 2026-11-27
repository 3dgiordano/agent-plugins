#!/usr/bin/env node
/*
 * Persistence self-monitoring - Cursor postToolUse and postToolUseFailure
 * hook (all tools).
 *
 * Same job as the Claude Code PostToolUse adapter: record the call into the
 * turn's counters and, only when a threshold is crossed, inject a nudge with
 * the actual count via `additional_context`. Cursor's tool names differ from
 * Claude Code's, so lib/signals.js matches them by pattern (edit_file,
 * run_terminal_cmd, ...) rather than by exact name.
 *
 * Fails silent; emits nothing unless a signal fired.
 */
'use strict';
// PERSISTMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const msg = require('../lib/messages.js');
const { cwdOf } = require('../lib/host.js');

const HOST = 'cursor';

// Cursor's word that the call failed: an error, not the user interrupting it.
function hostFailure(data) {
  return data.hook_event_name === 'postToolUseFailure' && !data.is_interrupt && (!data.failure_type || data.failure_type === 'error');
}

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  const cid = data.conversation_id || 'noconversation';

  // A failed call comes as postToolUseFailure, with error_message and no
  // tool_output (postToolUse fires only for a call that succeeded).
  const failed = hostFailure(data);
  let st;
  const fired = state.update(HOST, cid, (s) => {
    st = s;
    if (!st.turn) st.turn = signals.freshTurn();
    return signals.observe(st.turn, data.tool_name, data.tool_input, failed ? { stderr: String(data.error_message || '') } : data.tool_output, failed);
  });

  if (!fired.length) return;
  logEvent(cwdOf(data), { event: 'signal', host: 'cursor', conversation: cid, tools: st.turn.tools, signals: fired });
  process.stdout.write(JSON.stringify({ additional_context: msg.nudge(fired) }));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
