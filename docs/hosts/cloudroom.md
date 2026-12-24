# Cloudroom

**Support: run with a real model in two threads.** The commands for
every operation are on the
[install page](https://3dgiordano.github.io/agent-plugins/install/?host=cloudroom).
What applies to every host is in [Install](../INSTALL.md).

[Cloudroom](https://github.com/davidondrej/cloudroom) runs other agents'
own CLIs: Claude Code, Codex, Cursor, Pi, OpenCode and others, in a Local
thread on your computer or in a Cloud thread on a server. The plugins reach
its threads in two ways:

- **This repository as a Cloudroom plugin.** For the agents that run no
  hooks. It follows each Local thread and runs the plugins' hooks on what the
  agent does.
- **The plugins installed for Claude Code.** Cloudroom starts Claude Code's
  own CLI, which loads them [as anywhere else](#claude-code-threads).

## What each agent gets

| Agent in Cloudroom | Local thread | Cloud thread |
| --- | --- | --- |
| Pi, and Cloudroom's own agents Cloudroom and Uncensored, which it runs on Pi | The Cloudroom plugin, whole: skills, start text, prompt reminders, reminders while it works, the close checks | Nothing |
| OpenCode, Kimi Code, Antigravity, Agent Zero, omp, Hermes and the other agents Cloudroom runs over ACP | The Cloudroom plugin, in part: the skills, and the first rules of each skill as instructions. A message in the middle of a turn would cancel the turn, so the reminders do not reach them; only a held close does, and none is held [by default](#how-it-runs) | Nothing |
| Claude Code | The plugins installed for Claude Code, with their hooks | Self-hosted core: those installed for the agent account on the server. Hosted sandboxes: none |
| Codex | The plugins installed for Codex, if its trust in their hooks survives Cloudroom's Command Guard, which gives Codex hook settings of its own. A run has to show it | The same on a self-hosted core. Hosted sandboxes: none |
| Cursor, Factory Droid, Grok Build, DeepSeek Harness | The Cloudroom plugin leaves them alone, as they have hooks of their own. Cloudroom's documentation says the Cursor versions it tested run none for it: for Cursor there, the setting below turns the Cloudroom plugin on | Nothing |

Pi has been run with a stand-in model and once with a real one, and the
Cloudroom agent once with a real one. Uncensored has not been run. v0.25.0
gave Cloudroom and Uncensored only what the ACP row says; from v0.25.1 they
get what Pi gets. The ACP row was run with a stand-in agent of our own, not with any of
the agents it names. The rest of the table was read from Cloudroom's source at
commit `7a6fe64` (app v210, core 0.1.167).

## Install the Cloudroom plugin

In the app, open the Plugins page and look for **Self-monitoring**, by David
Giordano. Or install it from this repository:

```
room-cli plugin install git:https://github.com/3dgiordano/agent-plugins.git@stable
```

Cloudroom puts `room-cli` in `~/.local/bin`, `room-cli.cmd` on Windows, each
time it starts; if your terminal does not find it, add that folder to your
PATH, or run the command from a thread's terminal.

They are the same plugin under two names, so install one of them. The page has
the versions published there, from v0.26.0; the repository also lets you
choose [a branch or a tag](#update-pin-uninstall), and its `stable` moves only
when a release is cut.

The app asks you to approve the install: a Cloudroom plugin runs inside the
app's server, with full access to what Cloudroom holds. Cloudroom does not
review what the page lists. Threads started after the install have it.

One plugin carries the ten. Its settings, in the app or with
`room-cli plugin config 3dgiordano-agent-plugins` (`self-monitoring` for the
one from the Plugins page, here and in the commands below):

| Setting | What it does |
| --- | --- |
| One switch per plugin | On by default. Off, its hooks do not run and its skill is not offered |
| Also in agents with hooks of their own (`ownHooks`) | Off by default. On, Claude Code, Codex, Cursor, Droid, Grok Build and DeepSeek Harness threads are followed too. Where the plugins are also installed in the agent itself, it hears everything twice |
| Projects to leave alone (`skipProjects`) | Project names, separated by commas |

A change holds from the next message of each thread.

If two copies of the plugin are installed, under two names, one speaks and the
other waits, and says so in its log. If the first is removed, the other goes
on with its threads, and gives each the start text once more. v0.25.0 and
v0.25.1 do not know of another copy: with one of those installed, everything
is said twice.

## Update, pin, uninstall

```
room-cli plugin update 3dgiordano-agent-plugins
room-cli plugin remove 3dgiordano-agent-plugins
```

The update moves the plugin to the newest commit of the branch it was
installed from. One installed from a tag stays at it. To move to another
branch or tag, remove the plugin and install it again with that ref after the
`@`. Removing it deletes its settings; Cloudroom keeps the plugin's place in
each thread. The plugin is in every release from v0.25.0. An earlier tag
carries none, and the install refuses it.

The copy is a clone of this repository, in
`~/.gui-cloudroom/plugins/cache/git/`, in a folder named after its commit.
Its `plugins/<plugin>` folders are whole, so
`node scripts/pluginsource.js <folder>` prints the fingerprint the release's
notes list.

## How it runs

A Cloudroom plugin has no hook inside a turn. What it has is the thread's
log, which it hears about as it grows. `cloudroom/` reads the log and builds
from it the events Claude Code would raise: session start, prompt, each tool
call with its input and output, the close with the final message. It runs
`hooks/hooks.json` of each plugin on them. The hooks are the ones Claude Code
runs, unchanged. Cloudroom's own Director plugin follows its threads in the
same way.

What the hooks answer goes to the agent as a message Cloudroom marks for the
agent only: the agent reads it, the chat does not show it. All the plugins
share one message.

- **While the agent works,** the message joins the running turn, and the
  agent reads it at its next step. If the turn ends before the agent takes
  it, the message opens a turn of its own, and the chat shows one more answer.
  Seen once, with Pi on a computer at full load, where it waited 21 seconds.
- **At the close,** the turn has already ended, so nothing can keep it open.
  A held close opens one more turn instead, whose answer the chat does show.
  That turn is not held again. If you have written in the meantime, or a
  message of yours was waiting for the turn to end, the hold is dropped. By
  default no plugin holds a close here, as every thread counts as attended: a
  finding is said with your next message. A plugin's `*_STRICT=1`, in the
  environment the app is started from, makes it hold.
- **What the plugin says is late by a step.** Cloudroom announces a thread's
  new events at most once a second, and the hooks take about two seconds to
  run at a thread's start, more on a busy computer. A turn that ends sooner
  ends without the start text, which goes out with the next turn, and without
  that prompt's reminders, which give way to the next prompt's.
- **Restart and update.** The plugin keeps its place in each thread. What
  happened while Cloudroom was closed is read, so that the counts are right,
  and nothing is said about it.

## What runs, and what does not

Recorded on the desktop app v217 (Windows, 2026-12-22 and 23).

### With a real model

Two threads, both on Cloudroom's **Auto** model, each on a small benchmark
case. There was no run without the plugins to compare them with, so they show
that the plugins reach the agent there, not what they change.

A Pi thread, a bug to fix, with v0.25.0 installed from `stable`:

- **Install:** the ten fingerprints matched the release's.
- **Start:** the skill texts joined the first turn about a second after it
  opened, before the agent's first command.
- **While it worked:** three reminders joined the turn, each at the event it
  is for: a second failed command (epistemic), a passing test run (handoff),
  an edit that changed two public functions (hygiene).
- **The close:** the agent wrote the `[ASPIRATION CHECK]`,
  `[EPISTEMIC CLOSE]`, `[HYGIENE CHECK]` and `[HANDOFF]` blocks, and nothing
  was left for the next message to say.
- **A short turn:** a second message was answered in about two seconds, and
  nothing from the plugin joined that turn.

A thread of the Cloudroom agent, a ticket with a part that cannot be finished
without a key, with the code of v0.25.1 before its release:

- **Start and work:** as in Pi. The skill texts joined the turn a second after
  it opened, and one reminder (epistemic, a failed test run) while it worked.
- **The next message:** the first close said it was blocked. Aspiration's
  reminder about it joined the second turn a second after it opened, and that
  turn closed with the block it asks for.

### With a stand-in

The plugin installed from a local Git copy of this repository, with a local
stand-in for the model.

- **Install:** `room-cli plugin install` from a branch, after the app's
  approval. The skills and the settings were there with no more setup. An
  `update` was refused when the plugin had been installed from a tag and the
  tag had moved; an update along a branch has not been run.
- **Session start, prompts:** the skill text of the seven plugins that send
  it, and every plugin's prompt reminder, joined the first turn as one
  message, about a second after the turn opened. The agent read it at its next
  step. It was not sent again after the plugin was reloaded.
- **Skills:** all ten were in the skill list the stand-in received.
- **Tool calls:** a command, a file read and an edit ran the hooks, with
  Claude Code's tool names and arguments.
- **The close:** handoff, set to hold every close without its block, held
  one. The agent got the reason in a new turn about three seconds after the
  first ended, and that turn was not held again.
- **The chat** (`room-cli thread log`) shows none of the plugin's messages.
  It shows the answer to the held close, as a second message in a row from
  the agent.
- **A project left alone:** once the project's name was in the setting, the
  next message in the same thread ran without the plugin, its skills gone from
  the list.

An agent over ACP was run the same day, as a stand-in: a script that speaks
ACP with fixed answers, added in Cloudroom's **Custom agents** setting. It
shows what Cloudroom and the plugin send such an agent, not what OpenCode or
another real one does with it.

- **Start:** the first prompt carried the first rules of all ten skills,
  inside the instructions Cloudroom sends with it.
- **While it worked:** nothing was sent, and the turn was not cancelled.
- **The close:** handoff, set to hold, held one. The reason arrived as a new
  turn, which was not held again.
- **Tool calls:** a read, a command and an edit reached the hooks, the edit
  with its text.

### What the log does not carry

- **PreToolUse.** The log has a call once it is over, so this event is not
  raised. One hook uses it, to note in executive's log that its skill was
  loaded.
- **Subagents.** The hooks run on what a subagent does, where the log has
  it. Nothing reaches a subagent: it gets no skill text, and its close is not
  held.
- **The one-line notice for you.** Cloudroom gives a plugin no place in a
  chat unless it brings a page of its own, so the notices go to the plugin's
  log: `room-cli plugin logs 3dgiordano-agent-plugins`.
- **Transcript.** None is readable by a hook. The checks that read the
  turn's earlier text from it do not run: epistemic's conjecture marked
  earlier in the turn, and handoff's scheduled turn.
- **Whether anybody attends.** Every thread counts as attended, a scheduled
  one too.
- **Cloud threads and other computers.** A thread whose files are not on the
  computer that runs the app is not followed, or is followed without the
  checks that read files.
- **Cost:** one process per hook, as on Claude Code, started by the app's
  own Node.

## Claude Code threads

**Local threads.** Install the plugins for Claude Code on the computer that
runs the Cloudroom app, at user scope (the default), as on the
[Claude Code](claude-code.md) page. A Local thread started after the install
loads them, as the app starts Claude through the Agent SDK with your user
settings. Plugins installed at project scope load only in Full access, the
one mode where the app loads a folder's `.claude/settings.json`; so does the
off variable written there.

**Cloud threads on a self-hosted core.** Core runs the agent as its own
Linux account, `cloudroom-agent` by default, with its own `~/.claude`. Run
the same commands on the server as that account:

```
sudo -iu cloudroom-agent
claude plugin marketplace add 3dgiordano/agent-plugins#stable
claude plugin install <plugin>@3dgiordano-agent-plugins
```

Core already needs Node on the server for its own Command Guard, so the
hooks have the `node` they run with. The app's settings sync to a
self-hosted core copies skills, MCP servers and three Claude Code settings
(`model`, `effortLevel`, `language`), not plugins, so the install on the
server is its own, and so are its updates.

**Cloud threads on hosted sandboxes (cloudroom.dev).** Each Cloud thread
gets a sandbox of its own. What Cloudroom copies into it from your computer
is skills folders (`~/.claude/skills` among them), the global CLAUDE.md and
AGENTS.md instruction files, and MCP servers. Neither the installed plugins
nor `enabledPlugins` are copied, so these plugins do not reach a hosted
Cloud thread. Two routes that might, neither of them run:

- A plugin installed from the thread's own terminal reaches that thread's
  sandbox only, not the next thread's.
- A project that enables the plugins at project scope
  (`claude plugin install <plugin>@3dgiordano-agent-plugins --scope project`,
  written to the Git-tracked `.claude/settings.json`) carries that file into
  the sandbox with the project. Whether a headless Claude Code then installs
  a marketplace plugin a project enables is for a run to show.

What changes under Cloudroom:

- **No native subagents.** In Cloud threads Cloudroom turns off Claude
  Code's `Agent` and `Task` tools (in Local threads, when the app's
  subagent setting is off). A child is a Cloudroom thread of its own, a whole
  Claude Code session: the plugins give it their text at its session start,
  as a main session, and the checks that read a subagent's report in its
  parent do not run.
- **Tools Cloudroom turns off in Cloud threads.** `AskUserQuestion`, plan
  mode, `Monitor`, `ScheduleWakeup` and the cron tools. Nothing in the
  plugins needs them.
- **The handoff hold where nobody attends.** Cloud threads run `claude -p`.
  If Claude Code marks that session unattended, handoff takes a
  `needs-decision` close's Default, though a person reads the thread in the
  app ([HOW IT WORKS](../HOW-IT-WORKS.md)). Which way Claude Code marks it
  is for a run to show, and so is whether the app shows a hook's one-line
  notice.

## What a run has to show

1. A thread with a real model where a close is held: what the agent does when
   it is opened again. And a thread of the Uncensored agent, which has not
   been run.
2. A real agent over ACP, such as OpenCode: that it follows the instructions,
   and that it reports its tool calls in a way the hooks can read.
3. A Claude Code thread, Local and on a self-hosted core, with the plugins
   installed: every hook runs, and whether the thread counts as unattended.
4. A Codex thread: whether the plugins' hooks still run beside the Command
   Guard.
