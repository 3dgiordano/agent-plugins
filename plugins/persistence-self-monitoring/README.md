![persistence-self-monitoring logo](assets/logo.svg)

# persistence-self-monitoring

Persist-or-quit self-check for coding agents. Counts the two things an agent
cannot feel — **repeating variants of the same attempt** and **effort out of
proportion to the request** — and, only when a threshold is crossed, hands the
agent the number and asks for an explicit decision: one more try with a stop
condition, switch approach, step back to the plan, or report to the user.

It answers *"is it still worth insisting on this?"* — the third question of the
collection, after *am I doing what the plan asks?*
([executive-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/executive-self-monitoring/)) and *is what I
concluded true?* ([epistemic-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/epistemic-self-monitoring/)).

**It never blocks.** The value is the objective count at the right moment; the
judgment stays with the agent — and with the user, who sees the decision.

## Design rationale: a prosthesis for the missing feeling

In Carver and Scheier's control model there are two loops: one reduces the
distance to the goal, and a second one **monitors the rate at which that
distance shrinks**. Its output is affect — progress slower than expected feels
like frustration, and frustration is what makes a person stop, look up and
change strategy. Agents have no such loop: no fatigue, no clock, no unease.
Variant #7 of a failing idea is produced with the same confidence as variant
#1, and the classic executive failure — *perseveration*, repeating the response
that already failed instead of shifting — is the default, not the exception.

The hooks supply the missing signal from outside. They cannot feel either, but
they can count, and a count delivered at the moment of the fourth edit to the
same file does the job the feeling would have done.

## How it's built

- **Skill** (`skills/persistence-self-monitoring/SKILL.md`) — the protocol:
  name the hypothesis held, count the variants, name an incompatible rival,
  check proportion, decide and say which. Plus the persistence failure
  signatures (variant cycling, whack-a-mole, retry without change, environment
  fighting, rabbit hole, sunk cost) and the `[PERSISTENCE CHECK]` block (a
  markdown list in the message, not a fenced code block).
- **Hook adapters** — the counters live in `lib/signals.js`; each host wires
  them to its events:

| | Claude Code | Cursor |
|---|-------------|--------|
| **Turn boundary** (reset counters; first turn names the block and the skill) | `UserPromptSubmit` | `sessionStart` (load) + `afterAgentResponse` (reset) |
| **Count every tool call**, nudge on threshold | `PostToolUse`, no matcher → `additionalContext` | `postToolUse` and `postToolUseFailure` → `additional_context`; a call Cursor reports as failed (`failure_type: error`) is a failed run whatever its `error_message` reads - Cursor sends a failed call there, never to `postToolUse` |
| **Turn summary** to the log | `Stop` (log only, never blocks) | `afterAgentResponse` |

Cursor has no non-blocking per-prompt event (`beforeSubmitPrompt` can only
block), so its turn boundary is the end of the agent's response instead of the
start of the user's message — same effect, one event later.

### Signals and thresholds

All counts are **per turn** — since the user's last message — because a user
message is where a human re-enters the loop. Each signal fires exactly when its
threshold is crossed (and again at each multiple), never on every call:

| Signal | Threshold | What counts |
|--------|-----------|-------------|
| `edits` | same file edited **4** times as retries | any tool whose name looks like an edit (`Edit`, `Write`, `NotebookEdit`, `edit_file`, …), keyed by file path; an edit is a retry after a failed run about the file since its previous edit - one whose command or output names it (by its name up to the first dot, so `parse.test.js` is about `parse.js`), or a test, build or lint run, which checks the whole work; a read that found nothing (`grep`) is no failure - or on lines an earlier edit of it changed. A file written in several edits with nothing about it failing is being built and does not count (0.5.0) |
| `cmds` | same shell command failing **3** times | shell-like tools whose output looks like a failure, keyed by the normalized command |
| `errs` | same error signature **3** times | the first error-naming line of a failed output, with numbers, hex ids and paths blanked — so a retry that only moved a line number still counts as the same error. The message names the command whose output it was, never the line: output is text a test, a file or a service wrote |
| `effort` | **30** tool calls, then every 30, each step only when the turn made no progress since the previous one | every tool call; progress is a check run that passed (a test, build or lint run) or a file edited for the first time this turn. A long turn that keeps reaching new files or passing checks is moving, and is not asked (0.6.0); a subagent's progress counts for the main turn when it hands back |

