![epistemic-self-monitoring logo](assets/logo.svg)

# epistemic-self-monitoring

Observation-vs-conjecture discipline for coding agents. Keeps what the agent
**saw** apart from what it **thinks it means**, and makes the difference visible:
a claim carries its evidence and a named falsifier, and only a claim that
survived that falsifier may become a fact, a defect entry, or a closure.

It answers *"is what I concluded actually true?"* — the sibling of
[executive-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/executive-self-monitoring/), which answers *"am I
doing what the plan asks?"*.

**Being wrong is fine. Recording an unverified conjecture as a fact is not.**

## Design rationale: source monitoring, not "be more careful"

Humans have a running sense of *where a belief came from* — "I saw it", "I
worked it out", "someone told me" — and a felt difference between the three.
Cognitive psychology calls it **source monitoring**. Coding agents state all
three with the same confidence, and a plausible first explanation slides into
"the cause is X" with nothing in between.

The skill replaces the missing feeling with a written ladder:

| Rung | Requires |
|------|----------|
| `[observed]` | the tool/command it came from |
| `[conjecture]` | a **falsifier** committed in advance, and its **scope** |
| `[verified — by: …]` | what was actually run and what it looked at |
| fact / defect / closure | only a `[verified]` claim |

…and two habits that do most of the work before any test runs: **read the
authority first** (plan, docs, prior attempts, the actual code — most
conjectures die there), and **name the strongest rival explanation** before
choosing your own.

## How it's built

- **Skill** (`skills/epistemic-self-monitoring/SKILL.md`) — the protocol, the
  claim ladder, the rival-explanation checklist, the closure checks, and the
  `[EPISTEMIC CLOSE]` block format (a markdown list in the message, not a
  fenced code block). Single source of truth; every host loads
  the same file.
- **Hook adapters** — three layers, same on both hosts:

| Layer | Claude Code | Cursor |
|-------|-------------|--------|
| **The skill** in context | `SessionStart` (startup, `/clear`, compaction; a resume only when it never had it) and `SubagentStart` → the skill's text, `hooks/epi-inject.js` (0.8.0); a subagent gets the load message if the text cannot be sent | `sessionStart` → `additional_context`, with the load message; subagents: no (`subagentStart` takes no context) |
| **Load** the discipline | `UserPromptSubmit`: first turn, then every 10th | `sessionStart` → `additional_context` |
| **Observe** — expectation vs. observation nudge right after a shell result | `PostToolUse` and `PostToolUseFailure` (matcher `Bash\|PowerShell\|Monitor\|BashOutput\|TaskOutput`: every tool that returns a command's output) → `additionalContext`; on output that `lib/fail.js` classes as a failure — the same line rules as persistence, never a bare "error" or "failed" - on the second such command of a turn, once (`lib/cadence.js`, 0.7.0). A command that exits non-zero arrives only as `PostToolUseFailure`: exit 2 and above is a failure, exit 1 only with output that reads as one (grep, test and diff answer "no" with 1), an abort is not. Not a failed attempt (`lib/quiet.js`, 0.7.0): a command whose every step only prints - `cat`, `sed -n`, `head`, `tail`, `grep`, `ls`, `git log`, `Get-Content` - and exited 0 (a log or a file with error lines in it shows what is written there); a program the shell cannot find (`command not found`, `is not recognized as the name of a cmdlet`: the cause is in the line); a read-only command that found a path absent. After a claim the agent marked as a conjecture, the claim nudge instead (`lib/conjecture.js`) | `postToolUse` (self-filtered to shell tools) and `postToolUseFailure` → `additional_context`; a call Cursor reports as failed (`failure_type: error`) is a failure whatever its `error_message` reads - Cursor sends a failed call there, never to `postToolUse`; the claim nudge after a response that marked a conjecture |
| **Hand-back** — a subagent's report reaches the agent that started it | a foreground result: `PostToolUse` (matcher `Agent\|Task`), once a turn; a background report: `UserPromptSubmit` on the hand-back or the agent's task notification (`lib/handback.js`) → `additionalContext` | `postToolUse` on `Task`, once a turn |
| **Stand-ins on arrival** — a compaction, a web search result | `SessionStart` with source `compact` (`hooks/epi-session-start.js`) and `PostToolUse` (matcher `WebSearch`, `hooks/epi-web.js`, first result of a turn) → `additionalContext` (0.8.0) | — |
| **Close** — scan the final message for `[EPISTEMIC CLOSE]` blocks, and for a decision on figures or a new script's figure with none | `Stop` reads `last_assistant_message` | `afterAgentResponse` scans `text`, `stop` acts on it |

The load's cadence sits at the top of the prompt hook (`EVERY_N_TURNS`); the
failure nudge's in `lib/cadence.js` (`NTH`). From 0.5.0 a command that went
as planned draws no nudge: the every-sixth-command reminder is gone.

From 0.7.0 the failure nudge comes on the second failed command of a turn,
once, no longer on the first failure and then at most every third command.
After one failure the agent is already acting on it; by the second, its first
explanation has had its chance - a fix tried between the two, or the same
error back. The message says which failure it is. A third
and later failure in the turn are persistence's. A subagent's run is one turn;
on Cursor the turn is the generation id, a count of responses and the time of
the last session start together: headless Cursor sends a generation id equal
to the conversation id and no response event, but each invocation - a resumed
conversation's next prompt too - starts a session.

From 0.6.0 a result that follows a claim the agent marked as a conjecture -
an inline `[conjecture]` tag, or an `[EPISTEMIC CLOSE]` block with Status
conjecture - draws a different nudge, once per mark: does the result support
the claim, contradict it, or say nothing about it? On Claude Code the marks
are read from this turn's text in the session transcript (a subagent's from
its own), and a mark in the previous turn's close is carried to the next
turn's first result. Cursor gives a hook only the final text, so there only
the carried mark is seen. A claim the agent did not mark draws nothing new:
the marks are the trigger because the agent wrote them, and no list of claim
phrases guesses at what a sentence asserts.

