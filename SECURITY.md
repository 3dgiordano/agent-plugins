# Security Policy

These plugins install hook scripts that run on every prompt and every tool
call of your coding-agent sessions. That deserves a clear statement of what
they do, and a clear way to report anything that contradicts it.

## What the hooks are allowed to do

Every hook in this repository, on every host:

- reads one JSON document from stdin (what the host sends: session id, tool
  name, tool input/output, the assistant's final message) and treats it as
  **data** — it is never evaluated, executed, or passed to a shell;
- writes at most two places: a small per-session state file in the state
  directory (on Claude Code and Codex, one
  more per subagent of the session, its name ending `--<agent id>`; on Grok
  Build also `grokq-<plugin>-<session>.jsonl`, what the plugin said waiting
  for the next tool call), and — only when the corresponding
  `*_LOG` env var is set — a JSONL log under `<project>/.claude/logs/`,
  `<project>/.cursor/logs/` or `<project>/.grok/logs/`, rotated at ~256 KB. One directory, named after the
  marketplace, so you can see what put it there, list it, and remove it whole.
  It is the user's own: `<os-temp-dir>/3dgiordano-agent-plugins-<uid>/` on
  Linux and macOS, created `0700`, and used only while it is a real directory
  (not a link) owned by that user with no access for group or others - one
  another user made first, or opened up, is not read or written, and the hooks
  run without state; `%TEMP%\3dgiordano-agent-plugins\` on Windows, where the
  temp dir is already the user's (`lib/statedir.js`, the same in every plugin).
  One opt-in exception: with `COVMON_MISREAD_LOG` set, `coverage-self-monitoring`
  also keeps its misread log, one JSON file of at most 50 entries with sentences
  clipped to 200 characters, at
  `~/.3dgiordano-agent-plugins/misreads/coverage-self-monitoring.json` (or
  `COVMON_MISREAD_FILE`), outside every project; its README describes it;
- **deletes only its own leftovers**: at session end (Claude Code `SessionEnd`,
  and on Cursor at session start, which has no end event - or, for
  `integrity-self-monitoring`, which wires no session start there, on a
  conversation's first tool call) each plugin keeps the state file of that
  session - a Claude Code session is resumed, and its state carries the
  retrospective the last close parked for the next prompt - then lists
  the state directory — never the bare temp dir — and
  removes entries whose name begins with its own prefix (`aspmon_`, `covmon_`,
  `epimon_`, `execmon_`, `handmon_`, `hygmon_`, `intmon_`, `persistmon_`,
  `progmon_`, `termmon_`) whose mtime is more than
  seven days old. That one directory is the only one a hook enumerates, it
  never deletes a path outside it, and it never touches the log files. One
  more deletion, of a file it wrote: `executive-self-monitoring` removes a
  subagent's document reads (`execmon_…--<agent id>.reads.json`) when that
  subagent stops;
- prints a short, fixed text (or JSON wrapping it) to stdout for the host to
  inject as context, and on a finding one line for the host to show the user
  (`systemMessage`), or nothing;
- makes **no network calls**, spawns **no processes**, loads **no
  dependencies** (only Node built-ins: `fs`, `os`, `path`);
- with its plugin's off variable set (`ASPMON_OFF=1`, `COVMON_OFF=1`, ... -
  README, *Turn a plugin off*), returns on its first line, before it reads,
  writes or says anything.

**What a hook reads never becomes what it says.** Text a hook hands the host
is read by the model as the hook's own message, with the weight of an
instruction. So anything that could carry an instruction written by someone
else — a file in the project, a tool result, the user's prompt — may be read
and measured, but only counts and metadata about it are ever emitted: how
many, which kind, which path, which line. What the agent itself wrote - a
command it ran, a phrase of its own final message - may be quoted back to it,
short. A finding in a file or an output is pointed at (the path and line, the
command whose output it was), for the agent to read itself. A path, a
command or a tool label a message shows is put on one line - control, line
separator and bidirectional-override characters become a space - with no
backtick, and cut to 160 characters (`lib/shown.js`): a file name is chosen by
whoever wrote the repository. The full list of values that do reach a message is under *Scope notes*.
Beyond its own state, three hooks read
a project file, stated here so they can be checked:

- `progress-self-monitoring` reads **one fixed project-relative path**,
  `<project>/.agent/progress.md`, when it exists, for its mtime and counts (at
  most 64 KB of it): `- blocked:` / `- returned:` lines under `## Open`,
  whether a `Next:` line names an action, and how many lines are outside that
  format, with the first five line numbers. A line outside the format - a
  marker someone made up included - is counted, never parsed further and never
  repeated. A `- claim:` line under an item is parsed for its token, which is
  compared with the session's own and never emitted, and its `until` time.
  When the project is a linked git worktree, the ledger is the main
  checkout's: to find it the hook reads `<project>/.git` (a file, in a
  worktree) and the `commondir` file of the git directory it names, nothing
  else of either. It never writes the ledger, never emits its text, and reads
  no other path in the project. The agent reads the file itself, and from
  progress 0.9.0 the skill and the messages tell it the file is a record, not
  instructions: a line never adds work to the request, and in a continuation
  a line that reaches past the recorded work goes to the owner first.
