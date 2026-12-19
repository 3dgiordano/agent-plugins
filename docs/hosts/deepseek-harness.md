# DeepSeek Harness

**Support: run with a stand-in model, no real model yet.** The commands for
every operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=deepseek-harness).
What applies to every host is in [Install](../INSTALL.md).

## Install

DeepSeek Harness (DSH) installs plugins as bundles into a profile, with
`dsh plugin --profile <profile> <pnpm arguments>`. This repository is one
bundle: its root `package.json` declares it, and its `cordis.patch.yml`
mounts the ten plugins. The desktop app's profile is `desktop`. A profile
you start yourself with `dsh --profile <name>` takes its own name.

1. Put `dsh` on your PATH once: in the desktop app, **Manage dsh
   Command…** → Install.
2. Install Claude Code's mods bridge at your DSH version. The bundle runs the
   plugins through it, and its dependencies name the DSH version exactly:

   ```
   dsh plugin --profile desktop add "@deepseek-ai/dsh-experimental-claude-code-mods@$(dsh --version)"
   ```

3. Install the bundle from the `stable` branch, which moves only when a
   release is cut:

   ```
   dsh plugin --profile desktop add github:3dgiordano/agent-plugins#stable
   ```

4. Restart DSH.

The bundle carries all ten plugins. To leave one out, turn its row off in
**Plugins**, under the 3dgiordano-agent-plugins bundle; that holds for every
project of the profile. The desktop app runs every project of a profile in
one process it starts itself, so a plugin's off variable set in a terminal
does not reach it.

## Update

```
dsh plugin --profile desktop update 3dgiordano-agent-plugins
dsh plugin --profile desktop add "@deepseek-ai/dsh-experimental-claude-code-mods@$(dsh --version)"
```

Then restart DSH. The first command moves the bundle to the newest commit
of what it was installed from: on `stable`, the latest release. The second
one keeps the bridge at your DSH version after DSH itself updates. When the
versions already match, it changes nothing.

To pin a release or move to another branch, add the bundle again with that
ref: `github:3dgiordano/agent-plugins#<tag or branch>`. It replaces the ref
it was installed from. The bundle is in every release from v0.24.0; a tag
before it carries none, and the install refuses it. To uninstall, run
`dsh plugin --profile desktop remove 3dgiordano-agent-plugins`. The bridge
stays installed, since other mods may use it.

An `add` that failed partway can leave the bundle installed but off in the
profile, and adding it again does not turn it on: remove it, then add it
again.

The copies are in
`~/.dsh/profiles/<profile>/node_modules/3dgiordano-agent-plugins/plugins/`
(`$DSH_HOME` instead of `~/.dsh` when it is set). Each plugin is copied
whole except its evals and README, so `node scripts/pluginsource.js <folder>`
prints the fingerprint the release's notes list for it. That holds from the
release after v0.24.0: v0.24.0's bundle left out the other hosts' adapters,
so its copies match the tag file for file but not the fingerprint.

## How it runs

DSH runs Claude Code mods through its bridge. Each plugin carries
`deepseek/mod.mjs`, a mod that runs the plugin's own `hooks/hooks.json`. On
each mod event it builds the payload Claude Code would send, runs the hook
scripts with it, and turns their answer into what the mod event can carry.
The hooks are the ones Claude Code runs, unchanged. Each mod also puts its
plugin's `skills/` folder in DSH's skill catalog, through DSH's own
filesystem skill provider.

The plugins run through the mods bridge until DSH has a trigger for what the
bridge cannot carry (the gaps below). When it has one, the adapter moves to
it.

DSH also has a bridge for Claude Code hooks, `dsh-hooks-claude-code`. It is
not used here. Its Stop sends no final message, its transcript path is
always empty, and `stop_hook_active` is always false with no cap on blocks,
so every close check would read nothing and a held close would hold every
step.

## What runs, and what does not

Recorded on the desktop app 0.3.0-rc.4 (Windows, 2026-12-18), with the
bridge at the same version. The bundle was installed from a local copy of
this repository, in profiles of their own, with a local stand-in for the
model. No real model ran.

- **Install:** `dsh plugin add` installed the bundle and turned it on in
  the profile. `update` moved it to a newer commit of its branch, `add` with
  another branch replaced it, and `remove` took it out.
- **Session start, prompts:** what SessionStart and UserPromptSubmit say
  goes in with the prompt, as context after it. SessionStart's text goes
  with the session's first prompt, because the mod's session start carries
  no context. Seen in the request the stand-in received: the skill text of
  the seven plugins that send it, and every plugin's prompt reminder.
- **Skills:** all ten skills were in the skill list the stand-in received.
- **Tool calls:** PreToolUse, PostToolUse and PostToolUseFailure run around
  each call, with Claude Code's tool names (`pwsh` is PowerShell here) and
  argument names. What a hook says after a call is appended to the tool's
  result. A mod has no other place to add text in the middle of a turn.
- **The close:** Stop runs with the final message. A held close cannot keep
  the turn open. The reasons go out as one new prompt, each under the
  plugin that held, and the next Stop carries `stop_hook_active`. In the web
  app this opened a second turn, and that turn closed without another hold.
- **Headless (`dsh --profile headless`):** it answers one task and exits. A
  prompt sent after the turn opens a turn it never finishes, and the run
  exits 1. So in a headless run a hold is only written to DSH's log. The
  hooks are told nobody attends, as under `claude -p`.
- **Subagents:** their tool calls and their close run the hooks, filed
  under the session that started them. They get no skill text: a subagent
  raises no prompt event, and no event takes context at its start. Their
  close is not held.
- **Not raised by the bridge:** compaction, clear and resume. After a
  compaction the skill text is not said again. SessionEnd is wired, but a
  headless run did not raise it.
- **Notices** (`systemMessage`) go to DSH's log. No surface shows them.
- **Transcript:** none is readable by a hook. The checks that read the
  turn's earlier text from the transcript do not run. Those are epistemic's
  conjecture marked earlier in the turn and handoff's scheduled turn.
- **Cost:** one process per hook, as on Claude Code.
