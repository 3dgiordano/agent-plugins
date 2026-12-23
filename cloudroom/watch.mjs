/*
 * Cloudroom adapter, part 3: following the threads.
 *
 * createWatcher() reads each thread's stored events in order, has every hook
 * call they stand for run (events.mjs, hooks.mjs), and hands over what is to be
 * said to the agent. It does not know how a message is sent: `say` does.
 *
 * - One queue per thread. A wake while the thread is being read asks for one
 *   more pass, however many wakes come: Cloudroom announces new events at most
 *   once a second and says only that there are some.
 * - The position in the log is stored after every row the hooks saw, so a
 *   restart goes on where it was. What was stored before this process started
 *   is history: the hooks see it, to keep their records, and nothing is said
 *   about those turns. A thread left behind starts at its last request, as the
 *   turns before it are over. What SessionStart says is the exception: it goes
 *   out with the next turn, and only the latest one. A thread that already got
 *   it does not get it again when Cloudroom restarts, as the agent goes on with
 *   the same conversation; a compacted or cleared one does.
 * - What the hooks answer waits until the log has no more to read, then goes out
 *   as one message, while a turn is open or to open one for a held close. With
 *   neither it is kept until the next prompt, which has its own. What they say
 *   at the start of a turn does not wait that long: an agent can work faster
 *   than the hooks run, and the turn would be over first. It goes out as soon as
 *   the turn is open, unless the log already has an end of turn ahead. A held
 *   close goes out only if the thread is still closed: a person who has already
 *   written again gets no word about the turn before. The turn a held close
 *   opened is not held again. An answer to a subagent's event is dropped, as
 *   nothing reaches a subagent. What a hook says to the person goes to `notice`.
 * - An agent that takes no message in the middle of a turn (`joins: false`) is
 *   spoken to only at a held close, which then carries what was found on the
 *   way. The start text and the prompt's reminders are not kept for it: they
 *   are about a moment that is over.
 */
import { createTranslator } from './events.mjs';

const PAGE = 100; // the most Cloudroom returns: it refuses a larger limit

/*
 * list({ threadId, afterSeq, limit }) -> rows in order; last({ threadId, types })
 * -> the newest row of those types, or null; info(threadId) -> { cwd, readFile,
 * joins }, null for a thread to leave alone, or undefined for one that is not
 * ready yet and is asked about again at its next wake; store: get(key), set(key, value),
 * delete(key); run(call) -> answers; say(threadId, message) sends one, or returns
 * false to have it kept for the next time; notice(threadId, plugin, text).
 */
