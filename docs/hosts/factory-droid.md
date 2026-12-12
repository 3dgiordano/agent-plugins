# Factory Droid

**Support: built from its documentation, not run yet.** The commands are on
the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=factory-droid).
What applies to every host is in [Install](../INSTALL.md).

## Install

Droid reads `.factory-plugin/marketplace.json` and installs each plugin's
Claude Code layout as it is (it renames `.claude-plugin/` in its own cache,
not in the repository), so it runs the same `hooks/hooks.json`. It registers
the marketplace under the repository's name, so the plugin id ends in
`@agent-plugins`; `droid plugin marketplace list` shows the name it
registered. `--scope project` installs for the project instead of for you.

Droid installs from `main` for now. Factory documents `#<ref>` for Droid,
and that a pinned marketplace is registered with the pin in its name, so
`#stable` would make the plugin ids `<plugin>@agent-plugins@stable`; it has
not been run with a ref. How Droid updates and uninstalls is not recorded
here yet.

## What follows from Factory's references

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
- With `*_LOG=1`, the logs go to the project's `.cursor/logs/`: only Claude
  Code is recognised by its environment.
