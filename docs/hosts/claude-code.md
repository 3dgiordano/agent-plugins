# Claude Code

**Support: outcome bench run.** The commands for every operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=claude-code).
What applies to every host is in [Install](../INSTALL.md).

## Install

Register this repo as a marketplace, then install the plugins from it. It
works from the `claude plugin` CLI or the interactive `/plugin` command in a
session. `#stable` is the branch that moves only when a release is cut
([Releases, branches and tags](../INSTALL.md#releases-branches-and-tags)).

Enabling the plugin makes the skill available **and** auto-registers its
hooks - no manual `settings.json` edit, no per-project file copying.

Both commands accept `--scope <user|project|local>`:

| Scope | Written to | Applies to |
|-------|-----------|------------|
| `user` *(default)* | your global `~/.claude` config | you, in every project |
| `project` | the project's `.claude/settings.json` (git-tracked) | everyone who clones the repo |
| `local` | the project's `.claude/settings.local.json` (gitignored) | just you, just this project |

> If a project already has a hand-wired copy of a plugin's hook (in its own
> `.claude/hooks/` + `settings.json`), remove that wiring after installing the
> plugin - otherwise it fires twice.

## Update, pin or roll back

- **Update.** Claude Code does not update this marketplace by itself
  unless you turn it on: `/plugin` → **Marketplaces** → this marketplace →
  **Enable auto-update**. By hand, update the marketplace and then each
  plugin. An update is picked up when the plugin's version changes, so a
  plugin that did not change in a release stays as it is.
- **Pin a release.** Add the marketplace at its tag instead of `#stable`
  (`#v0.23.0`). A marketplace update does not move a tag.
- **Change the branch or tag, or roll back.** Claude Code has no command
  to change a marketplace's ref or to install an older version. Remove the
  marketplace, which uninstalls every plugin installed from it (with their
  saved options and data), add it again at the tag or branch you want, and
  install the plugins again. This is also the way onto `#stable` for an
  install made before it existed, which follows `main`.
- **Check which code you have.** Claude Code keeps its copy under
  `~/.claude/plugins/cache/3dgiordano-agent-plugins/<plugin>/<version>/`;
  `node scripts/pluginsource.js <folder>` from a checkout prints its
  fingerprint and version, to hold against the table in the Release.

Checked on Claude Code in an isolated configuration (v0.22.0): the install
from `stable` gets the release's code, with the fingerprints of the release
table; an update leaves a tag where it is and brings a branch to its latest
commit after `claude plugin update`; and the rollback route takes a plugin
back to its v0.21.0 version.

## Turn a plugin off

Put the plugin's off variable in the `env` block of the project's
`.claude/settings.json`, or use Claude Code's own switch,
`"enabledPlugins": { "<plugin>@3dgiordano-agent-plugins": false }`, in the
same file ([Turn a plugin off](../INSTALL.md#turn-a-plugin-off)).
