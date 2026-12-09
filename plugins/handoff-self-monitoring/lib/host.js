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
//
// Grok Build gives the model a hook's text only on a tool event (PreToolUse,
// PostToolUse, PostToolUseFailure); anything said on SessionStart,
// UserPromptSubmit, SubagentStart, a compaction or Stop goes to grokQueue()
// and reaches the model with the next tool call (grokDeliver()). On Stop a
// reply Grok can read also decides the stop, so nothing is written there:
// only hold() holds a close. With nothing to say under Grok the answer is
// empty, never `{}`.
function context(event, text, note) {
  const out = {};
  if (text && copilot()) out.additionalContext = text;
  else if (text && grok()) {
    const live = GROK_LIVE[process.env.GROK_HOOK_EVENT];
    if (live) out.hookSpecificOutput = { hookEventName: live, additionalContext: text };
    else grokQueue(text);
  } else if (text) out.hookSpecificOutput = { hookEventName: event, additionalContext: text };
  if (note) out.systemMessage = note;
  if (grok() && !Object.keys(out).length) return '';
  return JSON.stringify(out);
}

/*
 * Grok Build (a separate product that grew out of Cursor) reads a plugin's
 * .grok-plugin/plugin.json before .claude-plugin/, so it runs these hooks from
 * grok/hooks.json, and it exports GROK_HOOK_EVENT (`session_start`,
 * `pre_tool_use`, ...) to every hook. It sends Claude Code's event names and
 * the snake_case fields these scripts read, and differs from Claude Code in
 * what follows, all recorded on Grok Build 2.0.6 (Windows):
 * - only a tool event's `additionalContext` reaches the model: SessionStart
 *   and UserPromptSubmit output is dropped (see context());
 * - tool names are Grok's (run_terminal_command, read_file, search_replace,
 *   write, grep, list_dir, glob, spawn_subagent) and so are the outputs: a shell
 *   command's text is in `output_for_prompt`, its exit code in `exit_code`,
 *   and a failed command fires PostToolUse;
 * - a new session's `source` is `new`, a resumed one's `load`; a compaction
 *   fires PostCompact, never SessionStart;
 * - Stop fires again at shutdown (`reason: "shutdown"`);
 * - a subagent runs in its own session: its events carry its own session id
 *   and `subagentType`, the parent's id only inside `transcript_path`
 *   (.../agent-transcripts/<parent>/subagents/<child>/...), its task prompt
 *   fires UserPromptSubmit and its end SessionEnd; SubagentStart fires in the
 *   parent with `subagentId`.
 * normalize() turns such a payload into the one Claude Code sends, or into
 * null for an event Claude Code would not have sent.
 */
function grok() { return Boolean(process.env.GROK_HOOK_EVENT) && !copilot(); }

