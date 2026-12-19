/*
 * DeepSeek Harness adapter: this plugin as a Claude Code mod.
 *
 * DeepSeek Harness (DSH) runs Claude Code mods through its bridge,
 * @deepseek-ai/dsh-experimental-claude-code-mods. This file is a mod that
 * runs the plugin's own hooks/hooks.json: on each mod event it builds the
 * payload Claude Code would send, runs the hook scripts as Claude Code would
 * (JSON on stdin, `${CLAUDE_PLUGIN_ROOT}` in the command), and turns their
 * answer into what the mod event can carry. The hooks run unchanged.
 *
 * What each Claude Code event becomes (bridge 0.3.0-rc.4):
 * - SessionStart runs on `session.start` (source `startup`); its text goes
 *   out with the session's first prompt, as `prompt.submit` context, because
 *   `session.start` carries no context. The first prompt waits for it.
 * - UserPromptSubmit runs on `prompt.submit` for a typed prompt; its text is
 *   the prompt's context, a block drops the prompt. A prompt a mod submitted
 *   (a held close) raises none, as a Stop continuation raises none in Claude
 *   Code.
 * - PreToolUse, PostToolUse and PostToolUseFailure run around `tool.call`; a
 *   deny is the call's `{ deny }`, and text after the call is appended to the
 *   tool's result, the one place a mod can add text in the middle of a turn.
 * - Stop runs on `turn.complete` with its `answer` as last_assistant_message.
 *   A block cannot keep the turn open: the reasons of every plugin go out
 *   together as one new prompt ($.prompt.submit), each under the name of the
 *   plugin that held, and the next Stop of that
 *   session carries stop_hook_active. A headless run (`dsh --profile
 *   headless`) ends with its first turn, so there a hold is only logged, and
 *   the hooks are told nobody attends, as under `claude -p`.
 * - SubagentStop runs on a subagent's `turn.complete` (it carries agentId),
 *   observe only. SessionEnd runs on `session.end`.
 * - SubagentStart, a compaction and a clear raise no mod event: the
 *   subagent gets no skill text, and nothing is said again after a compaction.
 * - systemMessage goes to the host log ($.ui.toast): no surface shows it.
 *
 * DSH tools keep their own names where the bridge has no Claude Code alias:
 * `pwsh` is PowerShell here, `job_output` TaskOutput, `subagent_fork` Task.
 * A subagent's events carry its own session id (its agentId); the session
 * that started it is the last one whose Task call returned, kept in memory.
 *
 * The repository root is one DSH bundle (package.json, cordis.patch.yml) that
 * mounts the bridge and one of these mods per plugin; each mod also puts its
 * plugin's skills/ folder in DSH's skill catalog.
 *
 * (Deliberately a per-plugin copy, byte-identical in every plugin: each
 * plugin installs on its own. tests/deepseek.test.js holds them equal.)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
}

const MANIFEST = readJson(path.join(ROOT, '.claude-plugin', 'plugin.json')) || {};
export const NAME = String(MANIFEST.name || path.basename(ROOT));
const HOOKS = (readJson(path.join(ROOT, 'hooks', 'hooks.json')) || {}).hooks || {};

// Harness tool name -> the Claude Code name the hooks match on. The bridge
// already turns its aliased tools (bash, read, edit, write, subagent, skill...)
// into Claude Code's names; these are the ones it leaves as they are.
export const TOOL_NAMES = Object.freeze({
  pwsh: 'PowerShell',
  powershell: 'PowerShell',
  job_output: 'TaskOutput',
  subagent_fork: 'Task',
});

// What every plugin's copy of this mod shares in one process: which session
// started which subagent, the holds of the turn being closed, and the
// sessions whose next Stop continues a held one.
const SHARED_KEY = Symbol.for('agent-plugins.deepseek-harness');
function shared() {
  if (!globalThis[SHARED_KEY]) {
    globalThis[SHARED_KEY] = { parents: new Map(), spawner: null, holds: new Map(), depth: new Map(), held: new Set() };
  }
  return globalThis[SHARED_KEY];
}

// ---------------------------------------------------------------------------
// Running hooks as Claude Code does
// ---------------------------------------------------------------------------

// A matcher as Claude Code reads it: none, '' or '*' matches all; otherwise
// a pattern over the whole subject.
export function matches(matcher, subject) {
  if (matcher === undefined || matcher === null || matcher === '' || matcher === '*') return true;
  try { return new RegExp(`^(?:${matcher})$`).test(String(subject ?? '')); } catch (_) { return false; }
}

// A command line as argv: double quotes group, `${CLAUDE_PLUGIN_ROOT}` is
// this plugin's directory, and `node` is the Node this process runs on.
export function argvOf(command, root = ROOT) {
  const line = String(command).split('${CLAUDE_PLUGIN_ROOT}').join(root);
  const argv = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(line))) argv.push(m[1] !== undefined ? m[1] : m[2]);
  return argv;
}

// `dsh --profile headless` answers one task and exits. Its composition has a
// `headlessStartup` service, read once when the mod mounts.
let HEADLESS = false;

// The environment of a hook process. Inside the DSH desktop app the process
// is Electron run as Node: a child started from it needs the same switch to
// be Node. A headless run tells the hooks what `claude -p` tells them, that
// nobody attends the session; an attended one drops those two variables, so
// a DSH started from a Claude Code session does not pass that session's on.
export function hookEnv(base, cwd, headless = HEADLESS) {
  const env = { ...base, CLAUDE_PLUGIN_ROOT: ROOT, CLAUDE_PROJECT_DIR: cwd || process.cwd() };
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1';
  if (headless) Object.assign(env, { CLAUDECODE: '1', CLAUDE_CODE_SESSION_ATTENDED: '0' });
  else { delete env.CLAUDECODE; delete env.CLAUDE_CODE_SESSION_ATTENDED; }
  return env;
}

function runOne(hook, payload, cwd) {
  return new Promise((resolve) => {
    const argv = argvOf(hook.command);
    if (!argv.length) { resolve(null); return; }
    const exe = argv[0] === 'node' ? process.execPath : argv[0];
    const env = hookEnv(process.env, cwd);
    let child;
    try {
      child = spawn(exe, argv.slice(1), { cwd: cwd || ROOT, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (_) { resolve(null); return; }
    let out = '';
    let err = '';
    const ms = (typeof hook.timeout === 'number' ? hook.timeout : 60) * 1000;
    const timer = setTimeout(() => { try { child.kill(); } catch (_) {} }, ms);
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { err += c; });
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout: out, stderr: err }); });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}

// A hook's answer as the parts a mod event can carry.
export function decode(res, event) {
  const r = { context: null, notice: null, block: null, deny: null };
  if (!res) return r;
  if (res.code === 2) {
    const why = String(res.stderr || '').trim();
    if (event === 'PreToolUse') r.deny = why || 'blocked by PreToolUse hook';
    else r.block = why || `blocked by ${event} hook`;
    return r;
  }
  if (res.code !== 0) return r;
  const text = String(res.stdout || '').trim();
  if (!text) return r;
  let o = null;
  if (text.startsWith('{')) { try { o = JSON.parse(text); } catch (_) { o = null; } }
  if (!o) {
    // Claude Code adds plain stdout as context on these two events only.
    if (event === 'SessionStart' || event === 'UserPromptSubmit') r.context = text;
    return r;
  }
  const h = o.hookSpecificOutput && typeof o.hookSpecificOutput === 'object' ? o.hookSpecificOutput : {};
  const ctx = typeof h.additionalContext === 'string' ? h.additionalContext : typeof o.additionalContext === 'string' ? o.additionalContext : '';
  if (ctx) r.context = ctx;
  if (typeof o.systemMessage === 'string' && o.systemMessage) r.notice = o.systemMessage;
  if (o.decision === 'block') r.block = typeof o.reason === 'string' && o.reason ? o.reason : `blocked by ${event} hook`;
  if (h.permissionDecision === 'deny') r.deny = h.permissionDecisionReason || 'denied by PreToolUse hook';
  return r;
}

// Every hook this plugin has on `event` for `subject`, in config order.
async function run(event, subject, payload, cwd) {
  const all = { context: [], notice: [], block: [], deny: [] };
  for (const group of Array.isArray(HOOKS[event]) ? HOOKS[event] : []) {
    if (!group || !matches(group.matcher, subject)) continue;
    for (const hook of Array.isArray(group.hooks) ? group.hooks : []) {
      if (!hook || (hook.type && hook.type !== 'command') || typeof hook.command !== 'string') continue;
      const d = decode(await runOne(hook, payload, cwd), event);
      for (const k of Object.keys(all)) if (d[k]) all[k].push(d[k]);
    }
  }
  return all;
}

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

// The tool's answer in the shape Claude Code gives the same tool.
export function toolResponse(tool, input, text) {
  const s = typeof text === 'string' ? text : JSON.stringify(text ?? '');
  switch (tool) {
    case 'Bash': case 'PowerShell': return { stdout: s, stderr: '', interrupted: false };
    case 'Read': return { type: 'text', file: { filePath: input.file_path, content: s } };
    case 'Edit': return { filePath: input.file_path, oldString: input.old_string, newString: input.new_string };
    case 'Write': return { type: 'create', filePath: input.file_path, content: typeof input.content === 'string' ? input.content : '' };
    default: return s;
  }
}

export function toolPayload(e) {
  const { tool, tool_use_id: id, agentId, ...input } = e;
  const name = TOOL_NAMES[tool] || tool;
  return { name, id, agentId, input };
}

async function where($) {
  let sid = '';
  let cwd = '';
  try { sid = String(await $.session.id()); } catch (_) {}
  try { cwd = String(await $.session.cwd() || ''); } catch (_) {}
  return { sid, cwd };
}

// The Claude Code identity of an event: a subagent's events belong to the
// session that started it, with the subagent as agent_id.
function who(sid, agentId) {
  if (!agentId) return { session_id: sid };
  const parent = shared().parents.get(agentId) || sid;
  return { session_id: parent, agent_id: agentId, agent_type: 'general-purpose' };
}

function base(event, id, cwd) {
  return { ...id, transcript_path: '', cwd, hook_event_name: event, permission_mode: 'default' };
}

// The prompt that carries the turn's holds, each under the plugin that held:
// the bridge would frame it under the mod that sends it, one of several.
export function holdText(holds) {
  return holds.map((h) => `Message from the "${h.plugin}" mod:\n${h.text}`).join('\n\n');
}

// DSH's skill catalog reads the project's and the user's skill folders; this
// plugin's skill is in the plugin's own folder. The mod mounts DSH's own
// filesystem skill provider on that folder, under a name of its own, for as
// long as the mod is mounted. Outside DSH the import fails and nothing is
// mounted.
async function mountSkill(ctx) {
  let provider = null;
  try { provider = await import('@deepseek-ai/dsh-skill-filesystem'); } catch (_) { return false; }
  try {
    ctx.plugin(provider, { providerName: `agent-plugins-${NAME}`, includeDefaultRoots: false, customSkillDirs: [path.join(ROOT, 'skills')], watch: false });
    return true;
  } catch (_) { return false; }
}

function noticeAll($, notices) {
  for (const n of notices) { try { $.ui.toast({ text: n }); } catch (_) {} }
}

// ---------------------------------------------------------------------------
// The mod
// ---------------------------------------------------------------------------

export function register(on) {
  // SessionStart's text, per session, for the session's first prompt. It runs
  // once, started by whichever comes first: the session's start, or its first
  // prompt, which waits for it. The start does not wait: every mod's start
  // runs after the ones inside it in the chain, and a headless run submits its
  // prompt without waiting for them.
  const starts = new Map(); // session id -> Promise of SessionStart's text
  const given = new Set(); // sessions whose first prompt carried it
  const start = ($, sid, cwd) => {
    if (!starts.has(sid)) {
      starts.set(sid, run('SessionStart', 'startup', { ...base('SessionStart', who(sid), cwd), source: 'startup' }, cwd)
        .then((got) => { noticeAll($, got.notice); return got.context; }, () => []));
    }
    return starts.get(sid);
  };

  on('session.start', async ($, e, next) => {
    const result = await next(e);
    const { sid, cwd } = await where($);
    start($, sid, cwd || e.cwd);
    return result;
  });

  on('prompt.submit', async ($, e, next) => {
    const result = await next(e);
    if (!result || result.drop !== undefined) return result;
    // A prompt a mod submitted raises none; neither does the op event a mod's
    // $.prompt.submit raises in the mods loaded before it, which has no origin.
    if (!e.origin || e.origin.kind === 'plugin') return result;
    const { sid, cwd } = await where($);
    const context = [];
    if (!given.has(sid)) { given.add(sid); context.push(...await start($, sid, cwd)); }
    const got = await run('UserPromptSubmit', undefined, { ...base('UserPromptSubmit', who(sid), cwd), prompt: result.text }, cwd);
    noticeAll($, got.notice);
    if (got.block.length) return { drop: got.block.join('\n') };
    context.push(...got.context);
    if (!context.length) return result;
    return { ...result, context: [...(result.context || []), ...context] };
  });

  on('tool.call', async ($, e, next) => {
    const { sid, cwd } = await where($);
    const t = toolPayload(e);
    if (t.agentId && !shared().parents.has(t.agentId) && shared().spawner) shared().parents.set(t.agentId, shared().spawner);
    const id = who(sid, t.agentId);
    const pre = await run('PreToolUse', t.name, { ...base('PreToolUse', id, cwd), tool_name: t.name, tool_input: t.input, tool_use_id: t.id }, cwd);
    noticeAll($, pre.notice);
    if (pre.deny.length) return { deny: pre.deny.join('\n') };
    const result = await next(e);
    if (!result || result.deny !== undefined) return result;
    if (t.name === 'Task' && !result.isError) shared().spawner = id.session_id;
    const failed = result.isError === true;
    const event = failed ? 'PostToolUseFailure' : 'PostToolUse';
    const payload = failed
      ? { ...base(event, id, cwd), tool_name: t.name, tool_input: t.input, tool_use_id: t.id, error: String(result.result ?? ''), is_interrupt: false }
      : { ...base(event, id, cwd), tool_name: t.name, tool_input: t.input, tool_use_id: t.id, tool_response: toolResponse(t.name, t.input, result.result) };
    const got = await run(event, t.name, payload, cwd);
    noticeAll($, got.notice);
    const extra = [...got.context, ...got.block];
    if (!extra.length || typeof result.result !== 'string') return result;
    return { ...result, result: `${result.result}\n\n${extra.join('\n\n')}` };
  });

  on('turn.complete', async ($, e, next) => {
    const s = shared();
    const { sid, cwd } = await where($);
    const key = sid;
    s.depth.set(key, (s.depth.get(key) || 0) + 1);
    try {
      const result = await next(e);
      if (e.isAborted || e.reason !== 'answer') return result;
      if (e.agentId) {
        const got = await run('SubagentStop', 'general-purpose', { ...base('SubagentStop', who(sid, e.agentId), cwd), last_assistant_message: e.answer, stop_hook_active: false }, cwd);
        noticeAll($, got.notice);
        return result;
      }
      const got = await run('Stop', undefined, { ...base('Stop', who(sid), cwd), last_assistant_message: e.answer, stop_hook_active: s.held.has(key) }, cwd);
      noticeAll($, got.notice);
      if (got.block.length) s.holds.set(key, [...(s.holds.get(key) || []), ...got.block.map((text) => ({ plugin: NAME, text }))]);
      return result;
    } finally {
      const d = (s.depth.get(key) || 1) - 1;
      if (d > 0) s.depth.set(key, d);
      else {
        // The outermost of these mods closes the turn: every plugin's hold
        // goes out as one prompt, as one Stop continuation in Claude Code.
        s.depth.delete(key);
        const holds = s.holds.get(key) || [];
        s.holds.delete(key);
        if (holds.length && !e.agentId && HEADLESS) {
          // A headless run ends with its first turn: a prompt sent now would
          // open a turn it never finishes, and the run would exit 1.
          s.held.delete(key);
          noticeAll($, holds.map((h) => `held close not sent (headless run): ${h.plugin}: ${h.text}`));
        } else if (holds.length && !e.agentId) {
          s.held.add(key);
          try { await $.prompt.submit({ text: holdText(holds), asUser: true }); } catch (_) { s.held.delete(key); }
        } else if (!e.agentId) s.held.delete(key);
      }
    }
  });

  on('session.end', async ($, e, next) => {
    const result = await next(e);
    const { sid, cwd } = await where($);
    const reason = ['clear', 'logout', 'prompt_input_exit', 'resume', 'other'].includes(e.reason) ? e.reason : 'other';
    await run('SessionEnd', reason, { ...base('SessionEnd', who(sid), cwd), reason }, cwd);
    return result;
  });
}

// The DSH plugin: what defineMod() from the bridge builds, written here so
// the file needs nothing installed beside it.
export default {
  name: `claude-code-mod-${NAME}`,
  inject: ['claudeCodeMods'],
  apply(ctx, config) {
    try { HEADLESS = ctx.get('headlessStartup') !== undefined; } catch (_) { HEADLESS = false; }
    if (typeof ctx.plugin === 'function') mountSkill(ctx);
    return ctx.claudeCodeMods.add({
      name: NAME,
      ...(MANIFEST.version ? { version: String(MANIFEST.version) } : {}),
      root: ROOT,
      options: Object.freeze({ ...(config || {}) }),
      register,
    });
  },
};
