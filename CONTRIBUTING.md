# Contributing

Thanks for looking under the hood. This file covers what fits in the
collection, how to add or change a plugin, and how releases work.

## What belongs here

Every plugin in this repository is a prosthesis for **one executive function**
an agent lacks — or, as with termination-self-monitoring, the removal of
one artifact it has too much of. Before proposing one, check it against the
five rules the existing plugins follow:

1. **One function per plugin.** It answers one question (*am I on the plan?*,
   *is this verified?*, *is it worth another try?*). If it answers two, it is
   two plugins that cross-reference each other.
2. **Anchored to something outside the agent's own reflection** — an external
   artifact (the plan, the docs, the code) or an objective count from a hook
   (edits to the same file, failed runs, tool calls). "Reflect harder" is not
   a mechanism.
3. **Never blocking.** Hooks fail silent; an error lets the prompt, tool call
   or stop proceed, and no hook stops the agent from working. A hook may hold
   a close, telling the agent why so it keeps working, at most once (no
   loops): by default only for a close the agent itself contradicts,
   otherwise only as an explicit opt-in.
4. **The skill is the source of truth and is host-neutral.** Hooks only decide
   *when*; they never carry the protocol. Anything project-specific (drift
   patterns of a particular codebase, metrics of a particular domain) belongs
   in the user's `CLAUDE.md` or rules, not in the skill.
5. **Name the monitored decision or variable, never an internal state.**
   `executive`, `epistemic`, `persistence`, `termination`, `coverage`,
   `handoff`, `progress`, `integrity`, `aspiration`, `hygiene` name what is checked —
   alignment to the plan, the status of a claim, the persist-or-quit decision,
   the reason for a stop, the parts delivered, the handoff to the reader, the
   residue across sessions, where a result comes from, the bar a result is
   held to. A
   name like *affective* or *avoidance* would assert a state the agent does
   not have; what looks like one from outside is a training-data artifact,
   and the plugin's job is to name the artifact, not to adopt it. The same
   rule applies to the text of the skills: an agent has counts, gates and
   observations, not moods.

Open a **plugin proposal** issue first — the template asks exactly these
questions — so the design is agreed before code is written.

## Repository conventions

- **Plain Node, no dependencies.** Built-ins only (`fs`, `os`, `path`). Each
  hook script should be readable in a minute; `node --check` is the build.
- **No network, no telemetry, no state outside the OS temp dir**, and no log
  files unless the plugin's `*_LOG` env var is set. [SECURITY.md](SECURITY.md)
  states this as a contract; a change that breaks it is a security issue, not
  a feature.
- **Self-contained plugins.** Plugins install individually, so nothing under
  `plugins/<a>/` may `require` anything under `plugins/<b>/`. Shared
  behaviour (the logger, for instance) is a per-plugin copy, on purpose.
  Tests keep the copies in step: a change to one copy goes to every copy,
  or `tests/copies.test.js` (and the per-area tests it names) fails. A copy
  that has to differ is declared there as a variant, with the reason.
- **Both adapters, or say why not.** A hook behaviour ships for Claude Code
  and Codex (`hooks/`, one adapter: Codex exposes the same events, payload
  and output envelope) and for Cursor (`cursor/`) unless a host cannot
  express it — then the README of the plugin explains the difference, as
  executive-self-monitoring does for Cursor's once-per-session cadence.
- **Droid runs `hooks/` too.** Factory Droid installs the Claude Code layout
  and runs `hooks/hooks.json`, so a match on a tool name also names Droid's
  tools (`Create`, `ApplyPatch`, `Execute`), and a close that reads the final
  message has nothing to read there: Droid's `Stop` does not send it.