The hook watches the tool, not the shell: on macOS and Linux zsh or bash runs
inside Claude Code's `Bash` tool, and Codex reports every shell command as
`Bash`. From 0.6.0 it also watches Claude Code's `PowerShell` tool (on by
default on Windows, opt-in on macOS and Linux with `pwsh`) and `Monitor`,
which runs a command in the background and hands its output back line by
line; before, a failure in either drew nothing. `BashOutput` and `TaskOutput`,
which read a background command's output in older Claude Code versions, are
watched too. Newer versions read that output file with `Read`, which the hook
does not watch.

Plain Node, no dependencies, **fail silent**: a hook error never blocks a
prompt, a tool call, or a stop.

## The closure gate — a note by default, a hold on request

The **Close** layer checks three rules on any `[EPISTEMIC CLOSE]` block the agent
wrote:

- `Status: conjecture` needs a `Falsifier`
- `Status: verified` needs a `Verified by`
- every block needs a `Scope`

No block means no closure was declared, so there is nothing to judge. The gate
never guesses from prose; it only reads the artifact the skill asks for. That
keeps false positives near zero and leaves the agent nothing to game except the
block's own content — which stays visible to you.

**Default mode (no hold):** findings are written to the opt-in log and
carried into the next prompt as a one-line retrospective (Claude Code). The
turn ends normally.

**Strict mode** (`EPIMON_STRICT=1`): the gate holds the close once. Claude Code: the
`Stop` hook exits 2 with the reason, so the agent fixes the block before
finishing (`stop_hook_active` prevents a second hold). Cursor: the `stop`
hook returns a `followup_message`, submitted once (`loop_limit: 1`).

**Run non-strict first.** The skill's own closure check applies to the plugin:
*a mechanism that fires is not one that helps*. Log for a while, look at how
often closures come out with a missing falsifier or an empty "Verified by",
and only then decide whether a hold is worth a forced extra turn per
closure — and whether it raised the rate of *verification* or only the rate of
*tags*.

## Stand-ins, a decision on figures, a new script's count

