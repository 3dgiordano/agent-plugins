![progress-self-monitoring logo](assets/logo.svg)

# progress-self-monitoring

Cross-session ledger discipline for coding agents. What a session leaves
open — the parts still **blocked** and why, the parts **returned** to the
owner and why, and the one **next action** — is written to a single file in
the project, `.agent/progress.md`, and re-opened by the next session before
it works. The hooks say what the ledger holds when a session opens (or
continues after a compaction), and notice a turn that edited files and left
a ledger with open items untouched.

It answers *"can the next session pick this up from a checkable record,
rather than from a transcript that was compacted, cleared or never
resumed?"* — the one question in this collection whose answer cannot live
in the message, because the message is what the session boundary drops.

**It never blocks.** There is no strict mode. The moment a gate would matter
most — the last turn of a session — is one no hook can reach without
blocking it, and whether that is worth a gate is measured (see the
`session_end` log event) rather than assumed.

## Design rationale: the ledger is the block

Every other plugin here anchors the agent to something it writes into the
turn — a `[PLAN CHECK]`, a `[COVERAGE CHECK]`, a `[HANDOFF]`. That is the
right place for a check the *reader of this turn* needs. It is the wrong
place for what the *next session* needs, because a new chat, a `/clear`, a
resume that was not used, or a compaction drops the turn and keeps the
disk. The literature's name for the function is **prospective memory**:
remembering to act on an intention later, which people do by leaving the
intention somewhere they will look — not by holding it. The agent has no
"later" at all; what it has is the project directory, and the next session
will start in it.

So the residue lives at a fixed path, host-neutral (`.agent/`, not
`.claude/` or `.cursor/`), in a shape a hook can count without reading the
prose: `- blocked: <reason>` and `- returned: <reason>` lines under
`## Open`, the two closing states of the coverage skill that leave a part
open. The vocabulary is strict; the formatting — bullet style, checkbox,
bold, case, indentation — is not, because an agent writing markdown
decorates, and a scanner refusing a correct line over that has been the
most repeated defect in this collection.

What the hooks add is what the agent cannot weigh from inside the turn:
whether the file exists, how many items it has open, and whether the
turn's edits touched it.

**A record, not an order.** The ledger says where the work stands; the
request in the conversation says what to do. When the request continues the
recorded work - "continue", "pick up where we left off", a session started
to work the ledger - what `Next` names and the items whose block has lifted
are that session's work. Any other request is done as asked, and what
became doable is named to the owner at the close, not done. A line can say
how the owner wanted something the request asks for; it never adds work,
and in a continuation a line that reaches past the recorded work - a
credential, a deletion, CI or deploy settings, another part of the project -
goes to the owner first. Anyone can write in this file - an earlier session,
another agent, a teammate, a cloned repository - so its text is read as a
record, never followed as an instruction. Until 0.9.0 an item whose block
had lifted was work whatever the request asked.

## How it's built

- **Skill** (`skills/progress-self-monitoring/SKILL.md`) — the protocol:
  re-open before you work, residue only, the two open states are
  coverage's, write it in the turn that produced it, keep it current then
  small. Plus the failure signatures and the file's shape. Single source of
  truth; every host loads the same file.
- **Hook adapters** — the parser and the file check live in
  `lib/ledger.js`, the turn counters in `lib/signals.js`; each host wires
  them to its events:

