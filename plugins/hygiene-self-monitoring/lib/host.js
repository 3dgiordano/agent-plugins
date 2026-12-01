'use strict';
/*
 * The host, as seen from a hook process: where the project is, and how text
 * reaches the model.
 *
 * A hook runs with the plugin's install directory as its working directory,
 * so process.cwd() is never the answer. Claude Code and Codex send `cwd` in
 * every event and Claude Code exports CLAUDE_PROJECT_DIR; Cursor sends
 * `workspace_roots` and exports CURSOR_PROJECT_DIR. When none of those is
 * present the caller gets null and must do nothing rather than guess.
 *
 * Text for the model goes out as the one envelope both hosts that run hooks/
 * accept on the events that inject context (SessionStart, UserPromptSubmit,
 * PostToolUse): `hookSpecificOutput.additionalContext`. Claude Code also adds
 * plain stdout as context; Codex reads stdout that begins with `[` as JSON,
 * fails to parse it and drops it - and every message here begins with
 * `[<plugin> self-monitoring]`. So nothing is written plain.
 *
 * (Deliberately a per-plugin copy: each plugin installs on its own.)
 */

/*
 * Who an event belongs to. Inside a subagent, Claude Code puts the subagent's
 * `agent_id` on every event - its tool calls, SubagentStart, SubagentStop -
 * while `session_id` stays the parent's; Codex names the field the same. An
 * event without one is the main agent's: 'main'. A state file is kept per
 * actor (lib/state.js), so a subagent's work has its own record and the main
 * agent's record is the one it always was.
 */
const MAIN_ACTOR = 'main';

function actorOf(data) {
  const id = data && typeof data.agent_id === 'string' ? data.agent_id.trim() : '';
  return id || MAIN_ACTOR;
}

function cwdOf(data) {
  if (data && typeof data.cwd === 'string' && data.cwd) return data.cwd;
  if (data && Array.isArray(data.workspace_roots) && typeof data.workspace_roots[0] === 'string' && data.workspace_roots[0]) return data.workspace_roots[0];
  return process.env.CLAUDE_PROJECT_DIR || process.env.CURSOR_PROJECT_DIR || null;
}
/*
 * A notice is for the person, not the model: one line the host shows in the
 * transcript and does not add to the model's context - top-level
 * `systemMessage`. Without it the hooks are invisible to the user; the only
 * trace of a finding is the block the agent writes, or does not.
 *
 * It rides beside the context, never instead of it, and only on a finding -
 * never on the load message or a cadence reminder, which carry no news.
 * Off with the plugin's *_NOTICE=0 (`notices()` in lib/log.js).
 */
const NOTICE_MAX = 280;

// The part of a finding a person reads: up to the first " - " outside double
// quotes. After it comes the instruction written for the agent.
function finding(v) {
  let q = false;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '"') q = !q;
    else if (!q && v.startsWith(' - ', i)) return v.slice(0, i);
  }
  return v;
}

function notice(label, findings, tail) {
  let s = `[${label}] ` + findings.map(finding).join('; ');
  if (s.length > NOTICE_MAX) s = s.slice(0, NOTICE_MAX - 3) + '...';
  return tail ? `${s} - ${tail}` : s;
}

// The stdout envelope for `text` on `event` (a hook event name as the host
// spells it), and for `note`, the notice. Either may be empty; callers write
// nothing when both are. GitHub Copilot CLI reads only a top-level
// `additionalContext` (recorded on 1.0.117: the nested one never reached the
// model), so under Copilot the text goes there.
function context(event, text, note) {
  const out = {};
  if (text && copilot()) out.additionalContext = text;
  else if (text) out.hookSpecificOutput = { hookEventName: event, additionalContext: text };
  if (note) out.systemMessage = note;
  return JSON.stringify(out);
}

