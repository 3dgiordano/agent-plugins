---
name: handoff-self-monitoring
description: "Structured-handoff discipline for the final message of a turn. An agent that knows the state, the problem and the open decision writes its close in the register of its own trace - paths, identifiers, what it ran - and the reader, who has only the message, cannot tell what to decide or what to do next. This skill anchors the close to a [HANDOFF] block modelled on the SBAR and I-PASS handoff protocols: status first, the situation in the reader's terms, the fork as options with a default, one action asked of the reader. Triggers - offer to the reader, unnamed fork, closing question, reader cannot act, final message, closing the turn, wrapping up, summary, next steps, let me know, if you want, would you like me to, should I, up to you, your call, depends on, alternatively, two options, trade-off, what do you think, returned to the owner, handoff, report back, still running, in the background, when it finishes."
---

# Handoff Self-Monitoring Skill

## In short

- Whatever the reader will act on - your final message, or a file written for
  someone who will not see this chat - opens with a status: done, waiting,
  needs-decision or blocked.
- Something you started still running at the close makes it waiting, not
  done: Waiting-on names it and what happens with its result.
- A choice is written as a decision: the options, and a Default on its own
  line, even when a fact is still unknown - the default is what to do if it
  stays unknown. No "let me know", no "it depends" left for the reader.
- A fact you lack is not a block: it goes in as an assumption. `blocked` is
  a limit that stops the output itself - a refused write, no credential, a
  file the request names not there.
- End with one action for the reader; nothing asked now is `Next: nothing
  for this request`.
- What waits on the reader beyond this turn - decisions returned to them in
  `.agent/progress.md`, the plan, a tracker - goes in Your part.
- In the reply, write the `[HANDOFF]` block: Status, Situation, Options with
  Default, Your part, Next. A question answered, with nothing done or left to decide,
  takes none.

**Purpose:** Make sure that when a turn ends, the reader can act on the
message — see where the work stands, see what has to be decided, see what to
do next — without reading your trace.

**Key idea:** you have the whole trace; the reader has the message. What you
read and ran is transparent to you and opaque to them, and the close comes out
in that register, ending where the work ended rather than where the reader
picks it up — the **curse of knowledge**, the **illusion of transparency**.
The remedy is not "explain better": it is a fixed format with the
recommendation as a mandatory field, as **SBAR** and **I-PASS** are for
clinical handoffs, made because free-form handoff failed in exactly this way.
The `[HANDOFF]` block is that format for an agent's turn:

| SBAR | I-PASS | `[HANDOFF]` |
|------|--------|-------------|
| Situation | Illness severity | `Status` — one word the reader triages on |
| Background | Patient summary | `Situation` — what the reader has now, in their terms; the trace-register detail goes *below* the block |
| Assessment | Situation awareness / contingency | `Options` with a default, or `Blocked-by` |
| Recommendation | Action list | `Next` — the one action asked now; `Your part` — what waits on the reader beyond it |

## When to Activate

- You are about to close a turn that did work or leaves a choice.
- Something in the turn is the owner's to decide: two non-equivalent options,
  a choice of scope, an ambiguity you resolved by assumption, a risk you did
  not take.
- The close is an **offer** ("let me know", "if you want", "should I"), a
  **fork** named without options and a default ("it depends on",
  "alternatively"), or a **question to the reader** — a `?` in the last
  lines, in any language.
- The coverage-self-monitoring ledger has a `returned` part.
- A companion hook reports that the turn is closing, or that your previous
  close named a decision without formulating it.

## Core Protocol

1. **Status first.** `done`, `waiting`, `needs-decision` or `blocked` — one
   of four.
   I-PASS opens with a one-word severity for the same reason: the reader
   triages on it before reading anything else. "Mostly done", "done except",
   "basically works" are not statuses; they are `needs-decision` or
   `blocked` with the reason not yet written.

   Neither is what you *did* a status ("Reviewed", "Analysed"): an
   assessment that hands back a choice is `needs-decision`, one that asks
   nothing is `done`, and the finding goes in `Situation`.

2. **The situation, in the reader's terms.** One sentence: what the reader has
   now that they did not have before. Test each word — would it mean
   anything to someone who did not see the tool calls? A path, a function
   name, a flag, an error code is trace register; *"the login form now
   rejects an empty password, and the test for it is green"* is reader
   register. The trace-register detail goes after the block.

3. **A fork is written as a decision, not offered as a favour.** An offer
   (*"I can also add retries if you'd like"*, in any language) hands the
   assessment to the reader. A decision has the options, non-equivalent,
   each with its consequence **on its own line**; a default on its own line;
   and why the default. If you cannot name a
   default, the assessment is not finished: finish it, then write. If the
   options are equivalent there is no decision — pick one and say so.

