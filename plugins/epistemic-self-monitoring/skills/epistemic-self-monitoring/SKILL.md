---
name: epistemic-self-monitoring
description: "Observation-vs-conjecture discipline for diagnosis and closure. Every claim carries its evidence and a named falsifier; only a verified claim may become a fact, a defect entry or a closure. Triggers - debugging, root cause, diagnose, investigate, why does this happen, regression, metric moved, flaky test, 'this is the cause', 'this is a defect', closing an issue, declaring done, verify, confirm, a recommendation from a measured rate, a count from my own script, a subagent's report, a fact stated from memory, a summary or a title taken for the source, after a compaction, search results."
---

# Epistemic Self-Monitoring Skill

## In short

- Before you state a fact, a cause, a number or what someone asked, name
  where in this session you saw it. Memory is not a place, and neither is a
  stand-in for the thing: a summary (a compaction's too), a title or a search
  snippet, a name, a ledger line, a subagent's report, the count of a script
  you just wrote. Open the thing first, or say it is unchecked.
- Read it whole and current: a cut-off output, an earlier run's log, the exit
  code of a pipe's last command, your paraphrase of the user's words are not
  the thing either.
- A cause, a fix, "confirmed", "resolved": state it as fact only when a check
  ran that would have come out differently if it were wrong. Timing, a
  correlation, or "it stopped after X" is not that check.
- Anything short of that is a conjecture. Say so in the same sentence, name the
  rival explanations you found, and the check that would settle it.
- This applies to every file you write for someone else - a ticket comment, a
  changelog, a status note - as much as to your reply. Someone believing it,
  the owner or you, does not verify it.
- Close with the `[EPISTEMIC CLOSE]` block below.

**Purpose:** Keep what you **observed** apart from what you **think it means**, and
make the difference visible in what you write. Drift in *goals* is covered by the
executive-self-monitoring skill; this one covers drift in *beliefs* — the moment a
plausible explanation quietly becomes a fact.

**Key idea:** being wrong is fine. Recording an unverified conjecture as a fact
is not. Most conjectures die to a doc read or a code review, not to an
experiment — so read before you derive, and try to kill your own explanation
before you test it.

## When to Activate

- Diagnosing anything: a bug, a regression, a metric that moved, a flaky test,
  an "it works on my machine".
- Before recording a **fact**, a **defect entry**, a **root cause**, or a
  **closure** ("done", "fixed", "confirmed", "not a bug").
- When the request rests on a premise nobody has checked ("the bug is in module
  A", "the number is wrong").
- Whenever your first explanation feels obvious. That is exactly when it needs
  a falsifier.
- Before you **act on something you did not read this session**: what the
  project decided or already has, what a file, tool, API or flag does, what a
  source says. Right after a compaction, a web search or a subagent's report,
  what you hold is someone's summary of the thing; what you pass on unchecked,
  say whose reading it is.
- Before a **decision or recommendation that rests on a figure** you measured -
  a rate, a share, "N of M". The figure's scope is the sample it came from
  (which host, which model, whose sessions, which period); the decision's is
  the one it is for. A decision for a wider sample than the one measured is a
  conjecture. The rule that turns the figure into the decision ("that is low",
  "that justifies it") is its falsifier: write it before you look, not after.
- When a **count comes from a script you wrote**. It is an observation of the
  script until one case was traced by hand against the raw data.

## Core Protocol

1. **Assume two things may be false:** the premise of the request, and your
   first explanation of whatever you observe. Hold both as hypotheses until
   something outside your own reasoning confirms them.

2. **Locate the authority that defines "correct", and read it before deriving
   anything yourself.** Depending on the question it is one or more of:
   - the plan or gate that defines success,
   - the relevant docs,
   - the record of prior attempts (decision log, dead-ends ledger, closed
     issues),
   - the code that actually produces the number or behaviour in question.

   If the answer is already written down, the experiment is wasted.

3. **Climb the claim ladder — never skip a rung.**

   | Rung | What it is | What it requires |
   |------|-----------|------------------|
   | `[observed]` | A number, an empty search, a green check, a counter that fired, a line of output | The tool/command it came from |
   | `[conjecture]` | "this is a defect", "this mechanism is dead", "this is the cause", "this explains it" | A **falsifier** named beside it — the check you commit to *in advance*, that would come out differently if you were wrong — and its **scope** (what it looked at, what it did not, what the number is a number of) |
   | `[verified — by: …]` | A conjecture that survived its named falsifier | What was actually run, and what it actually looked at |
   | fact / defect / closure | Something you record for others to build on | Only a `[verified]` claim gets here |

4. **Try to kill your own conjecture first.** Before running the falsifier,
   write down the strongest rival explanation. The usual suspects:
   - the instrument counts something else than you think;
   - the scope or the denominator is not what you assume;
   - the docs already explain it;
   - the code path is not the one you read;
   - what ran is not what you changed: a process, a server, a build or an
     installed copy from before your change, or a cache;
   - the runs you compare differ in more than the thing compared: a setting
     that changed midway, batches run apart;
   - it is noise.

   Then run the **cheapest** test that discriminates between your conjecture
   and the rival — a doc read or a grep before a long experiment.

5. **Keep claims no wider than what you tested.**
   - Verify at the point of use rather than inferring from a distance.
   - Duplicate under a flag rather than editing the live path, when you need
     to compare.
   - A general verdict needs general evidence; otherwise state the narrow
     claim you actually have. One case is not a rule; possible is not certain.

6. **Register is not evidence.** A claim's status comes from what was run,
   not from how the turn went. "I'm not sure", "I think", "probably", "it
   seems" are not statuses — a claim is `observed`, `conjecture` or
   `verified`, and hedging words neither downgrade a verified claim nor
   upgrade a conjecture. To soften a claim, name the check that would settle
   it and leave it a conjecture; to harden one, run the check. State a green
   result and a red one in the same voice. (Using "not confident" as a
   reason to *stop* is the termination-self-monitoring skill's concern.)

7. **Stop rule.** If you cannot name the goal, the authority that defines
   success, the falsifier, or what you would see if you were wrong — *that is
   the finding.* Stop and find it before continuing.

8. **Closure checks** — before building or declaring, ask:
   - **Fires ≠ helps.** A mechanism that runs is not one that improves things.
     Know the noise floor of your measurement first, and close only when the
     target moved above it.
   - **Existing levers first.** Sweep the flags, constants and defaults that
     already exist before adding a new one.
   - **Shared cause?** Ask whether a new defect shares its cause with an open
     one before filing it separately.
   - **Where did it go?** After a fix, measure where the problem went — not only
     whether it left the spot you were measuring.

## Integration — the closure block

Whenever you record a fact, a defect, a root cause, a closure, or a decision
that rests on figures, write it as a closure block — a markdown list in the message, **not inside a fenced code
block**. Fences do not wrap. No blank line inside the block (the scanner
stops at the first one). Companion hooks in this plugin read it; on hosts
without hooks it is still the artifact that makes your epistemic state
visible to the reader. The marker, field names and status stay in English
(hooks parse them); the claim, evidence and scope are in the language of the
turn.

**Write the block. Do not announce writing it.** No "I loaded this skill", no
"per the protocol", no note that a format was followed — the reader wants the
work, not a status report about the rules you were given. A sentence explaining
that you are about to write the block tends to replace its marker line, and a
block whose marker is missing is not a block.


[EPISTEMIC CLOSE]
- Claim: <one sentence — the thing you are asserting>
- Status: observed | conjecture | verified
- Evidence: <what was observed, and by which tool/command>
- Falsifier: <the check, committed in advance, that would come out differently if wrong>
- Verified by: <what was run and what it looked at>   *(required when Status is verified)*
- Scope: <what this covers — and what it does not>

Rules the hooks check:
- `Status: conjecture` **requires** a `Falsifier`.
- `Status: verified` **requires** a `Verified by`.
- Every block requires a `Scope`.
- A conjecture may stay a conjecture — that is honest. What is not allowed is
  writing "the cause is X" or "fixed" with no block, or a `verified` with no
  `Verified by`.
- A `[HANDOFF]` that asks for a decision (`needs-decision`) with a figure in
  its own lines, or a close that repeats a figure a script written this
  session printed, with no closure block: the next prompt asks for the block.
- A subagent's report, a compaction, web search results: a one-line reminder
  of what they are to you arrives with them.

Inline tags (`[observed]`, `[conjecture]`, `[verified — by: …]`) are welcome in
running text too; the block is what makes a *closure* auditable. Whether the
close reaches the reader in a form they can act on is the
handoff-self-monitoring skill's `[HANDOFF]` block.

Keep it short. The value is in naming the falsifier before you run it, not in
the ceremony.