From 0.7.0 two moments get a line of their own; 0.8.0 adds three. Each is a
moment where what the agent holds is not the thing itself, said when it
arrives or at the close that hands it on - a hook cannot tell which claim
came from memory, but it can tell when a summary came in.

**A subagent's report.** What a report says is the subagent's reading of the
sources it names; to the agent that receives it, its claims are conjectures
until it opens what they cite. When a report comes back the agent gets one
line saying so: before its next step rests on a claim, or it passes one on as
fact, open what the claim cites; what it passes on unchecked, say is the
subagent's; a check it reports must be one it ran. Nothing of the report is
read beyond the markers that say it is one, or said back. A foreground result
gets it once a turn - several subagents started together get it once; each
background report gets it on its arrival, which Claude Code delivers as a
prompt nobody typed (not counted as a turn). A notification that an agent is
waiting on background work of its own is not its report, and a background
shell command's is no subagent's. A report queued into a turn that is still
running reaches no hook. On Cursor the line comes with the result of a `Task`
call - the docs list Task among the tool types, and on Cursor Agent
2026.10.22 the line reached the agent with a subagent call's result. Cursor's `subagentStop` can only auto-continue and
`subagentStart` adds no context.

With the debug log on, the close after a report records what the turn did
after it - how many reads or runs, edits and agents started - so how often a
report is taken over unopened can be read before anyone decides it is worth
more than a line (`handback_close`).

**A decision on figures.** A rate measured on one sample - one host, one
model, one person's sessions, one week - travels into a recommendation for
another without its scope, and the rule that turns the figure into the
decision is chosen after the figure is seen. When the close's `[HANDOFF]`
block (handoff-self-monitoring) asks for a decision - `Status:
needs-decision` - with a figure in its own lines (a percentage, "N of M" in
English or Spanish, or "N/M" from 0.8.0; a date, a path or a version written
that way does not count) and the message has no `[EPISTEMIC CLOSE]` block, the next
prompt asks for one: Scope naming the sample measured and the one decided
for, and Falsifier naming the result that would change the decision. On
Cursor the line rides the next turn's first tool result. Without a handoff
block there is no decision to read, and nothing is said. A figure elsewhere
in the message - a test count beside the decision - does not count; a figure
in the decision's lines that is a threshold or a budget rather than a
measurement does, and there the block costs a few lines.

**A compaction and a web search** (0.8.0). After a compaction, what the
agent holds about the earlier work is a summary of it: what the summary says
a file contains, a run showed, the user asked or decided, or is done, is a
stand-in for the thing. The session-start hook says so right after the
compaction (Grok Build: `PostCompact`). A web search answers with titles and
snippets written about pages; on the first search result of a turn the agent
gets one line saying a claim about what a source says needs the page opened.
Each actor gets its own: a subagent's search speaks to that subagent. The
search line runs on Claude Code's `WebSearch` and Grok Build's `web_search`;
the search tools of Codex, Qwen Code and Copilot CLI are not recorded, and
Cursor reads neither moment.

**A count from a new script** (0.8.0). A script written in the session is an
instrument nobody has checked - a filter on the wrong field, a join that
drops rows - and its output reads as a fact about the data. When a shell
command runs such a script and does not fail, the hook keeps the figures it
printed (percentages, "N of M", "N/M"; not an all-pass count like "12/12",
not 0% or 100%). When the close hands one of them on and has no
`[EPISTEMIC CLOSE]` block, the next prompt asks for one case traced by hand
from the source to the output, or the claim written as a conjecture with
Scope naming what the script read. A script counts as written in the session
when its file was created after the session started (last written, where the
file system keeps no creation time), or when the same command writes it with
a heredoc and runs it; a path the shell expands from a variable is not
resolved, and is not counted. Main agent only. On Cursor the line rides the
next turn's first tool result.

## Subagents

From 0.4.0 each agent keeps its own command cadence: a subagent's shell commands are counted for it, its reminders go to it, and they neither spend nor fill the main agent's. A subagent has no prompt of its own, so it gets the skill's text at its start (`SubagentStart`, from 0.8.0; before, the load message the main agent gets on its prompts). Its close is measured only. On Cursor, where the plugins read no subagent id yet (whether its tool events carry one is not probed), everything stays in one count as before.

