#!/usr/bin/env node
/*
 * Aspiration self-monitoring - Claude Code PostToolUse hook.
 *
 * Records the turn's edits, and which edited files were not reviewed since
 * their last change (lib/signals.js). Reads the tool's name, the path it
 * names and a command's text, never its output; none of it is emitted. The Stop hook reads the count.
 *
 * Emits nothing, never blocks, fails silent.
 */
'use strict';
// ASPMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const signals = require('../lib/signals.js');
const { observe } = signals;
const { cwdOf, actorOf } = require('../lib/host.js');

const HOST = 'claude';

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  // A subagent's tool call goes to the subagent's own record: its edits are
  // rolled up at the parent's close, its reviews never count as the parent's.
  const actor = actorOf(data);
  let kind = null;
  let unreviewed = 0;
  state.update(HOST, sid, (st) => {
    kind = observe(st, data.tool_name, data.tool_input);
    unreviewed = signals.unreviewed(st);
  }, actor);
  if (kind) logEvent(cwdOf(data), { event: 'observe', session: sid, actor, kind, unreviewed });
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
