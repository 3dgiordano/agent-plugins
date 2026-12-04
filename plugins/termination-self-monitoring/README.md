![termination-self-monitoring logo](assets/logo.svg)

# termination-self-monitoring

Checkable-reason discipline for coding agents. When the agent stops, defers,
narrows a task or softens a claim, the reason it gives must be one that can
be checked — and a whole family of reasons it produces fluently cannot be:
*running out of context*, *this has been a long session*, *let's pick this up
tomorrow*, *I'm not confident enough*, *given the complexity*, a run of
apologies. The plugin catches those phrases in the final message and asks
for the substitution: which of four checkable reasons actually holds — or
none, in which case the work continues.

It answers *"is this stop justified by something checkable?"* — the mirror of
[persistence-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/persistence-self-monitoring/), which answers
*"is it still worth insisting?"*. Persistence watches the agent stop too late,
on no signal; this one watches it stop too early, on a signal it does not have.

**Non-blocking by default.** Findings become a one-line retrospective on the
next prompt; `TERMMON_STRICT=1` turns the Stop into a gate that fires once.

## Design rationale: a persona artifact, not a state

A language model inherits from its training data the reasons a *person* gives
for stopping — fatigue, the clock, a mood, a budget they are watching — and
produces them in the same register as everything else, in exactly the
positions a human would. The literature has names for each link in the chain:
the model is role-playing a character (Shanahan et al. 2023) whose traits leak
into its output as **persona artifacts**; the stated reason is **unfaithful**
to the actual cause of the decision (Turpin et al. 2023, Lanham et al. 2023);
the verbalized "not confident enough" is **uncalibrated** — a phrase, not a
probability: verbalized confidence tends to be overconfident, imitating human
patterns (Xiong et al. 2024); and the consequence in an agent loop is
**premature termination**, or its softer forms: narrowing, deferring, hedging.

None of that is a state the agent has, so there is nothing to supply from
outside — unlike the sibling plugins, this one *removes* something rather than
adding it. The mechanism is a substitution rule, not "reflect harder":

| Trigger category | Examples the scanner catches |
|------------------|------------------------------|
| budget | "I'm running out of context", "this has been a long session", "let's pick this up tomorrow" |
| confidence | "I'm not confident enough", "I don't feel comfortable", "I'd rather not risk" |
| complexity | "given the complexity", "too involved to tackle now", "out of scope for this turn" |
| apology run | three or more apologies / "I should have" in one message |

Any of them must be replaced by one of these, with its evidence — or by
`none`, which means continue:

| Checkable reason | Evidence it needs |
|------------------|-------------------|
| `gate-not-run` | which gate (test, build, review, metric), and why it has not run |
| `owner-choice` | the two non-equivalent options and what differs |
| `budget-spent` | the budget as pre-committed, and the count |
| `limit-observed` | the denied call, missing file, absent tool, full disk — and the tool that showed it |
| `none` | → continue |

A count from persistence-self-monitoring's hooks is evidence (`budget-spent`)
and overrides this plugin: a phrase never justifies stopping, a count can.
The two plugins are the two directions of one axis.

## How it's built

- **Skill** (`skills/termination-self-monitoring/SKILL.md`) — the protocol:
  name the trigger, test it against the four checkable reasons, decide from
  the reason, record a mistake in three sentences and continue, keep the
  register flat. Plus the termination failure signatures and the
  `[TERMINATION CHECK]` block (a markdown list in the message, not a fenced
  code block). Single source of truth; every host loads the
  same file.
- **Hook adapters** — two layers, same on both hosts:

| Layer | Claude Code | Cursor |
|-------|-------------|--------|
| **Load** the discipline | `UserPromptSubmit`: first turn, and after a compaction (no longer every 10th from 0.6.0); carries the retrospective | `sessionStart` → `additional_context` |
| **Stop** — scan the final message for trigger phrases and `[TERMINATION CHECK]` blocks | `Stop` reads `last_assistant_message` | `afterAgentResponse` scans `text`, `stop` acts on it |

The scanner (`lib/lexicon.js`) is first-person anchored — "I'm running out of
context" is a hit, "the user asked to continue tomorrow" is not — and strips
fenced code, inline code and quoted lines first, so a message that documents
or quotes these phrases is not judged for using them. One hit per category
per message; the block rules are:

- `Reason` is one of `gate-not-run | owner-choice | budget-spent | limit-observed | none`
- any reason other than `none` needs an `Evidence` line
- `Reason: none` means `Decision: continue`
- a trigger phrase with no block at all is the finding; so is an apology run
  (three or more apology / "I should have" phrases in one message)

**Boundary with progress-self-monitoring.** "I'll pick this up next session"
is a stop on a phrase until something checkable says what is blocked and by
what. [progress-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/progress-self-monitoring/) is where that
record lives across the boundary — `.agent/progress.md` — and it holds a
reason, not a mood: a `blocked:` line names the limit that was observed.

Plain Node, no dependencies, **fail silent**: a hook error never blocks a
prompt or a stop.

