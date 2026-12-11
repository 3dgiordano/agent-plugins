#!/usr/bin/env node
/*
 * Epistemic self-monitoring - Cursor sessionStart hook.
 *
 * Injects the discipline once per session via `additional_context`: the load
 * message and the skill's text (the Claude Code adapter's hooks/epi-inject.js).
 *
 * Emits synchronously (no stdin wait) so it can never hang session start.
 * Plugin hooks run from the plugin directory, so the workspace root comes from
 * CURSOR_PROJECT_DIR (falling back to cwd for a hand-installed project hook).
 */
'use strict';
// EPIMON_OFF=1: this plugin is off (lib/off.js).
if (require('../lib/off.js').off()) return;

const path = require('path');
const { logEvent } = require('../lib/log.js');
const msg = require('../lib/messages.js');
const { cwdOf, skillText } = require('../lib/host.js');
const state = require('../lib/state.js');

const workspace = cwdOf({});

// Cursor has no session-end event, so residue is bounded by age here
// instead: drop any state file older than a week on the way past.
try { state.sweep(); } catch (_) {}

try { logEvent(workspace, { event: 'session_start', host: 'cursor' }); } catch (_) {}
// A session start begins a turn for the failure count (lib/cadence.js cursorTurn),
// for its workspace (cursorStartKey): this hook reads no input, so the key is
// the workspace the host names, not the conversation.
try { state.save('cursor', require('../lib/cadence.js').cursorStartKey(workspace), { at: Date.now() }); } catch (_) {}
// The skill's text rides with it (lib/host.js skillText): Cursor's subagentStart
// takes no context, so this is where it reaches the agent.
try { process.stdout.write(JSON.stringify({ additional_context: [msg.LOAD, skillText(path.join(__dirname, '..'), 'epistemic')].filter(Boolean).join('\n\n') })); } catch (_) {}
