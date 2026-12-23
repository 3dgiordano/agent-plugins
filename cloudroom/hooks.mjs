/*
 * Cloudroom adapter, part 2: running the plugins' own hooks.
 *
 * createRunner() reads hooks/hooks.json of every plugin in this repository and
 * runs what matches a hook call as Claude Code would: JSON on stdin,
 * `${CLAUDE_PLUGIN_ROOT}` in the command, the answer on stdout or exit 2. The
 * scripts run unchanged. The plugins run side by side, each one's hooks in the
 * order it lists them.
 *
 * How a command line and an answer are read is the DeepSeek Harness adapter's
 * (deepseek/mod.mjs, the same file in every plugin): one reading of Claude
 * Code's rules, not two.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { argvOf, decode, matches } from '../plugins/handoff-self-monitoring/deepseek/mod.mjs';

// What another host sets for its own hooks. Cloudroom can be started from one
// of its shells, and the hooks would take this thread for that host's.
const HOST_VARS = [
  'CLAUDECODE', 'CLAUDE_CODE_SESSION_ATTENDED', 'CLAUDE_PROJECT_DIR', 'CURSOR_PROJECT_DIR',
  'COPILOT_CLI', 'GROK_HOOK_EVENT', 'GROK_SESSION_ID', 'GROK_AGENT_HOST_RUN_KIND',
  'QWEN_PROJECT_DIR', 'QWEN_CODE_CLI', 'DROID_PLUGIN_ROOT', 'DROID_PROJECT_DIR', 'FACTORY_PROJECT_DIR',
];

export function hookEnv(base, root, cwd) {
  const env = { ...base };
  for (const k of HOST_VARS) delete env[k];
  env.CLAUDE_PLUGIN_ROOT = root;
  if (cwd) env.CLAUDE_PROJECT_DIR = cwd;
  // Inside the desktop app the process is Electron run as Node: a child
  // started from it needs the same switch to be Node.
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1';
  return env;
}

export function loadPlugins(root) {
  const dir = path.join(root, 'plugins');
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    try {
      const { hooks } = JSON.parse(fs.readFileSync(path.join(dir, name, 'hooks', 'hooks.json'), 'utf8'));
      if (hooks) out.push({ name, root: path.join(dir, name), hooks });
    } catch (_) {}
  }
  return out;
}

// At most `max` at once; the rest wait their turn. Many threads can be at work
// at a time, and each step starts up to one process per plugin.
function limiter(max) {
  let active = 0;
  const waiting = [];
  return async (fn) => {
    if (active >= max) await new Promise((r) => waiting.push(r));
    else active++;
    try { return await fn(); } finally {
      const next = waiting.shift();
      if (next) next(); else active--;
    }
  };
}

function runCommand(command, plugin, payload, { node, env }) {
  return new Promise((resolve) => {
    const argv = argvOf(command, plugin.root);
    if (!argv.length) { resolve(null); return; }
    const cwd = payload.cwd && fs.existsSync(payload.cwd) ? payload.cwd : plugin.root;
    let child;
    try {
      child = spawn(argv[0] === 'node' ? node : argv[0], argv.slice(1), { cwd, env: hookEnv(env, plugin.root, payload.cwd), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (_) { resolve(null); return; }
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => { try { child.kill(); } catch (_) {} }, 60000);
    child.stdout.setEncoding('utf8').on('data', (c) => { stdout += c; });
    child.stderr.setEncoding('utf8').on('data', (c) => { stderr += c; });
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, stdout, stderr }); });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(payload));
  });
}

/*
 * run(call) resolves to what the plugins answered, one entry per plugin that
 * said something: `context` for the agent, `block` a held close, `notice` for
 * the person. `enabled(name)` turns a plugin off; `node` is the Node binary.
 */
export function createRunner({ root, enabled = () => true, node = process.execPath, env = process.env, max = Math.max(4, os.cpus().length) }) {
  const plugins = loadPlugins(root);
  const slot = limiter(max);
  async function one(plugin, call) {
    const answer = { plugin: plugin.name, context: [], block: [], notice: [] };
    for (const group of Array.isArray(plugin.hooks[call.event]) ? plugin.hooks[call.event] : []) {
      if (!group || !matches(group.matcher, call.subject)) continue;
      for (const hook of Array.isArray(group.hooks) ? group.hooks : []) {
        if (!hook || (hook.type && hook.type !== 'command') || typeof hook.command !== 'string') continue;
        const got = decode(await slot(() => runCommand(hook.command, plugin, call.payload, { node, env })), call.event);
        for (const k of ['context', 'block', 'notice']) if (got[k]) answer[k].push(got[k]);
      }
    }
    return answer;
  }
  return {
    plugins: plugins.map((p) => p.name),
    async run(call) {
      const all = await Promise.all(plugins.filter((p) => enabled(p.name)).map((p) => one(p, call)));
      return all.filter((a) => a.context.length || a.block.length || a.notice.length);
    },
  };
}
