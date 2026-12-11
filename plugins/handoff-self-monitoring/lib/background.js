'use strict';
/*
 * Commands the agent started in the background and that have not ended.
 *
 * Claude Code's shell tool answers a background start with a task id
 * (tool_response.backgroundTaskId; a command moved to the background when it
 * outlives its timeout says the id in its text). A task ends in one of three
 * ways the hooks see: the host's <task-notification> prompt with its status,
 * a TaskStop call (KillShell before it), or a TaskOutput read that reports it
 * ended. What is left at the close is still running, and the close is the
 * only place the reader learns that something they did not start is using
 * their machine. Hosts with no background shell never fill the list.
 */

const fs = require('fs');

const MAX = 20;
const SHELL_RE = /^(?:bash|powershell)$/i;
const STOP_RE = /^(?:taskstop|killshell|killbash)$/i;
const OUTPUT_RE = /^(?:taskoutput|bashoutput)$/i;
const ID_IN_TEXT = /(?:running in background with ID|moved to the background \(ID):\s*([A-Za-z0-9_-]+)/;
const ENDED_RE = /"status"\s*:\s*"(?:completed|failed|killed|stopped)"/i;
const ENDED_STATUS = /^(?:completed|failed|killed|stopped|error)$/i;

function str(x) {
  try { return typeof x === 'string' ? x : JSON.stringify(x) || ''; } catch (_) { return ''; }
}

// The task id a shell call started in the background, or null.
function launched(tool, response) {
  if (!SHELL_RE.test(tool || '')) return null;
  if (response && typeof response === 'object' && typeof response.backgroundTaskId === 'string' && response.backgroundTaskId) return response.backgroundTaskId;
  const m = ID_IN_TEXT.exec(str(response));
  return m ? m[1] : null;
}

// The task id a stop or a finished output read ends, or null.
function ended(tool, input, response) {
  const i = input && typeof input === 'object' ? input : {};
  const id = i.task_id || i.shell_id || i.bash_id;
  if (typeof id !== 'string' || !id) return null;
  if (STOP_RE.test(tool || '')) return id;
  if (OUTPUT_RE.test(tool || '') && ENDED_RE.test(str(response))) return id;
  return null;
}

// The task ids a prompt's <task-notification> blocks report ended.
function finished(prompt) {
  const out = [];
  if (typeof prompt !== 'string') return out;
  for (const m of prompt.matchAll(/<task-notification>([\s\S]*?)<\/task-notification>/g)) {
    const id = /<task-id>\s*([^<\s]+)\s*<\/task-id>/.exec(m[1]);
    const status = /<status>\s*([^<\s]+)\s*<\/status>/.exec(m[1]);
    if (id && (!status || ENDED_STATUS.test(status[1]))) out.push(id[1]);
  }
  return out;
}

/*
 * The ids among `ids` whose notification is in the transcript. A task that
 * ends while the agent is still working reaches it as a queued notification
 * inside the turn, with no prompt event, so the transcript is the one record
 * of it. Only its tail is read: a notification of this session's tasks is
 * recent, and a transcript can run to hundreds of megabytes.
 */
const TAIL = 4 * 1024 * 1024;
function endedIn(transcript, ids) {
  if (!ids.length || typeof transcript !== 'string' || !transcript) return [];
  let text = '';
  try {
    const fd = fs.openSync(transcript, 'r');
    try {
      const size = fs.fstatSync(fd).size;
      const len = Math.min(size, TAIL);
      const b = Buffer.alloc(len);
      fs.readSync(fd, b, 0, len, size - len);
      text = b.toString('utf8');
    } finally { fs.closeSync(fd); }
  } catch (_) { return []; }
  return ids.filter((id) => text.includes('<task-id>' + id + '</task-id>'));
}

// Updates st.bg from one tool call; true when the list changed.
function observe(st, tool, input, response) {
  const list = Array.isArray(st.bg) ? st.bg : [];
  const start = launched(tool, response);
  const end = ended(tool, input, response);
  if (start && !list.includes(start)) { st.bg = list.concat(start).slice(-MAX); return true; }
  if (end && list.includes(end)) { st.bg = list.filter((x) => x !== end); return true; }
  return false;
}

function clear(st, ids) {
  const list = Array.isArray(st.bg) ? st.bg : [];
  const left = list.filter((x) => !ids.includes(x));
  if (left.length === list.length) return false;
  st.bg = left;
  return true;
}

// Still running and not yet raised at a close: each task is raised once.
function unsaid(st) {
  const told = Array.isArray(st.bgTold) ? st.bgTold : [];
  return (Array.isArray(st.bg) ? st.bg : []).filter((x) => !told.includes(x));
}

function told(st, ids) {
  st.bgTold = (Array.isArray(st.bgTold) ? st.bgTold : []).concat(ids).slice(-MAX * 2);
}

module.exports = { launched, ended, finished, endedIn, observe, clear, unsaid, told };
