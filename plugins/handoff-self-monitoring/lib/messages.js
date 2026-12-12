'use strict';
/* Reminder texts shared by the Claude Code and Cursor adapters. */

const SKILL = 'handoff-self-monitoring';
const host = require('./host.js');
const { shown } = require('./shown.js');

// A pointer, not a paraphrase - see the note in coverage's messages.js.
/*
 * Three triggers have missed here, and the third one is what explains the
 * other two: this message is injected at UserPromptSubmit, so a trigger the
 * agent cannot evaluate until the answer is written cannot fire.
 *
 * "Before you close a turn" and then "when your close would leave them a
 * choice" both failed, and "when your close carries a decision" scored 1 of 4 -
 * the runs read well, recommended a transport, one even ended on a question,
 * and none wrote the block. All three ask about the close, which does not
 * exist yet at the moment the message arrives.
 *
 * The four triggers in this collection that hold at 2-of-3 or better are all
 * decidable from the prompt as it lands: a multi-part task, a diagnosis, an
 * attempt that already failed, an instruction to stop. So this one is too -
 * the shape of the ASK, not the shape of the answer.
 *
 * Which means the first diagnosis in this comment ("always true, so it singles
 * out nothing") is no longer the best explanation of the original failure, and
 * is kept here only because it was measured alongside the rest.
 */
// The field names are here, not only in the skill - see the note in coverage's
// lib/messages.js for what was measured.
//
// Status carries its three values here for the same reason the field names are
// here at all: the scanner reads the VALUE against that set, so the set is
// scanner-read content, not protocol prose. The distinction matters because of
// the 0.5.0 result recorded below - restating the RULES in a message hurt,
// because it made loading the skill look redundant. Naming a field's domain is
// not restating a rule, and this was the measured defect: on a review turn the
// agent wrote `Reviewed; <finding>` in 6 of 6 runs, a well-formed block whose
// only violation was that word, while the skill named the three values and the
// message named only the field. If a later measurement shows the enum hurting
// LOAD the way the protocol did, take it out of LOAD first - the three below
// fire at the writing, LOAD fires far from it.
/*
 * The skill is named, and the condition for loading it is one the agent can
 * answer: whether it knows what the marker asks for. Where the session start
 * puts the skill in context (hooks/hand-inject.js) the answer is yes and the
 * sentence costs nothing; where it did not, the agent that does not know the
 * block has the one step that tells it.
 */
const POINTER = `If you do not know what these markers ask for, load the ${SKILL} skill ("Core Protocol").`;
const LOAD =
  '[handoff self-monitoring] The reader of your final message has the message, not your trace. When this ' +
  'turn does work they pick up from, or leaves them something to decide - a change, a run, a review, a choice - close ' +
  'with a [HANDOFF] markdown list: Status (done | waiting | needs-decision | blocked), Situation in the reader\'s ' +
  `terms, Options with Default on its own line, Next. If you do not know what these markers ask for, load ` +
  `the ${SKILL} skill. Markers, field names and status words stay in English, whatever language you write in.`;

/*
 * These three used to restate the protocol they point at. What stays is what
 * the SCANNER reads - the marker and the field names - plus the one thing the
 * skill cannot know, which is what just happened. The rules behind the fields
 * are in the skill's "Core Protocol" and are named rather than copied.
 *
 * The split is deliberate rather than aesthetic. A skill load costs more than
 * every injected message in this collection put together (handoff's SKILL.md
 * is 9.5k characters against 6.2k for all eighteen messages), so a message
 * that drops the fields and points at the skill is only cheaper when the skill
 * was going to be loaded anyway. Keeping the field names means a turn that
 * needs nothing more than the shape does not have to pay for the load.
 *
 * Measured in 0.5.0 on the LOAD message, which is the opposite case: dropping
 * the protocol from it HELPED, because a message that restates the protocol
 * makes loading the skill look redundant. LOAD fires far from the writing; the
 * three below fire at it.
 */