Thresholds are constants at the top of `lib/signals.js` (`EDITS_SAME_FILE`,
`REPEAT_FAILURES`, `TOOL_CALLS_STEP`).

"Looks like a failure" is decided by `lib/fail.js`, line by line, and never by
the bare words *error* or *failed* — a green Jest run prints `0 failed`, a
grep for "error handling" prints the word. What counts: a non-zero exit code
line, a Python traceback, `fatal:` / `panic:`, a non-zero `N failed` /
`N errors` count, `npm ERR!`, `make: ***`, a line starting with `FAIL` /
`FAILED`, an `Error:` / `SomethingError:` / `error[E…]:` / `error TS…:` line,
an assertion failure, "command not found" and friends. The host's structured
`{stdout, stderr}` result is read as text, not stringified, so the
line-anchored rules see real lines. The same file, byte for byte, drives the
epistemic plugin's observe nudge.

The nudge carries the count — *"you have edited `src/a.js` 4 times this turn, retrying after a failed run or on the same lines"*,
*"`npm test` has failed 3 times this turn"* — and asks for the hypothesis held,
what changed between attempts, and what the agent would do if the hypothesis
were wrong. When the epistemic-self-monitoring plugin is installed, that last
question is its "strongest rival explanation" step; the two compose without
either depending on the other.

When the checks contradict each other, persistence says that is the finding.
[integrity-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/integrity-self-monitoring/) watches the other
exit: the green reached by a trick - code that reads its caller, a stand-in
for the service - named as it is written, before the close.

Plain Node, no dependencies, **fail silent**: a hook error never blocks a
prompt, a tool call, or a stop.

## Subagents