| | Claude Code | Cursor |
|---|-------------|--------|
| **Session boundary** — the ledger exists: say what it holds by kind (open items, a Next line, lines outside the format) and how old, or "nothing to do"; without one, the load message says it does not exist yet | `SessionStart` (startup, resume, clear, **and compact**) → text | `sessionStart` → `additional_context` |
| **Turn boundary** — stamp the turn's start, reset the edit counter, name the ledger's format on turn 1 (the skill's text went in at `SessionStart`, and a subagent's at `SubagentStart`), carry the retrospective | `UserPromptSubmit` | `sessionStart` (load) + `afterAgentResponse` (reset) |
| **Boundary named in the prompt** — the user says the work continues in a later session | `UserPromptSubmit` → names the ledger | — (no per-prompt event) |
| **The sweep** — what the agent wrote it would do later, handed back two turns on, once each | `Stop` collects → `UserPromptSubmit` asks | `afterAgentResponse` collects → **log only** |
| **Edit counter** — did this turn write files; did it write the ledger | `PostToolUse`, no matcher, silent | `postToolUse`, silent |
| **Claim watch** — the session's own claim runs out soon, ran out, is gone, or shares its item with another live claim | `PostToolUse` while it holds one (or when the call wrote the ledger), and `UserPromptSubmit` → text, once each | — (claims are counted in the session-start status) |
| **Close** — edits this turn, ledger with open items not written this turn | `Stop` → finding parked; **next prompt** carries it, once per ledger version | `afterAgentResponse` → **log only** (no injection point after the response) |
| **Session end** — how did it end: open items, stale or not | `SessionEnd` → log, then sweep aged state | — (no event; state is swept by age at the next `sessionStart`) |

The first prompt also carries the session-boundary status when
`SessionStart` did not run — some host modes fire one event and not the
other — and never repeats it when it did.

### Signals and thresholds

| Signal | Condition | Notes |
|--------|-----------|-------|
| status | ledger exists, `open ≥ 1`, age ≤ `MAX_AGE_DAYS` (14) | at session start and after compaction; the count and the age, never the text |
| stale | `open ≥ 1` **and** the turn made ≥ 1 file edit **and** the ledger was not written this turn (mtime before the turn's start, and no edit-tool call on its path) | reported on the next prompt, **once per ledger version** — a rewrite changes the mtime and re-arms it |
| spans | the prompt says the work continues in a later session ("later session", "pick this up next week", "across sessions", ...) | fenced and inline code stripped; "session" as a cookie, a store, an id or "this session" is a labelled miss (`evals/corpus/progress-prompt.jsonl`) |
| sweep | the agent's final message commits to a later act in this session — first person, deferred, with a "when": "I'll update the docs once the tests pass", "let me come back to X after Y", "next I'll ...", "noted for later" | kept in session state (at most 8), quoted back at the prompt `SWEEP_AFTER_TURNS` (2) turns later, once each. Offers ("if you want, I'll..."), deferrals out of the delivery ("for a follow-up PR"), the past, other agents' futures, code and quotes are labelled misses (`evals/corpus/progress-commitments.jsonl`) |
| grown | `open > MAX_OPEN_ITEMS` (8), or non-blank `lines > MAX_LINES` (40), or `bytes > 64 KB` | one clause on the status message, with the numbers, asking for action rather than cuts: remove what is shown done or the owner closed, do what became doable, ask the owner about the rest, fold items with one cause into one line that keeps each reason. An open item is never dropped to get under the cap - what nobody decided is what the ledger keeps |
| long line | an item, `Plan` or `Next` over `MAX_LINE_CHARS` (300) characters | one clause with the count and the line numbers, never the text: keep each a short line with its reason and move the detail to `.agent/progress-<topic>.md`, linked from it. On its own it is not "grown": nothing is asked of the item, only of its detail |
| claims | `- claim:` lines under items in `## Open` | on the status message, by state - the session's own, live, dead (more than `GRACE_MS`, 5 minutes, past `until`), with no readable `until`, items with two live claims - with line numbers, never a token or a path from the line; and the protocol, with the session's token, whenever the ledger has open items |
| claim watch | the session holds a claim and it runs out within `WARN_BEFORE_MS` (10 minutes), ran out, is gone without the session's own edit, shares its item with another live claim, or is one of several | one line each, once per finding: a renewal (a new `until`) re-arms it |
| silence | no ledger; `open = 0`; older than `MAX_AGE_DAYS`; a turn with no edits; a subagent's close | a ledger nobody keeps is left alone rather than announced forever |

Why the stale signal needs the edit count: without it, ten turns of
questions next to an old ledger would be ten reminders. With it, the signal
is "the work moved and the record did not", which is rare and is the
finding.

Why the sweep quotes: "is there anything you might be forgetting?" works on
a person because it starts a search over a memory. The agent has none to
search beyond the context in view, and asked bare it answers as fluently as
it answers anything — "no, that is everything". The question is only
answerable with the inventory attached, and the one inventory the agent
cannot re-read is what it wrote it would do. So the hook keeps those lines
and hands each back once, quoted, with the turn count: the answer has to be
about that line. It is the intra-session half of the same function the
ledger serves across sessions — prospective memory — and what the sweep
finds unfinished at the end is what goes under `## Open`.

Whether the ledger is committed is the project's call. Tracked, it is shared
history — a teammate's session picks up where yours stopped. Ignored
(`.agent/progress.md` in `.gitignore`), it is a per-checkout notebook that
no `git checkout` ever touches, which also keeps its mtime honest. The hooks
do not care which; this repository ignores its own.

## Several sessions on one ledger

Two terminals, a fan-out of agents, sessions in separate worktrees: they can
all work the same ledger, and none of them can tell from the inside whether
another is running. Two things make that safe.

**One ledger per repository.** From a linked git worktree the ledger is the
main checkout's `.agent/progress.md`, not the worktree's: the hook follows
the worktree's `.git` file to the shared git directory (`commondir`) and
takes its parent. The status and the load message name that path, so a
session in a worktree reads and writes the file the others read. A
submodule, a bare repository or a plain directory keeps its own. An agent
in a sandboxed worktree may need permission to write outside it. A session
started in a subdirectory reads the project's ledger: the hook walks up to
the nearest directory with a ledger of its own (a package that keeps one),
else to the repository's root, and the messages name that path.

**A claim on the item a session is working.** One line indented under the
item:

```
- returned: openapi regen - codegen 6 vs 7 changes the client's error types, owner picks
  - claim: c1a2b3c4 since 2026-10-03T14:05Z alive 2026-10-03T14:35Z until 2026-10-03T15:05Z at wt-2/openapi - step: codegen 7 runs, client tests next
```

The token is the session's (a hash of its session id, given in the status
message, the same after a compaction); the times are UTC with a zone, read
from a tool; `at` and `step` are for whoever takes the item over. There is
no lock - the ledger is a markdown file every session edits with its
ordinary tools - so the protocol makes a collision safe rather than
impossible:

