# GitHub Copilot CLI

**Support: payloads recorded, no outcome run yet.** The commands for every
operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=github-copilot-cli).
What applies to every host is in [Install](../INSTALL.md).

## Install

Copilot CLI 1.0.117 or later. Register this repository as a marketplace, then
install each plugin from it; Copilot reads `.claude-plugin/marketplace.json`.
Copilot CLI installs from the repository's default branch, `main`: its
`plugin marketplace add` documents no branch or tag. The update and
uninstall commands on the install page are from `copilot plugin --help`
(1.0.117); the marketplace install has not been run here.

The skill loads on install. Copilot reads each plugin's
`.plugin/plugin.json`, whose Agent Plugins `$schema` makes it take the hooks
from `com.github.copilot/hooks/hooks.json`: the Claude Code hooks, run with
`COPILOT_CLI=1` set. An organisation's Copilot policy can turn plugin hooks
off.

## What was recorded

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
