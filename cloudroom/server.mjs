/*
 * Cloudroom adapter: the plugin Cloudroom loads (`room` in package.json).
 *
 * It follows the threads of the app and runs the hooks of every plugin of this
 * repository on them, for the agents that run no hooks of their own: watch.mjs
 * follows, events.mjs translates, hooks.mjs runs, and this file is what they
 * need of Cloudroom - the thread's log, where its files are, how a message is
 * sent - and the settings a person sees.
 *
 * - What the hooks say goes to the agent as a message marked `agent-only`:
 *   Cloudroom gives it to the agent and leaves it out of the chat. While the
 *   agent works it joins the running turn. A held close opens one more turn,
 *   whose answer the person does see.
 * - Pi, Cloudroom's own agents, Codex and Claude Code take a message in the
 *   middle of a turn. The other agents would have their turn cancelled by one,
 *   so they get the first rules of each skill as instructions, and a message
 *   only at a held close.
 * - An agent with hooks of its own (Claude Code, Codex, Cursor, Droid, Grok
 *   Build, DeepSeek Harness) is left alone unless a setting says otherwise:
 *   with the plugins installed there too, everything would be said twice.
 * - Threads in the cloud are left alone, as their files are not on this
 *   computer, and so are threads the app hides.
 * - Installed twice, from Git and from the Plugins page, one copy speaks and
 *   the other waits.
 * - The one line a hook has for the person goes to the plugin's log. Cloudroom
 *   has no place in a chat for a plugin without a page of its own.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRunner, loadPlugins } from './hooks.mjs';
import { createWatcher } from './watch.mjs';

// Agents whose bridge puts a message into the running turn (`steerMode: "inject"`).
// `cloudroom-agent` and `uncensored` are Cloudroom's own agents, which it runs on Pi.
const JOINS = new Set(['pi', 'cloudroom-agent', 'uncensored', 'codex', 'claude-code']);
// Agents that run hooks themselves, where this repository has an adapter for them.
const OWN_HOOKS = new Set(['claude-code', 'codex', 'acp-cursor', 'acp-droid', 'acp-grok', 'acp-dsh']);

const MAX_FILE_BYTES = 512 * 1024;
const MAX_INSTRUCTIONS = 4096; // what Cloudroom keeps of a plugin's instructions
const PREAMBLE = 'Automatic message from the self-monitoring plugins. The person did not write it and does not see it.';

// The copies of this plugin the app has loaded, by folder. Cloudroom loads every
// plugin into its one server, and two copies have two names, so it keeps both.
// The first speaks; when it is unloaded, the next takes its place.
const COPIES = Symbol.for('3dgiordano.self-monitoring.cloudroom');
function join(root, takeOver) {
  const copies = globalThis[COPIES] || (globalThis[COPIES] = new Map());
  copies.set(root, takeOver);
  const leads = () => copies.keys().next().value === root;
  return {
    leads,
    leave() {
      if (copies.get(root) !== takeOver) return;
      const led = leads();
      copies.delete(root);
      if (led && copies.size) copies.values().next().value();
    },
  };
}

// This repository's root: Cloudroom runs this file as it is, or bundled into
// dist/server.js when it installed the plugin from Git or the Plugins page.
export function rootOf(from) {
  for (let dir = path.dirname(from); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'plugins')) && fs.existsSync(path.join(dir, 'package.json'))) return dir;
    if (path.dirname(dir) === dir) throw new Error(`no plugins folder above ${from}`);
  }
}

const shortName = (plugin) => plugin.replace(/-self-monitoring$/, '');
const read = (file) => { try { return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'); } catch (_) { return ''; } };

// The rules a skill opens with, one string each.
export function rulesOf(skill) {
  const part = skill.match(/^## In short\n([\s\S]*?)(?=^\*\*|^## )/m);
  return part ? part[1].trim().split(/\n(?=- )/).filter((r) => r.startsWith('- ')).map((r) => r.slice(2).replace(/\s+/g, ' ').trim()) : [];
}

/*
 * The instructions of an agent that cannot be spoken to while it works: the
 * first rules of each skill, one more of each per round while they fit.
 */
export function instructionsOf(skills, max = MAX_INSTRUCTIONS) {
  const head = 'Self-monitoring rules. Each skill named here has the whole text: load it when its rule applies.';
  const kept = skills.map((s) => ({ name: s.name, rules: s.rules, take: 0 }));
  const text = () => [head, ...kept.filter((k) => k.take).map((k) => `${k.name}:\n${k.rules.slice(0, k.take).map((r) => `- ${r}`).join('\n')}`)].join('\n\n');
  for (let more = true; more;) {
    more = false;
    for (const k of kept) {
      if (k.take >= k.rules.length) continue;
      k.take++;
      if (text().length > max) k.take--; else more = true;
    }
  }
  return kept.some((k) => k.take) ? text() : '';
}

// One message for all the plugins, each text under the name of its plugin.
export function messageText({ parts }) {
  return [PREAMBLE, ...parts.map((p) => (p.text.startsWith('[') ? p.text : `${p.plugin}:\n${p.text}`))].join('\n\n');
}

