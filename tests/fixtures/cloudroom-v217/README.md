# Cloudroom fixture: text only the agent sees

`pi-agent-only.json` is a thread run in the Cloudroom app (v217, Windows) with
Pi, for `tests/cloudroom.test.js`: `cwd` and `rows`, in the shape
`threads.events.list` returns. A plugin sent two messages with
`visibility: "agent-only"` and `mode: "auto"`: one while a command ran, which
joined the running turn, and one after the turn ended, which opened another.

The model was a local stand-in with fixed answers, so the thread shows what
Cloudroom stores and delivers, not how a model responds.

What is not as recorded: ids and paths are replaced, times start at a fixed
date, and provisioning, environment and usage rows are left out.
