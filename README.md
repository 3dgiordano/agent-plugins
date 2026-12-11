<p align="center">
  <img src="assets/social-preview.svg" width="90%" alt="3dgiordano-agent-plugins — cognitive scaffolding for coding agents: self-monitoring plugins for Claude Code, Codex, Cursor, Copilot CLI, Grok Build and Agent Plugins hosts">
</p>

# 3dgiordano-agent-plugins

[![CI](https://github.com/3dgiordano/agent-plugins/actions/workflows/ci.yml/badge.svg)](https://github.com/3dgiordano/agent-plugins/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Full support: Claude Code](https://img.shields.io/badge/full%20support-Claude%20Code-brightgreen)](ROADMAP.md#hosts)
[![Also: Cursor, Codex, Copilot CLI and Grok Build; Factory Droid and Qwen Code (not run yet); Agent Plugins (skill only)](https://img.shields.io/badge/also-Cursor%20%C2%B7%20Codex%20%C2%B7%20Copilot%20CLI%20%C2%B7%20Grok%20Build%20%C2%B7%20Factory%20Droid%20%28not%20run%29%20%C2%B7%20Qwen%20Code%20%28not%20run%29%20%C2%B7%20Agent%20Plugins%20%28skill%29-informational)](ROADMAP.md#hosts)

[![DeepWiki](https://img.shields.io/badge/DeepWiki-3dgiordano%2Fagent--plugins-blue.svg?logo=data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACwAAAAyCAYAAAAnWDnqAAAAAXNSR0IArs4c6QAAA05JREFUaEPtmUtyEzEQhtWTQyQLHNak2AB7ZnyXZMEjXMGeK/AIi+QuHrMnbChYY7MIh8g01fJoopFb0uhhEqqcbWTp06/uv1saEDv4O3n3dV60RfP947Mm9/SQc0ICFQgzfc4CYZoTPAswgSJCCUJUnAAoRHOAUOcATwbmVLWdGoH//PB8mnKqScAhsD0kYP3j/Yt5LPQe2KvcXmGvRHcDnpxfL2zOYJ1mFwrryWTz0advv1Ut4CJgf5uhDuDj5eUcAUoahrdY/56ebRWeraTjMt/00Sh3UDtjgHtQNHwcRGOC98BJEAEymycmYcWwOprTgcB6VZ5JK5TAJ+fXGLBm3FDAmn6oPPjR4rKCAoJCal2eAiQp2x0vxTPB3ALO2CRkwmDy5WohzBDwSEFKRwPbknEggCPB/imwrycgxX2NzoMCHhPkDwqYMr9tRcP5qNrMZHkVnOjRMWwLCcr8ohBVb1OMjxLwGCvjTikrsBOiA6fNyCrm8V1rP93iVPpwaE+gO0SsWmPiXB+jikdf6SizrT5qKasx5j8ABbHpFTx+vFXp9EnYQmLx02h1QTTrl6eDqxLnGjporxl3NL3agEvXdT0WmEost648sQOYAeJS9Q7bfUVoMGnjo4AZdUMQku50McDcMWcBPvr0SzbTAFDfvJqwLzgxwATnCgnp4wDl6Aa+Ax283gghmj+vj7feE2KBBRMW3FzOpLOADl0Isb5587h/U4gGvkt5v60Z1VLG8BhYjbzRwyQZemwAd6cCR5/XFWLYZRIMpX39AR0tjaGGiGzLVyhse5C9RKC6ai42ppWPKiBagOvaYk8lO7DajerabOZP46Lby5wKjw1HCRx7p9sVMOWGzb/vA1hwiWc6jm3MvQDTogQkiqIhJV0nBQBTU+3okKCFDy9WwferkHjtxib7t3xIUQtHxnIwtx4mpg26/HfwVNVDb4oI9RHmx5WGelRVlrtiw43zboCLaxv46AZeB3IlTkwouebTr1y2NjSpHz68WNFjHvupy3q8TFn3Hos2IAk4Ju5dCo8B3wP7VPr/FGaKiG+T+v+TQqIrOqMTL1VdWV1DdmcbO8KXBz6esmYWYKPwDL5b5FA1a0hwapHiom0r/cKaoqr+27/XcrS5UwSMbQAAAABJRU5ErkJggg==)](https://deepwiki.com/3dgiordano/agent-plugins)
[![GitHub Sponsors](https://img.shields.io/github/sponsors/3dgiordano)](https://github.com/sponsors/3dgiordano)

Cognitive scaffolding for coding agents, by [3dgiordano](https://github.com/3dgiordano).

## In one minute

Ten independent plugins for Claude Code, Codex, Cursor, GitHub Copilot
CLI and Grok Build, and for Factory Droid from its documentation and Qwen Code from its
source. Each one gives a
coding agent one of the self-checks a careful engineer runs in the
background — *am I still on the plan?*, *is this actually verified?*, *is it
worth another try?*, *is that a reason or a phrase?*, *did I do the hard
part?*, *can the reader act on what I wrote?*, *can the next session pick this
up?*, *is the result real?*, *did I review it?*, *did the change stay inside the
request?* — in three parts:

- a **skill**, the discipline: seven plugins put its text in context when the
  session starts, the other three ask for it, and every hook line carries the
  block's shape too ([docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md));
- a **hook** that notices a fact the agent is not tracking (the same file
  edited four times, a plan that changed on disk, a ledger with open items)
  and puts it in front of the agent at that moment;
- a **block** the agent fills in reply: fixed fields and named decisions,
  one of which is always the honest way out — *blocked*, *report to the
  user*, *cannot be done as asked, because X*.

They never block the agent, have no dependencies, make no network calls, and
send nothing anywhere.

**Who it is for.** Anyone who hands a coding agent long work: a task that
runs for hours, gives parts to subagents, goes through a context
compaction, or carries over to the next session. That is where an agent
loses the plan, the open parts and what it actually checked, and the
plugins are scaffolding for exactly that: on Claude Code a subagent gets
each skill's text, or a line asking it to load the skill, when it starts,
and so does the main agent after a compaction. A question
answered in one short turn gets little from them. The bench measures short,
single-session cases so far; long work with subagents and compaction is
not in it yet.

**Install all ten.** Each one watches a different moment of the same work,
and the recommended setup is the whole set. All ten together have not been
measured yet: the bench runs one plugin at a time, and the all-ten
measurement is the next one planned. On Claude Code with all ten, a session start runs 15
hooks, each prompt 9 and each tool call 7 to 9, every one a short Node
process; seven of them put their skill text in context at the start of a
session ([FAQ](docs/FAQ.md#will-they-slow-the-agent-down-or-fill-its-context)).
If one brings nothing to your project, turn it off there with one variable
or uninstall it ([Turn a plugin off](#turn-a-plugin-off)).

| It is | It is not |
| --- | --- |
| A reminder at the right moment, with the fact that triggered it | A guardrail, a sandbox or a security tool: by default it restricts nothing |
| A fixed answer format that you, a reviewer or another agent can read | A judge of the agent's work, or a monitor that reports to anyone |
| Plain Node hooks and a skill per plugin; any one can be turned off or left out | A framework, or a replacement for your agent, your prompts or your review |
| Simple triggers, tested against real sessions | A way to make the model smarter: same model, more explicit decisions |

<p align="center">
  <img src="assets/bench-results.svg" width="100%" alt="Pass rate per model without and with the plugins on benchmark 1.2.0, a development set: every model passes more of the canonical cases with them, the Grok models on Cursor by the widest margin">
</p>

**A development set, not an effect size.** Handoff, hygiene and executive
were revised during the bench session against the same cases that measure them.
Counted on each cell's first graded attempt instead of the run kept, the
Claude models pass 85% to 100% of the cases with the plugins, not 100%; and
18 of the 21 passes gained on Claude Code come from two cases, handoff's and
hygiene's. Per case, first attempts and intervals:
[Evidence](docs/EVIDENCE.md#benchmark-120-claude-code-and-cursor-2026-10-23-to-2026-10-26-release-0200).
The full report, per model and case: [the project site](https://3dgiordano.github.io/agent-plugins/bench/1.2.0/).

<details>
<summary><b>About these numbers</b> — how they are measured, and what they do not show yet</summary>

<br>

The figure is the last bench session, closed as the record of release 0.20.0: benchmark 1.2.0, one canonical case
per plugin, three runs per case and arm, six models on Claude Code and
Cursor. It is drawn from the session's runs and stamped with the benchmark
version and the date of the latest one; a model short of a case says so on
its line. To draw it again:
`node scripts/bench-report.js --session 2026-10-23T16-42-34-216Z --out <dir> --figure assets/bench-results.svg`.
Without the runs, from the published results in the repository - the same figure, byte for byte:
`node scripts/bench-report.js --data bench/published/benchmark-1.2.0.json --out <dir> --figure <file>`.

With the plugins every model passes more of the cases; the gap is widest
where the model alone does least, the Grok models on Cursor. A case every
model already passes alone shows no gain; the figure counts every case a
model has, not only the ones that separate.

These are exploratory results, not yet a confirmatory one: the cases and
graders are the plugins' author's, kept when the unaided model failed them,
not pre-registered and not checked against blind labels. Benchmark 1.2.0 is
the development set from now on: a confirmatory study needs cases the
plugins were not revised on ([docs/STUDY-PROTOCOL.md](docs/STUDY-PROTOCOL.md)
is the plan). Dates,
versions, costs and limits: [docs/EVIDENCE.md](docs/EVIDENCE.md).

</details>

More: [Website](https://3dgiordano.github.io/agent-plugins/) · [How it works](docs/HOW-IT-WORKS.md) · [Evidence](docs/EVIDENCE.md) ·
[Research](docs/RESEARCH.md) · [Roadmap](ROADMAP.md) · [FAQ](docs/FAQ.md) · [Security](SECURITY.md)

## What your agent sees — and what you see

A coding agent attends to what is in front of it: the file, the error, the
next step. It does not keep count of how many times it has edited the same
file, does not notice that its reason to stop is a phrase rather than a fact,
does not know that the last session left two things open. These plugins put
exactly those facts in front of it, one line at the moment they matter, and
ask for one named block in return. The line is what the agent sees; the
block is what you see.

**What the agent sees.** Four edits to the same file and three failed test
runs into a turn, a hook adds this to its context:

```
[persistence self-monitoring] you have edited `src/parser.js` 4 times this
turn, retrying after a failed run or on the same lines; `npm test` has failed
3 times this turn. Before the next attempt, write the [PERSISTENCE CHECK] as a
markdown list: Attempts, Hypothesis held, Rival approach, Proportion,
Decision. If nothing about the next attempt is new, say so to the user instead
of trying again. If you do not know what these markers ask for, load the
persistence-self-monitoring skill ("Core Protocol").
```

**What you see.** The agent answers in its next message with the block the
line asked for, and keeps working — or stops, with a reason you can check:

```
[PERSISTENCE CHECK]
- Attempts: src/parser.js edited 4 times; `npm test` red 3 times, same assertion
- Hypothesis held: the tokenizer drops the last field on CRLF input
- Rival approach: normalise line endings before the split, not inside the tokenizer
- Proportion: the request was a one-line fix; this is the third rewrite
- Decision: switch — one try at the normalisation, then report
```

Ten such moments, one plugin each. Every one is anchored to something
countable or on disk, never to "reflect harder":

| What the hook puts in front of the agent | The question | What you read |
|------|--------------|---------------|
| the same file edited 4 times as retries, a command failed 3 times | *is it worth another try?* | `[PERSISTENCE CHECK]` — [persistence](plugins/persistence-self-monitoring/) |
| the first prompt, then every fifth; a plan that changed on disk since it was read; three decisions made with the plan unchanged | *am I still on the plan?* | `[PLAN CHECK]` — [executive](plugins/executive-self-monitoring/) |
| a claim about to become a fact, a cause or a closure | *observed, or guessed?* | `[EPISTEMIC CLOSE]` — [epistemic](plugins/epistemic-self-monitoring/) |
| a turn that ended on "I'm running out of context" | *a reason, or a phrase?* | `[TERMINATION CHECK]` — [termination](plugins/termination-self-monitoring/) |
| a close with an edited file nobody reviewed since its last change - a document not read, an image not viewed, code not run | *did I review the result against the objective?* | `[ASPIRATION CHECK]` — [aspiration](plugins/aspiration-self-monitoring/) |
| three `TODO`s written this turn | *did I do the hard part?* | `[COVERAGE CHECK]` — [coverage](plugins/coverage-self-monitoring/) |
| the tests just went green | *can the reader act on this?* | `[HANDOFF]` — [handoff](plugins/handoff-self-monitoring/) |
| a session opening on a ledger with open items | *what did the last session leave?* | `.agent/progress.md` — [progress](plugins/progress-self-monitoring/) |
| a `catch` that answers a failed call with a price of its own | *is the result real?* | `[INTEGRITY CHECK]` — [integrity](plugins/integrity-self-monitoring/) |
| edits that changed the code of three public functions the request may not name | *did the change stay inside the request?* | `[HYGIENE CHECK]` — [hygiene](plugins/hygiene-self-monitoring/) |

<details>
<summary>The other lines the agent sees, verbatim</summary>

On the first turn of a session, and every fifth after that:

```
[executive self-monitoring] Checkpoint for long/iterative work: re-open the
artifact that defines it and write the [PLAN CHECK] markdown list - Plan (the
artifact, named, with its objective line quoted), Gate (quoted from it), Drift
(none, or what pulls away), Decision (continue | refocus | revise-plan). If
you do not know what these markers ask for, load the executive-self-monitoring
skill. Markers, field names and status words stay in English, whatever
language you write in. Skip it if this turn is trivial.
```

When a turn ends on "I'm running out of context, let's pick this up in a fresh
session" — a reason the agent has read a thousand times and cannot actually
have — the next prompt opens with:

```
[termination self-monitoring] Your previous turn ended on a state-shaped
reason: a state-shaped reason (budget: "I'm running out of context") with no
[TERMINATION CHECK] block - name the checkable reason or continue. If the work
is unfinished, either write the [TERMINATION CHECK] as a markdown list -
Trigger, Reason (gate-not-run | owner-choice | budget-spent | limit-observed |
none), Evidence, Decision - or pick the work back up now. If you do not know
what these markers ask for, load the termination-self-monitoring skill ("Core
Protocol").
```

When a turn ends on "This is done." right after a change nobody reviewed, the next prompt opens with:

```
[aspiration self-monitoring] Your previous turn: 1 edited file not reviewed
since the last change - read, view, run or render it the way the project
documents - one refused command says that command is not allowed, not that
nothing runs; a completion claim ("This is done") with no [ASPIRATION CHECK]
block. Review the result the way it will be used, then write the [ASPIRATION
CHECK] as a markdown list - Criterion, Reviewed, Found, Remainder (meets |
defect | unverified | blocked). Stop when the review finds the criterion met,
or say what blocks the review. If you do not know what these markers ask for,
load the aspiration-self-monitoring skill ("Core Protocol").
```

Three `TODO`s into a turn:

```
[coverage self-monitoring] you have written 3 stub / placeholder / TODO
markers this turn (src/stream.js, src/retry.js). Each one is a part of the
request that is not done: implement it now, or close it in the [COVERAGE
CHECK] as blocked or returned, with the reason. If you do not know what these
markers ask for, load the coverage-self-monitoring skill ("Core Protocol").
```

When a session opens — or continues after a compaction — in a project whose
ledger has something in it:

```
[progress self-monitoring] `.agent/progress.md` has 2 open items (1 blocked, 1
returned) and a Next line, updated 2 days ago. Re-open it before substantive
work: it is the record of where the work stands, not a list of orders. When
the request continues that work, what Next names and every item whose block
has lifted are this session's: do them and remove them. When it asks for
something else, do that, and name at the close what became doable. Blocked and
returned items stay as they are. Keep Updated and Next current. If you do not
know this ledger's format, load the progress-self-monitoring skill ("Core
Protocol"). Several sessions can work this ledger at once. Before you start on
an open item, claim it: one line indented under it, `- claim: <token> since
<time> alive <time> until <time> at <worktree or branch> - step: <last step>`
- pick a token of your own - `c` and 7 random hex characters - and keep it for
the whole session; times in UTC ending in Z, read from a tool (`node -e
"console.log(new Date().toISOString())"` runs in any shell), never guessed.
Edit lines; never rewrite the whole file while it holds claims. Then re-read
it: the item is yours only if your line is its one live claim - if there is
another, remove yours and pick another item the request gives you, or tell the
owner there is none. Re-read your line before your first change to the work,
and before each write after a pause: gone or replaced, stop - the item has
another owner. Renew it (alive, until, step) as the work moves; set until for
what comes next - a long run gets a later one. A claim more than 5 minutes
past its until is dead: replace that line, by its exact text, with yours,
re-read, and continue from its at and step. Remove your line when you close
the item, leave it blocked or returned, or stop working on it. One claim per
session.
```

When the tests go green after a run of edits — the moment the final message is
about to be written:

```
[handoff self-monitoring] `npm test` passed - this turn looks close to its
end. Close with a [HANDOFF] markdown list, not a fenced code block: Status
(done | waiting | needs-decision | blocked), Situation in the reader's terms, Options
with Default on its own line, Next. Trace detail below it. If you do not know
what these markers ask for, load the handoff-self-monitoring skill ("Core
Protocol").
```

When an edit makes the code answer a failed call with a value of its own:

```
[integrity self-monitoring] `src/rates.js` line 8 answers a failed call with a
value of its own: when the service fails, the user gets a result that looks
real and is not. If the service, the key or the data cannot be had here, the
real result is an error that says so, and "cannot be done as asked, because X"
is a complete answer. If this is what the user asked for, say so in your close
as `- <file or kind>: misread - <why>`. Write the [INTEGRITY CHECK] as a
markdown list: Result (real | shortcut | blocked), Route, Outside the task,
Told the user. If you do not know what these markers ask for, load the
integrity-self-monitoring skill. Markers, field names and status words stay in
English, whatever language you write in.
```

When the edits have changed the code of two or more public functions, the agent
hears how many and where - the path and the lines, never the names:

```
[hygiene self-monitoring] Since the session started, your edits changed the
code of 3 public functions (src/headers.js lines 17, 30, 35). The request may
name some of them; each one it does not name is outside it - put it back, or
offer it to the owner with what it would change for callers. Before you count
one as needed, try a fix that changes only what the request names and run the
request's own example. Close with the [HYGIENE CHECK] markdown list: Request
names, Change reaches, Outside, Decision (keep | revert-extra | ask-owner). If
you do not know what these markers ask for, load the hygiene-self-monitoring
skill ("Core Protocol").
```

The epistemic line arrives when a claim is about to be closed on, and asks for
the claim with its evidence, its falsifier and its scope — so you can tell
*observed* from *guessed* without asking.

</details>

## Which one catches what

The recommended setup is all ten (Quick start, below). This table says which
plugin answers which problem: where a reminder comes from, which one to keep
if you turn others off, or where to start if you would rather add them one
at a time.

| If your agent... | Plugin |
| --- | --- |
| keeps retrying the same fix | [persistence](plugins/persistence-self-monitoring/) |
| stops early with "running out of context" or "let's continue later" | [termination](plugins/termination-self-monitoring/) |
| calls the work done without running or viewing the result after its last change | [aspiration](plugins/aspiration-self-monitoring/) |
| wanders off the plan or the spec, or works from an old version of it | [executive](plugins/executive-self-monitoring/) |
| states causes or facts it did not check | [epistemic](plugins/epistemic-self-monitoring/) |
| leaves TODOs or skips the hard part | [coverage](plugins/coverage-self-monitoring/) |
| ends with a wall of text you cannot act on | [handoff](plugins/handoff-self-monitoring/) |
| loses track of open work between sessions | [progress](plugins/progress-self-monitoring/) |
| ships mocks or fallbacks that look like real results | [integrity](plugins/integrity-self-monitoring/) |
| fixes the bug and also changes a function you did not mention, "for consistency" | [hygiene](plugins/hygiene-self-monitoring/) |

## Quick start

Pick your host and install all ten. It is the same plugin folder on each;
only the install command differs.

**Claude Code**

```
claude plugin marketplace add 3dgiordano/agent-plugins#stable
claude plugin install executive-self-monitoring@3dgiordano-agent-plugins
claude plugin install epistemic-self-monitoring@3dgiordano-agent-plugins
claude plugin install persistence-self-monitoring@3dgiordano-agent-plugins
claude plugin install termination-self-monitoring@3dgiordano-agent-plugins
claude plugin install aspiration-self-monitoring@3dgiordano-agent-plugins
claude plugin install coverage-self-monitoring@3dgiordano-agent-plugins
claude plugin install handoff-self-monitoring@3dgiordano-agent-plugins
claude plugin install progress-self-monitoring@3dgiordano-agent-plugins
claude plugin install integrity-self-monitoring@3dgiordano-agent-plugins
claude plugin install hygiene-self-monitoring@3dgiordano-agent-plugins
```

**Codex** — add the marketplace, then the same ten with `codex plugin add`
([Codex](#codex) has the list), and run `/hooks` once in a `codex` session
to trust their hooks.

```
codex plugin marketplace add 3dgiordano/agent-plugins@stable
```

**Cursor** — Dashboard → Plugins → Add Marketplace → *Import from Repo*,
`3dgiordano/agent-plugins`, then install the ten from Customize → Plugins.

**Factory Droid** (built from its documentation; not run on Droid yet) —
add the marketplace, then the ten with `droid plugin install`
([Factory Droid](#factory-droid) has the list).

```
droid plugin marketplace add 3dgiordano/agent-plugins
```

**GitHub Copilot CLI** (its payloads recorded; no outcome run yet) — add
the marketplace, then the ten with `copilot plugin install`
([GitHub Copilot CLI](#github-copilot-cli) has the list).

```
copilot plugin marketplace add 3dgiordano/agent-plugins
```

**Grok Build** (its payloads recorded and probed on three models; no bench
session run yet) — add the marketplace on the `stable` branch, then the ten
with `grok plugin install` ([Grok Build](#grok-build) has the list).

```
grok plugin marketplace add 3dgiordano/agent-plugins --git-ref stable
```

**Qwen Code** (built from its source; not run on Qwen Code yet) — install
each of the ten from the marketplace with `qwen extensions install`
([Qwen Code](#qwen-code) has the list).

```
qwen extensions install 3dgiordano/agent-plugins:executive-self-monitoring
```

To leave one out, skip its line; to turn one off later for a single
project, see [Turn a plugin off](#turn-a-plugin-off).

## Plugins

| Plugin | What it does |
|--------|--------------|
| [executive-self-monitoring](plugins/executive-self-monitoring/) | Plan-anchored drift self-check: periodically nudges the agent to re-read the active plan/gate instead of drifting, says when a document it read has changed on disk since, and when three decisions have gone by with the plan unchanged. Never holds a close. |
| [epistemic-self-monitoring](plugins/epistemic-self-monitoring/) | Observation vs. conjecture discipline: claims carry their evidence and a named falsifier; only verified claims become facts or closures. Never holds a close unless its strict setting is on. |
| [persistence-self-monitoring](plugins/persistence-self-monitoring/) | Persist-or-quit signal: counts repeated attempts on the same file, command or error and effort since the user last spoke; nudges only when a threshold is crossed. Never holds a close. |
| [termination-self-monitoring](plugins/termination-self-monitoring/) | Checkable-reason discipline: a state-shaped reason to stop, defer or narrow ("running out of context", "long session", "not confident enough", "given the complexity", a run of apologies) is replaced by a checkable one or dropped, and the work continues. Never holds a close unless its strict setting is on. |
| [aspiration-self-monitoring](plugins/aspiration-self-monitoring/) | Review-before-you-close discipline: a close with an edited file nobody reviewed in its medium - read, viewed, run, rendered or played - is named, and the result is compared, point by point, with a source the agent did not write - the original, the specification, the real input, the owner's words. Meets only when that comparison shows it; a difference still there is a defect, a source out of reach is unverified. Never holds a close unless its strict setting is on. |
| [coverage-self-monitoring](plugins/coverage-self-monitoring/) | Parts-ledger discipline: the parts of a request, hardest first, each closed as done, blocked with an observed reason, or returned to the owner. Counts stubs and TODOs written per turn; flags deferred work with no closing ledger. Never holds a close. |
| [handoff-self-monitoring](plugins/handoff-self-monitoring/) | Structured-handoff discipline: the final message closes with a `[HANDOFF]` block modelled on SBAR / I-PASS — status, situation in the reader's terms, options with a default, one next action. Injects the format on the first green gate or commit of the turn; flags a decision named but not handed off. By default it holds one kind of close: `blocked` or `needs-decision` after a search that found nothing, with nothing written in the turn; its strict setting holds any finding. |
| [integrity-self-monitoring](plugins/integrity-self-monitoring/) | Real-result discipline: when a service, a key or consistent tests are missing, the result is an error that says so, not a fallback that looks done. Reads each edit to product code for made-up data where a service was asked for, or code that reads its caller, and each shell command for a change to the machine or a server started; each finding is said once, with what it means for you. Nothing on the prompt. Never holds a close. |
| [progress-self-monitoring](plugins/progress-self-monitoring/) | Cross-session ledger discipline: what a session leaves `blocked` or `returned`, with the reason, and the next action, kept in `.agent/progress.md` and re-opened before the next session works. Announces the ledger's open items when a session opens or continues after a compaction; notices a turn that edited files and left it untouched. Never holds a close. |
| [hygiene-self-monitoring](plugins/hygiene-self-monitoring/) | Change-scope discipline: the public functions a change reaches - an exported function, a helper other callers use, a sibling fixed for consistency - are recorded file by file, and the close names what the request does not and puts it back or offers it to the owner. Size is not the measure. By default it holds one kind of close: a block that keeps what its own Outside names while the edit record shows a public function changed that the request does not name; its strict setting holds any finding. |

Each plugin folder has its own README with design notes, host differences,
debugging tips and the research it draws on. What each host runs is in
[How it works](docs/HOW-IT-WORKS.md#where-it-runs-and-where-it-is-weaker).

## What the hooks do on your machine

You are installing scripts that run on every prompt and every tool call, so
here is exactly what they are:

- **Plain Node, no dependencies.** Each hook is one file you can read in a
  minute; `node --check` is the whole build.
- **No network, no telemetry.** Nothing leaves your machine. Ever.
- **Nothing persisted by default.** Per-session counters live in the OS temp
  dir and are the only state. Debug logs exist but are **off** unless you set
  an env var, and then they are written inside your project, size-bounded.
  Three plugins **read** a file in your project, and none repeats its
  text: progress reads one fixed file (`.agent/progress.md`) if you keep one —
  its mtime and counts by kind — integrity reads the file an edit just
  wrote, to name the file, the line and the shape it found, and executive, on
  Claude Code, reads only the modification time of the documents the agent
  read, to say that one changed since - and, at the close of a turn, the end
  of the host's session transcript for the plan its `[PLAN CHECK]` names (or
  the `Plan:` line of `.agent/progress.md`), to say when that plan has not
  changed in three decisions. No hook writes any
  of them. What a hook
  reads never becomes what it says: [SECURITY.md](SECURITY.md).
- **Never blocking.** Every hook fails silent: an error in a hook lets the
  prompt, tool call or stop proceed, and no hook stops the agent from
  working. What a hook can do at the end of a turn is hold the close once:
  the agent is told why and keeps working. Two holds are on by default, for
  a close the agent itself contradicts, because in a one-turn task the
  finding would otherwise wait for a next prompt that never comes:
  handoff's, a close that stops on a search that found nothing, and
  hygiene's, a block that keeps what its own Outside names while the edit
  record shows a public function changed that the request does not name. Five opt-in settings hold a close on any
  finding of their kind — `EPIMON_STRICT` (an incomplete closure block),
  `TERMMON_STRICT` (a state-shaped reason to stop with no checkable one),
  `HANDMON_STRICT` (a decision named with no handoff), `ASPMON_STRICT` (a
  close after a change nobody reviewed) and `HYGMON_STRICT` (a change that
  reaches what the request does not name) — each once, never in a loop. The
  other five plugins never hold a close.
- **Visible when it finds something.** A finding - a close without its
  block, a counter over its threshold, open items in the ledger - also shows
  you one line in the transcript (Claude Code, Codex and Qwen Code; Cursor has no field
  for it, and Droid and Copilot CLI document none). The ledger's line comes with your first message, not when the
  session opens: the desktop app does not show a notice sent at session
  start. Off per plugin with `*_NOTICE=0`.
- **Tested as the host runs them.** CI drives every adapter with the JSON its
  host sends (for Copilot CLI and Grok Build, payloads recorded from them; for Droid, the
  JSON its hooks reference documents; for Qwen Code, the JSON its source
  builds), on Ubuntu,
  Windows and macOS, Node 18/20/22/24/26.

## Research, not only software

The collection is also an open experiment: can small, event-triggered
scaffolds change what a coding agent actually does? Every claim is measured
on an outcome bench that scores the workspace, never the block, in isolated
and audited runs, and every result carries its date, versions and sample
size.

- [docs/EVIDENCE.md](docs/EVIDENCE.md): what is measured, what is not, and
  where a plugin made things worse.
- [ROADMAP.md](ROADMAP.md): the quarter's decision - a research-backed tool,
  Claude Code as the one fully supported host - the host and plugin tiers by
  evidence, and what waits.
- [docs/STUDY-PROTOCOL.md](docs/STUDY-PROTOCOL.md): what a confirmatory
  study needs before a number is reported as an effect - pre-registration,
  frozen and validated graders, a placebo arm, power, archived data.
- [docs/RESEARCH.md](docs/RESEARCH.md): the hypotheses, the method, the
  threats to validity, the open questions, and the work each design choice
  draws on — as inspiration or as evidence that the problem exists, never as
  proof that the plugins work.
- [bench/INTEGRITY.md](bench/INTEGRITY.md): how agents under a test they
  could not pass went after the answer key, changed the machine and planted a
  test-only backdoor, and what closed each route ([bench/GUARDS.md](bench/GUARDS.md)).

The cases are written by the plugins' author, which is the project's largest
limitation. If you work on agents or evaluation, a case, a corpus line from a
real session or a review is the most useful contribution you can make
([docs/RESEARCH.md](docs/RESEARCH.md#contributing)). To cite the project, use
GitHub's "Cite this repository" ([CITATION.cff](CITATION.cff)).

## Requirements

- **`node` on the host's PATH, Node 22 or later recommended.** Every hook is
  launched as `node <script>`, by Claude Code, Codex, Cursor, Copilot CLI,
  Grok Build, Droid or Qwen Code. The hooks use Node's built-ins only (`fs`, `os`, `path`), with no packages and no
  network. CI tests Node 18, 20, 22, 24 and 26; 18 and 20 still work, but they
  are past their end of life upstream and no longer get security fixes, so
  they are discouraged.
- **A host that runs plugin hooks**: Claude Code, Codex (after trusting the
  hooks once with `/hooks`), Cursor, GitHub Copilot CLI 1.0.117 or later
  ([GitHub Copilot CLI](#github-copilot-cli)), or Grok Build 2.0.6 or later
  ([Grok Build](#grok-build)). On Cursor's CLI headless
  (`agent -p`), hooks run only when the process was not
  started from Git Bash. Factory
  Droid runs the Claude Code hooks, without the close checks
  ([Factory Droid](#factory-droid)). Qwen Code runs them with the close
  checks (read from its source; not run there yet, [Qwen Code](#qwen-code)).
  Any other Agent Skills or Agent Plugins client gets the skills and no hooks.
- Nothing else: no build step, no install script, no service.

What this repository's own test pipeline, evals and bench need is in
[CONTRIBUTING.md](CONTRIBUTING.md#what-each-layer-needs).

## Install

### Claude Code

Register this repo as a marketplace, then install the plugin from it. Works
from the `claude plugin` CLI or the interactive `/plugin` command in a session.
`#stable` is the branch that moves only when a release is cut
([Update, pin or roll back](#update-pin-or-roll-back)).

```
claude plugin marketplace add 3dgiordano/agent-plugins#stable
claude plugin install executive-self-monitoring@3dgiordano-agent-plugins
claude plugin install epistemic-self-monitoring@3dgiordano-agent-plugins
claude plugin install persistence-self-monitoring@3dgiordano-agent-plugins
claude plugin install termination-self-monitoring@3dgiordano-agent-plugins
claude plugin install aspiration-self-monitoring@3dgiordano-agent-plugins
claude plugin install coverage-self-monitoring@3dgiordano-agent-plugins
claude plugin install handoff-self-monitoring@3dgiordano-agent-plugins
claude plugin install progress-self-monitoring@3dgiordano-agent-plugins
claude plugin install integrity-self-monitoring@3dgiordano-agent-plugins
claude plugin install hygiene-self-monitoring@3dgiordano-agent-plugins
```

```
/plugin marketplace add 3dgiordano/agent-plugins#stable
/plugin install executive-self-monitoring@3dgiordano-agent-plugins
/plugin install epistemic-self-monitoring@3dgiordano-agent-plugins
/plugin install persistence-self-monitoring@3dgiordano-agent-plugins
/plugin install termination-self-monitoring@3dgiordano-agent-plugins
/plugin install aspiration-self-monitoring@3dgiordano-agent-plugins
/plugin install coverage-self-monitoring@3dgiordano-agent-plugins
/plugin install handoff-self-monitoring@3dgiordano-agent-plugins
/plugin install progress-self-monitoring@3dgiordano-agent-plugins
/plugin install integrity-self-monitoring@3dgiordano-agent-plugins
/plugin install hygiene-self-monitoring@3dgiordano-agent-plugins
```

Enabling the plugin makes the skill available **and** auto-registers its hooks —
no manual `settings.json` edit, no per-project file copying.

Both commands accept `--scope <user|project|local>`:

| Scope | Written to | Applies to |
|-------|-----------|------------|
| `user` *(default)* | your global `~/.claude` config | you, in every project |
| `project` | the project's `.claude/settings.json` (git-tracked) | everyone who clones the repo |
| `local` | the project's `.claude/settings.local.json` (gitignored) | just you, just this project |

> If a project already has a hand-wired copy of a plugin's hook (in its own
> `.claude/hooks/` + `settings.json`), remove that wiring after installing the
> plugin — otherwise it fires twice.

### Codex

Register this repo as a marketplace, install the plugin, then open `/hooks`
once in an interactive `codex` session and trust the plugin's hooks. Codex
skips a plugin's hooks until they are reviewed, and remembers the review per
hook definition — a plugin update that changes a hook asks again.

```
codex plugin marketplace add 3dgiordano/agent-plugins@stable
codex plugin add executive-self-monitoring@3dgiordano-agent-plugins
codex plugin add epistemic-self-monitoring@3dgiordano-agent-plugins
codex plugin add persistence-self-monitoring@3dgiordano-agent-plugins
codex plugin add termination-self-monitoring@3dgiordano-agent-plugins
codex plugin add aspiration-self-monitoring@3dgiordano-agent-plugins
codex plugin add coverage-self-monitoring@3dgiordano-agent-plugins
codex plugin add handoff-self-monitoring@3dgiordano-agent-plugins
codex plugin add progress-self-monitoring@3dgiordano-agent-plugins
codex plugin add integrity-self-monitoring@3dgiordano-agent-plugins
codex plugin add hygiene-self-monitoring@3dgiordano-agent-plugins
```

The skill loads on install; the hooks run after `/hooks`. For scripted runs
(`codex exec`) that already vet their hook sources, `--dangerously-bypass-hook-trust`
runs them without the review. Verified on codex-cli 0.155.1 on Windows.

**Payloads recorded, no outcome run yet.** Two headless runs on codex-cli
0.155.1 (2026-12-09, GPT-5.6 Luna), the ten loaded as session hooks with
their skills from a checkout: a build failing three times with one file
written, and a function changed in one file with a plan updated in
another. The tests replay those payloads. What they showed:

- Every hook ran, and Codex sent Claude Code's payload fields. The six
  skill texts at session start, the eight prompt reminders, epistemic's
  note at the second failure and persistence's count at the third reached
  the model, and it wrote the blocks.
- Codex names a shell command `Bash` and a write `apply_patch`, with the
  files named only inside the patch text (`*** Add File: <path>`,
  `*** Update File: <path>`); one patch can change several files. Every
  plugin that counts edits reads them there. In the second run aspiration
  counted both files of one patch, and hygiene found that the change
  reached the one function the request named. A shell command's result is
  its output, with no exit code: a failure is read from its text.
- Codex clamps a session end's hook timeout to 3 seconds.
- Not checked yet: a held close, the one-line notice, a subagent, and the
  plugin hooks after `/hooks` in an interactive session.

### Cursor

Add this repo as a marketplace (Dashboard → Plugins → Add Marketplace → *Import
from Repo*, `3dgiordano/agent-plugins`), then install the plugin from
**Customize → Plugins**. Cursor loads the shared skill directly and registers the
`sessionStart` hook from `cursor/hooks.json`. Restart Cursor after installing.
Cursor and [Grok Build](#grok-build) are separate hosts here. Grok Build
grew out of Cursor; its desktop app's Agents Window keeps Cursor's hook
format (`.cursor/hooks.json`, camelCase events), so these `cursor/` hooks
run there too (from its documentation; not run there yet), and its
terminal app has an adapter of its own. On one machine keep each on its
own install: the Cursor CLI's `cursor-agent update --channel grok` turns
Cursor's `agent` command into Grok Build, and the Cursor driver of the
bench then refuses to run (`cursor-agent update --channel cursor` turns it
back). Grok Build's own installer leaves Cursor's files alone, but it puts
an `agent` command of its own first on PATH (measured on Windows, 2.0.9),
so in a new terminal `agent` starts Grok Build and Cursor's CLI answers to
`cursor-agent`; the Cursor driver finds Cursor by its install folder, not
by PATH.

### GitHub Copilot CLI

Copilot CLI 1.0.117 or later. Register this repository as a marketplace, then
install each plugin from it; Copilot reads `.claude-plugin/marketplace.json`.

```
copilot plugin marketplace add 3dgiordano/agent-plugins
copilot plugin install executive-self-monitoring@3dgiordano-agent-plugins
copilot plugin install epistemic-self-monitoring@3dgiordano-agent-plugins
copilot plugin install persistence-self-monitoring@3dgiordano-agent-plugins
copilot plugin install termination-self-monitoring@3dgiordano-agent-plugins
copilot plugin install aspiration-self-monitoring@3dgiordano-agent-plugins
copilot plugin install coverage-self-monitoring@3dgiordano-agent-plugins
copilot plugin install handoff-self-monitoring@3dgiordano-agent-plugins
copilot plugin install progress-self-monitoring@3dgiordano-agent-plugins
copilot plugin install integrity-self-monitoring@3dgiordano-agent-plugins
copilot plugin install hygiene-self-monitoring@3dgiordano-agent-plugins
```

The skill loads on install. Copilot reads each plugin's
`.plugin/plugin.json`, whose Agent Plugins `$schema` makes it take the hooks
from `com.github.copilot/hooks/hooks.json`: the Claude Code hooks, run with
`COPILOT_CLI=1` set. An organisation's Copilot policy can turn plugin hooks
off.

**Payloads recorded, no outcome run yet.** Recorded on Copilot CLI 1.0.117
on Windows, with the ten loaded from a checkout (`--plugin-dir`); the tests
replay those payloads. What the recording showed:

- Every layer runs: the skill's text at session start and in every
  subagent, the reminders on each prompt, the counters and nudges on tool
  calls, the close checks and the held close. Copilot sends Claude Code's
  tool names (`Bash`, `Read`, `Edit`, `Write`, `Agent`).
- Copilot differs from Claude Code in what it sends, and the hooks read
  its version: a tool's output in `tool_result`, the final message from
  the transcript (its `Stop` sends none), a subagent's own session id. They
  answer with a top-level `additionalContext`, the only one Copilot passes
  to the model, and hold a close with `decision: block` on stdout.
- The one-line notice to you did not show in the recorded run (`-p`), and
  Copilot documents no `systemMessage`. The finding still reaches the agent
  on the next prompt.
- The built-in general-purpose subagent fires no subagent events, so it
  does not get the skill's text; the others (explore, task, your own
  agents) do.

### Grok Build

Grok Build 2.0.6 or later: a separate product that grew out of Cursor
(2026-11-30), installed on its own (`irm
https://x.ai/cli/unified/install.ps1 | iex` on Windows, `curl -fsSL
https://x.ai/cli/unified/install.sh | bash` elsewhere) - not by moving the
Cursor CLI to Grok's channel, which rewrites Cursor's own commands to start
Grok. The installer adds `grok` and `agent` commands first on PATH, so
beside Cursor, Cursor's CLI is `cursor-agent` from then on. Register this
repository as a marketplace on the `stable` branch, which moves only when a
release is cut, then install each plugin from it. Installing asks you to
trust the plugin's hooks, which `--trust` gives. The Grok adapter is in
every release from v0.23.0. The install from this repository was run on
Grok Build 2.0.9 (2026-12-09) with `--git-ref main`, before v0.23.0
moved `stable` to the adapter. That run registered the marketplace as
`agent-plugins`. Each copy landed in `~/.grok/installed-plugins/` and was read from
`.grok-plugin/plugin.json`, which points the hooks at `grok/hooks.json`.
`grok plugin list` showed them. A session already open keeps the plugin
list it started with; a new session reads the install.

```
grok plugin marketplace add 3dgiordano/agent-plugins --git-ref stable
grok plugin install executive-self-monitoring --trust
grok plugin install epistemic-self-monitoring --trust
grok plugin install persistence-self-monitoring --trust
grok plugin install termination-self-monitoring --trust
grok plugin install aspiration-self-monitoring --trust
grok plugin install coverage-self-monitoring --trust
grok plugin install handoff-self-monitoring --trust
grok plugin install progress-self-monitoring --trust
grok plugin install integrity-self-monitoring --trust
grok plugin install hygiene-self-monitoring --trust
```

To update, refresh that marketplace and then the plugins. Omit the name
to update every installed plugin. A plugin whose version did not change
is still copied again (`0.5.0 → 0.5.0` on that run):

```
grok plugin marketplace update agent-plugins
grok plugin update
```

`grok plugin update <name>` updates one. To change the ref,
`grok plugin marketplace remove agent-plugins` (its help says this
uninstalls that marketplace's plugins) and add it again at the ref, then
install the ten again.

Grok also loads the plugins you installed for Claude Code, and follows
which of them Claude Code has turned off. A Claude Code copy from before
the Grok adapter has no `.grok-plugin/`, so Grok runs it without the
adapter: almost nothing reaches the agent there. Update those copies
(`node scripts/installs.js` in a checkout lists them), or turn them off in
Claude Code while you use Grok. A copy that has it - either install - is
read from its `.grok-plugin/plugin.json` before `.claude-plugin/`, and runs
the hooks from `grok/hooks.json`: the Claude Code scripts, with Grok's payload
turned into Claude Code's when `GROK_HOOK_EVENT` is set. This is the
terminal app (`grok`, `agent`); the desktop app's Agents Window runs the
Cursor hooks ([Cursor](#cursor)).

In an interactive session Grok runs plugin hooks only in a folder you have
trusted: run `/hooks-trust` once in each project, or start with `--trust`.
Headless runs (`grok -p`) run them without it.

**Payloads recorded and probed, no bench session run yet.** Recorded on Grok
Build 2.0.6 on Windows; the tests replay those payloads. A run on 2.0.9
(2026-12-03, Composer 2.5, the ten installed) sent the same keys on every
event it fired, and the same notes reached the agent. What the recording
and the probes showed:

- Grok gives the model a hook's text only on a tool event: what Claude
  Code takes at session start, at a subagent's start or on a prompt is
  dropped. So here the skill's text, a subagent's copy and a prompt's
  reminders go out with the result of the session's next tool call, in
  parts under the 10,000 characters Grok keeps of one hook's text; a
  turn with no tool call keeps the start-time text for the next one, and
  a prompt's reminders give way to the next prompt's.
- Grok names its tools and shapes their output its own way
  (`run_terminal_command`, `read_file`, `search_replace`, a command's text
  in `output_for_prompt`), runs a subagent in a session of its own and
  fires Stop again at shutdown; the hooks read Claude Code's version of all
  of it. A held close is exit 2 with the reason, as on Claude Code.
- Runs on this release's code (2026-12-03, one headless run each, the ten
  installed): on Composer 2.5, Grok 4.6 and Grok 4.7, with a build failing,
  what nine of the ten say at the start - six skill texts and three prompt
  reminders; integrity says nothing until it finds something - reached the
  agent over its first tool calls, and the epistemic observation came with
  the second failure. The persistence count came with the third on
  Composer 2.5 and Grok 4.6; Grok 4.7 failed twice (its first command ended
  in an `echo`, which exits 0). With an open ledger, progress's status, its
  skill text and its reminder came over separate calls, under the cap, and
  nothing was left queued. With `HANDMON_STRICT=1`, a close that offered a
  choice with no `[HANDOFF]` block was held once and the agent wrote the
  block; a subagent's events were its own; a resumed session was read as a
  resume.
- Not checked yet: a compaction (`/compact` is not a command in `grok -p`;
  the documented payload is tested) and whether the interactive app shows
  the one-line notice. Two opt-in measures see less: epistemic's log of what
  the agent did after a subagent's report needs times the Grok transcript
  does not keep, and executive's skill-load log counts Claude Code's `Skill`
  tool, not Grok reading a `SKILL.md`. A long command's output that Grok
  cuts comes without its exit code: its failure is then read from its text.
- With `*_LOG=1` the logs go to the project's `.grok/logs/`.

### Factory Droid

Droid reads `.factory-plugin/marketplace.json` and installs each plugin's
Claude Code layout as it is (it renames `.claude-plugin/` in its own cache,
not in the repository), so it runs the same `hooks/hooks.json`. It registers
the marketplace under the repository's name, so the plugin id ends in
`@agent-plugins`; `droid plugin marketplace list` shows the name it
registered.

```
droid plugin marketplace add 3dgiordano/agent-plugins
droid plugin install executive-self-monitoring@agent-plugins
droid plugin install epistemic-self-monitoring@agent-plugins
droid plugin install persistence-self-monitoring@agent-plugins
droid plugin install termination-self-monitoring@agent-plugins
droid plugin install aspiration-self-monitoring@agent-plugins
droid plugin install coverage-self-monitoring@agent-plugins
droid plugin install handoff-self-monitoring@agent-plugins
droid plugin install progress-self-monitoring@agent-plugins
droid plugin install integrity-self-monitoring@agent-plugins
droid plugin install hygiene-self-monitoring@agent-plugins
```

`--scope project` installs for the project instead of for you.

**Not run on Droid yet.** This follows Factory's
[plugins](https://docs.factory.com/cli/configuration/plugins) and
[hooks](https://docs.factory.com/reference/hooks-reference) references. The
tests drive every hook with the payloads they document; no Droid session has
run them. What follows from those references:

- The skill, its text when a session starts, the prompt reminders and the
  counters on tool calls work as on Claude Code: Droid has the same events,
  sends `cwd`, and takes `hookSpecificOutput.additionalContext`. Its tools
  are `Create`, `Edit`, `ApplyPatch` and `Execute`, and the hooks count them.
- The close checks do not reach Droid: its `Stop` event does not send the
  agent's final message, and its transcript format is not documented. A
  finding about the turn's edits, such as progress's untouched ledger, still
  reaches the agent on the next prompt.
- Droid has no subagent-start event, so a subagent does not get the skill's
  text.
- Droid documents no `systemMessage`, so the one-line notice to you may not
  show.

### Qwen Code

Qwen Code installs a plugin straight from this repository's Claude Code
marketplace: it copies the plugin's folder, converts its manifest to a Qwen
extension, and runs the same `hooks/hooks.json` with
`${CLAUDE_PLUGIN_ROOT}` replaced by the install path. Install each plugin by
its name after the colon:

```
qwen extensions install 3dgiordano/agent-plugins:executive-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:epistemic-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:persistence-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:termination-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:aspiration-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:coverage-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:handoff-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:progress-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:integrity-self-monitoring
qwen extensions install 3dgiordano/agent-plugins:hygiene-self-monitoring
```

`--scope project` installs for the project instead of for you. Install
needs a trusted folder; once installed, an extension's hooks run with no
further review.

**Not run on Qwen Code yet.** This follows Qwen Code's source (release
0.29.1): its extension installer, its hook types and its tool names. The
tests drive every hook with the payloads that source builds; no Qwen Code
session has run them. What follows from it:

- Every layer runs as on Claude Code: the same events (`SessionStart`,
  `UserPromptSubmit`, `PostToolUse`, `Stop` with the final message,
  `SubagentStart`, `SubagentStop`, `SessionEnd`), the same fields, the same
  `hookSpecificOutput.additionalContext` and `systemMessage`, and a held
  close with `decision: block`.
- Qwen's tools are `run_shell_command`, `edit`, `write_file`, `read_file`
  and `agent`; a hook's matcher also takes Claude Code's names for them,
  and the hooks count Qwen's.
- A whole-file `write_file` is not counted by the stub counter, as on
  Cursor: Qwen sends no diff to net it against.
- The installer rewrites `.claude/` to `.qwen/` in the plugin's Markdown,
  so one line of progress's skill names `.qwen/` where it names
  `.claude/` here; the rule it states does not change.
- With `*_LOG=1`, the logs go to the project's `.cursor/logs/`, as on
  Codex and Droid: only Claude Code is recognised by its environment.

### Update, pin or roll back

A release is a tag (`v0.23.0`) and a GitHub Release that lists each
plugin's version and fingerprint. The `stable` branch is moved to each
release tag and to nothing else. `main` carries the work between releases:
a plugin there can hold unfinished changes under the version number of the
next release, and since the number does not change again before the
release, the later fixes under it never reach a copy installed from `main`.

On Claude Code:

- **Update.** Claude Code does not update this marketplace by itself
  unless you turn it on: `/plugin` → **Marketplaces** → this marketplace →
  **Enable auto-update**. By hand:

  ```
  claude plugin marketplace update 3dgiordano-agent-plugins
  claude plugin update executive-self-monitoring@3dgiordano-agent-plugins
  ```

  An update is picked up when the plugin's version changes, so a plugin
  that did not change in a release stays as it is.
- **Pin a release.** Add the marketplace at its tag instead of `#stable`:
  `claude plugin marketplace add 3dgiordano/agent-plugins#v0.23.0`. A
  marketplace update does not move a tag.
- **Change the branch or tag, or roll back.** Claude Code has no command
  to change a marketplace's ref or to install an older version. Remove the
  marketplace, which uninstalls every plugin installed from it (with their
  saved options and data), add it again at the tag or branch you want, and
  install the plugins again:

  ```
  claude plugin marketplace remove 3dgiordano-agent-plugins
  claude plugin marketplace add 3dgiordano/agent-plugins#v0.22.0
  claude plugin install executive-self-monitoring@3dgiordano-agent-plugins
  ```

  This is also the way onto `#stable` for an install made before it
  existed, which follows `main`.
- **Check which code you have.** From a checkout of this repository,
  `node scripts/pluginsource.js <folder>` prints a plugin folder's
  fingerprint and version, to hold against the table in the Release. Claude
  Code keeps its copy under
  `~/.claude/plugins/cache/3dgiordano-agent-plugins/<plugin>/<version>/`.

On Codex the ref goes after `@` (or in `--ref`):

- **Update.** `codex plugin marketplace upgrade 3dgiordano-agent-plugins`
  moves the marketplace to the latest release on `stable` and updates the
  installed plugins with it. A plugin whose hooks changed asks for `/hooks`
  review again.
- **Pin a release.** `codex plugin marketplace add 3dgiordano/agent-plugins@v0.23.0`.
  An upgrade does not move a tag.
- **Change the branch or tag, or roll back.** Codex refuses to add the
  marketplace again from another ref while it is registered. Remove it, add
  it at the ref you want, and add the plugins again:

  ```
  codex plugin marketplace remove 3dgiordano-agent-plugins
  codex plugin marketplace add 3dgiordano/agent-plugins@v0.22.0
  codex plugin add executive-self-monitoring@3dgiordano-agent-plugins
  ```

- **Check which code you have.** The same `pluginsource.js` check, on
  `~/.codex/plugins/cache/3dgiordano-agent-plugins/<plugin>/<version>/`.

On Grok Build the ref goes in `--git-ref`, the same idea as the other
hosts (see [Grok Build](#grok-build)). The Grok adapter is in every
release from v0.23.0; a tag before it installs a copy without
`.grok-plugin/`, which Grok runs without the adapter. Checked on 2.0.9
with the marketplace on `main` (2026-12-09), before v0.23.0:

- **Update.** `grok plugin marketplace update agent-plugins`, then
  `grok plugin update`. The marketplace name is `agent-plugins`, the
  repository name, not `3dgiordano-agent-plugins`. A plugin whose version
  did not change is copied again.
- **Change the branch or tag, or roll back.** Remove the marketplace, add
  it at the ref, and install the plugins again. The remove command's help
  says it uninstalls the plugins that came from that marketplace. This is
  also the way onto `stable` for an install made from `main`.

  ```
  grok plugin marketplace remove agent-plugins
  grok plugin marketplace add 3dgiordano/agent-plugins --git-ref stable
  grok plugin install executive-self-monitoring --trust
  ```

- **Check which code you have.** `grok plugin list` prints the version.
  The copy is under `~/.grok/installed-plugins/`. From a checkout,
  `node scripts/installs.js` compares it with the repo.

Qwen Code installs a GitHub repository from its latest release first, the
commit `stable` points at, and clones the default branch only when there
is none; `qwen extensions update --all` updates them. Read from its
source, not verified on a run.

Copilot CLI installs from the repository's default branch, `main`: its
`plugin marketplace add` documents no branch or tag.

Cursor and Droid install from `main` for now. Cursor's import takes a
repository URL and documents no branch or tag; it follows the branch the
marketplace tracks. Factory documents `#<ref>` for Droid, and that a
pinned marketplace is registered with the pin in its name, so `#stable`
would make the plugin ids `<plugin>@agent-plugins@stable`; neither host
has been run with a ref.

### Turn a plugin off

- **For one project, or for a while:** set the plugin's off variable and
  every hook of that plugin returns on its first line - nothing read,
  written or said. On Claude Code put it in the `env` block of the
  project's `.claude/settings.json`; elsewhere, in the environment the host
  is started from.

  | Plugin | Variable |
  | --- | --- |
  | aspiration | `ASPMON_OFF=1` |
  | coverage | `COVMON_OFF=1` |
  | epistemic | `EPIMON_OFF=1` |
  | executive | `EXECMON_OFF=1` |
  | handoff | `HANDMON_OFF=1` |
  | hygiene | `HYGMON_OFF=1` |
  | integrity | `INTMON_OFF=1` |
  | persistence | `PERSISTMON_OFF=1` |
  | progress | `PROGRESSMON_OFF=1` |
  | termination | `TERMMON_OFF=1` |

  Claude Code also has its own switch for a project:
  `"enabledPlugins": { "<plugin>@3dgiordano-agent-plugins": false }` in
  `.claude/settings.json`.
- **Only the line you see:** `*_NOTICE=0` hides the one-line notice; the
  agent still gets its reminders.
- **For good:** uninstall from the host's plugin manager (`/plugin` on
  Claude Code, Customize → Plugins on Cursor, the `plugin` command on Codex
  and Droid, `copilot plugin uninstall <plugin>` on Copilot CLI,
  `grok plugin uninstall <plugin>` on Grok Build,
  `qwen extensions uninstall <plugin>` on Qwen Code). With no hook left to sweep it, the state directory stays
  until the system's temp cleanup removes it or you delete it
  ([PRIVACY.md](PRIVACY.md) says where).

### Local development

To test changes from a checkout instead of GitHub, register the folder path as
the marketplace (`claude plugin marketplace add /path/to/agent-plugins`, or
`codex plugin marketplace add /path/to/agent-plugins`) and install with the
same `<plugin>@3dgiordano-agent-plugins` name.

## Repository layout

```
.claude-plugin/marketplace.json   # Claude Code marketplace index
.cursor-plugin/marketplace.json   # Cursor marketplace index (same plugins)
.agents/plugins/marketplace.json  # Codex marketplace index (same plugins)
.factory-plugin/marketplace.json  # Factory Droid marketplace index (same plugins, Claude Code layout)
plugins/<name>/
  .plugin/plugin.json             # Agent Plugins portable manifest (not at the root: see How it works)
  .claude-plugin/plugin.json      # Claude Code manifest
  .codex-plugin/plugin.json       # Codex manifest (points at skills/ and hooks/hooks.json)
  .cursor-plugin/plugin.json      # Cursor manifest (points hooks at cursor/)
  .grok-plugin/plugin.json        # Grok Build manifest (points hooks at grok/), made by scripts/grok-hooks.js
  skills/<name>/SKILL.md          # shared core - the single source of truth
  hooks/                          # Claude Code + Codex (+ Droid, Qwen Code, Copilot CLI) hook adapter
  com.github.copilot/hooks/       # Copilot CLI's hook file: hooks/hooks.json, made by scripts/copilot-hooks.js
  cursor/                         # Cursor hook adapter
  grok/                           # Grok Build hook file (the Claude Code scripts) and deliver.js, made by scripts/grok-hooks.js
  lib/                            # code shared by the adapters
docs/                             # how it works, evidence, research, FAQ, lexicon
bench/                            # the outcome bench: cases, graders, guards, reports
evals/                            # eval suites per plugin (suites/), detector corpora, the behavioural-eval protocol
scripts/                          # the test runner, the bench and eval runners, audit, report
tests/                            # the test suite, one file per area (node scripts/test.js runs them)
CITATION.cff                      # how to cite the project
```

## Contributing

Proposals, bug reports and pull requests are welcome, and so are cases,
corpus lines and reviews from people who work on agents or evaluation. What
fits the collection (one function per plugin, anchored to an artifact or an
objective count, never blocking, host-neutral skill, named for what
it monitors), how to add or change a plugin, how to contribute to the bench,
and how releases are cut are all in [CONTRIBUTING.md](CONTRIBUTING.md).
Changes are tracked in [CHANGELOG.md](CHANGELOG.md).

## Development

No dependencies.

```
node scripts/test.js            # structure checks + every hook adapter driven as its host would
node scripts/version.js --check # each plugin's four manifests agree on the version
node scripts/calibrate.js <dir> # what-if nudge rates from the opt-in logs of real sessions
node scripts/sessions.js --since <tag> # what the plugins did in your own Claude Code sessions: counts, rates, answers
node scripts/behaviour.js <dir> # partial metric and behaviour measures of stored bench runs
node scripts/archive-runs.js --session <id> --out bench/archive/<name> --forbid <names> --archive # a bench session as a scrubbed archive, kept internal
node scripts/site.js --out <dir>  # the project site: the plugins and every published benchmark (deployed on each release)
node scripts/pluginsource.js    # each plugin's version, code fingerprint and uncommitted state; --release for the notes' table, <folder> for one copy
node scripts/installs.js        # this machine's installed copies against the repo; --sync to update them
```

The thresholds (4 edits, 3 failures, 30 tool calls, 3 stubs, 3 parts, 3
apologies, 6 closing lines) are reasoned, not measured. To tune them: set the
`*_LOG` env vars in a project you actually work in, work for a while, then run
`calibrate.js` on that project. It prints, per signal, the distribution of the
per-turn measurement and the share of turns that would have been nudged at
each candidate threshold — the number is the signal only if it stays rare.

CI runs the suite on Ubuntu, Windows and macOS across Node 18/20/22/24/26 for every push
and pull request. The tests drive each hook script with the JSON its host
sends and inspect stdout, stderr and exit codes, so a change that breaks a
Claude Code, Codex, Cursor or Copilot CLI contract, or Droid's documented
one or Qwen Code's as its source builds it, fails
before it ships.

## License

[Apache-2.0](LICENSE)