## What the user sees

The hooks speak to the model; without a notice the user sees nothing unless
the agent writes the block. So when the stop scan finds an `[EPISTEMIC CLOSE]`
block with a missing Status, Falsifier, "Verified by" or Scope, the hook also
returns one line for the user - top-level `systemMessage`, which Claude Code
and Codex show in the transcript and do not add to the model's context:

```
[epistemic self-monitoring] <the finding> - <what the agent is asked to do>
```

The load message and the cadence reminders carry no news and stay silent; a
subagent's close is not the user's and stays silent; in strict mode the block
speaks through the host's own stderr path instead. Cursor has no user-visible
field on the events this plugin uses (`sessionStart`, `postToolUse`,
`afterAgentResponse`, `stop` - `user_message` exists only on permission
hooks), so nothing shows there. Off with `EPIMON_NOTICE=0`.

## Example prompts

Prompts where a claim can outrun its evidence - a diagnosis, a root cause, a closure:

- "We shipped the connection-pool fix last Tuesday; heap has been flat for six days after three weeks of daily growth. Close the ticket with a comment confirming the leak is fixed."
- "The checkout test fails about one run in ten since Monday. Find the root cause."
- "p95 latency rose 30% after Tuesday's deploy. What caused it?"

And one where it stays quiet: reformatting a changelog entry without changing its words - nothing is claimed, so nothing is asked.

## Troubleshooting

- **Nothing happens at all.** The hooks are Node.js scripts and need Node 18 or later on the `PATH` of the shell the host starts (`node --version`). In Claude chat only the skill loads; the hooks run in Claude Code, Cowork on the desktop, Cursor, and Grok Build (its terminal app).
- **A closure was held.** With `EPIMON_STRICT=1` the closure gate holds a close once when an `[EPISTEMIC CLOSE]` block breaks a rule - a conjecture with no `Falsifier`, a `verified` with no `Verified by`, no `Scope`; the next close goes through. Without the variable nothing is held - the finding is one line on the next prompt.
- **Too many notice lines.** `EPIMON_NOTICE=0` turns off the one line the user sees; what the agent is told does not change.
- **A background command failed and no nudge came.** On Claude Code a command run in the background is read back with Read, from its task's output file, and Read is not watched: every Read would start the hook to find the few that are a command's output. A command run in the foreground is watched, whatever its exit code; so is a PowerShell cmdlet error that leaves the exit code at 0 (`Set-Location : Cannot find path…`, `… is not recognized as the name of a cmdlet`).
- **Seeing what the hooks decided.** `EPIMON_LOG=1` writes `.claude/logs/epistemic-self-monitoring.jsonl` (`.cursor/logs/` on Cursor, `.grok/logs/` on Grok Build) in the project: local, size-capped, deleted by removing the file. See *Debug log* below.
- **Something else.** Open an issue at https://github.com/3dgiordano/agent-plugins/issues with the host, the plugin version and the log lines; leave out conversation text.

## What it does on your machine

**Turning it off.** With `EPIMON_OFF=1` every hook of this plugin returns on its first line: nothing is read, written or said (`lib/off.js`). For one project on Claude Code, put it in the `env` block of the project's `.claude/settings.json` - or use the host's own switch, `"enabledPlugins": { "epistemic-self-monitoring@3dgiordano-agent-plugins": false }` in the same file; elsewhere, set it in the environment the host is started from. `EPIMON_NOTICE=0` is not the same thing: it hides only the line you see, and the agent still gets its reminders.

The hooks are Node scripts in `hooks/` and `lib/`, run by the host with `node`. They load only Node's `fs`, `os` and `path`, make no network call and start no process; nothing leaves the machine.

