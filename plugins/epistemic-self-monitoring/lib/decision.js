'use strict';
/*
 * A close that hands the reader a decision resting on figures, with no
 * closure block.
 *
 * A rate measured on one sample - one host, one model, one person's sessions,
 * one week - reads as the size of the problem once it is in a recommendation,
 * and its scope falls off on the way. The rule that turns the figure into the
 * decision ("that is low", "that justifies it") tends to be chosen after the
 * figure is seen. The [EPISTEMIC CLOSE] block has the two fields for this:
 * Scope (the sample measured, and the one decided for) and Falsifier (the
 * result that would change the decision).
 *
 * Read off the decision itself: a [HANDOFF] block (handoff-self-monitoring's
 * close) whose status is needs-decision and whose own lines - the situation,
 * the options, the default - carry a figure: a percentage, or "N of M" in
 * English or Spanish. A figure elsewhere in the message is usually a test
 * count or a measurement beside the decision, not under it. Without a handoff
 * block there is no decision to read, and nothing is said.
 *
 * Counts only; nothing quoted.
 *
 * (Deliberately a per-plugin copy: each plugin installs on its own.)
 */
const { scan } = require('./scan.js');

// The block runs from its marker to the first blank line (handoff's scanner rule).
const HANDOFF_RE = /^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*|__)?\[HANDOFF\][\s\S]*?(?=\n[ \t]*\n|$(?![\s\S]))/m;
const NEEDS_DECISION_RE = /Status(?:\*\*|__)?:[ \t]*(?:\*\*|__)?needs-decision/i;
const FIGURE_RE = /\b\d+(?:[.,]\d+)?[ \t]?%|\b\d+[ \t]+(?:of|de)[ \t]+(?:the[ \t]+|los[ \t]+|las[ \t]+)?\d+\b/i;

function decisionOnFigures(text) {
  if (typeof text !== 'string' || !text) return false;
  const block = (text.replace(/```[\s\S]*?```/g, ' ').match(HANDOFF_RE) || [''])[0];
  return NEEDS_DECISION_RE.test(block) && FIGURE_RE.test(block) && scan(text).blocks === 0;
}

module.exports = { decisionOnFigures };
