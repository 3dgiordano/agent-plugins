#!/usr/bin/env node
/*
 * Executive self-monitoring - Claude Code PostToolUse hook
 * (matcher: Read|Write|Edit|MultiEdit|NotebookEdit|Bash|PowerShell, and
 * Droid's Create|ApplyPatch|Execute). Qwen Code takes these names as aliases
 * of its own tools and sends its own ids: run_shell_command, read_file,
 * write_file, edit.
 *
 * Records which documents the agent read, and their mtime, so the next
 * prompt can say that one changed on disk since the agent's last Read, Write
 * or Edit of it (lib/reads.js). A shell command that names one of them is
 * the agent's own change. Emits nothing; the prompt hook speaks.
 *
 * Each actor keeps its own reads: a subagent's read of the plan is not the
 * main agent's, and its edit of a document the main agent read is a change
 * the main agent is told about at its next prompt.
 *
 * Fails silent: never blocks or alters the tool result.
 */
'use strict';
// EXECMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const reads = require('../lib/reads.js');
const { cwdOf, actorOf } = require('../lib/host.js');

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  const sid = data.session_id || 'nosession';
  if (/^(?:Bash|PowerShell|Execute|run_shell_command)$/.test(String(data.tool_name || ''))) {
    reads.shellRan('claude', sid, data.tool_input && data.tool_input.command, actorOf(data));
    return;
  }
  reads.observe('claude', sid, data.tool_name, data.tool_input, cwdOf(data), actorOf(data));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
