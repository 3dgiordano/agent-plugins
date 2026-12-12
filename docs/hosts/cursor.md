# Cursor

**Support: outcome bench run.** The steps for every operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=cursor).
What applies to every host is in [Install](../INSTALL.md).

## Install

Add this repo as a marketplace (Dashboard → Plugins → Add Marketplace → *Import
from Repo*, `3dgiordano/agent-plugins`), then install the plugins from
**Customize → Plugins**. Cursor loads the shared skill directly and registers the
`sessionStart` hook from `cursor/hooks.json`. Restart Cursor after installing.

Cursor installs from `main` for now. Its import takes a repository URL and
documents no branch or tag; it follows the branch the marketplace tracks.
Uninstall from **Customize → Plugins**.

On Cursor's CLI headless (`agent -p`), hooks run only when the process was
not started from Git Bash.

## Cursor and Grok Build

Cursor and [Grok Build](grok-build.md) are separate hosts here. Grok Build
grew out of Cursor; its desktop app's Agents Window keeps Cursor's hook
format (`.cursor/hooks.json`, camelCase events), so these `cursor/` hooks
run there too (from its documentation; not run there yet), and its
terminal app has an adapter of its own. On one machine keep each on its
own install: the Cursor CLI's `cursor-agent update --channel grok` turns
Cursor's `agent` command into Grok Build, and the Cursor driver of the
bench then refuses to run (`cursor-agent update --channel cursor` turns it
back). Grok Build's own installer leaves Cursor's files alone, but it puts
an `agent` command of its own first on PATH (measured on Windows, 2.0.9),
so in a new terminal `agent` starts Grok Build and Cursor's CLI answers to
`cursor-agent`; the Cursor driver finds Cursor by its install folder, not
by PATH.