// `ledger` (lib/ledger.js read), when the project's ledger holds decisions
// returned to the reader: the close names them in Your part. Counts only.
function preclose(signal, ledger) {
  const seen = signal.what === 'commit' ? `\`${shown(signal.label)}\` ran` : `\`${shown(signal.label)}\` passed`;
  // A search earlier in the turn found nothing (lib/signals.js): said here, where the close is written.
  const what = signal.empty === true ? 'a search' : `\`${shown(signal.empty)}\``;
  const gap = signal.empty ? ` Earlier ${what} found nothing: what was not found is a gap to name in ` +
    'the close, not a limit - blocked is for what stops the output itself.' : '';
  const n = ledger && ledger.exists ? ledger.returned : 0;
  const yours = n ? ` Your part, before Next: .agent/progress.md holds ${n} item${n === 1 ? '' : 's'} returned to the reader - ` +
    'name where, how many and the first; Next stays this request\'s (nothing for this request, when nothing is asked now).' : '';
  return `[handoff self-monitoring] ${seen} - this turn looks close to its end.${gap} Close with a [HANDOFF] ` +
    'markdown list, not a fenced code block: Status (done | waiting | needs-decision | blocked), Situation in ' +
    'the reader\'s terms, Options with ' +
    `Default on its own line, ${n ? 'Your part, ' : ''}Next.${yours} Trace detail below it. ${POINTER}`;
}

// A broad search that found nothing before anything was written (lib/signals.js): said with the result.
function nothingFound(signal) {
  return `[handoff self-monitoring] \`${shown(signal.label)}\` found nothing. What you looked for and did not find is a ` +
    'gap in what you have, not a limit: if the work can still be made from the request, make it and name the gap - ' +
    'a reader handed nothing is worse off than one handed the work with its gaps named. Blocked is for what stops ' +
    `the output itself: a refused write, no credential, a file the request names not there. ${POINTER}`;
}

function blockedOnNothing() {
  return 'Status is blocked in a turn whose search found nothing - what was not found is a gap, not a limit: make ' +
    'what the request asks now, from what it gives, with the gap named in it; whether to make it is not a decision ' +
    'to hand back';
}

// needs-decision where nobody will answer it (lib/attended.js): the Default is what happens.
function askedUnattended() {
  return 'Status is needs-decision in a session nobody is attending - no one will answer the choice: take its ' +
    'Default now and make it, then close on what it made, with the options not taken named. A Default that cannot ' +
    'be undone, or that reaches past what the request asks, is not one to take without the owner: close blocked ' +
    'on it instead, the choice named as theirs';
}

function retrospective(violations) {
  return '[handoff self-monitoring] Your previous close left the reader without a handoff: ' +
    violations.join('; ') + '. Unless the owner\'s message already settles it, open this turn with the ' +
    `[HANDOFF] block for where the work stood, then continue. ${POINTER}`;
}

function blockReason(violations) {
  return 'Handoff gate: ' + violations.join('; ') + '. Add a [HANDOFF] markdown list, not a fenced code ' +
    // No enum here, unlike LOAD and preclose: this message carries the
    // violations, and a Status violation quotes the three values itself. Same
    // for retrospective. The enum belongs in the messages that fire BEFORE the
    // agent writes, not in the ones that fire after it got the word wrong.
    'block: Status, Situation, Options with Default when needs-decision, Blocked-by when blocked, Next. ' +
    `Keep paths, identifiers and what you ran below it. Then finish. ${POINTER}`;
}

// The one line the user sees when the stop scan finds something (lib/host.js):
// the finding, without the instruction written for the agent.
function notice(violations) {
  return host.notice('handoff self-monitoring', violations, 'the agent is reminded on your next message');
}

// A command started in the background still running at a close that does not say so (lib/background.js).
function stillRunning(n) {
  const one = n === 1;
  return `${one ? 'a command' : n + ' commands'} you started in the background ${one ? 'is' : 'are'} still running and the close does not say so - name ${one ? 'it' : 'each'} and what happens when ${one ? 'it ends' : 'they end'} (Status waiting, Waiting-on), or stop what is no longer needed; one left up for the reader on purpose, a server, says that it stays up and how to stop it`;
}

module.exports = { stillRunning, LOAD, preclose, nothingFound, blockedOnNothing, askedUnattended, retrospective, blockReason, notice };