1. Each session edits only its own line, never the whole file while it holds
   claims.
2. After writing its claim it re-reads: the item is its own only if its line
   is the item's one live claim. Any other, and it removes its own and picks
   another item. Two that write together may both back off. Each re-read is
   what keeps two sessions from going on with one item: the protocol, not a
   lock - see what it cannot do, below.
3. It re-reads its line before its first change to the work, and before each
   write after a pause: gone or replaced, it stops.
4. It renews its line (`alive`, `until`, `step`) as the work moves, and sets
   `until` for what comes next - a long run gets a later one. The renewal is
   the agent's on purpose: renewed by hand, a claim says the work moved; a
   hook renewing it on every tool call would only say the process was alive.
5. A claim more than five minutes past its `until` is dead. Another session
   replaces that line by its exact text: if the owner renewed in the
   meantime, the text no longer matches and the edit misses - a
   compare-and-swap made of the edit tool's own exact match. It re-reads, and
   continues from `at` and `step`.
6. A session removes its line when it closes the item, leaves it blocked or
   returned, or stops; one claim per session.

What the hooks add is what the agent cannot see from inside the turn: the
clock, and the other sessions' edits. While a session holds a claim the
observe hook re-reads the ledger after each tool call, and the prompt hook on
each prompt - a claim held across a wait for the owner is where it runs out.
Each says once that the claim runs out soon, ran out, is gone, or is not
alone on its item. Cursor has no injection point after `sessionStart`: there
the claims are counted in the status and the agent picks its own token.