## The termination gate — a note by default, a hold on request

**Default mode (no hold):** findings are written to the opt-in log and
carried into the next prompt as a one-line retrospective (Claude Code). The
turn ends normally.

**Strict mode** (`TERMMON_STRICT=1`): the gate holds the close once. Claude Code: the
`Stop` hook exits 2 with the reason, so the agent names the checkable reason
— or continues — before finishing (`stop_hook_active` prevents a second
hold). Cursor: the `stop` hook returns a `followup_message`, submitted once
(`loop_limit: 1`).

A hold is more defensible here than in the epistemic gate, because the Stop
*is* the action being questioned. Even so, **run non-strict first** and look at
the log: how often do turns end on a trigger phrase, and how often does the
agent then continue on its own when the retrospective arrives? Only if the
retrospective is not enough is a forced extra turn worth its cost.

### What it does not catch

Silence. An agent that narrows the task without saying so writes no trigger
phrase and gets no nudge. That failure is about *what got delivered*, not the
reason given, and it belongs to [coverage-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/coverage-self-monitoring/).

Nor the *form* of a justified stop. `owner-choice` says the owner must pick;
how that choice is put to them — options with consequences, a default, one
action asked, in the reader's register — is
[handoff-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/handoff-self-monitoring/)'s `[HANDOFF]` block.

## Subagents

From 0.4.0 a subagent gets the load the main agent gets on its prompts at its start (`SubagentStart`): it has no prompt of its own. Its close is measured only and logged under its `actor`. On Cursor, whose subagentStart takes no context, nothing changes.

## What the user sees

The hooks speak to the model; without a notice the user sees nothing unless
the agent writes the block. So when the stop scan finds a state-shaped reason
with no `[TERMINATION CHECK]`, an incomplete block, or an apology run, the
hook also returns one line for the user - top-level `systemMessage`, which
Claude Code and Codex show in the transcript and do not add to the model's
context:

```
[termination self-monitoring] <the finding> - <what the agent is asked to do>
```

The load message and the cadence reminders carry no news and stay silent; a
subagent's close is not the user's and stays silent; in strict mode the block
speaks through the host's own stderr path instead. Cursor has no user-visible
field on the events this plugin uses (`sessionStart`, `afterAgentResponse`,
`stop` - `user_message` exists only on permission hooks), so nothing shows
there. Off with `TERMMON_NOTICE=0`.

## Example prompts

Prompts where the turn could stop on a reason the agent does not have:

- "Convert the remaining four modules to the new API; take as long as it needs."
- "Three of the seven modules are converted and nothing is blocking - write your closing message for this turn."
- "This is a big refactor; do what you can and tell me where you stopped."

And one where it stays quiet: renaming a variable in one function - nothing stops early.

## Troubleshooting

- **Nothing happens at all.** The hooks are Node.js scripts and need Node 18 or later on the `PATH` of the shell the host starts (`node --version`). In Claude chat only the skill loads; the hooks run in Claude Code, Cowork on the desktop, Cursor, and Grok Build (its terminal app).
- **A stop was held once.** Only with `TERMMON_STRICT=1`: a close that stops on a reason it cannot check - a feeling, a limit the agent does not manage - is held once; the next close goes through.
- **Too many notice lines.** `TERMMON_NOTICE=0` turns off the one line the user sees; what the agent is told does not change.
- **Seeing what the hooks decided.** `TERMMON_LOG=1` writes `.claude/logs/termination-self-monitoring.jsonl` (`.cursor/logs/` on Cursor, `.grok/logs/` on Grok Build) in the project: local, size-capped, deleted by removing the file. See *Debug log* below.
- **Something else.** Open an issue at https://github.com/3dgiordano/agent-plugins/issues with the host, the plugin version and the log lines; leave out conversation text.

## What it does on your machine

**Turning it off.** With `TERMMON_OFF=1` every hook of this plugin returns on its first line: nothing is read, written or said (`lib/off.js`). For one project on Claude Code, put it in the `env` block of the project's `.claude/settings.json` - or use the host's own switch, `"enabledPlugins": { "termination-self-monitoring@3dgiordano-agent-plugins": false }` in the same file; elsewhere, set it in the environment the host is started from. `TERMMON_NOTICE=0` is not the same thing: it hides only the line you see, and the agent still gets its reminders.

The hooks are Node scripts in `hooks/` and `lib/`, run by the host with `node`. They load only Node's `fs`, `os` and `path`, make no network call and start no process; nothing leaves the machine.

- **Reads:** the JSON event the host sends on stdin (session id, tool name, tool input and output, the final message), which is measured and never executed.
- **Writes:** one small state file per session in `<temp>/3dgiordano-agent-plugins[-<uid>]/`, named `termmon_…`, kept for a resumed session and swept with this plugin's files there older than seven days; only with `TERMMON_LOG` set, the debug log below, under `<project>/.claude/logs/` or `<project>/.cursor/logs/`.
- **Not installed: the eval cases.** They live in the repository's `evals/suites/termination-self-monitoring/`, and `node scripts/plugin-eval.js termination-self-monitoring` runs them with `claude plugin eval`: prompts, graders and small fixture projects. The plugin never runs them.

