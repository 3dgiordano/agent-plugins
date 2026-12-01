#!/usr/bin/env node
/*
 * aspiration self-monitoring - Claude Code (and Codex) SessionStart / SubagentStart
 * hook: puts the aspiration-self-monitoring skill's text in context where a
 * conversation begins, so the agent has the rules without having to load them.
 *
 * SessionStart: a new session, a /clear, and after a compaction, which
 * summarised the text away. A resume brings the conversation back with the
 * text already in it, so it sends the text only to a session that never had
 * it. SubagentStart: every subagent, whose context starts empty.
 *
 * Emits the text or nothing, never blocks, fails silent.
 */
'use strict';
// ASPMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const fs = require('fs');
const os = require('os');
const path = require('path');
const statedir = require('../lib/statedir.js');
const { context, skillText } = require('../lib/host.js');

const PLUGIN = 'aspiration';
const HOST = 'claude';

// Whether this session was given the text: a marker file beside the session's
// state (lib/state.js), swept with it, with no state of its own.
function marker(sid) {
  if (!statedir.ready()) return null;
  const dir = statedir.DIR;
  return path.join(dir, `aspmon_${HOST}_${String(sid).replace(/[^0-9A-Za-z_-]/g, '_')}.injected`);
}

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const subagent = data.hook_event_name === 'SubagentStart';
  const sid = data.session_id || 'nosession';
  if (!subagent && data.source === 'resume' && fs.existsSync(marker(sid))) return;
  const text = skillText(path.join(__dirname, '..'), PLUGIN);
  if (!text) return;
  if (!subagent) { try { fs.writeFileSync(marker(sid), '1'); } catch (_) {} }
  process.stdout.write(context(subagent ? 'SubagentStart' : 'SessionStart', text));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