/*
 * GitHub Copilot CLI runs these hooks from com.github.copilot/hooks/hooks.json
 * and exports COPILOT_CLI=1 to them. Configured with Claude Code's event names
 * it sends Claude Code's fields and tool names, with four differences, all
 * recorded on Copilot CLI 1.0.117:
 * - a tool's output is `tool_result.text_result_for_llm`, not `tool_response`;
 * - `Stop` names the transcript and does not send the final message;
 * - inside a subagent, `session_id` is the subagent's own id, and the
 *   subagent's task prompt and close fire `UserPromptSubmit` and `Stop` -
 *   Claude Code keeps the parent's id and fires neither (its `SubagentStop`,
 *   which Copilot also fires, carries the close);
 * - `SubagentStart` comes with camelCase fields and no event name, and a new
 *   session's `source` is `new`.
 * normalize() turns such a payload into the one Claude Code sends, or into
 * null for an event Claude Code would not have sent. Any other host's payload
 * is returned as it is.
 */
function copilot() { return Boolean(process.env.COPILOT_CLI); }

function normalize(data) {
  if (!data || typeof data !== 'object' || !copilot()) return data;
  if (!data.hook_event_name && data.agent_id && data.agentName !== undefined) {
    data.hook_event_name = 'SubagentStart';
    if (!data.session_id && data.sessionId) data.session_id = data.sessionId;
  }
  // A held close's reason comes back as a user message (hold() below).
  if (data.hook_event_name === 'UserPromptSubmit' && HOLD_RE.test(String(data.prompt || ''))) return null;
  if (data.agent_id && data.parent_agent_id && data.session_id === data.agent_id) {
    if (data.hook_event_name === 'Stop' || data.hook_event_name === 'UserPromptSubmit') return null;
    data.session_id = data.parent_agent_id;
  }
  if (data.tool_response === undefined && data.tool_result && typeof data.tool_result === 'object') {
    data.tool_response = typeof data.tool_result.text_result_for_llm === 'string' ? data.tool_result.text_result_for_llm : '';
  }
  if (data.hook_event_name === 'Stop' && typeof data.last_assistant_message !== 'string') {
    data.last_assistant_message = copilotFinalMessage(data.transcript_path);
  }
  if (data.source === 'new') data.source = 'startup';
  return data;
}

/*
 * Hold the close once, with `reason` for the agent. Claude Code, Codex and
 * Droid read exit 2 with the reason on stderr. Copilot treats exit 2 on a
 * Stop as a warning and holds only on `{decision: 'block', reason}` on
 * stdout; it then hands the reason to the agent as a user message, which
 * fires UserPromptSubmit with the reason as the prompt. There the reason
 * opens with the plugin's marker, so normalize() can tell it is no user's
 * turn.
 */
const HOLD_RE = /^\s*\[\w+ self-monitoring\] /;
function hold(label, reason) {
  if (copilot()) { process.stdout.write(JSON.stringify({ decision: 'block', reason: `[${label}] ${reason}` })); return; }
  process.stderr.write(reason);
  process.exitCode = 2;
}

// The final message of the main agent's turn, from Copilot's events.jsonl:
// the last `assistant.message` with text, after the last user message. A
// subagent's lines carry an `agentId`; the main agent's do not.
const TRANSCRIPT_TAIL = 2 * 1024 * 1024;
function copilotFinalMessage(file) {
  if (typeof file !== 'string' || !file) return '';
  let raw = '';
  try {
    const fs = require('fs');
    const fd = fs.openSync(file, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, TRANSCRIPT_TAIL);
      const buf = Buffer.alloc(len);
      fs.readSync(fd, buf, 0, len, size - len);
      raw = buf.toString('utf8');
      if (len < size) raw = raw.slice(raw.indexOf('\n') + 1);
    } finally { fs.closeSync(fd); }
  } catch (_) { return ''; }
  const lines = raw.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    let o;
    try { o = JSON.parse(lines[i]); } catch (_) { continue; }
    if (!o || o.agentId) continue;
    if (o.type === 'user.message') return '';
    const c = o.type === 'assistant.message' && o.data && o.data.content;
    if (typeof c === 'string' && c.trim()) return c;
  }
  return '';
}

/*
 * The part of a prompt the user wrote. Text pasted into the message arrives
 * wrapped in <pasted_content id="…"> … </pasted_content id="…"> (Claude Code
 * desktop): a transcript, a log, another agent's reply. Its bullets are not
 * the request's parts and its "next session" is not the user's. Measured
 * 2026-09-25: a pasted reply with a twelve-line list read as "the request
 * enumerates 12 parts" and as a request that spans sessions. An unclosed
 * block runs to the end of the prompt.
 */