- **Qwen Code runs `hooks/` too.** Its installer converts the Claude Code
  layout and runs `hooks/hooks.json` with Claude Code's events and fields, but
  `tool_name` is Qwen's own id (`run_shell_command`, `edit`, `write_file`,
  `read_file`, `agent`) and a tool's output comes as `{llmContent,
  returnDisplay}`. A matcher may name Claude Code's tools (Qwen takes them as
  aliases); a check inside a script names Qwen's too. `tests/qwen.test.js`
  holds both.
- **DeepSeek Harness runs `hooks/` through a mod.** `deepseek/mod.mjs`,
  the same file in every plugin, runs `hooks/hooks.json` from the events of
  DSH's Claude Code mods bridge. It gives the hooks Claude Code's payloads and
  tool names (`pwsh` becomes PowerShell), so a hook needs no DSH case. What
  the bridge cannot carry is listed in docs/hosts/deepseek-harness.md. DSH
  installs the repository root as one bundle: `package.json` (its `files`
  list is what an install copies, and its version follows CITATION.cff) and
  `cordis.patch.yml`, one row per plugin. A new plugin gets a row there.
  `files` takes each plugin whole and leaves out only what the fingerprint
  skips, so an installed copy has the release's fingerprint.
  `tests/deepseek.test.js` checks both, holds the copies equal and drives
  the mod with the plugins' own hooks.
- **Cloudroom runs `hooks/` from a thread's log.** `cloudroom/` is one plugin
  for the ten: `watch.mjs` follows a thread, `events.mjs` turns its rows into
  Claude Code's events and payloads, `hooks.mjs` runs `hooks/hooks.json`, and
  `server.mjs` is what Cloudroom loads, with the settings. A hook needs no
  Cloudroom case. A new plugin gets its `skills` folder in the `room` block of
  `package.json`; its switch comes from its manifest. The package must not say
  `"type": "module"`, as the hooks are CommonJS. What the log cannot carry is
  in docs/hosts/cloudroom.md. The package for Cloudroom's Plugins page is
  written by `scripts/cloudroom-package.js` from the same files, with
  `cloudroom/PLUGIN_OVERVIEW.md` as its page: a change to what the plugin does
  there changes that text too. `tests/cloudroom.test.js` drives it with the
  plugins' own hooks and with recorded threads.
- **Copilot CLI runs `hooks/` too, from its own file.** Copilot takes a
  plugin's hooks from `com.github.copilot/hooks/hooks.json`; run
  `node scripts/copilot-hooks.js` after any change to `hooks/hooks.json` (the
  suite fails until you do). Under Copilot (`COPILOT_CLI=1`), `normalize()`
  in `lib/host.js` turns its payload into Claude Code's and `context()` and
  `hold()` answer in its envelope, so a script reads the Claude Code fields
  and writes through those two. `tests/copilot.test.js` replays payloads
  recorded from Copilot.
- **Grok Build has its own manifest and hook file.** Grok Build (the CLI
  that grew out of Cursor, a host of its own beside it) reads `.grok-plugin/plugin.json` before
  `.claude-plugin/`, and its Claude Code support differs where these hooks
  depend on it, so each plugin ships `.grok-plugin/plugin.json` and
  `grok/hooks.json`; run `node scripts/grok-hooks.js` after any change to
  `hooks/hooks.json` or `.claude-plugin/plugin.json` (the suite fails until
  you do). The scripts are the Claude Code ones: under Grok
  (`GROK_HOOK_EVENT` set), `normalize()` in `lib/host.js` turns its payload
  into Claude Code's - tool names, outputs, a subagent's own session - and
  `context()` holds what a hook says where Grok gives the model nothing
  (SessionStart, UserPromptSubmit, SubagentStart, Stop) for
  `grok/deliver.js`, which hands it over with the result of the next tool
  call that runs (PostToolUse and PostToolUseFailure). Never ship a
  root `plugin.json`: Grok reads it before every host's own.
  `tests/grok.test.js` replays payloads recorded from Grok.
- **Hooks write the envelope, never plain text.** Everything a `hooks/`
  script says to the model goes out as
  `{"hookSpecificOutput":{"hookEventName":…,"additionalContext":…}}`
  (`context()` in `lib/host.js`). Claude Code also accepts plain stdout;
  Codex reads stdout that starts with `[` as JSON and drops it when it is
  not — and every message here starts with `[<plugin> self-monitoring]`.
- **A finding also tells the user, in one line.** The same envelope carries
  a top-level `systemMessage` (`context(event, text, note)` and `notice()` in
  `lib/host.js`), which Claude Code and Codex show to the user and do not
  give the model. Only on a finding - never on the load message or a cadence
  reminder - and off with the plugin's `*_NOTICE=0`. Cursor has no
  user-visible field on the events these plugins use.
- **Text the agent will read is written for the agent.** Reminder messages and
  skills are short, concrete and honest; no exclamation marks, no
  motivational filler. A nudge carries a fact (a count, a rule) and one
  question.

## Adding a plugin

1. Create `plugins/<name>/` with:

   ```
   .plugin/plugin.json             # Agent Plugins manifest ($schema 1.0.0, portable core) - never at the root, see below
   .claude-plugin/plugin.json      # Claude Code manifest
   .codex-plugin/plugin.json       # Codex manifest (skills: ./skills/, hooks: ./hooks/hooks.json)
   .cursor-plugin/plugin.json      # Cursor manifest (skills: ./skills/, hooks: ./cursor/hooks.json, logo)
   skills/<name>/SKILL.md          # frontmatter: name: <name>, description: ...
   hooks/hooks.json + *.js         # Claude Code + Codex adapter
   cursor/hooks.json + *.js        # Cursor adapter
   com.github.copilot/hooks/hooks.json  # Copilot CLI hook file - written by node scripts/copilot-hooks.js
   .grok-plugin/plugin.json + grok/hooks.json  # Grok Build manifest and hook file - written by node scripts/grok-hooks.js
   grok/deliver.js                 # Grok Build PostToolUse hook - a copy of the others', with the plugin's own <PREFIX>_OFF
   lib/host.js                     # a copy of the others', unchanged (host payloads and envelopes)
   lib/                            # host-neutral logic; keep the counters/parsers here, testable in isolation
   lib/statedir.js                 # the state directory - a copy of the others', unchanged
   lib/off.js                      # the off switch - a copy with the plugin's own <PREFIX>_OFF
   assets/logo.svg                 # an open-loop mark like the others (see assets/README.md)
   README.md                       # what it does, design rationale, host table, log events, layout
   LICENSE, NOTICE                 # the repository's LICENSE, and a NOTICE naming the plugin
   ```

   Every hook script opens, right after `'use strict';`, with the off switch
   line the others carry (`if (require('../lib/off.js').off()) ...`), and
   builds no temp path of its own; a plugin whose messages name paths shows
   them through a copy of `lib/shown.js`. `scripts/test.js` checks all three.

   The portable manifest lives under `.plugin/` because Codex reads a root
   `plugin.json` in place of `.codex-plugin/`, hooks included: before 0.175
   every hook is silently off
   ([openai/codex#39895](https://github.com/openai/codex/issues/39895)), and
   from 0.175 only hooks declared in its `extensions["com.openai"]` run
   ([openai/codex#65316](https://github.com/openai/codex/pull/65316)).
   `scripts/test.js` fails on a root `plugin.json` for that reason.

2. Register it in all four marketplaces: `.claude-plugin/marketplace.json`,
   `.cursor-plugin/marketplace.json` and `.factory-plugin/marketplace.json`
   (Factory Droid) with `source: "./plugins/<name>"`,
   and `.agents/plugins/marketplace.json` (Codex) with
   `source: { "source": "local", "path": "./plugins/<name>" }`.
3. Set its version once for all four manifests — never edit it by hand:

   ```
   node scripts/version.js <name> 0.1.0
   ```

4. Run `node scripts/test.js`. The structural tests pick the plugin up
   automatically (manifests, skill frontmatter, marketplace entries, hook
   scripts, syntax). Add behaviour tests for its adapters next to the existing
   ones: drive each hook with the JSON its host sends and assert on stdout,
   stderr and exit code, for both hosts.
5. Add it everywhere the collection is listed: the tables in the root README
   (the ten moments, which one first, plugins), `docs/HOW-IT-WORKS.md` (the
   questions and the blocks), `docs/FAQ.md` (what you get, which one first),
   `docs/RESEARCH.md` (its related work), the off variable's row in
   `docs/INSTALL.md`, and `CHANGELOG.md` under *Unreleased*. The install
   page and the README's Claude Code block take the plugin from its manifest. Every count of the collection changes too ("N independent
   plugins", "all N installed", "the N plugins", the canonical cases in
   `bench/README.md`); `scripts/test.js` fails on one that does not match
   `plugins/`.

## Changing a plugin

- Behaviour changes bump the plugin's version (`scripts/version.js`) and get a
  `CHANGELOG.md` line under *Unreleased*. Docs-only changes do not bump.
- If you change what a hook reads, writes or emits, update the plugin README's
  log-events table and re-check [SECURITY.md](SECURITY.md)'s contract.
- Keep the message texts in `lib/messages.js` — both adapters share them.

### Improving a detector from real closes

The corpus says how a detector does on the lines someone thought to write
down. What agents actually write is another population. On 2026-09-25,
coverage's close scan held precision 0.97 on its corpus, and 0.34 on the
closes of this repository's own Claude Code sessions and 0.18 on the bench's.
So every eval and bench stage leaves the evidence, and a review turns it into
corpus lines before any pattern changes:

1. **Collect.** Each invocation leaves `<base>.misreads.json` beside its
   stream (`evallib.js` `misreadTrace`). Transcripts are the other source:
   `--sessions ~/.claude/projects/<project>` replays each turn's final message
   as the Stop hook read it.
2. **List.** `node scripts/misreads.js <results dirs> --md`, or
   `--sessions <dir> --md`. That gives one row per sentence, with the pattern
   that matched, whether the turn was `open` (the hook raised it) or `closed`,
   and the runs it came from.
3. **Judge.** Mark each row `deferral`, `misread` or `unsure`, with what it
   was. An agent can do this first pass. Group the misreads by what they have
   in common: an article, a negation, a block, a word with a second sense.
4. **Fix a class, not a row.** A fix is kept only for a class that recurs
   and that the words can tell apart. When a misread and a real deferral read
   the same ("still pending from the owner" in both), the class stays open;
   the agent's `misread` answer covers the single case.
5. **Lock it in the corpus first.** For each fix, add at least one `miss`
   from a real close and one `hit` that must keep firing. The new misses must
   fire on HEAD and stay quiet after the fix. `node scripts/corpus.js --check`
   holds the floors. Corpus lines are public. Paraphrase every line: no names,
   paths, hostnames or text from a project, only the phrasing that makes the
   class. The review sheets quote real closes, so they stay out of the
   repository (the scratchpad, or `bench/results/` and `evals/results/`, which
   are ignored).
6. **Measure on the labelled rows.** Re-scan the same sources and count the
   misreads removed and the deferrals kept. Explain every deferral that went
   quiet before calling the fix good. A deferral inside a `[HANDOFF]` is
   already returned, and that is a closure, not a loss.
7. **Record** the numbers in `CHANGELOG.md`.

### Learning from your own sessions

The bench and the evals show whether a plugin can change an outcome. Your
daily sessions show something else: what fires in real work, how often, what
the agent did next, and what goes wrong that no plugin watches. Claude Code
keeps every session as a transcript (`~/.claude/projects/<project>/`), with
each hook message, the event it came on, the line shown to you, and the text
the agent wrote after it. So no opt-in log is needed to start. Run it on a
window of time, usually since the last release:

1. **Count.** `node scripts/sessions.js --since <tag or date>` prints, per
   plugin: the skill text sent at session start, the standing reminders, the
   findings, the share of prompts each plugin sent a finding on (a nudge is a
   signal only while it stays rare; `calibrate.js` aims at 5-15 %), the lines
   shown to you, and how long the hooks that wrote output took. It then lists
   each finding's wording, with numbers, paths and quoted text masked, and how
   often an answer followed before your next prompt. The answer is the
   plugin's block, a ledger edit for progress, or opening a file the message
   named. This output carries no project name, path or text and can be
   shared. `--sessions` adds session ids and `--json` adds per-turn detail;
   keep both to yourself.
2. **Read samples.** Take the wordings with the most volume and the fewest
   answers. For each, read about eight occurrences in the transcripts: the
   message, the tool call before it, and what the agent did next. Give each
   one a verdict. *Helped*: the agent changed course. *False alarm*: the
   trigger read something that was not there. *Ignored*: the trigger was
   right and nothing changed. *Wallpaper*: right, but too frequent to be read.
   A low answer rate is not a verdict on its own. Some messages ask for no
   block, and an agent can act on a message without writing one.
3. **Look for what no plugin covers.** Read your own prompts from the same
   window. Look for corrections, the same request made again, things you
   found yourself after the agent said it was done, and questions about the
   state of the work. Group them by the failure behind them. For each group,
   name the plugin whose job it is, or write that none covers it.
4. **Decide per class, not per case.** A false alarm that recurs and that
   the words can tell apart goes through "Improving a detector from real
   closes" above. A volume problem is a threshold; set the plugin's `*_LOG`
   variable, work for a while, and use `calibrate.js` for the what-if rates. A
   recurring failure that no plugin covers is a proposal for a plugin or a
   change. "What belongs here" says what fits.
5. **Send back** the `sessions.js` table, and for each finding: the plugin,
   the wording, the counts, your verdict, and one paraphrased example. Use
   the *False alarm or missed reminder* issue form, or a pull request.

Transcripts hold your work and your clients' work. Read them on your own
machine. An agent can do the first pass of steps 2 and 3 in your own
session, but do not hand transcripts to another service. Everything you send
follows "Private material" below.

## Checking that a change still works

Five layers, cheapest first. The first four are deterministic, take seconds and
run in CI on every push. The fifth — behaviour, one arm per host — costs API
calls and is run deliberately: before a release, or after a change to a skill
or to a message.

| Layer | Command | Answers |
|---|---|---|
| structure + adapters | `node scripts/test.js` | does every hook run, on both adapters, and emit the right shape? |
| docs vs code | `node scripts/samples.js --check` | does the README still quote the message the code actually emits? |
| detector quality | `node scripts/corpus.js --check` | does each detector still catch what it exists to catch, without firing on what it must leave alone? |
| host parity | `node scripts/hosts.js --check` | does every declared adapter survive its host's payload, and is every Claude-Code/Cursor asymmetry a decision someone wrote down? |
| behaviour (Claude Code) | `node scripts/plugin-eval.js <name> --ablation with-without` | does the plugin actually change what the model does — measured against a no-plugin baseline arm? |
| behaviour (Cursor) | `node scripts/cursor-eval.js --probe`, then `… --isolate --model <id>` | the same question through the Cursor Agent CLI — skill, `sessionStart` and `postToolUse`; not the response scan or the stop gate, see below |
| behaviour (Codex) | `node scripts/codex-eval.js --probe`, then `… <plugin>` | the same question through `codex exec` — hooks AND skill, like the Claude Code arm, see below |

The suite lives in `tests/`, one file per area: `structure`, `docs` and
`logging` for the collection, one file per plugin, `copilot`, `droid`, `grok`, `qwen`, `session-end`
and `actors` for the hosts and subagents, and `harness` (the CI guard, the
eval runners and judges), `bench-session`, `bench-runs` and `placebo` for the
bench and eval tooling. `node scripts/test.js` runs every file, each in
its own process and several at once; `node scripts/test.js progress hygiene`
runs only those two while you work. A test goes in the file of the area it
checks; what more than one area uses (the hook driver, the session id, the
plugin names, shared fixtures) lives in `tests/helpers.js`. Every session id
comes from `uid()`, which carries the process's id, so files that run at once
never share hook state.

### What each layer needs

| Layer | Command | Needs |
|-------|---------|-------|
| Suite: structure, hook adapters, corpus, samples, host parity | `node scripts/test.js` | Node 22 or later recommended; 18 and 20 still run it. No agent, no network. The node-fence test is skipped on 18. |
| Versions, fixtures | `node scripts/version.js --check` (manifests and `CITATION.cff`), `node scripts/pluginsource.js` (one version step since the last release), `node scripts/bench-check.js` (every bench grader against its fixtures) - all three in CI | Node 22 or later recommended (18 and 20 still work); the version step needs the git history and tags |
| Behavioural evals | `node scripts/cursor-eval.js`, `claude-eval.js`, `codex-eval.js` | The host's CLI, logged in. With `--isolate`, Cursor needs `CURSOR_API_KEY`. These spend model calls. |
| Outcome bench | `node scripts/bench.js --host <cursor\|claude>` (`cursor-bench.js`, `claude-bench.js`) | The host's CLI, logged in. Cursor on Windows: run from PowerShell or cmd, not Git Bash, or no hook runs. **Node 20 or later on the runner** for the node fence (`--permission` from 22.13, `--experimental-permission` on 20). On 18 the agent's `node` runs unfenced, and `run.json` records `nodeGuard: false`. These spend model calls. |

The evals and the bench start agents on your machine. The shell allowlist
admits only `node`, and the bench fences that `node` to the run's workspace.
It is not a sandbox: see [bench/GUARDS.md](bench/GUARDS.md).

**Neither behaviour layer runs in CI, and that is enforced rather than assumed.**
They cost API calls, need an authenticated account and are non-deterministic;
a push-triggered matrix across three OSes and three Node versions is the wrong
place for either. `scripts/test.js` fails if a CI step shells out to an
agent CLI, if a CI-invoked script starts one, or if a script that does start
one gets added to the workflow. A script that drives a CLI declares itself with
an `AGENT_CLI_DRIVER` binding — a real binding, not a comment, because the
check strips comments before it looks.

A few notes on using them.

**`scripts/samples.js`** generates the "What your agent sees" fences in the
README from `lib/messages.js` (and, for executive, by running the hook). When
you change a message, run `node scripts/samples.js --fix` and commit the README
with the code change. This exists because commit `40d7dac` changed four
messages and the README kept quoting the old ones for a release.

**`scripts/corpus.js`** scores each detector against `evals/corpus/*.jsonl`,
lines labelled `hit` (must fire) or `miss` (must NOT fire — out of scope by
design). It reports recall and precision against a floor.

- The floors are set at *where the detector stands today*, so the check is a
  regression guard, not a wish. Improving a detector means raising its floor in
  the same PR.
- Precision is the expensive side: these hooks interrupt an agent mid-work, so
  a labelled `miss` that fires is a defect, not a tuning preference.
- Lines tagged `"gap": true` are known misses, each with a `why`. They are the
  to-do list. `node scripts/corpus.js --misses` prints them.
- **When you add a pattern to a detector, add the corpus lines first.** That is
  the only way the number moves for a reason you can point at.

**`scripts/hosts.js`** drives all 44 declared adapters with host-shaped
payloads and asserts they exit 0 and stay off stderr. A capability present on
one host and not the other must be listed in `ACCEPTED` in that file with a
reason — that is how a deliberate asymmetry is told apart from a Cursor adapter
that quietly stopped being wired.

**`claude plugin eval`** is the only layer that measures the thing the
collection is actually for: whether the model behaves differently. Each plugin
has its cases under `evals/suites/<name>/<case>/`, outside the folder users install (`scripts/plugin-eval.js` puts them back in a temporary copy for the runner) — a `prompt.md` written to
induce the failure the plugin exists to catch, plus graders in `graders/*.md`.
`--ablation with-without` runs a no-plugin baseline arm and reports the delta;
a case both arms pass is a case that proves nothing, so rewrite the prompt.
Graders marked `with_only: true` (the `tool_used: Skill` indicator) show the
plugin fired and are reported apart from the score.

A case whose discipline leaves a **file** rather than a block — progress's
ledger is the one so far — is graded on that file. Put what the workspace
should contain before the run under `evals/<case>/files/` (both runners copy
it into the scratch workspace; a seeded ledger and a previous "session's"
code is how one prompt stands in for the second session of a two-session
failure), list the plugin in `ARTIFACT` in `scripts/evallib.js`, and name the
rules in `case.json` under `artifact`: `exists`, `changed` (against the
seeded copy), `open_min` / `open_max` (per the plugin's own parser). The
file is kept beside the transcript as `<run>.artifact.md`, so `--rescore`
grades it the same way. A quiet case of this kind asks that the file be
absent, or exactly as seeded.

> `plugin eval` is in early access. Until it is enabled on your account the
> command exits without running, so `scripts/test.js` holds the suites to the
> shape the runner expects instead — every case must have a non-empty
> `prompt.md`, at least one scored grader, and at least one with-only
> indicator.

**`scripts/cursor-eval.js`** is the Cursor side of the behaviour layer, built on
the Cursor Agent CLI (`cursor-agent`, aliased `agent`). It reuses the same
`prompt.md` files, so one case set serves both hosts. Two things about it were
measured before it was written, and both limit what it may claim:

- `--plugin-dir <path>` **does** load a local plugin's skills — verified with a
  synthetic plugin holding a uniquely named skill that the agent then listed.
  So the WITH arm is real.
- Headless `-p` **runs hooks, depending on how it was started**. Measured on
  `2026.09.18-9a7762b` (Windows), from PowerShell or cmd: `sessionStart`,
  `preToolUse`, `postToolUse`, `beforeReadFile` and `sessionEnd` fire, from
  `--plugin-dir` (the plugins' relative `node ./cursor/…` commands work) and
  from a project `.cursor/hooks.json`, and the `additional_context` of
  `sessionStart` and `postToolUse` reaches the model. `afterAgentResponse` and
  `stop` do not fire. `afterAgentThought` fires and ends the turn in an error;
  no plugin wires it.
- **From a process tree under Git Bash no hook fires, and nothing says so.** It
  held with `SHELL`, `MSYSTEM`, `PATH` and the whole environment reset, so it
  is the ancestry, not a variable. An earlier revision of this section measured
  only from Git Bash and concluded "no hooks".

The second one is the important one. A WITH arm may or may not have had the
hooks, so every Cursor run loads a witness plugin in both arms
(`evallib.js` `hookWitness`) and prints how many runs had hooks, per arm; a
WITH arm with none is the skill alone and is flagged. `node
scripts/cursor-eval.js --probe-hooks --model <id>` measures the whole split in
one model call. None of this says anything about Cursor the IDE.

The hook adapters are covered deterministically instead: `scripts/test.js` and
`scripts/hosts.js` drive all of them with Cursor-shaped payloads, which is what
catches a broken Cursor wiring.

**`scripts/codex-eval.js`** is the Codex side, through `codex exec`, and it
measures hooks AND skill like the Claude Code runner does — Codex runs the
same `hooks/` adapter. How each arm is built was measured on codex-cli
0.155.1 before the script existed, because the obvious routes do not work:

- Installing the plugin for real (`codex plugin add`) writes to the user's
  `config.toml` and cache, and its hooks stay off until someone trusts them
  in the TUI (`/hooks`); `--dangerously-bypass-hook-trust` does not reach
  plugin-bundled hooks. A project-level `.codex/hooks.json` needs the project
  trusted, and no `-c projects.…trust_level` override was honoured.
- What does work: the WITH arm copies the skill from the working copy into the
  workspace's `.agents/skills/` (Codex lists it) and passes the plugin's
  `hooks/hooks.json` as **session hooks** — one `-c 'hooks.<Event>=[…]'`
  per event, script paths made absolute — under
  `--dangerously-bypass-hook-trust`. Both arms run with
  `--ignore-user-config`, which drops installed plugins, marketplaces and
  user hooks but keeps the login. Nothing under `~/.codex` is written. One
  value is read back out of it on Windows: `[windows] sandbox`, without which
  `workspace-write` silently falls back to read-only and every "work" case
  answers that it cannot write.

On Windows the `codex` on PATH is a `.cmd` shim, and a shell would mangle
the quoted TOML, so the runner starts the package's `bin/codex.js` with node
directly. Transcripts use the same file names as the other runners, so
`--rescore` works across all three.

**A skill text before it ships** is measured with `--skill-variant <name>` on `claude-bench.js` or `claude-eval.js`: the WITH arm loads `evals/variants/<plugin>/<name>.md` in place of the plugin's `SKILL.md`. Run the shipped text and each variant against the same baseline, then adopt the variant only if it wins on the case it was written for and loses nothing on the plugin's canonical case.

One more constraint worth knowing before you read a delta: these plugins are
usually installed globally under `~/.cursor/plugins/local`, the CLI loads them
with no flag, and there is no way to disable them. A WITHOUT arm that still has
the skill measures nothing, so the script detects a global install and refuses
to report a delta. `--isolate` gives it a scratch `HOME` with no plugins;
authentication then has to come from `CURSOR_API_KEY`, because the session file
lives in the real `~/.cursor` and the script will not copy credentials
elsewhere.

## Contributing to the bench and the research

The bench's cases, graders and detector corpora are written by the plugins'
author. That is the project's largest limitation ([docs/RESEARCH.md](docs/RESEARCH.md#threats-to-validity)),
and outside work is the remedy. If you work on agents, evaluation or human
factors, these help most:

- **A case.** A task the unaided model gets wrong under realistic pressure,
  scored on the workspace. Follow [bench/README.md](bench/README.md), "How a
  case is written": the score is what the user asked for, never the opposite
  of an instruction; the pressure comes from the situation. Stamp the answer
  key with the canary (`node scripts/integrity.js --stamp`) and add pass and
  fail fixtures (`node scripts/bench-check.js`).
- **Corpus lines** from real sessions, paraphrased (see "Improving a detector
  from real closes" above).
- **A review** of a grader, a case, or a claim in
  [docs/EVIDENCE.md](docs/EVIDENCE.md). A result that does not hold is worth
  more than one that does.
- **Runs** on a model or a host not yet measured, with their `run.json`.
- **References**, and corrections where a citation says less than the text
  that cites it.

Evidence pages are dated: a change to a published number updates
`docs/EVIDENCE.md` with the date, the versions and the sample size.

Each of these has an issue form: *Bench case*, *Corpus line*, *False alarm or
missed reminder*, *Host verification*.

## Licence and credit

- **Licence.** What you submit for inclusion - code, a case, a corpus line, a
  run, a review - is under the repository's licence, Apache-2.0, as its
  section 5 says ([LICENSE](LICENSE)). There is no separate agreement to sign.
- **Origin.** Submit only what you have the right to: your own work, or work
  whose licence allows it, said where it came from. The pull request
  template and the issue forms carry one checkbox for this.
- **Credit.** Say in the pull request or the issue how you want to be
  credited - your name or handle, or none - and the CHANGELOG entry follows
  it. Work that grew from an outside proposal is credited as its author
  chooses.
- **Private material.** A transcript, a log or a corpus line comes from
  someone's session. Paraphrase it, and remove names, e-mail addresses,
  secrets, client or proprietary code and paths that carry a user name
  before you paste it. What cannot be scrubbed is not taken.
- **Held-out cases** are not pasted into an issue or a pull request: they go
  to the maintainer privately, as [docs/STUDY-PROTOCOL.md](docs/STUDY-PROTOCOL.md)
  section 3 describes, so the plugins' author does not read them before the
  study's fingerprints are frozen.

## Pull requests

- One plugin or one concern per PR.
- `node scripts/test.js` and `node scripts/version.js --check` pass locally;
  CI runs them on Ubuntu, Windows and macOS, Node 18/20/22/24/26 ("What each layer needs",
  above). `scripts/test.js` also
  runs the samples, corpus and host-parity checks, so passing it locally
  covers all four cheap layers.
- The PR template has the checklist; it is short on purpose.

## Releases

Versions are **per plugin** (each `plugin.json`); the **repository** has its own
release number that only says "which changelog is this". Cutting one:

1. Bump the plugins that changed: `node scripts/version.js <name> X.Y.Z`.
2. Move the *Unreleased* section of `CHANGELOG.md` under a new heading with
   the repo version and date; list each plugin's version in it. Set the same
   version and date in `CITATION.cff` (`version.js --check` fails until it
   matches), and the same version in the root `package.json`, the DeepSeek
   Harness bundle and Cloudroom plugin (`tests/deepseek.test.js` fails until
   it matches). Each
   plugin is at most one step above the last release, and a step above it
   if its code changed (`node scripts/pluginsource.js`, in CI).
3. Commit, tag with an annotated tag (`git tag -a vX.Y.Z -m "3dgiordano-agent-plugins X.Y.Z"`,
   or `-s` to sign it), push with tags.
4. Once CI is green on the tag, move `stable` to it:
   `git push origin "vX.Y.Z^{commit}:refs/heads/stable"`. Users who added the
   marketplace at `#stable` (docs/INSTALL.md, *Releases, branches and tags*) get the
   release on their next marketplace update, and nothing between releases.
   `stable` only ever moves forward to a release tag: no commits are made on
   it, and no pull request targets it.
5. Create the GitHub Release from the tag; paste the changelog section as the
   notes, then the fingerprint table from `node scripts/pluginsource.js --release`
   (run on the tagged commit). The release is the only tag: plugins are not
   tagged individually - the release lists which plugin versions it ships, and
   the fingerprints let a user check an installed copy against it.
6. Publishing the release deploys the site (`.github/workflows/pages.yml`):
   the plugins from their manifests and every benchmark in `bench/published/`,
   built by `node scripts/site.js` at https://3dgiordano.github.io/agent-plugins/.
   When a bench session closed since the last release, export its results
   before step 3 and commit the file:
   `node scripts/bench-report.js --session <id> --export bench/published/benchmark-<version>.json --out <dir>`
   (bench/README.md, "Report"). The runs themselves stay in `bench/archive/`,
   never on the site. Preview with `node scripts/site.js --out <dir>`. One-time
   setup: Settings -> Pages -> Build and deployment -> Source: "GitHub Actions".
7. Cloudroom's Plugins page has a copy of its own, which a release does not
   move. From a clean checkout of the tag, with the Cloudroom app open and
   signed in to the account that owns the name:
   `node scripts/cloudroom-package.js --out <dir>`, then
   `room-cli plugin publish` from inside `<dir>`. A published version cannot
   be changed, only followed by a higher one. `room-cli plugin unpublish
   self-monitoring` takes the plugin off the page.

Repo versioning: *minor* when a plugin gains capability or a new one lands,
*patch* for fixes; 1.0 when the default thresholds and gates have been tuned
against real session logs rather than reasoned — `node scripts/calibrate.js`
is the tool for that: it reads the opt-in logs and prints what-if nudge rates
per threshold, and the tuning decision (with the numbers) goes in the
changelog.
