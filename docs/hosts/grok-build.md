# Grok Build

**Support: payloads recorded and probed, no bench session yet.** The
commands for every operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=grok-build).
What applies to every host is in [Install](../INSTALL.md).

## Install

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

In an interactive session Grok runs plugin hooks only in a folder you have
trusted: run `/hooks-trust` once in each project, or start with `--trust`.
Headless runs (`grok -p`) run them without it.

## Update, pin or roll back

The ref goes in `--git-ref`. The Grok adapter is in every release from
v0.23.0; a tag before it installs a copy without `.grok-plugin/`, which Grok
runs without the adapter. Checked on 2.0.9 with the marketplace on `main`
(2026-12-09), before v0.23.0:

- **Update.** `grok plugin marketplace update agent-plugins`, then
  `grok plugin update`. The marketplace name is `agent-plugins`, the
  repository name, not `3dgiordano-agent-plugins`. Omit the plugin's name
  to update every installed plugin; `grok plugin update <name>` updates
  one. A plugin whose version did not change is still copied again
  (`0.5.0 → 0.5.0` on that run).
- **Change the branch or tag, or roll back.** Remove the marketplace, add
  it at the ref, and install the plugins again. The remove command's help
  says it uninstalls the plugins that came from that marketplace. This is
  also the way onto `stable` for an install made from `main`.
- **Check which code you have.** `grok plugin list` prints the version.
  The copy is under `~/.grok/installed-plugins/`. From a checkout,
  `node scripts/installs.js` compares it with the repo.

## Plugins installed for Claude Code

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
Cursor hooks ([Cursor](cursor.md)).

## What was recorded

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
- A hook's environment says how Grok was started: `GROK_AGENT_HOST_RUN_KIND` is `headless` for `grok -p` and `interactive` in the terminal app (2.0.9, probed 2026-12-11). Handoff reads it to tell a run nobody attends. A `/loop` tick fires `Stop` with no prompt before it, as a background task's turn does, and the variable stays `interactive`: handoff counts it as attended.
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
