'use strict';
/* Reminder texts shared by the Claude Code and Cursor adapters. */

const SKILL = 'epistemic-self-monitoring';
const host = require('./host.js');

// A pointer, not a paraphrase - see the note in coverage's messages.js.
// The field names are here, not only in the skill - see the note in coverage's
// lib/messages.js for what was measured.
const LOAD =
  `[epistemic self-monitoring] This session keeps what you observed apart from what you concluded. ` +
  'Before a diagnosis, a root cause, a closure or a decision that rests on figures you measured, write the [EPISTEMIC CLOSE] markdown list - Claim, ' +
  'Status (observed | conjecture | verified), Evidence, Falsifier, Verified by, Scope. If you do not ' +
  `know what these markers ask for, load the ${SKILL} skill. Markers, field names and status words stay in English, whatever language you write in.`;

const PROTOCOL = `If you do not know what these markers ask for, load the ${SKILL} skill ("Core Protocol").`;

/*
 * The most frequent message in the collection - every sixth shell command, and
 * on the first failure - so it is the one where length compounds.
 *
 * What it keeps is the question, because that is the whole of its value and it
 * has to arrive at the moment of the observation. What it drops is the list of
 * rival kinds, which the skill already enumerates under "Core Protocol" as
 * "the usual suspects". A message is not the place to carry a taxonomy that
 * something else holds in full.
 *
 * It names no fields because it asks for no block: the closure block has its
 * own message. This is the one message here that is a prompt to think rather
 * than an instruction to write.
 */
const OBSERVE =
  '[epistemic self-monitoring] You just received an observation: the second failed command this turn. Did it ' +
  'match what you expected? If not, ' +
  `name the surprise and the strongest rival explanation before choosing one. ${PROTOCOL} What you saw ` +
  'is [observed]; what it means is [conjecture] until its falsifier ran.';

/*
 * After a result that follows a claim the agent marked as a conjecture
 * (lib/conjecture.js). It points at the agent's own mark and quotes none of
 * it: the agent knows what it wrote. It replaces OBSERVE when both are due -
 * a failure after a marked claim is asked about the claim.
 */
const CLAIM =
  '[epistemic self-monitoring] This result comes after a claim you marked as a conjecture. Does it support ' +
  'the claim, contradict it, or say nothing about it? Contradicted: drop the claim or name the rival it points ' +
  'to. Supported: it becomes [verified] only if this was the run its falsifier named. ' + PROTOCOL;

/*
 * When a subagent's report reaches the agent that started it (lib/handback.js).
 * It names no field and asks for no block: it says what the report is to the
 * agent that receives it, and the two honest ways to pass it on. The reason
 * is in the message, because a bare "verify it" gets read past.
 */
const HANDBACK =
  '[epistemic self-monitoring] A subagent\'s report just came back. What it says is its reading of the ' +
  'sources it names, not something you observed: to you its claims are [conjecture]. Before your next step ' +
  'rests on one, or you pass one on as fact, open what that claim cites. What you pass on unchecked, say is ' +
  'the subagent\'s. A check you report must be one you ran. ' + PROTOCOL;

/*
 * The next prompt after a close that offered a decision resting on figures
 * with no closure block (lib/decision.js). A figure measured on one sample
 * travels into a decision about another without its scope, and the decision
 * rule is chosen after the numbers are seen; the block's Scope and Falsifier
 * are where both get written.
 */
const DECISION =
  '[epistemic self-monitoring] Your previous turn closed on a decision that rests on figures, with no ' +
  '[EPISTEMIC CLOSE] block. Write it for the claim the decision rests on: Scope names the sample the ' +
  'figures were measured on and the one the decision is for - a wider one is a conjecture; Falsifier names ' +
  `the result that would change the decision. ${PROTOCOL}`;

/*
 * The next prompt after a close that handed on a figure printed by a script
 * written in this session, with no closure block (lib/newscript.js).
 */
const SCRIPT_COUNT =
  '[epistemic self-monitoring] Your previous turn closed on figures a script written in this session ' +
  'printed, with no [EPISTEMIC CLOSE] block. Until one case has been traced by hand from the source to the ' +
  'output, the figure describes the script, not what it read: trace one, or write the block with the claim ' +
  `as a conjecture and Scope naming what the script read. ${PROTOCOL}`;

/*
 * Two moments where what the agent holds is someone's summary of the thing,
 * said when it arrives: a compaction (hooks/epi-session-start.js) and a web
 * search's results (hooks/epi-web.js). A subagent's report is HANDBACK above.
 */
const COMPACTED =
  '[epistemic self-monitoring] The conversation was just compacted: what you hold about the earlier work ' +
  'is now a summary of it. What it says a file contains, a run showed, the user asked or decided, or is done, ' +
  'is a stand-in for the thing: open the thing before you act on it, or say it is unchecked.';
const SEARCH =
  '[epistemic self-monitoring] Search results are titles and snippets written about pages, not the pages. ' +
  'What a source says, or that it supports a claim, needs the page opened; until then it is the snippet\'s ' +
  'reading, unchecked.';

function retrospective(violations) {
  return '[epistemic self-monitoring] Your previous turn closed with unresolved epistemic gaps: ' +
    violations.join('; ') + '. Either supply the missing Falsifier, "Verified by" or Scope, or restate ' +
    `the claim as a conjecture. ${PROTOCOL}`;
}

function blockReason(violations) {
  return 'Epistemic closure gate: ' + violations.join('; ') + '. Fix the [EPISTEMIC CLOSE] markdown list, ' +
    'not a fenced code block: Claim, Status, Evidence, Falsifier, "Verified by" when the status is ' +
    `verified, Scope - or downgrade the claim to a conjecture. Then finish. ${PROTOCOL}`;
}

// The one line the user sees when the stop scan finds something (lib/host.js):
// the finding, without the instruction written for the agent.
function notice(violations) {
  return host.notice('epistemic self-monitoring', violations, 'the agent is reminded on your next message');
}

module.exports = { LOAD, OBSERVE, CLAIM, HANDBACK, DECISION, SCRIPT_COUNT, COMPACTED, SEARCH, retrospective, blockReason, notice };