export function createWatcher({ list, last, info, store, run, say, notice = () => {}, log = () => {}, bootedAt = Date.now(), page = PAGE }) {
  const threads = new Map();
  let stopped = false;
  const key = (id) => `seq:${id}`;

  function entry(id) {
    if (!threads.has(id)) threads.set(id, { chain: Promise.resolve(), queued: false, t: null, seq: 0, off: false, joins: true, held: false, told: false, parts: [], hold: [] });
    return threads.get(id);
  }

  const save = (id, th) => store.set(key(id), { seq: th.seq, held: th.held, told: th.told, turn: th.t.turn });

  async function open(id, th) {
    const about = await info(id);
    if (about === undefined) return false;
    if (!about) { th.off = true; return false; }
    th.joins = about.joins !== false;
    const saved = await store.get(key(id));
    const request = await last({ threadId: id, types: ['client/turn/requested'] });
    const known = Boolean(saved) && typeof saved.seq === 'number';
    const past = Boolean(request) && request.createdAt < bootedAt;
    th.seq = known ? saved.seq : 0;
    let turn = known ? saved.turn || null : null;
    if (past && request.seq - 1 > th.seq) { th.seq = request.seq - 1; turn = null; }
    th.held = known && saved.held === true;
    th.told = known && saved.told === true;
    th.t = createTranslator({ threadId: id, cwd: about.cwd || '', readFile: about.readFile || null, resumed: known || past, turn });
    return true;
  }

  async function step(id, th, row) {
    const live = !(row.createdAt < bootedAt);
    const calls = th.t.push(row, { stopActive: th.held });
    for (const c of calls) {
      let answers = [];
      try { answers = await run(c); } catch (e) { log(`${c.event}: ${e && e.message}`); }
      if (c.event === 'UserPromptSubmit') {
        // The turn before is over for the person: what was to be said about it
        // is not said, and its hold is answered.
        if (!/^<task-notification>/.test(c.payload.prompt)) { th.held = false; th.hold = []; th.parts = th.parts.filter((p) => p.moment === 'start'); }
      }
      if (c.event === 'Stop') th.held = false;
      if (c.event === 'SessionStart') {
        th.parts = th.parts.filter((p) => p.moment !== 'start');
        if (c.payload.source !== 'resume') th.told = false;
        else if (th.told) continue;
      } else if (c.payload.agent_id || !live) continue;
      const moment = { SessionStart: 'start', UserPromptSubmit: 'prompt', Stop: 'close' }[c.event] || 'tool';
      for (const a of answers) {
        if (live) for (const text of a.notice || []) notice(id, a.plugin, text);
        if (th.joins || moment === 'tool' || moment === 'close') for (const text of a.context) th.parts.push({ moment, plugin: a.plugin, text });
        if (c.event === 'Stop' && !c.payload.stop_hook_active) for (const text of a.block) th.hold.push({ moment: 'hold', plugin: a.plugin, text });
      }
    }
    return calls.length;
  }

  async function deliver(id, th) {
    const open = th.t.turn !== null;
    if (stopped || (open && !th.joins)) return;
    // A person's message that waits for its turn answers the hold when it opens.
    const hold = open || th.t.waiting ? [] : th.hold;
    if (!hold.length && !(open && th.parts.length)) return;
    const message = { open, hold: hold.length > 0, parts: [...th.parts, ...hold] };
    // Whether the message was sent, or should wait for the next one: a harness
    // that a message in the middle of a turn would interrupt keeps it.
    let sent = false;
    try { sent = (await say(id, message)) !== false; } catch (e) { log(`say: ${e && e.message}`); sent = true; }
    if (!sent) return;
    const told = message.parts.some((p) => p.moment === 'start');
    th.parts = [];
    th.hold = [];
    if (told) th.told = true;
    if (message.hold) th.held = true;
    if (told || message.hold) await save(id, th);
  }

  async function drain(id, speak = true) {
    const th = entry(id);
    th.queued = false;
    if (stopped || th.off || (!th.t && !(await open(id, th)))) return;
    for (;;) {
      const rows = await list({ threadId: id, afterSeq: th.seq, limit: page });
      if (!rows.length) break;
      for (const row of rows) {
        if (stopped) return;
        const ran = await step(id, th, row);
        th.seq = row.seq;
        if (ran) await save(id, th);
        if (speak && th.t.turn !== null && th.parts.some((p) => p.moment === 'start' || p.moment === 'prompt')) {
          const end = await last({ threadId: id, types: ['turn/completed'] });
          if (!end || end.seq <= th.seq) await deliver(id, th);
        }
      }
      await save(id, th);
      if (rows.length < page) {
        // Nothing more for now, unless some came while the hooks ran.
        const more = await list({ threadId: id, afterSeq: th.seq, limit: 1 });
        if (!more.length) break;
      }
    }
    if (speak) await deliver(id, th);
  }

  function enqueue(id, fn) {
    const th = entry(id);
    th.chain = th.chain.then(fn).catch((e) => log(`${id}: ${e && e.message}`));
    return th.chain;
  }

  return {
    // New events for a thread. Resolves when the queue is empty again.
    wake(id) {
      const th = entry(id);
      if (th.off || th.queued) return th.chain;
      th.queued = true;
      return enqueue(id, () => drain(id));
    },
    // The thread is over: read what is left and close the session. One that can
    // come back (an archived thread) keeps its place in the log.
    end(id, reason = 'other', { keep = false } = {}) {
      return enqueue(id, async () => {
        const th = entry(id);
        // A thread this process never read has no session to close.
        if (th.t) {
          // A deleted thread has no log to read any more.
          try { await drain(id, false); } catch (e) { log(`${id}: ${e && e.message}`); }
          for (const c of th.t.end(reason)) await run(c);
        }
        threads.delete(id);
        if (!keep) await store.delete(key(id));
      });
    },
    // Nothing more is read or said after this: another watcher takes over.
    stop() { stopped = true; },
    async idle() { await Promise.all([...threads.values()].map((t) => t.chain)); },
  };
}
