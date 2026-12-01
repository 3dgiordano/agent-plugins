'use strict';
/*
 * A subagent's report reaching the agent that started it.
 *
 * What a report says is the subagent's reading of the sources it names. To
 * the agent that receives it, that is not something it observed: a claim it
 * relays as fact, or builds its next step on, is a conjecture until it opens
 * what the claim cites. The moment to say so is the report's arrival - it is
 * when the reading is taken over, and what happens after it decides whether
 * it is checked.
 *
 * The report arrives two ways in Claude Code:
 * - a foreground subagent's result is the Agent tool's result
 *   (PostToolUse, matcher Agent|Task; hooks/epi-handback.js);
 * - a background subagent's report is a prompt nobody typed
 *   (UserPromptSubmit; hooks/epi-prompt.js): another agent's message marked
 *   as a hand-back, or a task notification that an agent finished. A
 *   notification that an agent is waiting on background work of its own is
 *   not its report - the same task notifies again when it ends - and a
 *   background shell command's notification is no subagent's.
 * A report queued into a turn that is still running reaches no hook.
 *
 * What the turn did after the report - whether it opened or ran anything
 * before the close - is counted from the transcript for the opt-in log only
 * (`after`): how often a report is taken over unopened is measured before
 * anyone decides it is worth more than one line.
 *
 * Nothing of the report is read beyond these markers, kept or said back.
 *
 * (Deliberately a per-plugin copy: each plugin installs on its own.)
 */
const fs = require('fs');

const AGENT_MESSAGE_RE = /^\s*(?:Another Claude session sent a message:\s*)?<agent-message\b/;
const HANDBACK_RE = /\[Subagent hand-back\]/;
const NOTE_RE = /<task-notification>[\s\S]*?<\/task-notification>/g;

// Whether a prompt is a background subagent's final report.
function backgroundReport(prompt) {
  if (typeof prompt !== 'string') return false;
  if (AGENT_MESSAGE_RE.test(prompt)) return HANDBACK_RE.test(prompt.slice(0, 2000));
  const notes = prompt.match(NOTE_RE);
  if (!notes || prompt.replace(NOTE_RE, '').trim() !== '') return false;
  return notes.some((n) => {
    const summary = (n.match(/<summary>([\s\S]*?)<\/summary>/) || [])[1] || '';
    const status = (n.match(/<status>\s*(\w+)/) || [])[1] || '';
    return /^\s*Agent\s+"/.test(summary) && !/is waiting on/i.test(summary) && (!status || status === 'completed');
  });
}

// A foreground result: the Agent tool returned the report itself. A launch in
// the background returns only an acknowledgement; its report comes later as a
// prompt. Qwen Code names the tool `agent`: its hook matcher takes `Agent`
// and `Task` as aliases, but the payload carries the tool's own id.
const AGENT_TOOL_RE = /^(?:Agent|Task|agent)$/;
function foregroundReport(data) {
  if (!data || !AGENT_TOOL_RE.test(String(data.tool_name || ''))) return false;
  const input = data.tool_input && typeof data.tool_input === 'object' ? data.tool_input : {};
  if (input.run_in_background) return false;
  // A host that runs every subagent in the background answers the call with a
  // launch acknowledgement, whatever the input said: read it off the result.
  return !launched(data.tool_response);
}

function launched(res) {
  if (!res) return false;
  if (typeof res === 'string') return /^\s*Async agent launched/i.test(res);
  if (Array.isArray(res)) return res.some((x) => launched(x && typeof x === 'object' && 'text' in x ? x.text : x));
  if (typeof res === 'object') return res.isAsync === true || res.status === 'async_launched' || (Array.isArray(res.content) && launched(res.content));
  return false;
}

const TAIL_BYTES = 2 * 1024 * 1024;
const LOOK_RE = /^(?:Read|Grep|Glob|Bash|PowerShell|WebFetch|WebSearch|Execute)$/;
const EDIT_RE = /^(?:Edit|Write|NotebookEdit|MultiEdit)$/;

function tail(file) {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, TAIL_BYTES);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      const raw = buf.toString('utf8');
      return len < size ? raw.slice(raw.indexOf('\n') + 1) : raw;
    } finally { fs.closeSync(fd); }
  } catch (_) { return ''; }
}

// The tool calls the transcript records after `since` (an ISO time): how many
// read or ran something, edited, or started another agent. Counts only.
function after(file, since) {
  const out = { looks: 0, edits: 0, agents: 0 };
  if (!file || !since) return out;
  for (const line of tail(file).split('\n')) {
    if (!line || line.indexOf('tool_use') < 0) continue;
    let o; try { o = JSON.parse(line); } catch (_) { continue; }
    if (!o || o.type !== 'assistant' || o.isSidechain || !(o.timestamp > since)) continue;
    const c = o.message && o.message.content;
    if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (!b || b.type !== 'tool_use') continue;
      const n = String(b.name || '');
      if (LOOK_RE.test(n)) out.looks++;
      else if (EDIT_RE.test(n)) out.edits++;
      else if (AGENT_TOOL_RE.test(n)) out.agents++;
    }
  }
  return out;
}

module.exports = { backgroundReport, foregroundReport, after };
