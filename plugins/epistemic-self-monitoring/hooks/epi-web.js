#!/usr/bin/env node
/*
 * Epistemic self-monitoring - PostToolUse hook for a web search (matcher:
 * WebSearch; Grok Build's web_search arrives under the same name).
 *
 * A search answers with titles and snippets: what someone wrote about a page,
 * not the page. A claim about what a source says, or that it supports
 * something, read off a snippet is a summary taken for the thing. On the
 * first search result of a turn the agent gets one line saying what it is
 * holding; later searches in the same turn draw nothing. Each actor has its
 * own: a subagent's search speaks to that subagent.
 *
 * Output: JSON with hookSpecificOutput.additionalContext (non-blocking).
 * Fails silent: never blocks or alters the tool result.
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const { logEvent } = require('../lib/log.js');
const state = require('../lib/state.js');
const msg = require('../lib/messages.js');
const { cwdOf, context, actorOf } = require('../lib/host.js');

const HOST = 'claude';
const SEARCH_TOOLS = /^(?:WebSearch|web_search)$/;

function main(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return; }
  data = require('../lib/host.js').normalize(data); if (!data) return;
  if (data.hook_event_name && data.hook_event_name !== 'PostToolUse') return;
  if (!SEARCH_TOOLS.test(String(data.tool_name || ''))) return;
  const sid = data.session_id || 'nosession';
  const actor = actorOf(data);
  // The main agent's turn is counted on its prompts; a subagent's searches share it.
  const turn = state.load(HOST, sid).turns || 0;
  const fire = state.update(HOST, sid, (st) => {
    if (st.searchTurn === turn) return false;
    st.searchTurn = turn;
    return true;
  }, actor);
  logEvent(cwdOf(data), { event: 'search', session: sid, actor, emitted: !!fire });
  if (fire) process.stdout.write(context('PostToolUse', msg.SEARCH));
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
require('../lib/host.js').readLimit(() => main(buf));
