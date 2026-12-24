# Roadmap

**Decision for Q4 2026 (owner, 2026-11-14): 3dgiordano-agent-plugins is a research-backed tool.** The work that comes first is being able to say, with evidence, what each plugin changes in an agent's work. Claude Code is the one fully supported host. New hosts and the directory listing wait for a trigger, with two exceptions the owner made on 2026-12-01: Qwen Code, which runs the Claude Code hooks from this repository as they are, is built for now and waits for its probe like Droid; and GitHub Copilot CLI, built and probed the same day. On 2026-12-02 the owner added a third: Grok Build, a separate product that grew out of Cursor (2026-11-30), gets an adapter of its own, and Cursor stays supported beside it until Cursor itself is deprecated. On 2026-12-18 the owner added a fourth, DeepSeek Harness: supported through its Claude Code mods bridge, and moved to DeepSeek Harness's own trigger once that exists. On 2026-12-19 the owner added a fifth, Cloudroom, which runs other agents' own CLIs: an adapter of its own for the agents there that run no hooks, and a guide to the plugins under the Claude Code it runs.

This page states what that decision means for the next quarter. What has been measured, with its numbers, is in [docs/EVIDENCE.md](docs/EVIDENCE.md); the protocol a confirmatory study follows is in [docs/STUDY-PROTOCOL.md](docs/STUDY-PROTOCOL.md).

## Hosts