// A background task's notification and another agent's message, which the
// host puts in the prompt beside what the user typed, are not theirs either:
// a notification's numbered result read as the request's parts.
function userText(prompt) {
  if (typeof prompt !== 'string') return '';
  return prompt
    .replace(/<pasted_content\b[^>]*>[\s\S]*?<\/pasted_content\b[^>]*>/gi, ' ')
    .replace(/<pasted_content\b[^>]*>[\s\S]*$/i, ' ')
    .replace(/<(task-notification|agent-message)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
}

/*
 * A prompt nobody typed. Claude Code hands a background task's completion to
 * the model as a user turn - UserPromptSubmit fires with the prompt
 * `<task-notification>...</task-notification>`. Counted as turns, those
 * prompts reset the per-turn counters mid-task, fire a once-per-turn
 * pre-close again inside the same turn, bring the load back on the cadence,
 * and spend a retrospective on a notification. A prompt that is nothing
 * but such blocks is not a turn, and the prompt hooks leave the session alone.
 *
 * The same holds for another agent's message - a subagent handing back its
 * report, a teammate writing in. Claude Code delivers it as a user turn that
 * opens `Another Claude session sent a message:` and wraps the text in
 * `<agent-message from="...">`, then appends its own paragraph about who
 * sent it, so "nothing but the blocks" cannot be the test here: the opening
 * is. Counted as a turn, a report's bullet list became the parts of the
 * user's request.
 */
const AGENT_MESSAGE_RE = /^\s*(?:Another Claude session sent a message:\s*)?<agent-message\b/;

function notification(prompt) {
  if (typeof prompt !== 'string') return false;
  if (AGENT_MESSAGE_RE.test(prompt)) return true;
  if (!/<task-notification>/.test(prompt)) return false;
  return prompt.replace(/<task-notification>[\s\S]*?<\/task-notification>/g, '').trim() === '';
}

/*
 * The skill's own text, for the hooks that put it in context when a session
 * or a subagent starts: SKILL.md without its frontmatter, under one line that
 * says it is loaded. The agent does not have to reach for a skill it may never
 * reach for, and a subagent without the Skill tool gets it too.
 *
 * INJECT_MAX is under the smallest ceiling of the hosts that take it. Claude
 * Code keeps 10,000 characters of a hook's context and moves the rest to a
 * file, leaving a preview; Codex keeps about 2,500 tokens unless the handler
 * sets additionalContextLimit, which the inject handlers in hooks/hooks.json
 * do. Over the ceiling the hook sends nothing: a preview of a skill is a
 * skill with its rules cut off.
 */
const INJECT_MAX = 9800;

function skillText(root, plugin) {
  const name = `${plugin}-self-monitoring`;
  let md;
  try { md = require('fs').readFileSync(require('path').join(root, 'skills', name, 'SKILL.md'), 'utf8'); } catch (_) { return ''; }
  const fm = md.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  const body = (fm ? md.slice(fm[0].length) : md).trim();
  if (!body) return '';
  const text = `[${plugin} self-monitoring] The ${name} skill is loaded for this session. Its text:\n\n${body}`;
  return text.length <= INJECT_MAX ? text : '';
}

// A hook reads its whole input, then answers. A host that exits before it
// closes the hook's stdin never sends the end, and the hook stays alive for
// good with nothing left to answer - a SessionEnd hook is the likely one. After
// READ_LIMIT_MS the hook runs on what it was sent and lets stdin go. The timer
// is unref'd, so a run whose input ends never waits on it.
const READ_LIMIT_MS = 30000;

function readLimit(run, ms = READ_LIMIT_MS) {
  setTimeout(() => {
    process.stdin.removeAllListeners('end');
    try { run(); } catch (_) {}
    try { process.stdin.destroy(); } catch (_) {}
  }, ms).unref();
}

module.exports = { cwdOf, actorOf, MAIN_ACTOR, context, normalize, copilot, hold, notice, finding, userText, notification, skillText, INJECT_MAX, READ_LIMIT_MS, readLimit };
