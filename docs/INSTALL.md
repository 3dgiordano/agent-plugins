# Install

The commands for every host, operation and OS are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/): pick
your host, your OS and what you want to do, and it writes them one by one or
as a single command. They come from `scripts/install.js`, the one place they
are kept. This document holds what applies to every host; each host has a
page of its own with what was checked there.

## Hosts

| Host | Support | Page |
| --- | --- | --- |
| Claude Code | Outcome bench run | [Claude Code](hosts/claude-code.md) |
| Codex | Payloads recorded, no outcome run yet | [Codex](hosts/codex.md) |
| Cursor | Outcome bench run | [Cursor](hosts/cursor.md) |
| GitHub Copilot CLI | Payloads recorded, no outcome run yet | [GitHub Copilot CLI](hosts/github-copilot-cli.md) |
| Grok Build | Payloads recorded and probed, no bench session yet | [Grok Build](hosts/grok-build.md) |
| Factory Droid | Built from its documentation, not run yet | [Factory Droid](hosts/factory-droid.md) |
| Qwen Code | Built from its source, not run yet | [Qwen Code](hosts/qwen-code.md) |
| DeepSeek Harness | Run with a stand-in model, no real model yet | [DeepSeek Harness](hosts/deepseek-harness.md) |
| Cloudroom | Run with a stand-in model, no real model yet | [Cloudroom](hosts/cloudroom.md) |

Any other Agent Skills or Agent Plugins client gets the skills and no hooks.

## Requirements

- **`node` on the host's PATH, Node 22 or later recommended.** Every hook is
  launched as `node <script>`, by Claude Code, Codex, Cursor, Copilot CLI,
  Grok Build, Droid or Qwen Code. The hooks use Node's built-ins only (`fs`,
  `os`, `path`), with no packages and no network. CI tests Node 18, 20, 22, 24
  and 26; 18 and 20 still work, but they are past their end of life upstream
  and no longer get security fixes, so they are discouraged. DeepSeek
  Harness runs the hooks on its own Node and needs none on PATH.
- **A host that runs plugin hooks**: Claude Code, Codex (after trusting the
  hooks once with `/hooks`), Cursor, GitHub Copilot CLI 1.0.117 or later
  ([GitHub Copilot CLI](hosts/github-copilot-cli.md)), or Grok Build 2.0.6 or
  later ([Grok Build](hosts/grok-build.md)). On Cursor's CLI headless
  (`agent -p`), hooks run only when the process was not started from Git
  Bash. Factory Droid runs the Claude Code hooks, without the close checks
  ([Factory Droid](hosts/factory-droid.md)). Qwen Code runs them with the
  close checks (read from its source; not run there yet,
  [Qwen Code](hosts/qwen-code.md)). DeepSeek Harness runs them through
  Claude Code's mods bridge, which it installs with the plugins
  ([DeepSeek Harness](hosts/deepseek-harness.md)). Cloudroom's
  plugin runs them with the Node inside the Cloudroom app, and installing it
  needs `git` ([Cloudroom](hosts/cloudroom.md)).
- Nothing else: no build step, no install script, no service.

What this repository's own test pipeline, evals and bench need is in
[CONTRIBUTING.md](../CONTRIBUTING.md#what-each-layer-needs).

## Releases, branches and tags

A release is a tag (`v0.25.0`) and a GitHub Release that lists each
plugin's version and fingerprint. The `stable` branch is moved to each
release tag and to nothing else. `main` carries the work between releases:
a plugin there can hold unfinished changes under the version number of the
next release, and since the number does not change again before the
release, the later fixes under it never reach a copy installed from `main`.

- **Install from `stable`** where the host takes a branch: Claude Code
  (`#stable`), Codex (`@stable`), Grok Build (`--git-ref stable`),
  DeepSeek Harness (`#stable`) and Cloudroom (`@stable`). Qwen
  Code installs from the latest release, the commit `stable` points at.
  Copilot CLI, Cursor and Factory Droid install from `main` for now: their
  marketplace add documents no branch or tag, or it has not been run with
  one here.
- **Pin a release** by adding the marketplace at its tag instead of
  `stable`. An update does not move a tag.
- **Change the branch or tag, or roll back.** Claude Code, Codex and Grok
  Build have no command to change a marketplace's ref or to install an older
  version. Remove the
  marketplace, which uninstalls the plugins installed from it, add it again
  at the tag or branch you want, and install the plugins again. This is also
  the way onto `stable` for an install made before it existed, which follows
  `main`. DeepSeek Harness needs none of this: adding the bundle again at
  another tag or branch replaces the one it was installed from. On
  Cloudroom, remove the plugin and install it again at the other ref; that
  deletes its settings.
- **Check which code you have.** From a checkout of this repository,
  `node scripts/pluginsource.js <folder>` prints a plugin folder's
  fingerprint and version, to hold against the table in the Release, and
  `node scripts/installs.js` lists the copies each host keeps and compares
  them with the checkout. Each host page says where its copies are.

## Turn a plugin off

- **For one project, or for a while:** set the plugin's off variable and
  every hook of that plugin returns on its first line - nothing read,
  written or said. On Claude Code put it in the `env` block of the
  project's `.claude/settings.json`; elsewhere, in the environment the host
  is started from. DeepSeek Harness's desktop app runs every project of a
  profile in one process it starts itself, so there a plugin is turned off
  for the whole profile: its row in **Plugins**, under the
  3dgiordano-agent-plugins bundle. Cloudroom's plugin has a switch for each
  of the ten and a list of projects to leave alone, in its settings.

  | Plugin | Variable |
  | --- | --- |
  | aspiration | `ASPMON_OFF=1` |
  | coverage | `COVMON_OFF=1` |
  | epistemic | `EPIMON_OFF=1` |
  | executive | `EXECMON_OFF=1` |
  | handoff | `HANDMON_OFF=1` |
  | hygiene | `HYGMON_OFF=1` |
  | integrity | `INTMON_OFF=1` |
  | persistence | `PERSISTMON_OFF=1` |
  | progress | `PROGRESSMON_OFF=1` |
  | termination | `TERMMON_OFF=1` |

  Claude Code also has its own switch for a project:
  `"enabledPlugins": { "<plugin>@3dgiordano-agent-plugins": false }` in
  `.claude/settings.json`.
- **Only the line you see:** `*_NOTICE=0` hides the one-line notice; the
  agent still gets its reminders.
- **For good:** uninstall from the host's plugin manager. With no hook left
  to sweep it, the state directory stays until the system's temp cleanup
  removes it or you delete it ([PRIVACY.md](../PRIVACY.md) says where).

## Local development

To test changes from a checkout instead of GitHub, register the folder path as
the marketplace (`claude plugin marketplace add /path/to/agent-plugins`, or
`codex plugin marketplace add /path/to/agent-plugins`) and install with the
same `<plugin>@3dgiordano-agent-plugins` name.

On DeepSeek Harness, `dsh plugin --profile <profile> add /path/to/agent-plugins`
links the checkout as the bundle, after the bridge is installed as the
install page says. A link follows the checkout: restart DeepSeek Harness to
load a change. On Cloudroom, `room-cli plugin install /path/to/agent-plugins`
installs the checkout in place, and
`room-cli plugin reload 3dgiordano-agent-plugins` loads a change.