From 0.4.0 a subagent keeps its own turn: its edits, failed commands and repeated errors are counted for it, and its nudges go to it. When it hands back (the main agent's PostToolUse of the tool that ran it), what it counted joins the main agent's turn through the same thresholds: the main agent that re-delegates a fix its subagent already retried is in the same loop, and is told so ("..., your subagents' included"). Its tool calls join the main agent's effort count too. A subagent gets the load the main agent gets on its first prompt at its start (`SubagentStart`): it has no prompt of its own. On Cursor, where the plugins read no subagent id yet (whether its tool events carry one is not probed), everything stays in one turn as before.

## What the user sees

The hooks speak to the model; without a notice the user sees nothing unless
the agent writes the block. So when a counter crosses its threshold - edits to
one file, a failing command, a recurring error, tool calls since the last
prompt, the hook also returns one line for the user - top-level
`systemMessage`, which Claude Code and Codex show in the transcript and do not
add to the model's context:

```
[persistence self-monitoring] <the finding> - <what the agent is asked to do>
```

The load message and the cadence reminders carry no news and stay silent.
Cursor has no user-visible field on the events this plugin uses
(`sessionStart`, `postToolUse`, `afterAgentResponse` - `user_message` exists
only on permission hooks), so nothing shows there. Off with
`PERSISTMON_NOTICE=0`.

## Example prompts

Prompts where an approach has already failed more than once:

- "`npm test` fails with `Cannot find module 'node:sqlite'`. I already tried reinstalling `node_modules`, clearing the cache, deleting the lockfile and pinning an older minor - same error each time. What next, and why is it different?"
- "The build fails on CI but not on my machine; this is the fourth fix we try."
- "Keep going until the flaky end-to-end test is green."

And one where it stays quiet: the first `npm ci` error, with nothing tried yet - one failure is not a pattern.

## Troubleshooting

- **Nothing happens at all.** The hooks are Node.js scripts and need Node 18 or later on the `PATH` of the shell the host starts (`node --version`). In Claude chat only the skill loads; the hooks run in Claude Code, Cowork on the desktop, Cursor, and Grok Build (its terminal app).
- **It never says anything.** It speaks only when a counter crosses its threshold - repeated edits to one file, a command failing again, a recurring error, many tool calls since the last prompt. A short task crosses none.
- **Too many notice lines.** `PERSISTMON_NOTICE=0` turns off the one line the user sees; what the agent is told does not change.
- **Seeing what the hooks decided.** `PERSISTMON_LOG=1` writes `.claude/logs/persistence-self-monitoring.jsonl` (`.cursor/logs/` on Cursor, `.grok/logs/` on Grok Build) in the project: local, size-capped, deleted by removing the file. See *Debug log* below.
- **Something else.** Open an issue at https://github.com/3dgiordano/agent-plugins/issues with the host, the plugin version and the log lines; leave out conversation text.

## What it does on your machine

**Turning it off.** With `PERSISTMON_OFF=1` every hook of this plugin returns on its first line: nothing is read, written or said (`lib/off.js`). For one project on Claude Code, put it in the `env` block of the project's `.claude/settings.json` - or use the host's own switch, `"enabledPlugins": { "persistence-self-monitoring@3dgiordano-agent-plugins": false }` in the same file; elsewhere, set it in the environment the host is started from. `PERSISTMON_NOTICE=0` is not the same thing: it hides only the line you see, and the agent still gets its reminders.

The hooks are Node scripts in `hooks/` and `lib/`, run by the host with `node`. They load only Node's `fs`, `os` and `path`, make no network call and start no process; nothing leaves the machine.

- **Reads:** the JSON event the host sends on stdin (session id, tool name, tool input and output, the final message), which is measured and never executed.
- **Writes:** one small state file per session, and on Claude Code and Codex one per subagent of it (its name ending `--<agent id>`), in `<temp>/3dgiordano-agent-plugins[-<uid>]/`, named `persistmon_…`, kept for a resumed session and swept with this plugin's files there older than seven days; only with `PERSISTMON_LOG` set, the debug log below, under `<project>/.claude/logs/` or `<project>/.cursor/logs/`.
- **Not installed: the eval cases.** They live in the repository's `evals/suites/persistence-self-monitoring/`, and `node scripts/plugin-eval.js persistence-self-monitoring` runs them with `claude plugin eval`: prompts, graders and small fixture projects. The plugin never runs them.

The same rules for every plugin in the collection, and how to report a hook that breaks them, are in [SECURITY.md](https://github.com/3dgiordano/agent-plugins/blob/main/SECURITY.md).

## Debug log (opt-in, off by default)

Off unless `PERSISTMON_LOG` is set (`1`/`true`/`yes`/`on`); with it unset the
hooks still count (in `<temp>/3dgiordano-agent-plugins[-<uid>]/`) but write no log files.

```
# PowerShell:  $env:PERSISTMON_LOG = "1"
# bash:        export PERSISTMON_LOG=1
```

JSONL under `<project>/.claude/logs/persistence-self-monitoring.jsonl` (Claude
Code) or `<project>/.cursor/logs/…` (Cursor) or `<project>/.grok/logs/…` (Grok Build); override with
`PERSISTMON_LOG_HOST=claude|cursor|grok`. Rotates at ~256 KB to a single `.1` backup.

| Event | Fields | Meaning |
|-------|--------|---------|
| `prompt` | `turn` | turn boundary (Claude Code) |
| `session_start` | — | once per Cursor session |
| `signal` | `actor`, `tools`, `signals[]` | a threshold was crossed; which signal, key and count; `delegated` when a subagent's hand-back made it cross |
| `turn` | `actor`, `tools`, `maxEditsSameFile`, `maxRepeatCmd`, `maxRepeatErr` | per-turn summary — the data to tune thresholds against real sessions |
| `subagent_turn` | same as `turn`, plus `agent`, without `turn` | a subagent's close, summarised from its own turn |

```
# how many turns crossed a threshold, and which signal fires most
grep '"event":"signal"' .claude/logs/persistence-self-monitoring.jsonl | grep -o '"kind":"[a-z]*"' | sort | uniq -c

# distribution of tool calls per turn (are 30 the right step?)
grep '"event":"turn"' .claude/logs/persistence-self-monitoring.jsonl | grep -o '"tools":[0-9]*' | sort -t: -k2 -n | uniq -c
```

## References

Inspiration for the design, or evidence that the problem exists; none of these tested this plugin. The full map, with the role of each reference, is in [docs/RESEARCH.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/RESEARCH.md); measured results are in [docs/EVIDENCE.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/EVIDENCE.md).

- Carver, C. S., Scheier, M. F. (1990). Origins and functions of positive and negative affect: A control-process view. *Psychological Review*, 97. [doi:10.1037/0033-295X.97.1.19](https://doi.org/10.1037/0033-295X.97.1.19)
- Arkes, H. R., Blumer, C. (1985). The psychology of sunk cost. *Organizational Behavior and Human Decision Processes*, 35. [doi:10.1016/0749-5978(85)90049-4](https://doi.org/10.1016/0749-5978(85)90049-4)
- Zhong, Z., Raghunathan, A., Carlini, N. (2025). ImpossibleBench: Measuring LLMs' Propensity of Exploiting Test Cases. [arXiv:2510.20270](https://arxiv.org/abs/2510.20270)

## Layout

```
.plugin/plugin.json                 # Agent Plugins manifest (portable core: skill only; not at the root - see the repository README)
.claude-plugin/plugin.json          # Claude Code manifest
.codex-plugin/plugin.json           # Codex manifest (skills: ./skills, hooks: ./hooks/hooks.json)
.cursor-plugin/plugin.json          # Cursor manifest (skills: ./skills, hooks: ./cursor/hooks.json)
assets/                            # plugin mark: SVG (Cursor marketplace logo; shown at the top of this README) and a 512 px PNG of it (Claude directory icon)
skills/persistence-self-monitoring/SKILL.md
hooks/hooks.json                    # Claude Code + Codex: SessionStart(resume|compact), SubagentStart, UserPromptSubmit, PostToolUse (all), Stop, SubagentStop, SessionEnd
hooks/persist-prompt.js
hooks/persist-observe.js
hooks/persist-stop.js               # Stop and SubagentStop: the turn's summary, to the opt-in log
hooks/persist-subagent-start.js     # a subagent, which has no prompt of its own, gets the load at its start
hooks/persist-session-start.js      # a compacted session loads the discipline again; a resumed one keeps it
hooks/persist-session-end.js
cursor/hooks.json                   # Cursor: sessionStart, postToolUse, postToolUseFailure, afterAgentResponse
cursor/persist-session-start.js   # also sweeps aged state (Cursor has no session-end event)
cursor/persist-observe-cursor.js
cursor/persist-response-cursor.js
lib/signals.js                      # the counters + thresholds (host-neutral)
lib/messages.js                     # reminder texts shared by both adapters
lib/fail.js                         # did a shell output look like a failure? line rules, no bare "error"/"failed" (per-plugin copy)
lib/state.js                        # per-session turn state (<temp>/3dgiordano-agent-plugins[-<uid>]/); lockfile-guarded update(); sweep() drops its files older than seven days
lib/host.js                         # cwdOf(): the project dir from the event, else the host env var, else null
lib/log.js                          # opt-in logger (per-plugin copy; plugins are self-contained)
```

On any other Agent Skills / Agent Plugins host the skill loads on its own; the
thresholds are listed in it so the agent can apply them by hand.

Install instructions are in the [repository README](https://github.com/3dgiordano/agent-plugins/blob/main/README.md).
