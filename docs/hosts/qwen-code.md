# Qwen Code

**Support: built from its source, not run yet.** The commands are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=qwen-code).
What applies to every host is in [Install](../INSTALL.md).

## Install

Qwen Code installs a plugin straight from this repository's Claude Code
marketplace: it copies the plugin's folder, converts its manifest to a Qwen
extension, and runs the same `hooks/hooks.json` with
`${CLAUDE_PLUGIN_ROOT}` replaced by the install path. Install each plugin by
its name after the colon (`3dgiordano/agent-plugins:<plugin>`).

`--scope project` installs for the project instead of for you. Install
needs a trusted folder; once installed, an extension's hooks run with no
further review.

Qwen Code installs a GitHub repository from its latest release first, the
commit `stable` points at, and clones the default branch only when there
is none; `qwen extensions update --all` updates them, and
`qwen extensions uninstall <plugin>` removes one. Read from its source, not
verified on a run.

## What follows from its source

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