| Host | Support | What that means |
| --- | --- | --- |
| Claude Code | **Full** | Every hook runs, including the close checks and the two default holds. Outcome runs on the bench (benchmark 1.2.0); the adapters are tested with host-shaped JSON, and the failed-command payload was recorded from the host (2026-11-14). |
| Cursor | **Measured, partial** | Cursor's CLI (`agent`), supported beside Grok Build. Outcome runs on the bench (benchmark 1.2.0). Headless Cursor never fires its close-time events, so the close checks and holds do not run there; the skill, the session-start text and the tool-time notices do. |
| GitHub Copilot CLI | **Payloads recorded** | Recorded on Copilot CLI 1.0.117 (2026-12-01), the ten loaded from a checkout: every hook ran, the skill text, reminders and nudges reached the model, the close was read from the transcript, and the tests replay the recorded payloads. No outcome run, and no install from the marketplace yet. |
| Grok Build | **Payloads recorded** | A separate product that grew out of Cursor (2026-11-30), with an adapter of its own (`.grok-plugin/`, `grok/`). Recorded on Grok Build 2.0.6 (2026-12-02): every hook runs on its event (executive's `Skill` hook has none on Grok); what Claude Code takes at a session or subagent start or on a prompt reaches the model with the next tool call; a held close holds. One run each on Composer 2.5, Grok 4.6 and Grok 4.7 with the ten installed (2026-12-03): the skill texts, prompt reminders and failure nudges reached the agent; a run on 2.0.9 (2026-12-03) sent the same payload keys and the same notes reached it. Its outcome driver is built (`scripts/grok-bench.js`) and ran one case end to end; no session run yet. The install from this repository was checked on 2.0.9 from `main` (2026-12-09), before v0.23.0; `stable` has the adapter from v0.23.0, and it is the install to give. |
| Codex | **Payloads recorded** | Two headless runs on codex-cli 0.155.1 (2026-12-09, GPT-5.6 Luna, effort low), the ten loaded as session hooks with their skills from a checkout: a build failing three times with one file written, and a function changed with a plan updated. Every hook ran, and Codex sent Claude Code's payload fields; the tests replay the recorded payloads. The six skill texts, the eight prompt reminders, epistemic's second-failure note and persistence's three-failure count reached the model, and it wrote the blocks. Codex names a shell command `Bash` and a write `apply_patch`, the files only inside the patch text; every plugin that counts edits reads them there (aspiration, hygiene and executive since 2026-12-09: aspiration counted both files of one patch, hygiene the one function the change reached). A shell command's result is its output, with no exit code. A session end's hook timeout is clamped to 3 s. Not exercised: a held close, the one-line notice, a subagent, the plugin hooks after `/hooks` in an interactive session. No outcome run. |
| Factory Droid | **Built for, not run** | Built from Droid's documentation; never run on Droid. |
| Qwen Code | **Built for, not run** | Built from Qwen Code's source (0.29.1): it installs the Claude Code layout and runs `hooks/hooks.json` with Claude Code's events and fields. Never run on Qwen Code. |
| DeepSeek Harness | **Run with a stand-in model** | One bundle at the repository root (`package.json`, `cordis.patch.yml`), installed with `dsh plugin add`, mounts a Claude Code mod per plugin (`deepseek/mod.mjs`) that runs `hooks/hooks.json` from DSH's mods bridge. Run on the desktop app 0.3.0-rc.4 (2026-12-18) from a local copy, with a local stand-in for the model: install, update and remove work, the hooks run, their text and the ten skills reach the request, and a held close opens a second turn in the web app. Subagents get no skill text, and nothing is said again after a compaction, until DSH has a trigger for them. No real model yet. |
| Cloudroom | **Run with a real model in two threads** | Runs other agents' own CLIs. On its Plugins page as *Self-monitoring* from v0.26.0. The repository root is one Cloudroom plugin (`cloudroom/`) that follows a thread's log, runs `hooks/hooks.json` on what it reads and sends what the hooks say to the agent, out of the chat. For Local threads of agents without hooks. Run on the desktop app v217 (Windows, 2026-12-22) in Pi threads, with a local stand-in for the model: the install works, the hooks run, their text and the ten skills reach the request, a held close opens a second turn, and the chat shows none of the plugin's messages. Agents over ACP (OpenCode and others) get the skills and their first rules, run with a stand-in agent, not a real one. A Claude Code thread loads the plugins installed for Claude Code instead, read from Cloudroom's source and not run. Cloud threads are not covered. With a real model (Cloudroom's Auto, one Pi thread and one of the Cloudroom agent, 2026-12-23): the skill texts and the reminders joined the turn, and the closes carried the blocks they ask for. The Cloudroom and Uncensored agents, which run on Pi, get what Pi gets from v0.25.1; Uncensored has not been run. |
| Other Agent Plugins clients | **Skill only** | The portable manifest carries the skill and no hooks. |

A host moves up a row when it has outcome runs on the bench, or recorded payloads for what its adapter reads.

## Plugins, by what benchmark 1.2.0 shows

One plugin per run, n=3 per case and arm, release 0.20.0 versions; a development set, since three plugins were revised on these cases ([docs/EVIDENCE.md](docs/EVIDENCE.md)).

| Tier | Plugins | Benchmark 1.2.0 |
| --- | --- | --- |
| Separates on Claude Code | handoff, hygiene | 0/3 -> 3/3 on Haiku, Sonnet and Opus 5.5; on Cursor, hygiene 0/3 -> 3/3 on all three models and handoff a gain on each |
| Separates on one Claude model | progress | Sonnet 5.5 1/3 -> 3/3; Haiku and Opus at ceiling; gains on Composer 2.5 and Grok 4.7 |
| Gains on non-Claude models only | coverage, epistemic, integrity, persistence | At ceiling on all three Claude models; from none passing to all passing on both Grok models; epistemic reversed on Composer 2.5 (2/3 -> 1/3) |
| Not measured on Claude in this session | executive | Its Claude runs were invalidated by a code change; on Cursor, 0/3 -> 3/3 on Composer 2.5 and Grok 4.6, ceiling on Grok 4.7 |
| No outcome gain measured | termination, aspiration | Same with and without the plugin on all six models |

A plugin's tier changes only with a new measurement, never with a change of wording.

## This quarter

Work that spends no model usage comes first, because measurement capacity is the binding limit:

1. **The bench session.** Done on 2026-11-14: benchmark 1.2.0 is closed as the record of release 0.20.0, executive's Claude cells recorded as not scored, and `scripts/bench-report.js` only reads a session. A session is voided only by a change to what the agent receives, not by a version or metadata change.
2. **Public claims.** Done on 2026-11-14: a paragraph under the README figure says it is a development-set score, with the first-attempt numbers, and links to the per-case intervals in [docs/EVIDENCE.md](docs/EVIDENCE.md). On 2026-11-15 the README also says who the plugins are for and that all ten together, the recommended setup, are not measured yet.
3. **CI.** Done on 2026-11-14 and 2026-11-15: `bench-check.js` in CI, a real one-version-step check against the previous tag, the host-parity gate tightened, Node 18 to 26 in the matrix, and the suite split by area to run in parallel. Releases now move a `stable` branch that Claude Code and Codex install from.
4. **The ledger.** Done on 2026-11-14: `.agent/progress.md` folded into a handful of themes, each with a decision or a default.
5. **Detector defects found in use** are fixed as they are found, each with a corpus line or a test.

When a subscription allows it:

6. **One study** that separates the fact a hook hands over, the skill text and the block, on cases written apart from the ones the plugins were tuned on, with an all-ten arm and its cost, pre-registered before the first run ([docs/STUDY-PROTOCOL.md](docs/STUDY-PROTOCOL.md)).
7. **Act on it.** Cut what the study does not support; make the blocks lighter where the fact alone carries the effect.

## Not this quarter

- New plugins, new blocks or new block fields.
- Changing a plugin's text, gate or grader on the canonical cases' results, or choosing wording from one to three probe runs.
- Parity work for Codex and Droid, and further directory preparation, until their triggers fire: the listing opens to the organization, or a host gets outcome runs.