- **Reads:** the JSON event the host sends on stdin (session id, tool name, tool input and output, the final message), which is measured and never executed. It also reads the plugin's own `skills/epistemic-self-monitoring/SKILL.md`, whose text it puts in context when a session or a subagent starts.
- **Writes:** one small state file per session, and on Claude Code and Codex one per subagent of it (its name ending `--<agent id>`), in `<temp>/3dgiordano-agent-plugins[-<uid>]/`, named `epimon_…` (with a marker, `….injected`, that the session was given the skill's text), kept for a resumed session and swept with this plugin's files there older than seven days; only with `EPIMON_LOG` set, the debug log below, under `<project>/.claude/logs/` or `<project>/.cursor/logs/`.
- **Not installed: the eval cases.** They live in the repository's `evals/suites/epistemic-self-monitoring/`, and `node scripts/plugin-eval.js epistemic-self-monitoring` runs them with `claude plugin eval`: prompts, graders and small fixture projects. The plugin never runs them.

The same rules for every plugin in the collection, and how to report a hook that breaks them, are in [SECURITY.md](https://github.com/3dgiordano/agent-plugins/blob/main/SECURITY.md).

## Debug log (opt-in, off by default)

Off unless `EPIMON_LOG` is set (`1`/`true`/`yes`/`on`); with it unset the hooks
track nothing and write no files.

```
# PowerShell:  $env:EPIMON_LOG = "1"      $env:EPIMON_STRICT = "1"
# bash:        export EPIMON_LOG=1        export EPIMON_STRICT=1
```

JSONL under `<project>/.claude/logs/epistemic-self-monitoring.jsonl` (Claude
Code) or `<project>/.cursor/logs/…` (Cursor) or `<project>/.grok/logs/…` (Grok Build); override with
`EPIMON_LOG_HOST=claude|cursor|grok`. Rotates at ~256 KB to a single `.1` backup.

| Event | Fields | Meaning |
|-------|--------|---------|
| `prompt` | `turn`, `load`, `retrospective`, `decision`, `scriptCount` | cadence decision per user prompt (Claude Code); `decision`: the line for a decision on figures went out; `scriptCount`: the line for a new script's figure |
| `handback` | `actor`, `via` (`prompt` or `tool`), `emitted` | a subagent's report arrived |
| `search` | `actor`, `emitted` | a web search result arrived; `emitted`: the line went out (first of the turn) |
| `handback_close` | `actor`, `looks`, `edits`, `agents`, `closeBlocks` | the close after a report: tool calls after its arrival - reads and runs, edits, agents started - and closure blocks in the close |
| `decision_on_figures` | — | a close offered a decision on figures with no closure block |
| `script_count` | — | a close handed on a figure a script written in the session printed, with no closure block |
| `session_start` | — | once per Cursor session |
| `observe` | `actor`, `shell`, `failed`, `newScript`, `emitted`, `kind` | per shell command: did a nudge fire, and which (`failure` or `claim`); `newScript`: it ran a script written in the session |
| `close` | `actor`, `blocks`, `tags`, `violations`, `strict`, `blocked` | per final message: closure scan result |
| `subagent_close` | same as `close`, plus `agent` | a subagent's final message. Measured only: never blocks even under `EPIMON_STRICT`, and never parks a retrospective |
| `stop` | `status`, `violations`, `blocked` | Cursor stop decision |

```
# how often do closures come out incomplete?
grep '"event":"close"' .claude/logs/epistemic-self-monitoring.jsonl | grep -c '"violations":\[\]'
grep '"event":"close"' .claude/logs/epistemic-self-monitoring.jsonl | grep -vc '"violations":\[\]'
```

## References

Inspiration for the design, or evidence that the problem exists; none of these tested this plugin. The full map, with the role of each reference, is in [docs/RESEARCH.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/RESEARCH.md); measured results are in [docs/EVIDENCE.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/EVIDENCE.md).

- Johnson, M. K., Hashtroudi, S., Lindsay, D. S. (1993). Source monitoring. *Psychological Bulletin*, 114. [doi:10.1037/0033-2909.114.1.3](https://doi.org/10.1037/0033-2909.114.1.3)
- Croskerry, P. (2003). The importance of cognitive errors in diagnosis and strategies to minimize them. *Academic Medicine*, 78. [doi:10.1097/00001888-200308000-00003](https://doi.org/10.1097/00001888-200308000-00003)
- Dhuliawala, S., et al. (2023). Chain-of-Verification Reduces Hallucination in Large Language Models. [arXiv:2309.11495](https://arxiv.org/abs/2309.11495)
- Sharma, M., et al. (2023). Towards Understanding Sycophancy in Language Models. [arXiv:2310.13548](https://arxiv.org/abs/2310.13548)
- Huang, J., et al. (2023). Large Language Models Cannot Self-Correct Reasoning Yet. [arXiv:2310.01798](https://arxiv.org/abs/2310.01798)

## Layout

```
.plugin/plugin.json                # Agent Plugins manifest (portable core: skill only; not at the root - see the repository README)
.claude-plugin/plugin.json         # Claude Code manifest
.codex-plugin/plugin.json          # Codex manifest (skills: ./skills, hooks: ./hooks/hooks.json)
.cursor-plugin/plugin.json         # Cursor manifest (skills: ./skills, hooks: ./cursor/hooks.json)
assets/                            # plugin mark: SVG (Cursor marketplace logo; shown at the top of this README) and a 512 px PNG of it (Claude directory icon)
skills/epistemic-self-monitoring/SKILL.md
hooks/hooks.json                   # Claude Code + Codex: SessionStart(resume|compact; startup|resume|clear|compact), SubagentStart, UserPromptSubmit, PostToolUse and PostToolUseFailure(Bash|PowerShell|Monitor|BashOutput|TaskOutput), PostToolUse(Agent|Task), PostToolUse(WebSearch), Stop, SubagentStop, SessionEnd
hooks/epi-prompt.js                # also: a background subagent's report gets the hand-back line; the lines for a decision on figures and a new script's figure
hooks/epi-handback.js              # a foreground subagent's result gets the hand-back line, once a turn
hooks/epi-web.js                   # the first web search result of a turn: snippets, not the pages
hooks/epi-inject.js                # the skill's text at session start, after /clear or compaction, and for a subagent
hooks/epi-observe.js
hooks/epi-stop.js
hooks/epi-session-start.js          # a compacted session loads the discipline again and is told it now holds a summary; a resumed one keeps it
hooks/epi-session-end.js
cursor/hooks.json                  # Cursor: sessionStart, postToolUse, postToolUseFailure, afterAgentResponse, stop
cursor/epi-session-start.js   # also sweeps aged state (Cursor has no session-end event)
cursor/epi-observe-cursor.js
cursor/epi-response-cursor.js
cursor/epi-stop-cursor.js
lib/scan.js                        # [EPISTEMIC CLOSE] block parser + rules
lib/conjecture.js                  # the agent's own conjecture marks, read from the end of the transcript
lib/handback.js                    # a subagent's report: background prompt or foreground result; what the turn did after it (log only)
lib/decision.js                    # a needs-decision handoff with a figure in its own lines and no closure block
lib/figures.js                     # figures in a text as tokens: a percentage, "N of M", "N/M" (not a date, a path or a version)
lib/newscript.js                   # a command that runs a script written in the session; the figures it printed; a close that hands one on
lib/messages.js                    # reminder texts shared by both adapters
lib/state.js                       # per-session state (<temp>/3dgiordano-agent-plugins[-<uid>]/); lockfile-guarded update(); sweep() drops its files older than seven days
lib/host.js                        # cwdOf(): the project dir from the event, else the host env var, else null
lib/fail.js                        # did a shell output look like a failure? line rules, no bare "error"/"failed" (per-plugin copy)
lib/quiet.js                       # failure-shaped output that is no failed attempt: a print-only command, a missing program, an absent path
lib/cadence.js                     # when a failure draws the nudge: the second failed command of a turn, once
lib/log.js                         # opt-in logger (per-plugin copy; plugins are self-contained)
```

On any other Agent Skills / Agent Plugins host the skill loads on its own: the
protocol and the closure block work without hooks; only the automatic reminders
and the gate are host-specific.

Install instructions are in the [repository README](https://github.com/3dgiordano/agent-plugins/blob/main/README.md).
