#!/usr/bin/env node
/*
 * persistence-self-monitoring - Claude Code (and Codex) SubagentStart hook.
 *
 * A subagent starts with an empty context and never gets a user prompt, so
 * the load the main agent gets on its first prompt (hooks/persist-prompt.js)
 * would never reach it. This gives it the same words at its start. Its tool
 * calls are counted in its own turn (hooks/persist-observe.js), and its nudges
 * go to it.
 *
 * Emits the load or nothing, never blocks, fails silent.
 */
'use strict';
// PERSISTMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const msg = require('../lib/messages.js');
const { context } = require('../lib/host.js');

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  if (data.hook_event_name !== 'SubagentStart') return;
  process.stdout.write(context('SubagentStart', msg.LOAD));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
