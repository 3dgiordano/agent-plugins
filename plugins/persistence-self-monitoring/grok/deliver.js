#!/usr/bin/env node
/*
 * persistence-self-monitoring - Grok Build PostToolUse and PostToolUseFailure hook.
 *
 * Grok Build gives the model a hook's text only on a tool event. What this
 * plugin says when a session or a subagent starts, at a prompt, after a
 * compaction or at a close waits for the session it is for (lib/host.js,
 * grokQueue) and goes out here, with the result of that session's next tool
 * call. After the call, not before: a call another hook denies would drop a
 * PreToolUse hook's text, and fires neither of these events.
 *
 * Output: the queued text as additionalContext of the event that fired, or
 * nothing. Never changes the call's result, fails silent.
 */
'use strict';
// PERSISTMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) { process.stdin.on('error', () => {}).resume(); require('../lib/host.js').readLimit(() => {}); return; }

const host = require('../lib/host.js');

let done = false;
function main(raw) {
  if (done) return;
  done = true;
  const out = host.grokDeliver(raw);
  if (out) process.stdout.write(out);
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { buf += c; });
process.stdin.on('end', () => { try { main(buf); } catch (_) {} });
process.stdin.on('error', () => {});
host.readLimit(() => main(buf));
