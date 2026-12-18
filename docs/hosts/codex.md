# Codex

**Support: payloads recorded, no outcome run yet.** The commands for every
operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=codex).
What applies to every host is in [Install](../INSTALL.md).

## Install

Register this repo as a marketplace, install the plugins, then open `/hooks`
once in an interactive `codex` session and trust the plugins' hooks. Codex
skips a plugin's hooks until they are reviewed, and remembers the review per
hook definition - a plugin update that changes a hook asks again.

The skill loads on install; the hooks run after `/hooks`. For scripted runs
(`codex exec`) that already vet their hook sources, `--dangerously-bypass-hook-trust`
runs them without the review. Verified on codex-cli 0.155.1 on Windows.

**Any Codex version.** Codex loads each plugin from its own manifest,
`.codex-plugin/plugin.json`, hooks included. The portable manifest sits in
`.plugin/plugin.json`, a path Codex does not read. Do not add a `plugin.json`
at a plugin's root: Codex then reads the plugin from that file and drops the
hooks in `.codex-plugin/`. Before 0.175 that switches every hook off, with
no warning; from 0.175 only hooks declared in that file's
`extensions["com.openai"]` run
([openai/codex#39895](https://github.com/openai/codex/issues/39895),
[openai/codex#65316](https://github.com/openai/codex/pull/65316)).

## Update, pin or roll back

The ref goes after `@` (or in `--ref`).

- **Update.** `codex plugin marketplace upgrade 3dgiordano-agent-plugins`
  moves the marketplace to the latest release on `stable` and updates the
  installed plugins with it. A plugin whose hooks changed asks for `/hooks`
  review again.
- **Pin a release.** Add the marketplace at its tag (`@v0.23.0`). An
  upgrade does not move a tag.
- **Change the branch or tag, or roll back.** Codex refuses to add the
  marketplace again from another ref while it is registered. Remove it, add
  it at the ref you want, and add the plugins again.
- **Check which code you have.** The same `pluginsource.js` check, on
  `~/.codex/plugins/cache/3dgiordano-agent-plugins/<plugin>/<version>/`.

Checked on codex-cli 0.155.1 in an isolated configuration (v0.22.0): the
install from `stable` gets the release's code; an upgrade leaves a tag where
it is and brings a branch to its latest commit, with the installed plugins;
and the rollback route takes a plugin back to its v0.21.0 version.

## What was recorded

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
- A session's transcript says how it was started, on its first line (`session_meta`): `source: "exec"` for `codex exec`, `"cli"` in the terminal app (probed 2026-12-11, a run of each). Handoff reads it to tell a run nobody attends, where a close with options takes its Default.
- Not checked yet: a held close, the one-line notice, a subagent, and the
  plugin hooks after `/hooks` in an interactive session.

With `*_LOG=1`, the logs go to the project's `.cursor/logs/`: only Claude
Code is recognised by its environment.
