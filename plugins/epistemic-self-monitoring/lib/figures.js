'use strict';
/*
 * Figures in a text: a percentage, "N of M" / "N de M", and "N/M".
 *
 * Each comes back as a token - "13%", "3/185" - so the same figure written
 * two ways ("3 of 185" in a close, "3/185" in a script's output) is one
 * token. "N/M" is the form a count of runs or checks takes; it is also how a
 * date, a path or a version is written, so it counts only when N is at most
 * M, neither has a leading zero, it is not part of a longer path, date or
 * version (another slash, a colon or a dash beside it, a dot before it or
 * a dot and more after it - a full stop is fine), and no word
 * that puts a date after it ("on", "since", "el", "desde"...) comes right
 * before it.
 *
 * Counts only; the hooks never quote what they read.
 */

const PERCENT_RE = /(?<![\w.])(\d+(?:[.,]\d+)?)[ \t]?%/g;
const OF_RE = /\b(\d+)[ \t]+(?:of|de)[ \t]+(?:the[ \t]+|los[ \t]+|las[ \t]+)?(\d+)\b/gi;
const DATE_WORD = '(?:on|by|for|since|until|your|el|del|desde|hasta|para|tu)';
const RATIO_RE = new RegExp(`(?<![\\w/.:\\-])(?<!\\b${DATE_WORD}[ \\t])(0|[1-9]\\d{0,5})\\/([1-9]\\d{0,5})(?![\\w/:\\-]|\\.\\w)`, 'gi');
// A progress counter a test runner prints on every line ("[ 54%]") is no figure of the result.
const PROGRESS_RE = /\[\s*\d{1,3}%\]/g;

function figures(text) {
  const out = new Set();
  if (typeof text !== 'string' || !text) return out;
  const s = text.replace(PROGRESS_RE, ' ');
  for (const m of s.matchAll(PERCENT_RE)) out.add(`${m[1].replace(',', '.')}%`);
  for (const m of s.matchAll(OF_RE)) out.add(`${m[1]}/${m[2]}`);
  for (const m of s.matchAll(RATIO_RE)) if (Number(m[1]) <= Number(m[2])) out.add(`${m[1]}/${m[2]}`);
  return out;
}

/*
 * A figure that says something about what was measured: not an all-pass
 * count ("12/12" checks passed - the agent's check of its own work), not 0%
 * or 100% (an empty or full mark that most outputs print somewhere).
 */
function telling(token) {
  const r = /^(\d+)\/(\d+)$/.exec(token);
  if (r) return r[1] !== r[2];
  return !/^(?:0|100)(?:\.0+)?%$/.test(token);
}

module.exports = { figures, telling };
