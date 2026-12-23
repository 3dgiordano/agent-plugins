# Privacy Policy

Applies to every plugin in this repository (`plugins/*-self-monitoring`), on
every host that runs them (Claude Code, Cowork, Cursor, Codex and other
Agent Plugins-compatible hosts). Last updated: 2026-11-08.

## In short

- **Nothing is collected by the developer.** No plugin makes a network call,
  starts a process, or sends anything anywhere; on DeepSeek Harness and
  Cloudroom, the adapter the host loads starts the hooks and hands the agent
  what they say. There is no server, account,
  analytics or telemetry. The developer never receives any of your data.
- **What the hooks read stays on your machine** and is used only to decide
  whether to show the agent a short, fixed reminder.
- **What they write is small, local and removable:** a per-session state file
  in your temp directory, and logs only if you turn them on.

## What the plugins read

Each hook reads the event the host hands it (session id, tool name, tool input
and output, the agent's final message) and treats it as data. Some plugins
also read, on your machine:

| Plugin | Reads | Keeps |
| --- | --- | --- |
| progress | `.agent/progress.md` in the project, when it exists | counts, line numbers, its age - never its text |
| integrity | a JavaScript or TypeScript file the agent just edited | a line number and the kind of shape found |
| hygiene | JavaScript and TypeScript files near the project root, and code files the agent reads or edits | exported names, line numbers and hashes - never the code |
| executive | the modification time of documents the agent read; the opening words of your prompt; the end of the session transcript at the close of a turn | a path, a count and a time - never text |
| epistemic | the end of the session transcript after a shell command | the id of the latest marked entry - never text |
| aspiration | tool names, the paths they name and shell command text; the number of files in the project | counts |

On Cloudroom, the plugin that runs the hooks also reads the log of the Local
threads it follows, and the files their agents read or edit, on your machine
([SECURITY.md](SECURITY.md), *The Cloudroom plugin*).

The full contract, with every value that can reach a message, is in
[SECURITY.md](SECURITY.md) (*What the hooks are allowed to do*, *Scope notes*).
No hook ever repeats your prompt's text or a file's contents to the model.

## What the plugins write, and for how long

| What | Where | How long | How to remove it |
| --- | --- | --- | --- |
| Per-session state: counters, flags and paths, and short clipped pieces of what passed through the session (listed below) | `<os-temp-dir>/3dgiordano-agent-plugins-<your user id>/` on Linux and macOS, which only your user can open; `%TEMP%\3dgiordano-agent-plugins\` on Windows | Deleted automatically about seven days after the session's last use | Delete the directory |
| Grok Build only: what a hook said on a session or subagent start, a prompt or a close, waiting for the session's next tool call (Grok gives it to the model only there) | `grokq-<plugin>-<session>.jsonl` in the same temp directory | Until that tool call takes it; each plugin removes its own files older than a week when it hands a queue over, and when it queues at a session start | Delete the files |
| Cloudroom only: each followed thread's place in its log, the id of its open turn and two flags; and the hooks' one-line notices, which can quote a short phrase of the agent's | The app's own storage for the plugin, and the plugin's log | The place: until the thread is deleted while the plugin is installed. The notices: as long as Cloudroom keeps the log | Delete the thread. Removing the plugin deletes its settings and leaves the place in the app's database (read from Cloudroom's source) |
| Debug log, **off by default** (`*_LOG=1`) | `<project>/.claude/logs/`, `<project>/.cursor/logs/` or `<project>/.grok/logs/` | Until you delete it; capped at about 512 KB per plugin (one rotation) | Delete the `.jsonl` files, or unset the variable |
| Coverage misread log, **off by default** (`COVMON_MISREAD_LOG`) | `~/.3dgiordano-agent-plugins/misreads/` | Until you delete it; at most 50 entries | Delete the file |

Besides counters and paths, the state can hold, clipped: command lines the
agent ran (persistence, integrity; at most 200 characters); the start
of the text an edit replaced (persistence; at most 200 characters, 16 per
file); a line of a failed command's output, numbers and paths masked
(persistence); the code a finding points at, or the hosts it names
(integrity; at most 80 characters); public function names, line numbers and
hashes, never the code (hygiene); the sentences in which the agent said it
would do something later (progress; at most 140 characters); and phrases a
close scan read, with the agent's answer when it disputed one (coverage; at
most 200 characters). None of it is sent anywhere, and it goes with the file.

The opt-in logs can hold short phrases of the agent's own messages and of code
it edited (clipped, at most 200 characters) and paths. They never leave your
machine.

The skill asks the agent to keep `.agent/progress.md` in your project; that
file is written by the agent, with your ordinary tools, and is yours to keep,
edit or delete. No hook writes it.

## Third parties

The plugins share nothing with anyone. The host that runs them (for example
Claude Code or Cursor) and the model provider it uses have their own privacy
policies, which govern your conversations; this policy covers only what these
plugins do.

## Children

The plugins are developer tools and are not directed at people under 18.

## Contact

Questions about this policy: open an issue at
<https://github.com/3dgiordano/agent-plugins/issues>. Security reports: see
[SECURITY.md](SECURITY.md) for private reporting.
