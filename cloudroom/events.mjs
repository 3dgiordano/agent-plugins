/*
 * Cloudroom adapter, part 1: a thread's stored events as the hook events
 * Claude Code would raise.
 *
 * Cloudroom runs another agent's CLI in a thread and keeps what it does as a
 * log of events, in one shape for every harness. createTranslator() reads that
 * log row by row and returns, for each row, the hook calls it stands for: the
 * event name, the subject its matchers are tested on, and the payload. It runs
 * nothing and says nothing; hooks.mjs runs the calls, watch.mjs reads the log.
 * server.mjs is what Cloudroom loads.
 *
 * The shapes below are the ones Cloudroom's own assembler makes of the harness
 * sessions recorded in its repository (commit 7a6fe64; tests/fixtures/cloudroom-v210):
 * - a diff comes with hunk headers (Codex), without them (Claude Code, Cursor),
 *   or not at all (Pi's edit, which names the file only);
 * - a path can be relative to the thread's folder (Pi);
 * - Codex wraps a command in the shell that runs it;
 * - a call the person refused is an item too: `approvalStatus: "denied"`, or a
 *   failed command whose whole output is Claude Code's refusal text;
 * - a subagent's items carry `parentToolCallId`, the id of its delegation, and
 *   its turn opens and completes in the same thread as the main agent's.
 *
 * What each Claude Code event comes from:
 * - SessionStart: the first request read, `startup`, or `resume` for a thread
 *   that was there before this adapter; a compaction, `compact`; a cleared
 *   context, `clear`.
 * - UserPromptSubmit: a request with text a person can see. One made only of
 *   agent-only text is this adapter's own message, one from another agent or
 *   the app is not a person's, and a retry repeats one already read. One
 *   written while a turn is open is raised when the agent takes it: some join
 *   the turn, others wait for it to end.
 * - PostToolUse, PostToolUseFailure: a completed item. A refused or interrupted
 *   call raises none, as it ran nothing that can be read.
 * - Stop: the main agent's turn completed with a final message. A turn that was
 *   interrupted, failed or said nothing raises none.
 * - SubagentStop: a delegation completed.
 * - SessionEnd: end(), when the thread is archived or deleted.
 */
import path from 'node:path';

const MAX_SNAPSHOTS = 200;
const MAX_SNAPSHOT_CHARS = 512 * 1024;

// ---------------------------------------------------------------------------
// Reading what an item carries
// ---------------------------------------------------------------------------

const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');

// A tool's result as text: a string, `{ content: "..." }`, or a list of parts.
export function resultText(result) {
  if (result === undefined || result === null) return '';
  if (typeof result === 'string') return result;
  const c = isObject(result) ? result.content : result;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((p) => (typeof p === 'string' ? p : isObject(p) ? str(p.text) : '')).filter(Boolean).join('\n');
  try { return JSON.stringify(result); } catch (_) { return ''; }
}

const POSIX_SHELL_RE = /^(?:\S*\/)?(?:ba|z|da|k)?sh\s+-l?c\s+([\s\S]+)$/;
const POWERSHELL_RE = /^(?:"[^"]*[\\/])?(?:\S*[\\/])?(?:powershell|pwsh)(?:\.exe)?"?\s+(?:-\w+\s+)*?-(?:Command|c)\s+([\s\S]+)$/i;

function unquote(s) {
  const t = s.trim();
  if (/^'[\s\S]*'$/.test(t)) return t.slice(1, -1).replace(/'(?:\\'|"'")'/g, "'");
  if (/^"[\s\S]*"$/.test(t)) return t.slice(1, -1).replace(/\\(["\\$`])/g, '$1');
  return t;
}

// The command the agent wrote, out of the shell the harness runs it in, and
// the Claude Code tool that runs that kind of command.
export function commandOf(line) {
  const text = str(line);
  const ps = text.match(POWERSHELL_RE);
  if (ps) return { tool: 'PowerShell', command: unquote(ps[1]) };
  const sh = text.match(POSIX_SHELL_RE);
  // Only a whole quoted argument is unwrapped: `sh -c 'a' && b` is the agent's own line.
  if (sh && /^(?:'(?:[^']|'\\''|'"'"')*'|"(?:[^"\\]|\\[\s\S])*"|[^\s'"]+)$/.test(sh[1].trim())) return { tool: 'Bash', command: unquote(sh[1]) };
  return { tool: 'Bash', command: text };
}