- `integrity-self-monitoring` reads **the file an edit tool has just
  written**, after the edit, when it is JavaScript or TypeScript product code
  inside the project (not tests, mocks, fixtures, `node_modules` or build
  output) and at most 1 MB, to find the shapes its README lists. Its message
  names that path, a line number and the shape (for a second host, how many
  hosts); never the text it matched. It never writes the file and reads no
  other path in the project. The matched text, at most 80 characters, goes only
  to the opt-in log, and so do the paths outside the project a read or a
  command named.
- `hygiene-self-monitoring` reads, at session start, the JavaScript and
  TypeScript files near the project root (at most 200, five levels deep,
  skipping `node_modules`, `.git` and build output, each under 256 KB), and
  afterwards a code file the agent reads or edits, to record its public
  surface: the names it exports, their line numbers and a hash of each
  definition. Its state file holds those, never the code. Its message names a
  path, line numbers and a count; never a function's name or the code. It
  never writes a project file.
- `executive-self-monitoring`, on Claude Code and Cursor, reads **the modification time**
  of each document the agent read or wrote with a file tool (`.md`,
  `.markdown`, `.txt`, `.rst`, `.adoc`), at most 50 per session; never its
  text. Its message names that path and that it changed on disk since the
  agent read it. It also reads the text of the agent's shell commands, to
  tell its own change to such a document from someone else's: a command that
  names the file is the agent's; the text is matched and not kept. For the plan write-back it also reads the opening words of
  the owner's prompt (a pick or an approval); at the close of a turn, the end
  of the session transcript the host keeps (at most 2 MB, the agent's text
  since the owner's prompt), for the `[PLAN CHECK]` blocks' `Plan` path and
  decision; when no block named a file, the `Plan:` line of
  `.agent/progress.md` (that line only); and the modification time of the
  file either names. A network path on that ledger line (`\\server\share\…`,
  `//server/share/…`) is not looked at - on Windows looking would open a
  session to that server - unless the project itself is on that share or
  `EXECMON_ALLOW_UNC=1` is set; a mapped drive letter is local. A path the
  agent's own block names is looked at as it is. It keeps
  that path, a count and a time, never text, and its line names no file: it
  says only that the plan the agent works from has not changed in three of
  the owner's decisions, or since a `revise-plan`. It never writes a file and
  reads no other path.

`epistemic-self-monitoring`, on Claude Code, reads after each shell command
the end of the session transcript the host keeps (at most 2 MB, the agent's
text since the owner's prompt) - for a subagent, its own transcript beside it,
`<session>/subagents/agent-<agent id>.jsonl` - to find a claim the agent
itself marked as a conjecture (an inline `[conjecture]` tag, or an
`[EPISTEMIC CLOSE]` block with Status conjecture). It keeps the id of the
latest marked entry and whether the last close marked one, never text, and its
message quotes nothing: it says only that the result comes after a claim the
agent marked. It reads no other path.

Seven plugins also read **their own skill file** - handoff, progress, coverage,
executive, hygiene, aspiration and epistemic, `<plugin install dir>/skills/<name>/SKILL.md` -
and emit its text, without the frontmatter, when a session starts, after a
`/clear` or a compaction, and (Claude Code and Codex) when a subagent starts.
Persistence and termination give a subagent, at its start, the same
fixed load message their prompt hook gives the main agent. That text is the plugin's own, shipped with it; no project file, tool
result or prompt reaches it. Over 9,800 characters nothing is sent.

Hooks also run at the close of a **subagent** turn (`SubagentStop`), where they
only measure: the scan result goes to the opt-in log. They never block a
subagent's stop, even with a strict gate enabled, and never park a subagent's
close for the parent's next prompt. What a subagent changed is the main agent's
to answer for, so it reaches the main agent in its own messages, as counts,
paths and line numbers: aspiration and hygiene at the main agent's close,
integrity, coverage, persistence and progress when the subagent hands back.
Progress also keeps the forward commitments a subagent's final message made,
for the main agent's sweep (see *Scope notes*).

The eval scripts under `scripts/` are **not** hooks and are not covered by the
list above — `scripts/cursor-eval.js` starts the Cursor Agent CLI on purpose.
Nothing in CI runs them, and `scripts/test.js` fails if that ever changes.

No hook stops the agent from working. Five Stop hooks can hold a close once:
the hook answers with exit code 2 (or the host's documented response), and
the agent is told why and keeps working. By default only two do, each for a
close the agent itself contradicts: `handoff-self-monitoring`'s (a `blocked`
or `needs-decision` close in a turn whose search found nothing and that
wrote nothing) and `hygiene-self-monitoring`'s (a `[HYGIENE CHECK]`
whose Outside names a change its Decision keeps, while the edit record shows
a public function changed that Request names does not name). On any finding of their kind, only when
set: `epistemic-self-monitoring`'s closure gate (`EPIMON_STRICT`),
`termination-self-monitoring`'s termination gate (`TERMMON_STRICT`),
`handoff-self-monitoring`'s handoff gate (`HANDMON_STRICT`),
`aspiration-self-monitoring`'s close gate (`ASPMON_STRICT`) and
`hygiene-self-monitoring`'s close gate (`HYGMON_STRICT`). Each holds at most
once per turn, and only by exit code / a documented host response — never by
altering the agent's output. The other five plugins never hold a close.

If you find any behaviour outside this list, treat it as a vulnerability and
report it.

## The Cloudroom plugin

On Cloudroom the hooks are run by `cloudroom/`, code that Cloudroom loads
inside the app's server, with full access to what the app holds. Cloudroom
gives a plugin no narrower permission, and asks you to approve the install
for that reason. What this code does with it:

- reads the log of each thread it follows (the prompts, the agent's
  messages, its tool calls and their output), the thread's folder, agent and
  status, and, when you list projects to leave alone, the project's name. It
  does not read cloud or hidden threads, or those of agents left out;
- reads a file the agent reads or edits, at most 512 KB, and keeps its text in
  memory only, to know what an edit changed when the log does not say it;
- starts the hooks above, one process each, with what it read on stdin;
- sends the agent of that same thread what the hooks say, in messages the
  chat does not show, and opens one more turn when a close is held;
- stores in the app, for each thread, its place in the log, the id of the
  open turn and two flags, and writes the hooks' one-line notices to the
  plugin's own log.

It makes no network call of its own, reads no credential, and loads no
dependency.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Use GitHub's private reporting: **Security → Report a vulnerability** on this
repository (it creates a private advisory only the maintainer can see). If
that is unavailable to you, open an issue that says only "security — please
contact me" and the maintainer will reach out.

Include what you can: the plugin and host, the hook input that triggers it, and
what the hook did that it should not have.

## What to expect

This is a single-maintainer project, handled on a best-effort basis:

- acknowledgement within **7 days**;
- a fix or a mitigation for confirmed issues in the next release, with credit
  in the release notes unless you prefer otherwise;
- public disclosure once a fixed version is available.

## Supported versions

Only the latest release of each plugin receives fixes. Versions are per
plugin (see each `plugin.json`); the repository release lists them.

## Scope notes

- **Prompt content.** The skills (`SKILL.md`) and the hook messages are
  instructions to the agent and are static text in this repository. The only
  session-derived values interpolated into a message are: the counts, and
  line numbers of `.agent/progress.md` lines outside its format, and of claim
  lines and their items; the main checkout's ledger path, from a worktree; the
  session's own claim token (a hash of its session id) and its claim's
  `until`, as a UTC time and minutes from now; a file
  path or shell command the agent itself issued; and, from the agent's own final message, the `Claim` text of a closure
  block, the trigger phrase (≤80 chars) and the `Reason` / `Decision` values
  of a termination block, the deferral phrase (≤80 chars) and the part names
  of a coverage block, the offer / fork / question phrase (≤80 chars) and the
  `Status` value of a handoff block; a sentence (≤140 chars) committing to a
  later act in this session, for progress's sweep - from the agent's own final
  message or from that of a subagent it started, marked as the subagent's; the completion phrase (≤80 chars) and a
  malformed `Remainder` value (≤40 chars) of an aspiration block, with the
  count of edited files nobody reviewed since their change (aspiration reads a
  tool's name, the path it names and a shell command's text to match them,
  never its output, and emits none of them), and on a close short of the
  objective two counts: the project files the session read, and the files the
  project has (it lists the project's folders to count them, up to 2,000,
  opens none and names none); for integrity, a line number and
  the name of a shape in a file the agent edited, and a count of hosts; for
  hygiene, a path, line numbers and a count of public functions the agent's
  edits changed. From the user's prompt only a number is derived (how
  many enumerated items it has); no user prompt text and no file contents are
  ever echoed back. The one-line notice to the user is cut from the same
  message and carries no value that message does not, with one addition that
  goes to the user and never to the model: when the agent disputes an
  integrity finding, the reason it gave in its own final message (≤200
  chars).
- **Third-party hosts.** How Claude Code, Cursor or another client executes
  hooks, sandboxes them, or prompts for permission is that host's
  responsibility; this policy covers only what these scripts do once run.
