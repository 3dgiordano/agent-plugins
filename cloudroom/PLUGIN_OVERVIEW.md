Agents close early, skip the hard part, and state guesses as facts. This plugin follows your Local threads and, when it sees one of those moments, sends the agent a short reminder. The agent reads it at its next step. You do not see it in the chat; you see the difference in how the work is closed.

## What you get

Ten small plugins, each with its own switch in the settings:

- **Coverage**: every part of a request is done, blocked with a reason, or returned to you.
- **Epistemic**: what the agent saw is kept apart from what it concluded.
- **Handoff**: the last message says where things stand and what you have to decide.
- **Integrity**: a missing key or service is reported, not covered with made-up data.
- **Aspiration**: a result is reviewed the way it will be used before it is called done.
- **Executive**: the agent goes back to the plan or ticket that defines the work.
- **Hygiene**: a change that reaches past the request is put back or brought to you.
- **Persistence**: repeated failures lead to another approach or a report.
- **Progress**: open work is kept in `.agent/progress.md` for the next session.
- **Termination**: a stop needs a reason that can be checked.

## Which agents

- **Pi, Cloudroom and Uncensored** get all of it: skills, reminders while they work, and checks at the close.
- **OpenCode and the other agents that run over ACP** get the skills and their first rules. A message would cancel their turn, so they get no reminders.
- **Claude Code, Codex, Cursor, Droid, Grok Build and DeepSeek Harness** are left alone. They run hooks of their own: install the plugins in the agent itself.
- **Cloud threads** are not followed.

## Good to know

- It makes no network calls of its own and has no telemetry. It needs no account or key.
- The skills and the reminders are text your agent's model reads, so they use some of its tokens.
- By default it only reminds: it does not block or approve anything.
- It has run on Windows with Pi and with the Cloudroom agent. The Uncensored agent has not been tried.
- If you installed it from GitHub before, remove that copy first.

Source, evidence and limits: [github.com/3dgiordano/agent-plugins](https://github.com/3dgiordano/agent-plugins). Licence: Apache-2.0.