// A diff's hunks as Claude Code's `structuredPatch` has them, one line each
// with its sign. File headers count only before the first line of a hunk: a
// removed line that starts with "-- " looks like one.
export function hunksOf(diff) {
  const hunks = [];
  let cur = null;
  for (const line of str(diff).replace(/\r\n/g, '\n').split('\n')) {
    if (line.startsWith('@@')) { cur = { lines: [] }; hunks.push(cur); continue; }
    if (!cur && /^(?:---|\+\+\+|diff |index |new file|deleted file|similarity |rename )/.test(line)) continue;
    if (!/^[ +-]/.test(line)) continue;
    if (!cur) { cur = { lines: [] }; hunks.push(cur); }
    cur.lines.push(line);
  }
  return hunks.filter((h) => h.lines.length);
}

// The text a set of hunks replaced ('-') or wrote ('+'), context included.
function sideOf(hunks, sign) {
  return hunks.map((h) => h.lines.filter((l) => l[0] === ' ' || l[0] === sign).map((l) => l.slice(1)).join('\n')).join('\n');
}

// What changed between two texts, as one hunk: the lines between what they
// share at the start and at the end.
export function hunksBetween(before, after) {
  const a = str(before).replace(/\r\n/g, '\n').split('\n');
  const b = str(after).replace(/\r\n/g, '\n').split('\n');
  let s = 0;
  while (s < a.length && s < b.length && a[s] === b[s]) s++;
  let e = 0;
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const lines = [...a.slice(s, a.length - e).map((l) => `-${l}`), ...b.slice(s, b.length - e).map((l) => `+${l}`)];
  return lines.length ? [{ lines }] : [];
}

// Harness tool name -> the Claude Code name the hooks match on, for the tools
// Cloudroom leaves as a plain tool call.
const TOOL_NAMES = new Map(Object.entries({
  read: 'Read', read_file: 'Read', view: 'Read',
  grep: 'Grep', rg: 'Grep', find: 'Glob', glob: 'Glob', ls: 'Glob', list: 'Glob', list_dir: 'Glob',
  bash: 'Bash', shell: 'Bash', powershell: 'PowerShell', pwsh: 'PowerShell',
  edit: 'Edit', multiedit: 'Edit', write: 'Write', write_file: 'Write',
  task: 'Task', agent: 'Task', subagent: 'Task', spawnagent: 'Task',
  fetch: 'WebFetch', webfetch: 'WebFetch', web_fetch: 'WebFetch', websearch: 'WebSearch', web_search: 'WebSearch',
  askuserquestion: 'AskUserQuestion',
}));

export function toolName(item) {
  const args = isObject(item.arguments) ? item.arguments : {};
  // Cursor names some tools only inside the call.
  const own = str(args._toolName) || str(item.tool);
  const known = TOOL_NAMES.get(own.toLowerCase());
  if (item.server) return known === 'AskUserQuestion' ? known : `mcp__${item.server}__${own}`;
  return known || own;
}

const pathOf = (a) => str(a.file_path) || str(a.path) || str(a.filePath) || str(a.target_file);

// Claude Code's text when the person refuses a call, as its bridge reports it.
const REFUSED_RE = /^\s*Permission request denied\.?\s*$/i;

// Commands of the app itself, sent as a message: no agent reads them.
const APP_COMMAND_RE = /^\s*\/(?:compact|clear|context|teleport)\s*$/i;

// The text of a request a person can see.
export function visibleText(input) {
  if (!Array.isArray(input)) return '';
  return input.filter((p) => isObject(p) && p.type === 'text' && p.visibility !== 'agent-only').map((p) => str(p.text)).join('\n').trim();
}

// ---------------------------------------------------------------------------
// The translator
// ---------------------------------------------------------------------------

/*
 * `threadId` and `cwd` name the session. `readFile(absolutePath)` returns a
 * file's text or null: it is asked only where the harness does not say what an
 * edit changed, and is left out where the thread's files are on another
 * machine. `resumed` says the thread had a past this adapter did not read, and
 * `turn` is the main agent's turn that was open where the reading stopped.
 */
