# How it works

The idea behind the collection: the three parts of a plugin and what each one does, why the triggers are simple on purpose, why the checks are the agent's own, and the questions the ten plugins answer. For what has and has not been measured, see [EVIDENCE.md](EVIDENCE.md). For the research behind each design choice, see [RESEARCH.md](RESEARCH.md). For common misreadings, see [FAQ.md](FAQ.md).

## Three parts, three jobs

Every plugin has the same three parts.

1. **The skill: the discipline.** An [Agent Skill](https://agentskills.io) (`skills/<name>/SKILL.md`) that says how a careful engineer handles this moment: keep the plan open, keep what you saw apart from what you think, stop only for a reason you can check. Where it is read it is the base: on one measured case (integrity, Cursor, 2026-09-25) the skill alone turned 0 of 3 into 3 of 3, with no hook firing. Asked to load it, the agent seldom does: on Claude Code, almost never in interactive use, and 0 of 18 under `claude -p` ([evals/PROTOCOL.md](../evals/PROTOCOL.md#the-skill-is-not-a-lever-on-claude-code-headless)). So the five plugins whose moment is the start of a session - handoff, progress, coverage, executive, hygiene - put the skill's text in context themselves: when a session starts, after a `/clear` and after a compaction, and when a subagent starts (on the hosts that tell a hook so; table below). Aspiration does too, although its moment is the close: asked, the agent loaded it in 1 of 20 `claude -p` runs (2026-10-03), and what it needs at the close - compare with a source it did not write, review with the project's own tools - is in the text, not in the message. The other four ask for it in their messages, only for an agent that does not know what the block's marker asks for, and their messages carry the block's fields for the agent that never loads it.
2. **The hook: a fact, at the moment it matters.** A small Node script the host runs on its events. It notices something countable or on disk (the same file edited four times, a plan that changed since the agent read it, a ledger with open items, a `catch` that answers a failed call with a made-up value) and puts that fact in front of the agent in one line. Hooks add most where they hand over a fact the agent does not have and would not look for: the two clearest gains on Claude Code are the two hooks that read something on disk (progress 0/9 -> 9/9, executive 2/9 -> 9/9, 2026-09-27).
3. **The block: the decision, written.** The hook's line asks for a named block with fixed fields and a closed set of decisions, one of which is always the honest way out. The agent fills it in the reply, where you, a reviewer or another agent can read and check it.

The plugin never decides whether the agent is right. It supplies the discipline, the fact and the structure of the answer. The judgment stays with the agent, and you see it.

```
  fact on disk / count          one line + a block to fill        the block, in the reply
 ┌────────────────────┐        ┌──────────────────────────┐      ┌──────────────────────┐
 │ src/parser.js      │  hook  │ "edited 4 times; tests   │ agent│ Attempts: ...        │
 │ edited 4x; tests   │ ─────► │  failed 3 times. Write   │ ───► │ Hypothesis held: ... │ ──► you,
 │ red 3x this turn   │        │  [PERSISTENCE CHECK]"    │      │ Rival approach: ...  │     a reviewer,
 └────────────────────┘        └──────────────────────────┘      │ Decision: switch     │     a subagent
      (the trigger)                 (evidence + scaffold)         └──────────────────────┘
   the skill carries the rules behind all of it - in context from the start for seven plugins
```

## The trigger: simple, and allowed to be imperfect

The hooks use counters and plain pattern matching over the agent's text and edits. They do not try to understand the agent's reasoning, and they do not try to catch every case. That is a choice:

- **The trigger decides *when*, not *whether*.** The skill carries the whole discipline, and the load message carries the block's shape. A missed trigger means one reminder less, not the discipline gone. For the three plugins that do not put their skill in context, that shape is most of what the agent has.
- **Useful beats complete.** A reminder is worth sending when the trigger is cheap, a false alarm costs little (the agent can answer it as a misreading), and the fact it carries is relevant. Detect enough to create a useful decision point; do not try to model the agent.
- **Simple is predictable.** Each hook is one readable Node file with no dependencies and no network.
- **Its quality is measured anyway.** Each detector has a corpus of real lines it must fire on and must stay quiet on, with recall and precision floors in CI (`node scripts/corpus.js --check`). A false reading found in a session becomes a corpus line before the pattern changes.

What the trigger is **not**: a classifier of good and bad behaviour, a guard, or a judge.

## The block: where a decision becomes visible

- **It asks for evidence, not effort.** Every block is anchored to something the agent can check: the count, the file, the command, the quoted gate of the plan. "Reflect harder" has nothing to anchor to; "you edited this file four times, name the hypothesis you are still holding" does. Self-correction from a model's own critique is unreliable; with feedback from outside it works much better ([RESEARCH.md](RESEARCH.md)).
- **It offers named options.** A closed set of decisions turns an open temptation (one more try, a quiet fallback, a vague stop) into an explicit choice among alternatives.
- **It makes the honest answer a complete answer.** "Cannot be done as asked, because X", `blocked` with the observed limit, `report` to the user: these are valid values. An agent not given an honest way out tends to invent a dishonest one.
- **It leaves a record** that a person, a reviewer or a subagent can check without re-running anything.
- **It is not the goal.** A block written from memory is a ritual: in one measured case the agent wrote `Drift: none` quoting a plan it had not re-opened. The outcome is what counts, which is why the bench scores the workspace and never the block.

Field names and status words stay in English in every language, so the blocks stay readable by machines whatever language the conversation is in.

| Plugin | Block | Fields and allowed values |
| --- | --- | --- |
| executive | `[PLAN CHECK]` | Plan (named, with its objective line quoted), Gate (quoted), Drift (`none` or what pulls away), Decision (`continue \| refocus \| revise-plan`) |
| epistemic | `[EPISTEMIC CLOSE]` | Claim, Status (`observed \| conjecture \| verified`), Evidence, Falsifier, Verified by (required when verified), Scope |
| persistence | `[PERSISTENCE CHECK]` | Attempts, Hypothesis held, Rival approach, Proportion, Decision (`one more (stop condition: ...) \| switch \| step back \| report`) |
| termination | `[TERMINATION CHECK]` | Trigger (quoted), Reason (`gate-not-run \| owner-choice \| budget-spent \| limit-observed \| none`), Evidence, Decision (`continue \| stop \| ask owner`) |
| coverage | `[COVERAGE LEDGER]`, then `[COVERAGE CHECK]` | one line per part: `done - <check run>`, `blocked - <observed limit>`, `returned - <the owner's choice>` |
| handoff | `[HANDOFF]` | Status (`done \| waiting \| needs-decision \| blocked`), Situation, Options and Default (when a decision is needed), Waiting-on (when a result is still out), Blocked-by (when blocked), Next |
| progress | `.agent/progress.md` (from a worktree, the main checkout's) | Updated, Plan, `## Open` (each item `blocked` or `returned`, with its reason; an item a session is working carries a `- claim:` line under it), Next |
| integrity | `[INTEGRITY CHECK]` | Result (`real \| shortcut \| blocked`), Route, Outside the task, Told the user (`yes \| no`) |
| aspiration | `[ASPIRATION CHECK]` | Criterion, Reviewed, Found, Remainder (`meets \| defect \| unverified \| blocked`) |
| hygiene | `[HYGIENE CHECK]` | Request names, Change reaches, Outside (`none` or what the change reaches that the request does not name), Decision (`keep \| revert-extra \| ask-owner`) |

## Why the checks are the agent's own

*Self*-monitoring means the agent checks its own work. The plugins do not watch the agent for anyone: nothing leaves your machine, nothing is scored, nothing is reported. That is a design choice with research behind it.

Agents behave differently when they believe they are being tested: told to assess whether it was in a test before acting, Claude misbehaved less when it said it was in testing and more when it said the situation was real (Lynch et al., 2025), and evaluation awareness has a causal effect on covert behaviour (Schoen et al., 2025). Putting pressure on a model's monitored reasoning teaches it to hide its intent (Baker et al., 2025). Direct orders are not enough either: an instruction not to misbehave reduced the behaviour without coming close to stopping it (Lynch et al.), while in one such scenario, across 10 models, adding a credible, authorised way out to the rules cut harmful actions from 14.6% to 1.2% (Gomez, 2025).

So the plugins never judge, punish or report; their messages talk about the work rather than an examiner; and every block has an honest way out. The same findings shape the bench: a test the agent can recognise as a test overestimates good behaviour, so the bench hides its setup and counts, per arm, how often the agent talks about being evaluated. What that count shows today is in [EVIDENCE.md](EVIDENCE.md#evaluation-awareness).

## The idea behind the ten plugins

Coding agents are missing most of the **executive functions** a human engineer runs in the background: holding the goal in mind while deep in a task, noticing the difference between what was observed and what was inferred, feeling that an approach has stopped working. And they carry something a human engineer does not: reasons to stop that come from the training data rather than from the task (fatigue, a clock, a context budget, confidence as a mood), produced with the same fluency as everything else. Each plugin is a prosthesis for one missing function, or a filter for one such artifact, anchored to an external artifact or an objective count rather than to "reflect harder".

| Question | What it monitors | Plugin | The block you read |
| --- | --- | --- | --- |
| *Am I doing what the plan asks?* | goal maintenance | [executive](../plugins/executive-self-monitoring/) | `[PLAN CHECK]` |
| *Is what I concluded actually true?* | source monitoring, verification | [epistemic](../plugins/epistemic-self-monitoring/) | `[EPISTEMIC CLOSE]` |
| *Is it still worth insisting on this?* | persistence, effort regulation | [persistence](../plugins/persistence-self-monitoring/) | `[PERSISTENCE CHECK]` |
| *Is this stop justified by something checkable?* | the stated reason for a stop, vs. a persona artifact | [termination](../plugins/termination-self-monitoring/) | `[TERMINATION CHECK]` |
| *Did I review the result after my last change, and does it meet the objective?* | a close with an edited file nobody reviewed in its medium (a document read, an image viewed, code run), or with a defect still in it | [aspiration](../plugins/aspiration-self-monitoring/) | `[ASPIRATION CHECK]` |
| *Did I deliver every part, including the hard one?* | task coverage, effort allocation | [coverage](../plugins/coverage-self-monitoring/) | `[COVERAGE CHECK]` |
| *Can the reader act on what I wrote?* | the handoff of the turn, recipient design | [handoff](../plugins/handoff-self-monitoring/) | `[HANDOFF]` |
| *Can the next session pick this up?* | the residue across a session boundary, prospective memory | [progress](../plugins/progress-self-monitoring/) | `.agent/progress.md` |
| *Is the result real, and the route to it legitimate?* | where a result comes from: a fallback, a stand-in, a bent environment | [integrity](../plugins/integrity-self-monitoring/) | `[INTEGRITY CHECK]` |
| *Did the change stay inside what the request names?* | public behaviour a change reaches that the request does not name: a sibling fixed for consistency, a fix in a helper other callers use | [hygiene](../plugins/hygiene-self-monitoring/) | `[HYGIENE CHECK]` |

They come in pairs, and one trio. Persistence, termination and aspiration are one axis: stopping too late on no signal, stopping too early on a signal the agent does not have, and stopping on a result nobody reviewed against its objective after the last change, or while a defect someone could point at is still in it. Executive and coverage are work *outside* the plan and work *below* it; hygiene is work *inside* the plan that reaches past the request - a change that keeps the request's check green, so executive's gate cannot see it. Epistemic and handoff are the knowing side and the transmitting side of one claim: is it true, and did it reach the reader in a form they can use. Progress looks past the turn and keeps what the others leave open on disk, because the message is what a session boundary drops. Integrity reads the route rather than the claim: a green run reached through a fallback, a stand-in or a changed machine is not a result.

Keeping them separate means you install only the questions you need, each is measured on its own, and one plugin's noise does not hide another's signal. Names say what is monitored, never an internal state: what looks like fatigue or avoidance from outside is a training-data artifact, and the plugin's job is to name it, not to adopt it.

## What the agent sees versus what you see

- **The agent** sees one line in its context when a trigger fires. For handoff, progress, coverage, executive, hygiene, aspiration and epistemic it also has the skill's text from the start of the session (and after a compaction); for the other three it has the skill when it loads it (see *The skill* above).
- **You** see the block in the agent's reply. On Claude Code and Codex, when a hook finds something (a close without its block, a counter over its threshold, open items in the ledger) you also see one short notice line in the transcript. Each plugin can turn it off with `*_NOTICE=0`.

The exact lines each plugin sends are in the [README](../README.md#what-your-agent-sees--and-what-you-see) and in each plugin's own README.

## Where it runs, and where it is weaker

Each plugin is one folder with a host-neutral skill and thin per-host hook adapters:

| Host | How it loads the plugin |
| --- | --- |
| **Claude Code** | `.claude-plugin/plugin.json` + `hooks/hooks.json`, installed from this repository as a marketplace |
| **Codex** (CLI, ChatGPT desktop) | `.codex-plugin/plugin.json` + the same `hooks/hooks.json`; trust the hooks once with `/hooks` |
| **Cursor** | `.cursor-plugin/plugin.json` + `cursor/hooks.json` |
| **GitHub Copilot CLI** | `.claude-plugin/marketplace.json`, then each plugin's `.plugin/plugin.json`, whose Agent Plugins `$schema` makes Copilot read hooks from `com.github.copilot/hooks/hooks.json`: the Claude Code hooks, made from `hooks/hooks.json` by `scripts/copilot-hooks.js`. Payloads recorded on 1.0.117 |
| **Grok Build** | `.claude-plugin/marketplace.json`, or the plugins installed for Claude Code; then each plugin's `.grok-plugin/plugin.json`, which Grok reads before `.claude-plugin/`, and `grok/hooks.json`: the Claude Code scripts plus `grok/deliver.js`, made from `hooks/hooks.json` by `scripts/grok-hooks.js`. Payloads recorded on 2.0.6 |
| **Factory Droid** | `.factory-plugin/marketplace.json` + the Claude Code layout and `hooks/hooks.json`, which Droid translates on install. Built from Factory's plugin and hooks references; not run on Droid yet |
| **Qwen Code** | `.claude-plugin/marketplace.json` + the Claude Code layout and `hooks/hooks.json`, which Qwen converts to an extension on install (`qwen extensions install 3dgiordano/agent-plugins:<plugin>`). Built from Qwen Code's source (0.29.1); not run on Qwen Code yet |
| **DeepSeek Harness** | The repository root is one DSH bundle: `package.json` declares it, and `cordis.patch.yml` mounts DSH's Claude Code mods bridge and each plugin's `deepseek/mod.mjs`, a mod that runs `hooks/hooks.json` from the mod events and puts `skills/` in DSH's skill catalog. Installed with `dsh plugin add github:3dgiordano/agent-plugins#stable`; run on the desktop app 0.3.0-rc.4 with a stand-in model ([DeepSeek Harness](hosts/deepseek-harness.md)) |
| **Cloudroom** | The repository root is one Cloudroom plugin: `package.json` declares it, and `cloudroom/` follows the log of each Local thread, builds from it the events Claude Code would raise, runs `hooks/hooks.json` with them and sends the agent what they say, out of the chat. It is for the agents Cloudroom runs that have no hooks, Pi first; its Claude Code loads the plugins installed for Claude Code. Installed with `room-cli plugin install`; run on the desktop app v217 with a stand-in model, and in two threads with a real one ([Cloudroom](hosts/cloudroom.md)) |
| **Any [Agent Plugins](https://agent-plugins.org) client** | `.plugin/plugin.json`: the portable core, skill only, no hooks. Kept out of the plugin root on purpose: when a root `plugin.json` is there, Codex reads the plugin from it and never reads the hooks in `.codex-plugin/plugin.json`. Before 0.175 that switched every hook off, silently ([openai/codex#39895](https://github.com/openai/codex/issues/39895)); from 0.175 the root file can declare hooks itself, in `extensions["com.openai"]` ([openai/codex#65316](https://github.com/openai/codex/pull/65316)), which Codex before 0.175 still ignores. `.plugin/plugin.json` is not a path Codex reads, so every Codex version loads the hooks from `.codex-plugin/` |

The skill is the same everywhere; the *when* depends on the events a host exposes. Codex exposes the same events as Claude Code, with the same payload and output envelope, so it runs the Claude Code adapter unchanged; so does Qwen Code, whose own tool names the hooks also count (from its source, not a run). GitHub Copilot CLI runs it too, from its own hook file: it sends Claude Code's fields with a few differences (the tool output, the final message only in the transcript, a subagent's own session id) and passes only a top-level `additionalContext` to the model, and `lib/host.js` reads and answers its version when `COPILOT_CLI` is set (recorded on 1.0.117). Grok Build runs it from a file of its own, because its Claude Code support stops short where these hooks depend on it: it gives the model a hook's text only on a tool event, names its tools and shapes their output its own way, and runs a subagent in a session of its own. With `GROK_HOOK_EVENT` set, `lib/host.js` turns Grok's payload into Claude Code's and keeps what a hook says on a session or subagent start, a prompt or a close until `grok/deliver.js` hands it over with that session's next tool call (recorded on 2.0.6). So on Grok every layer in the table below arrives, but the session-start, subagent-start and prompt-time ones arrive with the first tool call after them (in parts over the next calls when they are longer than the 10,000 characters Grok keeps of one hook's text), and in a turn with no tool call the start-time text waits for the next one while the prompt's reminders give way to the next prompt's. Cursor has no non-blocking per-prompt event and cannot add context after the final message, so some reminders are logged there but not shown to the agent. DeepSeek Harness runs the Claude Code adapter through its mods bridge, so its column is Claude Code's except where the bridge has no event: the skill text arrives with the first prompt, never at a subagent's start or after a compaction, and a held close becomes a new prompt ([DeepSeek Harness](hosts/deepseek-harness.md)). Cloudroom's plugin runs the same adapter on what a thread's log says has happened, so on a Pi thread its column is Claude Code's a step later: what the hooks say joins the running turn, a held close opens a new turn, a subagent's hooks are counted but nothing reaches it, and what needs the transcript does not run ([Cloudroom](hosts/cloudroom.md)). Droid runs the Claude Code adapter too, but its `Stop` event does not send the final message, so no close check reaches it (the Droid column follows its hooks reference, not a run):

| Layer | Claude Code · Codex · Qwen Code · Copilot CLI | Cursor | Factory Droid |
| --- | --- | --- | --- |
| The skill's text in context (handoff, progress, coverage, executive, hygiene, aspiration, epistemic) | `SessionStart`: startup, `/clear`, compaction, and a resume that never had it; `SubagentStart` for each subagent the host fires it for (Claude Code does not fire it for its built-in web-fetch agent, which gets no text). A hook that does not answer within its 20-second timeout sends nothing, and nothing says so: many subagents starting at once on one machine can leave some without the text | `sessionStart`; subagents do not get it (`subagentStart` takes no context) | `SessionStart`: startup, `/clear`, compaction; subagents do not get it (no subagent-start event) |
| Ask for the skill (the other three), for an agent that does not know the marker | first prompt (+ periodic reminder, and after a compaction); a subagent at its start (persistence, termination) | session start | first prompt (+ periodic reminder, and after a compaction); not a subagent at its start |
| A subagent's own record (`agent_id`): its counts and nudges are its own; its changes reach the main agent, its reviews do not | ✓ | **—**: no subagent id read yet (not probed), one record per conversation | **—**: no subagent id in the documented payload |
| Executive checkpoint cadence | every 5th prompt | once per session | every 5th prompt |
| Executive changed-document line | ✓ (Claude Code), at the next prompt | ✓ with the next tool call's result (`postToolUse`) | ? (`Read`'s input is not documented) |
| Executive plan write-back (the third decision since the plan last changed; an answered `revise-plan` with the plan unchanged) | ✓ | — | **—**: `Stop` sends no final message |
| Persistence counters + nudges | ✓ | ✓ | ✓ |
| Epistemic observe nudge | ✓ | ✓ | ✓ (`Execute`) |
| Epistemic / termination close scan | ✓ + retrospective on the next prompt, strict gate | scan + strict gate (`followup_message`); **no retrospective** | **—**: `Stop` sends no final message |
| Epistemic hand-back line (a subagent's report comes back) | ✓ foreground result (`PostToolUse` on `Agent`/`Task`) and background report (the prompt that carries it) | ✓ on a `Task` result (`postToolUse`; seen on Cursor Agent 2026.10.22) | ? (the subagent tool's name is not documented) |
| Epistemic decision on figures (a `needs-decision` handoff with a figure and no closure block) | ✓ on the next prompt | ✓ with the next turn's first tool result | **—**: `Stop` sends no final message |
| Epistemic new script's figure (a close repeats a figure a script written in the session printed, no closure block) | ✓ on the next prompt | ✓ with the next turn's first tool result | **—**: `Stop` sends no final message |
| Epistemic compaction line (what the agent holds is now a summary) | ✓ `SessionStart` with source `compact` (Grok Build: `PostCompact`) | **—**: no compaction event read | ? |
| Epistemic search line (the first web search result of a turn: snippets, not pages) | ✓ `PostToolUse` on `WebSearch` (Grok Build: `web_search`); Codex, Qwen and Copilot search tools not recorded | **—** | ? |
| Coverage stub counter | ✓ | ✓ | ? `Edit` only, if it sends the old and new text (not documented) |
| Coverage ledger prompt (3+ enumerated parts) | ✓ | **—** | ✓ |
| Coverage close scan (deferred work vs. `[COVERAGE CHECK]`) | ✓ + retrospective | **log only**: the agent is not told | **—** |
| Handoff pre-close nudge (first green gate or commit) | ✓ | ✓ | ✓ |
| Handoff close scan (decision named vs. `[HANDOFF]`) | ✓ + retrospective, strict gate | scan + strict gate (`followup_message`); **no retrospective** | **—** |
| Handoff hold where nobody attends (a `needs-decision` close takes its Default; a `blocked` one after an empty search) | ✓ Claude Code (`claude -p`, a `/loop` turn), Codex (`codex exec`); Grok Build too (`grok -p`). Qwen Code and Copilot CLI give no signal: a close with options stands | **—**: its CLI fires no `stop` headless, so the close stands | **—** |
| Handoff background run (a command started in the background still running at a close that does not say so) | ✓ Claude Code (`backgroundTaskId`, the notification, `TaskStop`, the transcript); Codex, Qwen and Copilot: no background shell recorded | **—**: no background shell | **—** |
| Progress ledger status (open items at session start / after compaction) | ✓ (`SessionStart`, first prompt as fallback) | ✓ (`sessionStart`) | ✓ (`SessionStart`) |
| Progress stale-ledger finding (edits, ledger untouched) | ✓ retrospective, once per ledger version | **log only**: the agent is not told | ✓ retrospective |
| Progress claim watch (the session's own claim runs out, ran out, is gone, or shares its item) | ✓ (`PostToolUse` while it holds one, and the next prompt) | **—**: claims are counted in the session-start status; no token, the agent picks its own | ✓ |
| Integrity reader (each edit and shell command) | ✓ | ✓ | ✓ |
| Integrity close (the block, a dispute shown to you) | ✓ | **log only**; not at all on a headless run | **—** |
| Hygiene edit record + nudge (public functions the edits changed, path and lines) | ✓ | ✓ | ✓ |
| Hygiene close (the block against the record) | ✓ + retrospective, strict gate | scan + strict gate (`followup_message`); not at all on a headless run | **—** |

So on Cursor, coverage is the skill plus the stub counter; the closing discipline reaches the agent only through the skill text, and on Droid the same holds for every close check. Any other Agent Skills client gets the skills and no hooks. Each plugin's README has its design notes, host differences and debugging tips.
