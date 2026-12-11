#!/usr/bin/env node
/*
 * epistemic self-monitoring - Claude Code (and Codex) SessionStart / SubagentStart
 * hook: puts the epistemic-self-monitoring skill's text in context where a
 * conversation begins. Its moments come mid-session - a diagnosis, a closure,
 * a fact stated from memory - and a message pointing at the skill is rarely
 * followed by a load, so the text has to be there before the moment comes.
 *
 * SessionStart: a new session, a /clear, and after a compaction, which
 * summarised the text away. A resume brings the conversation back with the
 * text already in it, so it sends the text only to a session that never had
 * it. SubagentStart: every subagent, whose context starts empty and which
 * never gets a prompt of its own; if the text cannot be sent, the load
 * message the main agent gets on its prompts goes instead.
 *
 * Emits the text or nothing, never blocks, fails silent.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const fs = require('fs');
const path = require('path');
const statedir = require('../lib/statedir.js');
const msg = require('../lib/messages.js');
const { context, skillText } = require('../lib/host.js');

const PLUGIN = 'epistemic';
const HOST = 'claude';

// Whether this session was given the text: a marker file beside the session's
// state (lib/state.js), swept with it by age, with no state of its own.
function marker(sid) {
  if (!statedir.ready()) return null;
  return path.join(statedir.DIR, `epimon_${HOST}_${String(sid).replace(/[^0-9A-Za-z_-]/g, '_')}.injected`);
}

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const subagent = data.hook_event_name === 'SubagentStart';
  const sid = data.session_id || 'nosession';
  const mark = marker(sid);
  if (!subagent && data.source === 'resume' && mark && fs.existsSync(mark)) return;
  const text = skillText(path.join(__dirname, '..'), PLUGIN);
  if (subagent) { process.stdout.write(context('SubagentStart', text || msg.LOAD)); return; }
  if (!text) return;
  if (mark) { try { fs.writeFileSync(mark, '1'); } catch (_) {} }
  process.stdout.write(context('SessionStart', text));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