export function createTranslator({ threadId, cwd = '', readFile = null, resumed = false, turn = null }) {
  const seen = new Map(); // file -> its text when last read or edited
  let started = false;
  let compacted = false; // the last thing read was a compaction
  let mainTurn = turn; // the main agent's open turn
  let lastText = ''; // the main agent's last message of the turn
  const queued = new Map(); // request id -> the prompt of a request no turn has taken yet
  let accepts = false; // the harness says when it takes a request
  const childText = new Map(); // delegation id -> its subagent's last message

  const call = (event, subject, fields, agentId) => ({
    event,
    subject,
    payload: {
      session_id: threadId,
      transcript_path: '',
      cwd,
      permission_mode: 'default',
      hook_event_name: event,
      ...(agentId ? { agent_id: agentId, agent_type: 'general-purpose' } : {}),
      ...fields,
    },
  });
  const start = (source) => call('SessionStart', source, { source });
  const ran = (item, tool, input, response, id = item.id) => call('PostToolUse', tool, { tool_name: tool, tool_input: input, tool_use_id: id, tool_response: response }, item.parentToolCallId);
  const failed = (item, tool, input, error, id = item.id) => call('PostToolUseFailure', tool, { tool_name: tool, tool_input: input, tool_use_id: id, error, is_interrupt: false }, item.parentToolCallId);

  const isWindowsPath = (p) => /^[A-Za-z]:[\\/]|^\\\\/.test(p);
  function absolute(p) {
    if (!p || path.posix.isAbsolute(p) || isWindowsPath(p) || !cwd) return p;
    return (isWindowsPath(cwd) ? path.win32 : path.posix).join(cwd, p);
  }

  function remember(file, text) {
    seen.delete(file);
    if (typeof text !== 'string' || text.length > MAX_SNAPSHOT_CHARS) return;
    seen.set(file, text);
    if (seen.size > MAX_SNAPSHOTS) seen.delete(seen.keys().next().value);
  }

  function onDisk(file) {
    if (!readFile) return null;
    try { const t = readFile(file); return typeof t === 'string' ? t : null; } catch (_) { return null; }
  }

  function command(item) {
    const { tool, command: line } = commandOf(item.command);
    const input = { command: line };
    const out = str(item.aggregatedOutput);
    const bad = item.status === 'failed' || (typeof item.exitCode === 'number' && item.exitCode !== 0);
    if (!bad) return [ran(item, tool, input, { stdout: out, stderr: '', interrupted: false })];
    if (REFUSED_RE.test(out)) return [];
    return [failed(item, tool, input, `Exit code ${typeof item.exitCode === 'number' ? item.exitCode : 1}\n${out}`)];
  }

  function fileChange(item) {
    const calls = [];
    (Array.isArray(item.changes) ? item.changes : []).forEach((c, i) => {
      const file = absolute(str(c.movePath) || str(c.path));
      if (!file) return;
      const id = i ? `${item.id}:${i}` : item.id;
      if (item.status === 'failed') { calls.push(failed(item, c.kind === 'add' ? 'Write' : 'Edit', { file_path: file }, 'The edit failed', id)); return; }
      if (c.kind === 'delete') {
        // Claude Code has no tool that deletes; Codex's patch, which the hooks read too, does.
        seen.delete(file);
        calls.push(ran(item, 'apply_patch', { patch: `*** Begin Patch\n*** Delete File: ${file}\n*** End Patch` }, '', id));
        return;
      }
      const before = seen.get(file);
      const now = onDisk(file);
      let hunks = hunksOf(c.diff);
      if (c.kind === 'add' && before === undefined) {
        const content = hunks.length ? sideOf(hunks, '+') : now;
        remember(file, now !== null ? now : content);
        if (content === null) calls.push(ran(item, 'Write', { file_path: file }, { filePath: file }, id));
        else calls.push(ran(item, 'Write', { file_path: file, content }, { type: 'create', filePath: file, content, structuredPatch: [] }, id));
        return;
      }
      const whole = c.kind === 'add' && hunks.length ? sideOf(hunks, '+') : null; // a new text for a file already read
      if (whole !== null) hunks = hunksBetween(before, whole);
      else if (!hunks.length && before !== undefined && now !== null) hunks = hunksBetween(before, now);
      remember(file, now !== null ? now : whole);
      if (whole !== null) {
        calls.push(ran(item, 'Write', { file_path: file, content: whole }, { type: 'update', filePath: file, content: whole, structuredPatch: hunks }, id));
        return;
      }
      if (!hunks.length) { calls.push(ran(item, 'Edit', { file_path: file }, { filePath: file }, id)); return; }
      const oldString = sideOf(hunks, '-');
      const newString = sideOf(hunks, '+');
      calls.push(ran(item, 'Edit', { file_path: file, old_string: oldString, new_string: newString }, { filePath: file, oldString, newString, structuredPatch: hunks }, id));
    });
    return calls;
  }

  // An edit or a command a harness reports as a plain tool call (Pi in a Cloud
  // thread), as the item it would be in a Local one.
  function asItem(item, tool, args) {
    if ((tool === 'Bash' || tool === 'PowerShell') && str(args.command)) {
      return { ...item, type: 'commandExecution', command: args.command, aggregatedOutput: resultText(item.result) || str(item.error) };
    }
    const file = pathOf(args);
    if (!file || (tool !== 'Edit' && tool !== 'Write')) return null;
    if (tool === 'Write') {
      const text = str(args.content);
      return { ...item, type: 'fileChange', changes: [{ path: file, kind: 'add', diff: `@@\n${text.split('\n').map((l) => `+${l}`).join('\n')}` }] };
    }
    const edits = Array.isArray(args.edits) && args.edits.length ? args.edits : [args];
    const diff = edits.map((e) => {
      const o = str(e && (e.old_string ?? e.oldText));
      const n = str(e && (e.new_string ?? e.newText));
      const lines = hunksBetween(o, n).flatMap((h) => h.lines);
      return lines.length ? `@@\n${lines.join('\n')}` : '';
    }).filter(Boolean).join('\n');
    return { ...item, type: 'fileChange', changes: [{ path: file, kind: 'update', ...(diff ? { diff } : {}) }] };
  }

  function toolCall(item) {
    const args = isObject(item.arguments) ? { ...item.arguments } : {};
    const tool = toolName(item);
    const same = asItem(item, tool, args);
    if (same) return itemCalls(same);
    delete args._toolName;
    const text = resultText(item.result);
    if (item.status === 'failed') return REFUSED_RE.test(text) ? [] : [failed(item, tool, args, str(item.error) || text)];
    if (tool === 'Read') {
      const file = absolute(pathOf(args));
      const whole = args.offset === undefined && args.limit === undefined && !/\n\[[^\n]*\boffset\b[^\n]*\]\s*$/i.test(text);
      const input = { ...args };
      for (const k of ['path', 'filePath', 'target_file']) delete input[k];
      if (file) { input.file_path = file; if (whole) remember(file, text); }
      return [ran(item, tool, input, { type: 'text', file: { ...(file ? { filePath: file } : {}), content: text } })];
    }
    if (tool === 'Task') return [ran(item, tool, args, { status: 'completed', content: [{ type: 'text', text }] })];
    return [ran(item, tool, args, text)];
  }

  // A background task as the notification Claude Code gives the agent.
  function notice(id, status, summary, result) {
    const prompt = `<task-notification>\n<task-id>${id}</task-id>\n<status>${status}</status>\n<summary>${summary}</summary>${result ? `\n<result>${result}</result>` : ''}\n</task-notification>`;
    return call('UserPromptSubmit', undefined, { prompt });
  }

  function delegation(item) {
    const said = childText.get(item.id) || str(item.summary);
    childText.delete(item.id);
    const stop = call('SubagentStop', 'general-purpose', { last_assistant_message: said, stop_hook_active: false }, item.id);
    // Its report reaches the main agent as the tool's result, or later as a
    // notification when it ran in the background.
    if (item.background) return item.parentToolCallId ? [stop] : [stop, notice(item.id, item.status === 'failed' ? 'failed' : 'completed', `Agent "${str(item.label)}" ${item.status}`, said)];
    if (item.status !== 'completed') return [stop];
    return [stop, ran(item, 'Task', { description: str(item.label) }, { status: 'completed', content: [{ type: 'text', text: said }] })];
  }

  function itemCalls(item) {
    if (item.status === 'interrupted' || item.status === 'pending' || item.approvalStatus) return item.type === 'delegation' && item.status === 'interrupted' ? delegation(item) : [];
    switch (item.type) {
      case 'commandExecution': return command(item);
      case 'fileChange': return fileChange(item);
      case 'toolCall': return toolCall(item);
      case 'delegation': return delegation(item);
      case 'fileRead': return item.status === 'failed' ? [] : [ran(item, 'Read', { file_path: absolute(item.path) }, { type: 'text', file: { filePath: absolute(item.path) } })];
      case 'imageView': return [ran(item, 'Read', { file_path: absolute(item.path) }, { type: 'image', file: { filePath: absolute(item.path) } })];
      case 'search': {
        const tool = item.mode === 'content' ? 'Grep' : 'Glob';
        return [ran(item, tool, { pattern: str(item.query), ...(item.path ? { path: absolute(item.path) } : {}) }, '')];
      }
      case 'webSearch': return [ran(item, 'WebSearch', { query: (item.queries || []).join(' ') }, str(item.resultText))];
      case 'webFetch': return [ran(item, 'WebFetch', { url: str(item.url), prompt: str(item.prompt) }, str(item.resultText))];
      case 'planSteps': return [ran(item, 'TodoWrite', { todos: (item.steps || []).map((s) => ({ content: str(s.step), status: str(s.status) })) }, '')];
      default: return [];
    }
  }

  function request(data) {
    const text = visibleText(data.input);
    const person = data.initiator === undefined || data.initiator === 'user';
    // A thread another agent opened still has its task as its first prompt.
    if (!text || data.retryAttempt || APP_COMMAND_RE.test(text) || !(person || data.source === 'spawn')) return [];
    const prompt = call('UserPromptSubmit', undefined, { prompt: text });
    if (!mainTurn || !accepts || !data.requestId) return [prompt];
    queued.set(data.requestId, prompt);
    return [];
  }

  function turnDone(row, stopActive) {
    if (!mainTurn || !row.scope || row.scope.turnId !== mainTurn) return [];
    mainTurn = null;
    const text = lastText;
    lastText = '';
    if (row.data.status !== 'completed' || !text.trim()) return [];
    return [call('Stop', undefined, { last_assistant_message: text, stop_hook_active: Boolean(stopActive) })];
  }

  function rowCalls(row, stopActive) {
    const data = isObject(row.data) ? row.data : {};
    const item = isObject(data.item) ? data.item : null;
    switch (row.type) {
      case 'client/turn/requested': return request(data);
      case 'turn/input/accepted': {
        const id = row.scope && row.scope.turnId;
        if (id && id !== mainTurn) { mainTurn = id; lastText = ''; }
        accepts = true;
        const prompt = queued.get(data.clientRequestId);
        queued.delete(data.clientRequestId);
        return prompt ? [prompt] : [];
      }
      // A harness that does not say it took the input: the turn that opens while
      // none is open is the main agent's, as a subagent's opens inside it.
      case 'turn/started':
        if (!mainTurn && !data.parentToolCallId && row.scope && row.scope.turnId) { mainTurn = row.scope.turnId; lastText = ''; }
        return [];
      case 'turn/completed': return turnDone(row, stopActive);
      case 'thread/context/cleared': seen.clear(); return [start('clear')];
      case 'thread/compacted': return compacted ? [] : [start('compact')];
      case 'item/started':
        // A command that goes on in the background, as the launch the hooks count.
        if (item && item.type === 'backgroundTask' && item.taskType === 'local_bash') {
          return [ran(item, 'Bash', { command: str(item.description), run_in_background: true }, { stdout: '', stderr: '', interrupted: false, backgroundTaskId: item.familyId || item.id })];
        }
        if (item && item.type === 'delegation' && item.background) return [ran(item, 'Task', { description: str(item.label), run_in_background: true }, { status: 'async_launched', isAsync: true, agentId: item.id })];
        return [];
      case 'item/backgroundTask/completed':
        if (item && item.taskType === 'local_bash') return [notice(item.familyId || item.id, str(item.taskStatus) || 'completed', `Background command "${str(item.description)}" ${str(item.taskStatus)}`, '')];
        return [];
      case 'item/delegation/completed': return item && item.type === 'delegation' ? delegation(item) : [];
      case 'item/completed':
        if (!item) return [];
        if (item.type === 'agentMessage') {
          if (item.parentToolCallId) childText.set(item.parentToolCallId, str(item.text));
          else if (str(item.text).trim()) lastText = item.text;
          return [];
        }
        if (item.type === 'contextCompaction') return compacted ? [] : [start('compact')];
        return itemCalls(item);
      default: return [];
    }
  }

  return {
    // The hook calls one stored event stands for, in order. `stopActive` says
    // the turn being closed was opened by a held close.
    push(row, { stopActive = false } = {}) {
      if (!isObject(row) || typeof row.type !== 'string') return [];
      const calls = rowCalls(row, stopActive);
      if (row.type === 'thread/compacted' || (row.type === 'item/completed' && row.data && row.data.item && row.data.item.type === 'contextCompaction')) compacted = true;
      else if (calls.length) compacted = false;
      if (!started && (calls.length || row.type === 'client/turn/requested')) {
        started = true;
        if (!calls.length || calls[0].event !== 'SessionStart') calls.unshift(start(resumed ? 'resume' : 'startup'));
      }
      return calls;
    },
    end(reason = 'other') { return started ? [call('SessionEnd', reason, { reason })] : []; },
    // The main agent's open turn, or null.
    get turn() { return mainTurn; },
    // Whether a message of the person's waits for the turn to end.
    get waiting() { return queued.size > 0; },
  };
}
