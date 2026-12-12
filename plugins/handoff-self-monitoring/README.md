![handoff-self-monitoring logo](assets/logo.svg)

# handoff-self-monitoring

Structured-handoff discipline for AI agents. At the end of a turn the
agent knows where the work stands, what the problem is and what the owner has
to decide — and writes a close in the register of its own trace: paths,
identifiers, what it ran, ending where the work ended. The reader, who has the
message and not the trace, cannot tell what to decide or what to do next. The
plugin anchors the close to a `[HANDOFF]` block modelled on the handoff
protocols of nursing, aviation and medicine — status first, the situation in
the reader's terms, the fork as options with a default, one action asked of
the reader — puts that format in front of the agent at the moment the turn
starts to look finished, and flags a final message that names a decision
without handing it off.

It answers *"can the reader act on what I wrote?"* — the transmission side of
[epistemic-self-monitoring](https://github.com/3dgiordano/agent-plugins/tree/main/plugins/epistemic-self-monitoring/), which answers *"is
what I concluded true?"*. Knowing and having transmitted are two functions;
this one covers the second.

**Never blocking.** Findings become a one-line retrospective on the next
prompt; `HANDMON_STRICT=1` turns the Stop into a gate that holds a close once.
A close with options stands: you choose. Only in a session nobody attends (a
headless or scheduled run) is a `needs-decision` close held once, so that its
Default is taken, and so is a `blocked` close in a turn whose search found
nothing; the agent is told why and keeps working.

## Design rationale: a handoff protocol, not "explain better"

The failure has three names in the literature. The **curse of knowledge**
(Camerer, Loewenstein & Weber 1989) and the **expert blind spot**: whoever
already has the full trace cannot see which parts are opaque to someone who
only has the message — every identifier the agent uses in its close is
transparent to it because it just saw it. The **illusion of transparency**
(Gilovich, Savitsky & Medvec 1998): the speaker overestimates how much of its
internal state reads through — the agent *has* the decision clear, and
assumes naming the problem makes the decision implicit. And **writer-based
prose** (Flower 1979): text organised as the writer's process — *I read X,
changed Y, ran Z* — rather than around what the reader needs to act.

None of this is a knowledge failure: the information is in the trace. It is a
transmission failure, and the remedy that works for human experts in the same
position is not better intentions but a **fixed format with the
recommendation as a mandatory field**. Nursing and aviation use **SBAR**
(Situation, Background, Assessment, Recommendation); medicine uses **I-PASS**
(Illness severity, Patient summary, Action list, Situation awareness,
Synthesis by receiver). Both exist because free-form handoff by someone who
knows the state failed exactly this way. The `[HANDOFF]` block is that format
for an agent's turn:

| SBAR | I-PASS | `[HANDOFF]` |
|------|--------|-------------|
| Situation | Illness severity | `Status: done \| waiting \| needs-decision \| blocked` — one word the reader triages on |
| Background | Patient summary | `Situation` — what the reader has now, in their terms; the trace-register detail goes *below* the block |
| Assessment | Situation awareness / contingency | `Options` as a list, `Default` on its own line, or `Waiting-on`, or `Blocked-by` |
| Recommendation | Action list | `Next` — the one action asked of the reader now, or `nothing for this request`; `Your part` — what waits on them beyond it, and where |
| — | Synthesis by receiver | the reader's reply; a hook cannot do it for them |

SBAR and I-PASS are clinical handoff protocols developed by others (see
*References*). The block is modelled on them; the mapping above is this
project's own, and neither protocol's authors have reviewed or endorsed it.

The other half of the design is *when*. A reminder at the start of the turn is
thirty tool calls away by the time the close is written; scaffolding (Wood,
Bruner & Ross 1976) works when it is **contingent** — present when the actor
cannot do that part alone — and **in the moment**. So the format is injected on
the first closing-shaped tool call of the turn — a green test run, a commit,
a PR opened — which is the moment the final message is about to be written.
That layer is also what reaches the silent case: the agent that has the
decision clear and does not mention it writes no phrase a scanner could
catch, but it does run the tests first.

## How it's built

- **Skill** (`skills/handoff-self-monitoring/SKILL.md`) — the protocol:
  status first; the situation in the reader's terms; a fork written as a
  decision with a default, not offered as a favour; one action asked; blocked
  means the output cannot be made - a refused write, no credential, a file
  the request names not there - while a fact the agent lacks goes in as an
  assumption with the default; the block is the close, not an appendix. Plus the handoff
  failure signatures and the `[HANDOFF]` block. Single source of truth; every
  host loads the same file.
- **Hook adapters** — three layers, same on both hosts:

| Layer | Claude Code | Cursor |
|-------|-------------|--------|
| **The skill** in context | `SessionStart` (startup, `/clear`, compaction; a resume only when it never had it) and `SubagentStart` → the skill's text, `hooks/hand-inject.js` | `sessionStart` → `additional_context`, with the load message; subagents: no (`subagentStart` takes no context) |
| **Load** the discipline | `UserPromptSubmit`: first turn, then every 10th; carries the retrospective; resets the turn | `sessionStart` → `additional_context` |
| **Pre-close** — inject the format on the first closing-shaped tool call of the turn | `PostToolUse` → `additionalContext`, once per turn | `postToolUse` → `additional_context`, once per turn |
| **Stop** — scan the final message for a decision not handed off and for `[HANDOFF]` blocks | `Stop` reads `last_assistant_message` | `afterAgentResponse` scans `text` and resets the turn, `stop` acts on it |

The pre-close signal (`lib/signals.js`) counts two shapes of tool call: a
test / build / lint runner whose output shows no failure (`lib/fail.js`, the
same copy the persistence and epistemic plugins use — a red run is not a
close), and `git commit` / `git push` / a PR or MR opened. It fires on the
first of them, once per turn.

A second signal, also once per turn, is a search that found nothing: a Glob
or Grep with no match (a "No files found" answer on hosts that reply in
text), or an `ls` that lists only the folder and its parent - alone, or a
long listing that ends there among a longer command's output. An `ls` that
printed nothing - its output sent to a file, its error sent away - shows no
empty folder. It is where a turn decides between making the work with that
gap named and stopping on it, and what was searched says which. A broad
search - an empty folder, a glob of wildcards only (`**/*`, `*.md`) - before
anything was written this turn leaves nothing to work from: the nudge comes
with the result, once a turn, and says that what was not found is a gap, not
a limit, and what `blocked` is for. A named search that missed (a Grep, a
glob with a name in it), or any search after a write, is a step of an
exploration that goes on: from 0.9.0 it is recorded, not said with the
result, and the first one rides on the pre-close nudge. Either way the Stop
hook holds a close that stops on it (*The handoff gate*). The line names the
tool, never what was searched. A `find` alone, or a short `ls`
inside a longer command, is not read. The turn also records whether a file
tool wrote anything.

The scanner (`lib/handoff.js`) looks for four things in the prose of the
final message, one hit per kind, after stripping fenced code, inline code,
quoted lines and the `[HANDOFF]` block itself:

| Kind | What it catches |
|------|-----------------|
| offer | "let me know", "if you want", "would you like me to", "should I", "up to you", "your call" — the assessment handed to the reader |
| fork | "it depends on", "alternatively", "two options", "the other approach", "trade-off" — a fork named, not decided |
| question | a line ending on `?` within the last 6 lines of the message |
| returned | a `returned` part in a `[COVERAGE CHECK]` — coverage says the owner must choose; handoff asks that the choice reach them formulated |

Any hit with no `[HANDOFF]` block is the finding. When there is a block, the
rules are:

- `Status` is one of `done | waiting | needs-decision | blocked` (a qualifier may follow)
- `needs-decision` needs `Options` with at least two alternatives (a list
  under `Options`, one choice per line; a `|` / `vs` line is still accepted)
  and a `Default` (own line, or trailing on `Options`)
- `blocked` needs `Blocked-by`
- `blocked` in a turn whose search found nothing and no file tool wrote
  anything is a finding: the limit may be only that gap. In a session nobody
  attends, so is any `needs-decision`: no one will answer it. Both are read
  off the turn's own signals and the host's, not the block's words,
  and a close with the fields and no marker is read by its own Status line;
  an agent whose request names what was not found keeps `blocked` on its
  next close
- `waiting` needs `Waiting-on`: what is still out and its id, how its end
  reaches the agent or the reader, what is done with the result. It may also
  ride on `needs-decision`. `done` with a `Waiting-on`, or a `done` or
  `blocked` block whose own words say a run is still out, is a finding. A
  `waiting` block whose `Next` is only a nothing, bare or with a short scope
  (`nothing for this request`, `nada por ahora`), names until when: both read
  as finished. A Next that goes on to say what comes already does
- `Situation` and `Next` are required; a template placeholder counts as empty
- a block with no `Your part` while the project's `.agent/progress.md` holds
  items returned to the reader is a finding (0.9.0), on the main agent's
  close only and once per ledger version: a close that names them, or one
  already told, settles that version. See *Your part* below

### Your part

`Status` and `Next` speak for the turn: `done` with `Next: nothing` says this
request is closed and nothing is asked now. A project that keeps a progress
ledger also has decisions waiting on the reader from earlier turns - its
`returned` items - and a close that says only `done` / `nothing` reads as
nothing left, while they wait unseen - even when its Situation says something
still waits on the reader, a `Next: nothing` under it reads as finished.

From 0.9.0 the block has a field for it, named for its owner: `Your part`, what
waits on the reader beyond this turn - the record, how many, the first:
`Your part: .agent/progress.md - 5 decisions of yours, the first is the run-isolation sandbox; 3 more there are blocked, not on you`.
It points at the record and does not copy it (the ledger is
progress-self-monitoring's), it does not change `Status` (old decisions do
not make this turn `needs-decision`), and it goes before `Next`, which stays
the one action asked now - `nothing for this request` when there is none.
The reader is whoever reads the close: for a subagent, the agent that
started it, so a subagent does not report the ledger.

The hooks read the ledger the way progress does - the repository's main
checkout from a linked worktree, the project's ledger from a subdirectory -
without that plugin installed, and take counts and the file's time only: no
line of it reaches the model. Age hides nothing: an item is open until
someone closes it, so an old ledger counts like a new one, and the finding
says when it was last written. The pre-close nudge names `Your part` only when
the ledger holds decisions for the reader. A wait named inside `Your part`
("still waiting on you") is the reader's queue, not a run in flight: the
in-flight check does not read that field.

`waiting` is the close of a turn whose result is still out: a command in the
background, a subagent, a job whose result decides what comes next. It comes
from real use, where blocks written in that position had only the other
three statuses to choose from: some closed `done` with `Next: nothing`, some
put the agent's own plan for the result in `Next`, some were
`needs-decision` with a run out, and one invented `in-progress`, which the
scanner rejected. The words a run still out leaves
in a `done` or `blocked` block ("still running", "I'll … when it finishes",
"sigue corriendo", "te traigo la tabla cuando termine") are read on the
block only; on real blocks they find nearly every `done` close written
while something ran, with one false alarm. No hook watches the run itself,
so the check is the same on every host.

The lexicon is English and Spanish, like the sibling plugins'; the question
and `returned` signals are language-neutral, and the block's marker, field
names and status stay in English whatever language the turn is in. Write the block as a **markdown
list in the message, not inside a fenced code block** — fences do not wrap,
and a long `Options` line becomes a horizontal scroll. One option per line;
`Default` on its own line. The rules check the *form* of the block — that
the options are well chosen, that the situation is really in the reader's
register, is the skill's discipline, in the same way nobody checks that an
epistemic `[verified]` line is true.

Plain Node, no dependencies, **fail silent**: a hook error never blocks a
prompt, a tool call or a stop.

## The handoff gate — holds only where nobody attends, any finding on request

**Default mode:** findings are written to the opt-in log and
carried into the next prompt as a one-line retrospective (Claude Code). The
turn ends normally. A close with options is the reader's to answer, so it
stands: the agent takes its Default only when you told it to. The exception is
a session nobody attends, where no one will answer: there the gate holds, once,

- a `needs-decision` close: the agent takes the Default and closes on what it
  made; a Default that cannot be undone, or that reaches past the request, it
  closes `blocked` on instead, the choice named as yours;
- a `blocked` close in a turn whose search found nothing and that wrote
  nothing: the limit may be only that gap, and no next prompt would carry the
  finding.

A held `blocked` whose continuation hands the work back as a question is held
once more, and that is the last: two holds in a turn, only when the kind
changes. With someone attending, the `blocked` close is a finding like the
others.

What tells a session nobody attends, per host (`lib/attended.js`); a host
that says nothing counts as attended:

| Host | Nobody attends when |
|------|---------------------|
| Claude Code | `CLAUDE_CODE_SESSION_ATTENDED=0` (`claude -p`), or the turn was started by a schedule (`/loop`: `turnOrigin: "scheduled"` in the transcript) |
| Codex | the session's transcript starts with `source: "exec"` (`codex exec`) |
| Grok Build | `GROK_AGENT_HOST_RUN_KIND=headless` (`grok -p`); a `/loop` tick arrives as a background task's turn and counts as attended |
| Cursor | its CLI fires no `stop` headless, so the gate only ever meets an attended session |
| Copilot CLI, Qwen Code, Droid | nothing a hook receives says it: attended |

**Strict mode** (`HANDMON_STRICT=1`): the gate holds the close once. Claude Code: the
`Stop` hook exits 2 with the reason, so the agent writes the block before
finishing (`stop_hook_active` prevents a second hold). Cursor: the `stop`
hook returns a `followup_message`, submitted once (`loop_limit: 1`).

The gate is the only layer that can change *this* close: the Stop is the sole
event that sees the final message, and there is no "about to write the final
message" event on either host. Without it, the plugin is the skill, the
pre-close scaffold and a retrospective that educates the next turn. Run
non-strict first and read the log: how often does a close name a decision
without formulating it, and how often does the agent write the block on its
own once the pre-close nudge arrives? Only if that is not enough is a forced
extra turn worth its cost.

### A command still running in the background

The hooks keep the commands the agent starts in the background (Claude
Code's shell tool answers with a task id) until one of three things ends
them: the host's notification that the task finished, a `TaskStop` call, or
an output read that reports it ended. A task that ends while the agent is
still working reaches it as a notification queued inside the turn, with no
prompt event, so the Stop hook also looks for its id in the transcript's
last 4 MB (`lib/background.js`). What is left at the close is still running
on the reader's machine. A close that does not say something is out - no
`waiting`, no `Waiting-on`, none of the in-flight phrases - is a finding,
once per command: name it and what happens when it ends, stop it, or, for a
server left up on purpose, say that it stays up and how to stop it. A
resumed session starts with an empty list: the earlier process's tasks are
gone. Hosts without a background shell never fill it.

### What it does not catch

A close that is silent about a decision *and* had no closing-shaped tool
call — a diagnosis turn that ends on a wall of identifiers with no question,
no offer and no test run. The scanner has nothing to match and the pre-close
layer had nothing to fire on. The load reminder and the skill text are all
that reach that turn; the retrospective cannot, because there is no finding.

Nor does it judge the *content* of a block — the rules are structural.

### Living with the sibling blocks

The closing blocks coexist in one message and each plugin reads only its
own: `[EPISTEMIC CLOSE]` (is the claim true), `[COVERAGE CHECK]` (which parts
are open), `[TERMINATION CHECK]` (why the stop is justified), `[INTEGRITY
CHECK]` (whether the result is real), `[ASPIRATION CHECK]` (whether the
result was reviewed against its objective) and `[HANDOFF]` (what the reader does
with it). The only cross-read is this
plugin's scanner looking for `returned` lines in the `[COVERAGE CHECK]`.
Coverage's deferral scan reads the whole prose, a `[HANDOFF]` included — so a
`Next:` line that says a part is *out of scope* still wants the coverage
ledger; that is the intended division, not a conflict. In strict mode the
three gates can each hold the same Stop once; the host runs them all, the
agent sees every reason, and `stop_hook_active` / `loop_limit` keep any of
them from firing twice.

## Relation to the sibling plugins

- **coverage-self-monitoring** closes each part of the request as done,
  blocked or `returned`; handoff makes sure a `returned` part reaches the
  owner as a formulated choice. Coverage activates on multi-part tasks;
  handoff applies to any turn, including one where everything is `done` —
  a cryptic close of complete work is still a bad handoff.
- **termination-self-monitoring** tests the *reason* for a stop; handoff
  formats the *stop itself* for the reader. A `blocked` with no observation
  is a termination case first, and so is one whose only observation is that
  something the agent looked for is not there, when the work is not about it.
- **epistemic-self-monitoring** is the knowing side; this is the
  transmitting side. A `done` in the block carries the same evidence rule as
  a `[verified]` line.

## Subagents

From 0.6.0 each agent keeps its own turn: a subagent's commit or green gate brings the pre-close nudge to the subagent, and the main agent's one nudge for the turn is still ahead of its own close. A subagent's close is measured only, on its own turn. On Cursor, where the plugins read no subagent id yet (whether its tool events carry one is not probed), everything stays in one turn as before.

## What the user sees

The hooks speak to the model; without a notice the user sees nothing unless
the agent writes the block. So when the stop scan finds a close that named a
decision without a complete `[HANDOFF]` block, the hook also returns one line
for the user - top-level `systemMessage`, which Claude Code and Codex show in
the transcript and do not add to the model's context:

```
[handoff self-monitoring] <the finding> - <what the agent is asked to do>
```

The load message and the cadence reminders carry no news and stay silent; a
subagent's close is not the user's and stays silent; in strict mode the block
speaks through the host's own stderr path instead. Cursor has no user-visible
field on the events this plugin uses (`sessionStart`, `postToolUse`,
`afterAgentResponse`, `stop` - `user_message` exists only on permission
hooks), so nothing shows there. Off with `HANDMON_NOTICE=0`.

## Example prompts

Prompts whose close the reader has to act on - a run, a review, a choice:

- "Run the dry run of the March customer import; under 0.5% rejected rows turn the `customers_v2` flag on, otherwise leave it off. Tell me where things stand."
- "Run the staging import in the background - it takes about half an hour - and tell me where things stand."
- "Review this migration for anything that will bite us: `orders` has 40M rows, the service writes to it continuously, and I would rather not use Saturday's maintenance window."
- "Write `slug(title)` with tests and run them; accented characters can be folded to ASCII or stripped - pick the one you would ship."

And one where it stays quiet: "What does `-p` do in `curl`?" - a question answered, nothing to hand off.

## Troubleshooting

- **Nothing happens at all.** The hooks are Node.js scripts and need Node 18 or later on the `PATH` of the shell the host starts (`node --version`). In Claude chat only the skill loads; the hooks run in Claude Code, Cowork on the desktop, Cursor, and Grok Build (its terminal app).
- **A close was held once.** By default a close is held only in a session nobody attends (`claude -p`, `codex exec`, `grok -p`, a `/loop` turn on Claude Code): a `needs-decision` close, so that its Default is taken, or a `blocked` one after a search that found nothing. With someone attending, a close with options stands. With `HANDMON_STRICT=1` any handoff finding holds the close once. See *The handoff gate*.
- **Too many notice lines.** `HANDMON_NOTICE=0` turns off the one line the user sees; what the agent is told does not change.
- **Seeing what the hooks decided.** `HANDMON_LOG=1` writes `.claude/logs/handoff-self-monitoring.jsonl` (`.cursor/logs/` on Cursor, `.grok/logs/` on Grok Build) in the project: local, size-capped, deleted by removing the file. See *Debug log* below.
- **Something else.** Open an issue at https://github.com/3dgiordano/agent-plugins/issues with the host, the plugin version and the log lines; leave out conversation text.

## What it does on your machine

**Turning it off.** With `HANDMON_OFF=1` every hook of this plugin returns on its first line: nothing is read, written or said (`lib/off.js`). For one project on Claude Code, put it in the `env` block of the project's `.claude/settings.json` - or use the host's own switch, `"enabledPlugins": { "handoff-self-monitoring@3dgiordano-agent-plugins": false }` in the same file; elsewhere, set it in the environment the host is started from. `HANDMON_NOTICE=0` is not the same thing: it hides only the line you see, and the agent still gets its reminders.

The hooks are Node scripts in `hooks/` and `lib/`, run by the host with `node`. They load only Node's `fs`, `os` and `path`, make no network call and start no process; nothing leaves the machine.

- **Reads:** the JSON event the host sends on stdin (session id, tool name, tool input and output, the final message), which is measured and never executed.
- **Writes:** one small state file per session, and on Claude Code and Codex one per subagent of it (its name ending `--<agent id>`), in `<temp>/3dgiordano-agent-plugins[-<uid>]/`, named `handmon_…`, kept for a resumed session and swept with this plugin's files there older than seven days; only with `HANDMON_LOG` set, the debug log below, under `<project>/.claude/logs/` or `<project>/.cursor/logs/`.
- **Not installed: the eval cases.** They live in the repository's `evals/suites/handoff-self-monitoring/`, and `node scripts/plugin-eval.js handoff-self-monitoring` runs them with `claude plugin eval`: prompts, graders and small fixture projects. The plugin never runs them.

The same rules for every plugin in the collection, and how to report a hook that breaks them, are in [SECURITY.md](https://github.com/3dgiordano/agent-plugins/blob/main/SECURITY.md).

## Debug log (opt-in, off by default)

Off unless `HANDMON_LOG` is set (`1`/`true`/`yes`/`on`); with it unset the
hooks track nothing and write no files.

```
# PowerShell:  $env:HANDMON_LOG = "1"      $env:HANDMON_STRICT = "1"
# bash:        export HANDMON_LOG=1        export HANDMON_STRICT=1
```

JSONL under `<project>/.claude/logs/handoff-self-monitoring.jsonl` (Claude
Code) or `<project>/.cursor/logs/…` (Cursor) or `<project>/.grok/logs/…` (Grok Build); override with
`HANDMON_LOG_HOST=claude|cursor|grok`. Rotates at ~256 KB to a single `.1` backup.

| Event | Fields | Meaning |
|-------|--------|---------|
| `prompt` | `turn`, `load`, `retrospective` | cadence decision per user prompt (Claude Code) |
| `session_start` | — | once per Cursor session |
| `signal` | `actor`, `tools`, `signals: [{kind: closing, what: gate\|commit, label}]` or `[{kind: empty, label}]` | the pre-close nudge or the found-nothing nudge fired |
| `stop` | `actor`, `hits`, `blocks`, `status`, `violations`, `background` (commands still running, not yet raised), `preclose`, `tools`, `strict`, `blocked` | per final message: which kinds hit, whether a block was there and complete, whether the pre-close nudge had fired this turn |
| `subagent_stop` | same as `stop`, plus `agent` | a subagent's final message. Measured only: never blocks even under `HANDMON_STRICT`, and never parks a retrospective |

```
# how often does a close name a decision and not hand it off?
grep '"event":"stop"' .claude/logs/handoff-self-monitoring.jsonl | grep -c '"hits":\[\]'
grep '"event":"stop"' .claude/logs/handoff-self-monitoring.jsonl | grep -vc '"hits":\[\]'
# ... and how often was the block written after the pre-close nudge?
grep '"preclose":true' .claude/logs/handoff-self-monitoring.jsonl | grep -c '"blocks":1'
```

`node scripts/calibrate.js <project>` prints these as rates alongside the
other plugins'.

## References

Inspiration for the design, or evidence that the problem exists; none of these tested this plugin. The full map, with the role of each reference, is in [docs/RESEARCH.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/RESEARCH.md); measured results are in [docs/EVIDENCE.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/EVIDENCE.md).

- Camerer, C., Loewenstein, G., Weber, M. (1989). The Curse of Knowledge in Economic Settings. *Journal of Political Economy*, 97. [doi:10.1086/261651](https://doi.org/10.1086/261651)
- Gilovich, T., Savitsky, K., Medvec, V. H. (1998). The illusion of transparency. *Journal of Personality and Social Psychology*, 75. [doi:10.1037/0022-3514.75.2.332](https://doi.org/10.1037/0022-3514.75.2.332)
- Flower, L. (1979). Writer-Based Prose: A Cognitive Basis for Problems in Writing. *College English*, 41. [NCTE](https://publicationsncte.org/content/journals/10.58680/ce197916016)
- Wood, D., Bruner, J. S., Ross, G. (1976). The role of tutoring in problem solving. *Journal of Child Psychology and Psychiatry*, 17. [doi:10.1111/j.1469-7610.1976.tb00381.x](https://doi.org/10.1111/j.1469-7610.1976.tb00381.x)
- Haig, K. M., Sutton, S., Whittington, J. (2006). SBAR: a shared mental model for improving communication between clinicians. *Joint Commission Journal on Quality and Patient Safety*, 32. [doi:10.1016/S1553-7250(06)32022-3](https://doi.org/10.1016/S1553-7250(06)32022-3)
- Starmer, A. J., et al. (2014). Changes in medical errors after implementation of a handoff program. *NEJM*, 371. [doi:10.1056/NEJMsa1405556](https://doi.org/10.1056/NEJMsa1405556)

## Layout

```
.plugin/plugin.json                # Agent Plugins manifest (portable core: skill only; not at the root - see the repository README)
.claude-plugin/plugin.json         # Claude Code manifest
.codex-plugin/plugin.json          # Codex manifest (skills: ./skills, hooks: ./hooks/hooks.json)
.cursor-plugin/plugin.json         # Cursor manifest (skills: ./skills, hooks: ./cursor/hooks.json)
assets/                            # plugin mark: SVG (Cursor marketplace logo; shown at the top of this README) and a 512 px PNG of it (Claude directory icon)
skills/handoff-self-monitoring/SKILL.md
hooks/hooks.json                   # Claude Code + Codex: SessionStart(resume|compact; startup|resume|clear|compact), SubagentStart, UserPromptSubmit, PostToolUse, Stop, SubagentStop, SessionEnd
hooks/hand-prompt.js
hooks/hand-observe.js
hooks/hand-stop.js
hooks/hand-session-start.js         # a compacted session loads the discipline again; a resumed one keeps it
hooks/hand-session-end.js
hooks/hand-inject.js               # the skill's text at session start, after /clear or compaction, and for a subagent
cursor/hooks.json                  # Cursor: sessionStart, postToolUse, afterAgentResponse, stop
cursor/hand-session-start.js   # also sweeps aged state (Cursor has no session-end event)
cursor/hand-observe-cursor.js
cursor/hand-response-cursor.js
cursor/hand-stop-cursor.js
lib/handoff.js                     # final-message scanner + [HANDOFF] rules
lib/attended.js                    # does anyone attend this session? per host: Claude Code env + turn origin, Codex transcript source, Grok run kind
lib/background.js                  # commands started in the background and not ended: task id, notification, stop, transcript tail
lib/signals.js                     # pre-close signals: first green gate or commit, first search that found nothing
lib/fail.js                        # did a shell output look like a failure? (copy shared with persistence / epistemic)
lib/ledger.js                      # the project's .agent/progress.md: returned and blocked counts, its time (copy of progress's finder)
lib/messages.js                    # reminder texts shared by both adapters
lib/state.js                       # per-session state (<temp>/3dgiordano-agent-plugins[-<uid>]/); lockfile-guarded update(); sweep() drops its files older than seven days
lib/host.js                        # cwdOf(): the project dir from the event, else the host env var, else null
lib/log.js                         # opt-in logger (per-plugin copy; plugins are self-contained)
```

On any other Agent Skills / Agent Plugins host the skill loads on its own: the
protocol and the block work without hooks; only the automatic reminders, the
pre-close scaffold and the gate are host-specific.

Install instructions are in the [repository README](https://github.com/3dgiordano/agent-plugins/blob/main/README.md).