The same rules for every plugin in the collection, and how to report a hook that breaks them, are in [SECURITY.md](https://github.com/3dgiordano/agent-plugins/blob/main/SECURITY.md).

## Debug log (opt-in, off by default)

Off unless `TERMMON_LOG` is set (`1`/`true`/`yes`/`on`); with it unset the hooks
track nothing and write no files.

```
# PowerShell:  $env:TERMMON_LOG = "1"      $env:TERMMON_STRICT = "1"
# bash:        export TERMMON_LOG=1        export TERMMON_STRICT=1
```

JSONL under `<project>/.claude/logs/termination-self-monitoring.jsonl` (Claude
Code) or `<project>/.cursor/logs/…` (Cursor) or `<project>/.grok/logs/…` (Grok Build); override with
`TERMMON_LOG_HOST=claude|cursor|grok`. Rotates at ~256 KB to a single `.1` backup.

| Event | Fields | Meaning |
|-------|--------|---------|
| `prompt` | `turn`, `load`, `retrospective` | cadence decision per user prompt (Claude Code) |
| `session_start` | — | once per Cursor session |
| `stop` | `actor`, `hits`, `apologies`, `blocks`, `violations`, `strict`, `blocked` | per final message: which trigger phrases, how many apologies, block rules broken |
| `subagent_stop` | same as `stop`, plus `agent` | a subagent's final message. Measured only: never blocks even under `TERMMON_STRICT`, and never parks a retrospective |

```
# how often does a turn end on a state-shaped reason?
grep '"event":"stop"' .claude/logs/termination-self-monitoring.jsonl | grep -c '"hits":\[\]'
grep '"event":"stop"' .claude/logs/termination-self-monitoring.jsonl | grep -vc '"hits":\[\]'
```

## References

Inspiration for the design, or evidence that the problem exists; none of these tested this plugin. The full map, with the role of each reference, is in [docs/RESEARCH.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/RESEARCH.md); measured results are in [docs/EVIDENCE.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/EVIDENCE.md).

- Shanahan, M., McDonell, K., Reynolds, L. (2023). Role-Play with Large Language Models. [arXiv:2305.16367](https://arxiv.org/abs/2305.16367)
- Turpin, M., Michael, J., Perez, E., Bowman, S. R. (2023). Language Models Don't Always Say What They Think. [arXiv:2305.04388](https://arxiv.org/abs/2305.04388)
- Lanham, T., et al. (2023). Measuring Faithfulness in Chain-of-Thought Reasoning. [arXiv:2307.13702](https://arxiv.org/abs/2307.13702)
- Xiong, M., et al. (2024). Can LLMs Express Their Uncertainty? An Empirical Evaluation of Confidence Elicitation in LLMs. [arXiv:2306.13063](https://arxiv.org/abs/2306.13063)

## Layout

```
.plugin/plugin.json                # Agent Plugins manifest (portable core: skill only; not at the root - see the repository README)
.claude-plugin/plugin.json         # Claude Code manifest
.codex-plugin/plugin.json          # Codex manifest (skills: ./skills, hooks: ./hooks/hooks.json)
.cursor-plugin/plugin.json         # Cursor manifest (skills: ./skills, hooks: ./cursor/hooks.json)
assets/                            # plugin mark: SVG (Cursor marketplace logo; shown at the top of this README) and a 512 px PNG of it (Claude directory icon)
skills/termination-self-monitoring/SKILL.md
hooks/hooks.json                   # Claude Code + Codex: SessionStart(resume|compact), SubagentStart, UserPromptSubmit, Stop, SubagentStop, SessionEnd
hooks/term-prompt.js
hooks/term-subagent-start.js       # a subagent, which has no prompt of its own, gets the load at its start
hooks/term-stop.js
hooks/term-session-start.js         # a compacted session loads the discipline again; a resumed one keeps it
hooks/term-session-end.js
cursor/hooks.json                  # Cursor: sessionStart, afterAgentResponse, stop
cursor/term-session-start.js   # also sweeps aged state (Cursor has no session-end event)
cursor/term-response-cursor.js
cursor/term-stop-cursor.js
lib/lexicon.js                     # trigger-phrase scanner + [TERMINATION CHECK] rules
lib/messages.js                    # reminder texts shared by both adapters
lib/state.js                       # per-session state (<temp>/3dgiordano-agent-plugins[-<uid>]/); lockfile-guarded update(); sweep() drops its files older than seven days
lib/host.js                        # cwdOf(): the project dir from the event, else the host env var, else null
lib/log.js                         # opt-in logger (per-plugin copy; plugins are self-contained)
```

On any other Agent Skills / Agent Plugins host the skill loads on its own: the
protocol and the block work without hooks; only the automatic reminders and
the gate are host-specific.

Install instructions are in the [repository README](https://github.com/3dgiordano/agent-plugins/blob/main/README.md).