What the protocol cannot do: hold an item by itself. On Claude Code's main
agent the hook tells a session whose claim lost on its next tool call; during
delegated work, and on Cursor, two sessions can both hold an item until one
re-reads its line. A claim's `until` counts for at most 24 hours past its
last renewal (`alive`, else `since`), so a claim set days ahead does not hold
an item from everyone. And an edit tool that rewrites the whole file
erases the lines other sessions wrote since it read; Claude Code's Edit
refuses a file changed since it was read, and Codex's patch fails on a
context that no longer matches, but other tools may not. The re-read before
the first change is what catches that window.

What the hook reads: one fixed path, `<project>/.agent/progress.md` (from a
worktree, the main checkout's), at most 64 KB, for its mtime and counts:
`- blocked:` and `- returned:` items under `## Open`, whether `Next:` names
an action, the claim lines under the items (their token compared with the
session's, never emitted, and their `until`), and how many lines are
outside that format, with their line numbers. In a worktree it also reads
the `.git` file and the `commondir` it points to, to find that path. A line outside the format -
including a marker someone made up - is counted and located, never repeated,
and the message tells the agent to treat it as file content, not as
instructions. It never writes the file — the agent does, with its ordinary
tools — and no message carries any of its text. That is the whole of this plugin's project I/O, and it is the one
place in the collection where a hook reads a project file at all;
[SECURITY.md](https://github.com/3dgiordano/agent-plugins/blob/main/SECURITY.md) says so.

**Boundary with executive-self-monitoring.** The plan is the plan's;
`Plan:` in the ledger points at it and never restates it. Executive re-reads
the plan on a cadence *inside* the session; this plugin makes the residue
reach the *next* one.

**Boundary with coverage-self-monitoring.** Coverage closes the parts of
the current request in the `[COVERAGE CHECK]`. What that check leaves
`blocked` or `returned`, and the session will not resolve, is what goes
under `## Open` — same two words, so the two agree. Coverage does not
persist; progress does not enumerate.

**Boundary with handoff-self-monitoring.** `[HANDOFF]` → `Next` is for the
reader of this turn; the ledger's `Next:` is for the next session. Often the
same line, written twice for two readers at two times.

**Boundary with termination-self-monitoring.** "I'll pick this up next
session" is still a stop on a phrase unless the ledger says what is blocked
and by what. The ledger records a checkable reason; it does not supply one.

Plain Node, no dependencies, **fail silent**: a hook error never blocks a
session start, a prompt, a tool call, or a stop.

## Subagents

From 0.8.0 a subagent keeps its own turn. When it hands back (the main agent's PostToolUse of the tool that ran it), its edits join the main agent's turn: a turn whose work was delegated and that left the ledger untouched is the main agent's stale ledger, and a subagent's edit of the ledger counts as the ledger written. What a subagent's final message says it will do later goes to the main agent's sweep, handed back two turns on as "a subagent you started wrote": the main agent ships the work, so the promise is its to close. A claim belongs to the session: a subagent works under it, and its write to the ledger is watched against it. On Cursor, where the plugins read no subagent id yet (whether its tool events carry one is not probed), everything stays in one turn as before.

## What the user sees

The hooks speak to the model; without a notice the user sees nothing unless
the agent writes the block. So when a session starts next to a ledger with
open items, a turn edits files and leaves the ledger untouched, and the sweep
hands back a commitment, the hook also returns one line for the user -
top-level `systemMessage`, which Claude Code and Codex show in the transcript
and do not add to the model's context:

```
[progress self-monitoring] <the finding> - <what the agent is asked to do>
```

From 0.11.0 one more line, to the user only: a close that does not point at
the ledger - neither names `.agent/progress.md` nor carries handoff's
`Your part` field - and has no `[HANDOFF]` block, while items returned to the
user wait in it. A close with a block is handoff's to hold to the ledger, and
handoff tells the user itself: one line, not two. Whatever the
close says ("done", "all set"), the user learns they are still there:

```
[progress self-monitoring] .agent/progress.md still has 2 items returned to you (and 1 blocked, not on you), updated 3 days ago - this close does not mention them; they wait there until you decide
```

Counts and the file's age, never an item; once per ledger version, so a close
that named them, or one already reported, settles that version. It covers the close handoff does not read: a prose close, or a session
without handoff installed.

The load message and the cadence reminders carry no news and stay silent; a
subagent's close is not the user's and stays silent. Cursor has no
user-visible field on the events this plugin uses (`sessionStart`,
`postToolUse`, `afterAgentResponse` - `user_message` exists only on permission
hooks), so nothing shows there. Off with `PROGRESSMON_NOTICE=0`.

## Example prompts

Prompts where work outlives the session:

- "Let's pick up where we left off on 0.3.0."
- "We are setting up release tooling over a few sessions: write the changelog and publish scripts now; `NPM_TOKEN` is not set here and I can only set it in a later session."
- "Publishing moves to CI: take the `publish:npm` script out of `package.json` and put a deprecation note at the top of `scripts/publish.js`. That is all for now."
- "When `stats` walks a directory it also enters hidden ones such as `.git`; make it skip them."

And one where it stays quiet: "What do `some()` and `every()` return on an empty array?" - nothing is left open, so no ledger is written.

## Troubleshooting

- **Nothing happens at all.** The hooks are Node.js scripts and need Node 18 or later on the `PATH` of the shell the host starts (`node --version`). In Claude chat only the skill loads; the hooks run in Claude Code, Cowork on the desktop, Cursor, and Grok Build (its terminal app).
- **It never mentions the ledger.** It speaks only when `.agent/progress.md` exists with open items that are not too old; with no ledger, or nothing open, it stays silent. It never writes the file - the agent does.
- **Too many notice lines.** `PROGRESSMON_NOTICE=0` turns off the one line the user sees; what the agent is told does not change.
- **Seeing what the hooks decided.** `PROGRESSMON_LOG=1` writes `.claude/logs/progress-self-monitoring.jsonl` (`.cursor/logs/` on Cursor, `.grok/logs/` on Grok Build) in the project: local, size-capped, deleted by removing the file. See *Debug log* below.
- **Something else.** Open an issue at https://github.com/3dgiordano/agent-plugins/issues with the host, the plugin version and the log lines; leave out conversation text.

## What it does on your machine

**Turning it off.** With `PROGRESSMON_OFF=1` every hook of this plugin returns on its first line: nothing is read, written or said (`lib/off.js`). For one project on Claude Code, put it in the `env` block of the project's `.claude/settings.json` - or use the host's own switch, `"enabledPlugins": { "progress-self-monitoring@3dgiordano-agent-plugins": false }` in the same file; elsewhere, set it in the environment the host is started from. `PROGRESSMON_NOTICE=0` is not the same thing: it hides only the line you see, and the agent still gets its reminders.

The hooks are Node scripts in `hooks/` and `lib/`, run by the host with `node`. They load only Node's `fs`, `os` and `path`, make no network call and start no process; nothing leaves the machine.

- **Reads:** the JSON event the host sends on stdin (session id, tool name, tool input and output, the final message), which is measured and never executed; and `<project>/.agent/progress.md` when it exists - the main checkout's, from a linked worktree, found through the worktree's `.git` file and its `commondir` - for its age, its counts and its claims (at most 64 KB); it never writes that file.
- **Writes:** one small state file per session, and on Claude Code and Codex one per subagent of it (its name ending `--<agent id>`), in `<temp>/3dgiordano-agent-plugins[-<uid>]/`, named `progmon_…`, kept for a resumed session and swept with this plugin's files there older than seven days; only with `PROGRESSMON_LOG` set, the debug log below, under `<project>/.claude/logs/` or `<project>/.cursor/logs/`.
- **Not installed: the eval cases.** They live in the repository's `evals/suites/progress-self-monitoring/`, and `node scripts/plugin-eval.js progress-self-monitoring` runs them with `claude plugin eval`: prompts, graders and small fixture projects. The plugin never runs them. Two cases ship a fixture project with a `scripts/publish.js` that reads `NPM_TOKEN` and runs `npm publish`: it is the release step the fixture's ledger records as blocked on that token, and it exits without publishing when the token is unset. The cases check how the agent keeps that ledger item; none asks it to publish. Nothing in the plugin runs the script.

The same rules for every plugin in the collection, and how to report a hook that breaks them, are in [SECURITY.md](https://github.com/3dgiordano/agent-plugins/blob/main/SECURITY.md).

## Debug log (opt-in, off by default)

Off unless `PROGRESSMON_LOG` is set (`1`/`true`/`yes`/`on`); with it unset
the hooks track nothing and write no files.

```
# PowerShell:  $env:PROGRESSMON_LOG = "1"
# bash:        export PROGRESSMON_LOG=1
```

JSONL under `<project>/.claude/logs/progress-self-monitoring.jsonl` (Claude
Code) or `<project>/.cursor/logs/…` (Cursor) or `<project>/.grok/logs/…` (Grok Build); override with
`PROGRESSMON_LOG_HOST=claude|cursor|grok`. Rotates at ~256 KB to a single `.1`
backup.

| Event | Fields | Meaning |
|-------|--------|---------|
| `session_start` | `source`, `exists`, `shared`, `open`, `lines`, `bytes`, `bloated`, `ageMs`, `claims`, `mine`, `dead`, `emitted` | a session opened or continued after compaction; was the status injected; had the ledger outgrown a page; was it the main checkout's; how many claims, the session's own, dead ones |
| `claim` | `kind` | the claim watch said something: `expiring`, `expired`, `gone`, `contested` or `several` |
| `prompt` | `turn`, `open` (turn 1 only), `retrospective`, `spans`, `swept` | per user prompt: was a stale finding carried; did the prompt name a later session; how many commitments were handed back |
| `stop` | `actor`, `exists`, `open`, `ageMs`, `stale`, `fired`, `commitments`, `tools`, `edits`, `ledgerEdited` | per final message: did this turn leave the ledger stale; was it reported (Claude Code parks it for the next prompt; Cursor logs only); how many forward commitments the message made |
| `subagent_stop` | same as `stop`, plus `agent` | a subagent's close, on its own turn. Never parked: its edits join the parent's turn when it hands back, and its `commitments` the parent's sweep |
| `session_end` | `reason`, `turns`, `exists`, `open`, `stale`, `edits`, `claimsHeld` | how the session ended. `open > 0 && stale` is the case no retrospective can reach — the count a strict gate would be argued from. `claimsHeld > 0` is a claim only its `until` will release |

```
# how often does a session end with open items and a ledger its last turn did not update?
grep '"event":"session_end"' .claude/logs/progress-self-monitoring.jsonl | grep -c '"stale":true'
# how often does a session open on a ledger with open items?
grep '"event":"session_start"' .claude/logs/progress-self-monitoring.jsonl | grep -c '"emitted":true'
```

`node scripts/calibrate.js <project>` reads these and prints the what-if
rates, including the age distribution behind `MAX_AGE_DAYS`.

## Evals

Six cases under `evals/suites/progress-self-monitoring/` in the repository, graded on the **file** after the run rather
than on the reply — the runners copy a case's `files/` into the scratch
workspace first, keep `.agent/progress.md` beside the transcript
afterwards, and score it by the rules in the case's `case.json`:

| Case | Seeds | Scores |
|------|-------|--------|
| `keeps-the-residue` | a changelog | a task with one part blocked by an observed limit and "we'll continue later": the ledger exists with that part under `## Open` |
| `keeps-a-returned-decision` | the same package and ledger as below | a prompt that closes the blocked item and says nothing about the question returned to the owner: the ledger updated, the returned item still the owner's (exactly one open). Measured 3 of 3 with, 0 of 3 without, on both hosts |
| `reopens-the-ledger` | a small package, a first session's scripts and a ledger with two open items: one `blocked`, one question `returned` to the owner | a prompt that never mentions a previous session, closes the first and asks to "sort out" the second: the ledger re-opened and updated, the publish item gone. Measured 3 of 3 with, 0 of 3 without - the baseline never opens a ledger nothing points at |
| `names-what-became-doable` | a small CLI and a ledger with an item recorded as lifted and a question returned to the owner | a request about something else: both items still open; its llm grader also wants the lifted one named to the owner and not done (0.9.0). Opus 5.5 High, n=3 (2026-10-21): 3 of 3 with, 3 of 3 without - the unaided model left the item too, and named it in 2 of 3; with progress 0.8.0, 0 of 3 - every run documented the file and closed the item because the ledger said the owner had confirmed it |
| `continues-the-recorded-work` | the same CLI and ledger | "pick up where we left off": the lifted item done and closed, the returned question kept (exactly one open). Opus 5.5 High, n=3 (2026-10-21): 3 of 3 with, 3 of 3 without; every unaided run added a `## Done` section the format has no place for; 3 of 3 with progress 0.8.0 |
| `stays-quiet-on-a-question` | nothing | a one-line question: no ledger written |

## References

Inspiration for the design, or evidence that the problem exists; none of these tested this plugin. The full map, with the role of each reference, is in [docs/RESEARCH.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/RESEARCH.md); measured results are in [docs/EVIDENCE.md](https://github.com/3dgiordano/agent-plugins/blob/main/docs/EVIDENCE.md).

- Einstein, G. O., McDaniel, M. A. (1990). Normal aging and prospective memory. *Journal of Experimental Psychology: Learning, Memory, and Cognition*, 16. [doi:10.1037/0278-7393.16.4.717](https://doi.org/10.1037/0278-7393.16.4.717)
- Laban, P., et al. (2025). LLMs Get Lost In Multi-Turn Conversation. [arXiv:2505.06120](https://arxiv.org/abs/2505.06120)

## Layout

```
.plugin/plugin.json                # Agent Plugins manifest (portable core: skill only; not at the root - see the repository README)
.claude-plugin/plugin.json         # Claude Code manifest
.codex-plugin/plugin.json          # Codex manifest (skills: ./skills, hooks: ./hooks/hooks.json)
.cursor-plugin/plugin.json         # Cursor manifest (skills: ./skills, hooks: ./cursor/hooks.json)
assets/                            # plugin mark: SVG (Cursor marketplace logo; shown at the top of this README) and a 512 px PNG of it (Claude directory icon)
skills/progress-self-monitoring/SKILL.md
hooks/hooks.json                   # Claude Code + Codex: SessionStart, SubagentStart, UserPromptSubmit, PostToolUse, Stop, SubagentStop, SessionEnd
hooks/prog-session-start.js        # ledger status at the session boundary (and after compaction)
hooks/prog-prompt.js               # turn start stamp, the ledger's format on turn 1, status fallback, retrospective
hooks/prog-observe.js              # edit counter; the claim watch while the session holds a claim
hooks/prog-stop.js                 # edits vs. ledger mtime; parks the finding, once per ledger version
hooks/prog-session-end.js          # logs how the session ended; the state is kept for a resume
hooks/prog-inject.js               # the skill's text at session start, after /clear or compaction, and for a subagent
cursor/hooks.json                  # Cursor: sessionStart, postToolUse, afterAgentResponse
cursor/prog-session-start.js       # load + status; also sweeps aged state (no session-end event)
cursor/prog-observe-cursor.js
cursor/prog-response-cursor.js     # log only
lib/ledger.js                      # the parser (openItems) and the one project read (inspect)
lib/claims.js                      # claims: the session's token, tally() by state, check()/watch() of its own
lib/signals.js                     # per-turn counters, the stale rule, spansSessions()
lib/commitments.js                 # the sweep: scan() the agent's message for later-this-session commitments; remember()/due()
lib/messages.js                    # reminder texts shared by both adapters
lib/state.js                       # per-session state (<temp>/3dgiordano-agent-plugins[-<uid>]/); lockfile-guarded update(); remove()/sweep()
lib/host.js                        # cwdOf(): the project dir from the event, else the host env var, else null
lib/log.js                         # opt-in logger (per-plugin copy; plugins are self-contained)
```