const GROK_LIVE = { pre_tool_use: 'PreToolUse', post_tool_use: 'PostToolUse', post_tool_use_failure: 'PostToolUseFailure' };
const GROK_TOOLS = {
  run_terminal_command: 'Bash', read_file: 'Read', hashline_read: 'Read', search_replace: 'Edit', hashline_edit: 'Edit', write: 'Write',
  grep: 'Grep', list_dir: 'Glob', glob: 'Glob', spawn_subagent: 'Agent', web_search: 'WebSearch', web_fetch: 'WebFetch', todo_write: 'TodoWrite',
};
const SUBAGENT_PATH_RE = /agent-transcripts[\\/]([^\\/]+)[\\/]subagents[\\/]([^\\/]+)/;
const ANSI_RE = /\u001b\[[0-9;?]*[A-Za-z]/g;

// The event being answered: its Grok name, the session whose next tool call
// takes what is queued, and the prompt it belongs to.
let grokEvent = null;

function grokNormalize(data) {
  const ev = data.hook_event_name;
  const own = typeof data.session_id === 'string' && data.session_id ? data.session_id : (typeof data.sessionId === 'string' ? data.sessionId : '');
  grokEvent = { event: String(process.env.GROK_HOOK_EVENT || ''), key: own, prompt: typeof data.promptId === 'string' ? data.promptId : null };
  if (ev === 'Stop' && data.reason !== undefined && data.reason !== 'end_turn') return null;
  if (ev === 'PostCompact') { data.hook_event_name = 'SessionStart'; data.source = 'compact'; }
  if (data.source === 'new') data.source = 'startup';
  else if (data.source === 'load') data.source = 'resume';
  if (ev === 'SubagentStart') {
    // Said here, it is for the subagent: its first tool call takes it.
    if (typeof data.subagentId === 'string' && data.subagentId) { data.agent_id = data.subagentId; grokEvent.key = data.subagentId; }
    if (data.subagentType && !data.agent_type) data.agent_type = data.subagentType;
  } else if (data.subagentType) {
    // `ev` is the name Grok sent: a compaction inside a subagent (PostCompact,
    // read as SessionStart above) is the subagent's, not a new start of the parent.
    if (ev === 'UserPromptSubmit' || ev === 'SessionEnd' || ev === 'SessionStart' || ev === 'Stop' || ev === 'PostCompact') return null;
    const tp = String(data.transcript_path || data.transcriptPath || '');
    const m = SUBAGENT_PATH_RE.exec(tp);
    data.agent_id = own;
    if (!data.agent_type) data.agent_type = data.subagentType;
    if (m) {
      // The subagent's own transcript, as Claude Code names it; the parent's
      // is <...>/agent-transcripts/<parent>/<parent>.jsonl.
      const sep = tp[m.index + 'agent-transcripts'.length];
      data.session_id = m[1];
      data.agent_transcript_path = tp;
      data.transcript_path = `${tp.slice(0, m.index)}agent-transcripts${sep}${m[1]}${sep}${m[1]}.jsonl`;
    }
  }
  // Every prompt leaves its id, with or without a reminder: the next tool call
  // gives only the newest prompt's (grokDeliver), even when that one said nothing.
  if (ev === 'UserPromptSubmit') grokQueue('');
  if (ev === 'PostToolUseFailure' && data.error === undefined) {
    const e = data.error_details !== undefined ? data.error_details : data.errorDetails;
    if (e !== undefined) data.error = typeof e === 'string' ? e : JSON.stringify(e);
  }
  const grokName = data.tool_name;
  if (typeof grokName !== 'string' || !GROK_TOOLS[grokName]) return data;
  data.tool_name = GROK_TOOLS[grokName];
  const input = data.tool_input && typeof data.tool_input === 'object' ? data.tool_input : {};
  if (typeof input.target_file === 'string' && input.file_path === undefined) input.file_path = input.target_file;
  if (typeof input.target_directory === 'string' && input.path === undefined) input.path = input.target_directory;
  if (input.background === true && input.run_in_background === undefined) input.run_in_background = true;
  if (data.tool_response !== undefined) grokResponse(data, grokName, input);
  return data;
}

// A Grok tool's output, in the shape Claude Code's tool of the same job sends.
function grokResponse(data, grokName, input) {
  const r = data.tool_response;
  if (!r || typeof r !== 'object') return;
  if (grokName === 'run_terminal_command') {
    let text = '';
    try { const o = JSON.parse(r.output_for_prompt); if (o && typeof o.output === 'string') text = o.output; } catch (_) {}
    if (!text && Array.isArray(r.output)) { try { text = Buffer.from(r.output).toString('utf8'); } catch (_) {} }
    text = text.replace(ANSI_RE, '');
    const code = Number(r.exit_code);
    if (Number.isFinite(code) && code !== 0 && data.hook_event_name === 'PostToolUse') {
      // Claude Code reports a command that exited non-zero as a failure.
      data.hook_event_name = 'PostToolUseFailure';
      data.error = `Exit code ${code}\n${text}`;
      data.tool_response = data.error;
    } else {
      data.tool_response = { stdout: text, stderr: '', interrupted: Boolean(r.timed_out) };
    }
  } else if (grokName === 'read_file' && r.FileContent) {
    const f = r.FileContent;
    const content = typeof f.raw_output === 'string' ? f.raw_output : String(f.content || '');
    data.tool_response = { type: 'text', file: { filePath: f.absolute_path || input.file_path, content, numLines: content ? content.split('\n').length : 0, startLine: f.offset || 1, totalLines: f.total_lines } };
  } else if ((grokName === 'search_replace' || grokName === 'hashline_edit') && r.EditsApplied) {
    const e = r.EditsApplied;
    data.tool_response = { filePath: e.absolute_path || input.file_path, oldString: e.old_string, newString: e.new_string };
  } else if (grokName === 'write' && r.EditsApplied) {
    const e = r.EditsApplied;
    data.tool_response = { type: /\bcreated\b/.test(String(e.tool_output_for_prompt || '')) ? 'create' : 'update', filePath: e.absolute_path || input.file_path, content: typeof input.content === 'string' ? input.content : '' };
  } else if (grokName === 'grep' && r.success) {
    const files = [];
    const lines = [];
    const roots = r.success.workspaceResults && typeof r.success.workspaceResults === 'object' ? Object.values(r.success.workspaceResults) : [];
    for (const root of roots) {
      const groups = root && root.content && Array.isArray(root.content.matches) ? root.content.matches : [];
      for (const g of groups) {
        if (g && typeof g.file === 'string') files.push(g.file);
        for (const m of (g && Array.isArray(g.matches) ? g.matches : [])) lines.push(`${g.file}:${m.lineNumber}:${m.content}`);
      }
      if (root && Array.isArray(root.files)) for (const f of root.files) if (typeof f === 'string') files.push(f);
    }
    data.tool_response = { mode: r.success.outputMode, filenames: files, numFiles: files.length, content: lines.join('\n'), numLines: lines.length };
  } else if ((grokName === 'list_dir' || grokName === 'glob') && r.success) {
    const files = Array.isArray(r.success.files) ? r.success.files : [];
    data.tool_response = { filenames: files, numFiles: typeof r.success.totalFiles === 'number' ? r.success.totalFiles : files.length };
  } else if ((grokName === 'list_dir' || grokName === 'glob') && r.Content && typeof r.Content.content === 'string') {
    // A glob's listing, as Grok's stream shows it: one path per line.
    const files = r.Content.content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    data.tool_response = { filenames: files, numFiles: files.length };
  } else if (grokName === 'spawn_subagent' && r.success) {
    const steps = Array.isArray(r.success.conversationSteps) ? r.success.conversationSteps : [];
    let text = '';
    for (const s of steps) if (s && s.assistantMessage && typeof s.assistantMessage.text === 'string') text = s.assistantMessage.text;
    // A background subagent comes back launched, not done.
    data.tool_response = !steps.length && input.run_in_background
      ? { status: 'async_launched', isAsync: true, agentId: r.success.agentId }
      : { status: 'completed', agentId: r.success.agentId, content: [{ type: 'text', text }] };
  }
}

/*
 * What a hook says where Grok gives the model nothing waits in a queue for
 * the session it is for, one file per plugin and session in the state
 * directory, and goes out with the result of that session's next tool call.
 * A prompt's reminders are for that prompt: when the next tool call comes
 * after a newer prompt, only the newest prompt's are given, and none when that
 * prompt said nothing. Files older than a week go when a session starts and
 * whenever a queue is handed over.
 */
const GROK_QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function pluginId() {
  try {
    const dir = require('path').join(__dirname, '..', 'skills');
    const name = require('fs').readdirSync(dir).find((n) => /-self-monitoring$/.test(n));
    if (name) return name.replace(/-self-monitoring$/, '');
  } catch (_) {}
  return 'plugin';
}

function grokQueueFile(key) {
  const { DIR } = require('./statedir.js');
  return require('path').join(DIR, `grokq-${pluginId()}-${String(key).replace(/[^\w.-]/g, '_')}.jsonl`);
}

function grokQueue(text) {
  try {
    const fs = require('fs');
    const sd = require('./statedir.js');
    if (!sd.ready()) return;
    const ev = grokEvent || { event: String(process.env.GROK_HOOK_EVENT || ''), key: process.env.GROK_SESSION_ID || '', prompt: null };
    const key = ev.key || process.env.GROK_SESSION_ID || '';
    if (!key) return;
    if (ev.event === 'session_start') grokSweep();
    // `at` orders the queue: what goes back to it after a hand-over keeps its place.
    fs.appendFileSync(grokQueueFile(key), JSON.stringify({ event: ev.event, prompt: ev.prompt, text, at: Date.now() }) + '\n', { mode: 0o600 });
  } catch (_) {}
}

/*
 * Grok clips a hook's additionalContext at 10,000 characters (its hooks
 * guide, PostToolUse output, Caps), and a skill's text alone is up to
 * INJECT_MAX. So a hand-over takes what waits, oldest first, up to
 * GROK_CONTEXT_MAX, and puts the rest back for the next tool call. One item
 * longer than that still goes alone, whole: Grok clips it, nothing is dropped
 * here.
 */
const GROK_CONTEXT_MAX = 9900;

function grokSweep() {
  try {
    const fs = require('fs');
    const path = require('path');
    const { DIR } = require('./statedir.js');
    const head = `grokq-${pluginId()}-`;
    const cutoff = Date.now() - GROK_QUEUE_MAX_AGE_MS;
    for (const n of fs.readdirSync(DIR)) {
      if (n.indexOf(head) !== 0) continue;
      const p = path.join(DIR, n);
      try { if (fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p); } catch (_) {}
    }
  } catch (_) {}
}

// The tool event's answer that hands over what waits for this session, or ''.
// It runs after the call (PostToolUse, PostToolUseFailure): a call a hook
// denies drops a PreToolUse hook's context, and fires neither of these, so
// what waits stays for the next call that runs.
function grokDeliver(raw) {
  let data = {};
  try { data = JSON.parse(raw) || {}; } catch (_) { return ''; }
  const key = (typeof data.session_id === 'string' && data.session_id) || (typeof data.sessionId === 'string' && data.sessionId) || process.env.GROK_SESSION_ID || '';
  if (!key) return '';
  const fs = require('fs');
  if (!require('./statedir.js').ready()) return '';
  const file = grokQueueFile(key);
  const taken = `${file}.${process.pid}`;
  try { fs.renameSync(file, taken); } catch (_) { return ''; }
  let items = [];
  try {
    items = fs.readFileSync(taken, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter((x) => x && typeof x.text === 'string');
  } catch (_) {}
  try { fs.unlinkSync(taken); } catch (_) {}
  grokSweep();
  // Oldest first; the sort is stable, so items of one moment keep the order they were written in.
  items.sort((a, b) => (Number(a.at) || 0) - (Number(b.at) || 0));
  const prompts = items.filter((x) => x.event === 'user_prompt_submit');
  const last = prompts.length ? prompts[prompts.length - 1].prompt : null;
  const keep = items.filter((x) => x.text && (x.event !== 'user_prompt_submit' || x.prompt === last));
  const batch = [];
  let size = 0;
  let i = 0;
  for (; i < keep.length; i++) {
    const add = (batch.length ? 2 : 0) + keep[i].text.length;
    if (batch.length && size + add > GROK_CONTEXT_MAX) break;
    batch.push(keep[i].text);
    size += add;
  }
  if (i < keep.length) {
    // The rest waits for the next call, with the newest prompt's marker so the filter still holds.
    const marker = prompts.length ? [Object.assign({}, prompts[prompts.length - 1], { text: '' })] : [];
    try { fs.appendFileSync(file, marker.concat(keep.slice(i)).map((x) => JSON.stringify(x)).join('\n') + '\n', { mode: 0o600 }); } catch (_) {}
  }
  const text = batch.join('\n\n');
  return text ? JSON.stringify({ hookSpecificOutput: { hookEventName: GROK_LIVE[process.env.GROK_HOOK_EVENT] || 'PostToolUse', additionalContext: text } }) : '';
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
  if (data && typeof data === 'object' && grok()) return grokNormalize(data);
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

module.exports = { cwdOf, actorOf, MAIN_ACTOR, context, normalize, copilot, grok, grokDeliver, GROK_TOOLS, hold, notice, finding, userText, notification, skillText, INJECT_MAX, READ_LIMIT_MS, readLimit };
