'use strict';
/*
 * When a failure draws the observation nudge: on the second failed command of
 * a turn, once.
 *
 * One failure is an observation the agent is already acting on. A second
 * failure in the same turn is where a first explanation has had its chance:
 * a fix tried between the two, or the same error back.
 * That is the moment the question - did it match what you expected, and what
 * is the strongest rival - has something to work on. A third and later
 * failure in the turn are persistence's (the same command or error again).
 *
 * `turn` keys the turn: the main agent's prompt count on Claude Code. A
 * subagent has no prompt of its own, so its whole run is one turn. On Cursor
 * three things together (cursorTurn): the generation id, which the interactive
 * agent changes with every user message; a count of responses, for an event
 * without the id; and the time of the last session start. Headless Cursor sends
 * a generation id equal to the conversation id on every event, and no response
 * event, but each invocation - a resumed conversation's next prompt too -
 * starts a session. Changes the record in place.
 */
const NTH = 2;
/*
 * The record the Cursor session start writes its time to
 * (cursor/epi-session-start.js), one per workspace: that hook reads no input,
 * so it is keyed by the workspace the host names in its environment, which the
 * failure hook finds in workspace_roots. A start in another workspace leaves
 * this one's count alone; one in the same workspace, from another
 * conversation, still restarts it - a second failure that comes after it is
 * then counted as a first.
 */
function cursorStartKey(workspace) {
  const w = workspace ? require('path').resolve(String(workspace)) : '';
  const norm = process.platform === 'win32' ? w.toLowerCase() : w;
  // FNV-1a, 32 bits: a short, stable file-name-safe key (plugin code uses fs, os and path only).
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) { h ^= norm.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return '_session_start_' + h.toString(16).padStart(8, '0');
}

function cursorTurn(data, st, started) {
  return [data && data.generation_id || '', st.responses || 0, started || 0].join(':');
}

function failureDue(st, turn, failed) {
  const key = turn === undefined || turn === null ? '' : String(turn);
  if (st.failTurn !== key) { st.failTurn = key; st.turnFails = 0; }
  if (!failed) return false;
  st.turnFails = (st.turnFails || 0) + 1;
  return st.turnFails === NTH;
}

module.exports = { failureDue, cursorTurn, cursorStartKey, NTH };