export default async function plugin(room) {
  const root = rootOf(fileURLToPath(import.meta.url));
  const plugins = loadPlugins(root).map((p) => {
    const manifest = JSON.parse(read(path.join(p.root, '.claude-plugin', 'plugin.json')) || '{}');
    return {
      name: p.name,
      key: shortName(p.name),
      label: manifest.displayName || p.name,
      description: String(manifest.description || '').replace(/ Part of the 3dgiordano agent-plugins collection\.$/, ''),
      rules: rulesOf(read(path.join(p.root, 'skills', p.name, 'SKILL.md'))),
    };
  });

  const settings = room.settings.define({
    ...Object.fromEntries(plugins.map((p) => [p.key, { type: 'boolean', label: p.label, description: p.description, default: true }])),
    ownHooks: {
      type: 'boolean',
      label: 'Also in agents with hooks of their own',
      description: 'Claude Code, Codex, Cursor, Droid, Grok Build and DeepSeek Harness. Leave it off where the plugins are installed in the agent itself: it would hear everything twice.',
      default: false,
    },
    skipProjects: {
      type: 'string',
      label: 'Projects to leave alone',
      description: 'Project names, separated by commas.',
      default: '',
    },
  });
  let on = await settings.get();

  const enabled = (name) => on[shortName(name)] !== false;
  const covers = (providerId) => copy.leads() && (on.ownHooks === true || !OWN_HOOKS.has(providerId));
  const watched = (thread) => thread.executionTarget !== 'cloud' && thread.visibility !== 'hidden' && covers(thread.providerId);
  const skipped = (name) => String(on.skipProjects || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(String(name || '').trim().toLowerCase());

  // The skills themselves, for the agents this plugin speaks to. Instructions
  // are asked for when a thread's agent starts, so a change here reaches the
  // threads started after it.
  room.agents.configure(({ provider, project }) => {
    if (!covers(provider.id) || skipped(project.name)) return { tools: [], skills: [] };
    const mine = plugins.filter((p) => enabled(p.name));
    const instructions = JOINS.has(provider.id) ? '' : instructionsOf(mine);
    return { tools: [], skills: mine.map((p) => p.name), ...(instructions ? { instructions } : {}) };
  });

  const runner = createRunner({ root, enabled });

  // Text of a file on this computer, for the edits an agent reports without
  // saying what they changed.
  function readFile(file) {
    if (fs.statSync(file).size > MAX_FILE_BYTES) return null;
    return fs.readFileSync(file, 'utf8');
  }

  async function info(threadId) {
    const thread = await room.sdk.threads.get({ threadId, include: 'environment' });
    if (!watched(thread)) return null;
    const cwd = thread.environment && thread.environment.path;
    // A thread that is being prepared has no folder yet.
    if (!cwd) return undefined;
    if (String(on.skipProjects || '').trim()) {
      const project = await room.sdk.projects.get({ projectId: thread.projectId });
      if (skipped(project.name)) return null;
    }
    return { cwd, joins: JOINS.has(thread.providerId), readFile: fs.existsSync(cwd) ? readFile : null };
  }

  async function say(threadId, message) {
    const thread = await room.sdk.threads.get({ threadId });
    // No mode of `send` refuses a thread whose turn has just ended: it would
    // open a turn for a text that is worth none. And a message the person
    // wrote may be in Cloudroom's queue, not in the log yet.
    if (message.open ? thread.status !== 'active' : thread.queuedMessageCount > 0) return false;
    await room.sdk.threads.send({
      threadId,
      // `start` refuses a thread that is at work again: the person wrote first.
      mode: message.open ? 'steer-if-active' : 'start',
      input: [{ type: 'text', text: messageText(message), mentions: [], visibility: 'agent-only' }],
    });
    return true;
  }

  const log = (text) => room.log.warn(text);
  const watch = (bootedAt) => createWatcher({
    list: ({ threadId, afterSeq, limit }) => room.sdk.threads.events.list({ threadId, afterSeq: String(afterSeq), limit: String(limit) }),
    last: async ({ threadId, types }) => (await room.sdk.threads.events.list({ threadId, types, order: 'desc', limit: '1' }))[0] || null,
    info,
    store: room.storage.kv,
    run: (call) => runner.run(call),
    say,
    notice: (threadId, name, text) => room.log.info(`${threadId} ${name}: ${text}`),
    log,
    bootedAt,
  });

  let watcher = watch(Date.now());
  let ready = Promise.resolve();
  // Threads are looked at again as after a restart, so what happened before a
  // changed setting, or while another copy spoke, stays unsaid.
  const restart = () => {
    const old = watcher;
    old.stop();
    watcher = watch(Date.now());
    ready = ready.then(() => old.idle());
  };
  settings.onChange((next) => { on = next; restart(); });
  const copy = join(root, restart);
  if (!copy.leads()) log('Another copy of these plugins is installed in Cloudroom. This one waits while the other runs; remove one of the two.');
  room.onDispose(() => { watcher.stop(); copy.leave(); });

  const wake = async ({ thread }) => {
    await ready;
    if (watched(thread)) await watcher.wake(thread.id);
  };
  room.events.on('experimental_thread.events', wake);
  room.events.on('thread.idle', wake);
  room.events.on('thread.archived', async ({ thread }) => { await ready; if (copy.leads()) await watcher.end(thread.id, 'other', { keep: true }); });
  room.events.on('thread.deleted', async ({ thread }) => { await ready; if (copy.leads()) await watcher.end(thread.id, 'other'); });
}