4. **Ask for one action.** `Next` is one thing the reader does now: answer A
   or B, run this command, review this file. Not an open-ended ask (in
   English, "let me know your thoughts"). When nothing is asked, write
   `Next: nothing for this request` — the explicit nothing tells the reader
   the turn is closed, its scope what closed. When waiting, Next is
   `nothing until <it> ends`, never a nothing without until, which reads as
   finished. Your plan goes in `Waiting-on`.

5. **What waits beyond this turn is the reader's part.** `Status` and `Next`
   are this turn's. Before the close, look where the work is kept:
   `.agent/progress.md` (its `returned` items are the reader's decisions,
   `blocked` ones wait on a limit, its `Next` is the next session's), the plan
   the request points at, a tracker the context names. What waits on the
   reader there goes in `Your part`: the record, how many, the first —
   pointed at, not copied; what is open there but not theirs, as a count.
   Unchanged since your last close: `<record> - unchanged`. Old decisions do
   not make this turn `needs-decision`. "Your" is the reader: in a subagent,
   the agent that started you — the ledger is not yours to report.

6. **Blocked means the output cannot be made.** `blocked` carries the
   observed limit that stops the output asked for, and the tool that showed
   it. A fact nobody gave you, or something you looked for and did not find,
   goes in as a named assumption with the Default for if it stays unknown.
   Permission to stop is not a limit: with no such limit it is
   `needs-decision`, or a termination-self-monitoring case. A run still going
   stops nothing: that is `waiting`.

7. **The block is the close, not an appendix.** Put it where the reader will
   read it: at the end, after the detail, or first when the message is long.
   Everything outside it may be trace register; nothing inside it may.

## Handoff failure signatures

- **The process narrative** — *"I read X, changed Y, ran Z, it passed"*: a
  log; where the reader stands is left to infer.
- **The offer instead of the decision** — *"I can also add retries if you'd
  like"*: the assessment has been handed to the reader.
- **The trailing question** — *"which do you prefer?"* at the end, with no
  options and no default.
- **The buried fork** — the decision sits in paragraph three, in a
  subordinate clause: *"…which assumes the API is idempotent"*.
- **Done except** — *"done, except the migration still needs…"*: that is
  `needs-decision` or `blocked` with the reason not yet written.
- **The identifier close** — *"Fixed in `resolveConfig`"* with no line about
  what changed for the reader.
- **The absent nothing** — done, no ask, no line saying so: the reader waits
  for something that is not coming.
- **The hidden queue** — done, `Next: nothing`, while decisions wait on the
  reader in the ledger: the close reads as nothing left.

## Integration

Write the block at the close of the turn, **as a markdown list in the
message, not inside a fenced code block**. Fences do not wrap. Block field
names stay in English (hooks parse them); `Situation`, `Options`, `Your part`
and `Next` are in the language of the turn.

**Write the block. Do not announce writing it.** No "I loaded this skill", no
"per the protocol", no note that a format was followed — the reader wants the
work, not a status report about the rules you were given. A sentence explaining
that you are about to write the block tends to replace its marker line, and a
block whose marker is missing is not a block.


[HANDOFF]
- Status: done | waiting | needs-decision | blocked
- Situation: <what the reader has now, in their terms - one sentence>
- Options:   *(needs-decision — one alternative per line)*
  - A: <choice> — <consequence>
  - B: <choice> — <consequence>
- Default: A, because <why>   *(needs-decision)*
- Waiting-on: <what is still out, its id, what you do with its result>   *(waiting)*
- Blocked-by: <the observed limit that stops the output, and the tool that showed it>   *(blocked)*
- Your part: <record> - <what waits on the reader there: how many, the first>   *(when something does)*
- Next: <the one action asked of the reader now, or: nothing for this request (until <it> ends, if waiting)>

Rules the hooks check:
- `Status` is one of the four.
- `needs-decision` **requires** `Options` with at least two alternatives
  (a list under `Options`, not a `|`-separated line) and a `Default` (own
  line, or trailing on `Options`).
- `blocked` **requires** `Blocked-by`; `waiting` **requires** `Waiting-on`,
  and a Next that is only a nothing names until when.
- `Situation` and `Next` are required; a template placeholder counts as
  empty.
- No `Your part` while `.agent/progress.md` holds items returned to the
  reader is the finding (once per ledger version).
- No blank line inside the block — the scanner stops at the first one.
- The act — an offer, a fork, a question to the reader, or a `returned` part
  in a `[COVERAGE CHECK]` — with no `[HANDOFF]` block is the finding.
