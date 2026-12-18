'use strict';
/*
 * Scans an assistant's final message for a decision that was named but not
 * handed off -- an offer ("let me know if", "if you want", "should I"), a
 * fork ("it depends on", "alternatively", "two options"), a question in the
 * closing lines, or a `returned` part in a [COVERAGE CHECK] -- and for the
 * [HANDOFF] block the skill asks for at the close of a turn.
 *
 * The scan is narrow on purpose. Fenced code, inline code and quoted lines
 * are stripped first, so a message that documents or quotes these phrases is
 * not judged for using them; the [HANDOFF] block itself is stripped before
 * the question scan, so "Next: A or B?" inside it is not a trailing question.
 *
 * A hit is a signal, not a verdict: the hook only asks the agent to write the
 * block as a markdown list - status, situation in the reader's terms, options
 * as a list with a default, one next action. Not a fenced code block: fences
 * do not wrap.
 */

const CATEGORIES = [
  {
    kind: 'offer', // the assessment handed to the reader as a favour
    re: [
      /\blet\s+me\s+know\b/i,
      /\bif\s+you(?:'d| would)?\s+(?:want|like|prefer|need|wish)\b/i,
      /\b(?:would|do)\s+you\s+(?:like|want|need)\s+me\s+to\b/i,
      /\b(?:should|shall)\s+I\b/i,
      /\bwant\s+me\s+to\b/i,
      /\bup\s+to\s+you\b/i,
      /\byour\s+call\b/i,
      /\bhappy\s+to\s+(?:add|change|switch|do|implement|extend|adjust|revert|remove|rename|move|split)\b/i,

      // Spanish - voseo, tuteo and usted. JS word characters are ASCII, so a
      // trailing \b fails after an accented letter: these are bounded with
      // (?<!\p{L}) / (?!\p{L}) instead, under the u flag.
      /(?<!\p{L})si\s+(?:quer[eé]s|quieres|quiere|prefer[ií]s|prefieres|prefiere|te\s+parece|le\s+parece|te\s+sirve|le\s+sirve)(?!\p{L})/iu,
      /¿\s*(?:quer[eé]s|quieres|quiere|prefer[ií]s|prefieres|prefiere)\s+que(?!\p{L})/iu,
      /(?<!\p{L})(?:av[ií]same|av[ií]seme|dec[ií]me|d[ií]game|cont[aá]me|cu[eé]ntame|confirm[aá]me|conf[ií]rmame)(?!\p{L})/iu,
      /(?<!\p{L})dime\s+(?:si|qu[eé]|cu[aá]l|c[oó]mo)(?!\p{L})/iu,
      // "should I" is a question in Spanish: "¿Debería...?", "¿Sigo?" - not the
      // statement "debería funcionar", which is an expectation.
      /¿\s*(?:deber[ií]a|debo|sigo|contin[uú]o|procedo|avanzo)(?!\p{L})/iu,
      /(?<!\p{L})como\s+(?:prefieras|prefiera|prefieran|quieras|quiera|quieran|te\s+parezca|le\s+parezca)(?!\p{L})/iu,
      /(?<!\p{L})a\s+(?:tu|su)\s+(?:criterio|elecci[oó]n|decisi[oó]n)(?!\p{L})/iu,
      /(?<!\p{L})(?:vos\s+decid[ií]s|t[uú]\s+decides|usted\s+decide|decid[ií]\s+vos|decide\s+t[uú])(?!\p{L})/iu,
    ],
  },
  {
    kind: 'fork', // a fork named, but not written as a decision
    re: [
      /\b(?:it|this|that|which)\s+depends\s+on\b/i,
      // The pronoun is not always adjacent: "which one to pick depends on ...".
      // Anchored on the OBJECT instead, because "the scheduler depends on
      // lodash" is a dependency, not a fork.
      //
      // Deliberately narrower than the `depending on` pattern below: only
      // objects that ARE a choice (whether / which / what / if). "depends on
      // your config" and "depends on how many workers" are explanations of a
      // relationship, not a fork handed to the reader.
      /\bdepends\s+on\s+(?:whether|which|what|if)\b/i,
      /\bdepending\s+on\s+(?:whether|which|what|how|your|the)\b/i,
      /\balternatively\b/i,
      /\b(?:the\s+)?(?:other|alternative|second)\s+(?:option|approach|route|path)\b/i,
      /\b(?:two|three|a\s+few|several|multiple)\s+(?:options|ways|approaches|choices|paths|routes|alternatives)\b/i,
      /\b(?:option|approach|path|route)\s+(?:A|B|C|1|2|3)\b/,
      /\btrade-?offs?\b/i,
      /\b(?:we|you|I)\s+(?:could|can)\s+(?:either|also|instead)\b/i,
      /\b(?:which|what)\s+(?:would\s+you|do\s+you)\s+(?:prefer|want|like)\b/i,

      // Spanish. "depende de" is anchored on a choice-shaped object, like the
      // English: "el scheduler depende de lodash" is a dependency.
      /(?<!\p{L})depende\s+de\s+(?:si|cu[aá]l|cu[aá]les|qu[eé])(?!\p{L})/iu,
      /(?<!\p{L})dependiendo\s+de\s+(?:si|cu[aá]l|qu[eé]|c[oó]mo|tu|tus|su|sus|la|el|los|las)(?!\p{L})/iu,
      /(?<!\p{L})(?:alternativamente|como\s+alternativa)(?!\p{L})/iu,
      /(?<!\p{L})(?:otra|segunda)\s+(?:opci[oó]n|alternativa|v[ií]a)(?!\p{L})|(?<!\p{L})(?:otro|segundo)\s+(?:enfoque|camino)(?!\p{L})/iu,
      /(?<!\p{L})(?:dos|tres|varias|algunas|m[uú]ltiples|un\s+par\s+de)\s+(?:opciones|alternativas|caminos|enfoques|formas|maneras|v[ií]as)(?!\p{L})/iu,
      /(?<!\p{L})(?:[Oo]pci[oó]n|[Ee]nfoque|[Cc]amino|[Aa]lternativa)\s+(?:A|B|C|1|2|3)(?![\p{L}\p{N}])/u,
      /(?<!\p{L})(?:pros\s+y\s+contras|ventajas\s+y\s+desventajas)(?!\p{L})/iu,
      /(?<!\p{L})(?:(?:tambi[eé]n|adem[aá]s)\s+(?:puedo|podr[ií]a|podemos|podr[ií]amos|pod[eé]s|puedes|podr[ií]as)|(?:puedo|podr[ií]a|podemos|podr[ií]amos|pod[eé]s|puedes|podr[ií]as)\s+(?:tambi[eé]n|adem[aá]s|en\s+cambio|en\s+su\s+lugar))(?!\p{L})/iu,
      /(?<!\p{L})(?:cu[aá]l|qu[eé])\s+(?:prefer[ií]s|prefieres|prefiere|eleg[ií]s|eliges|elige|te\s+parece|le\s+parece)(?!\p{L})/iu,
    ],
  },
];

const CLOSING_LINES = 6; // a question this close to the end is asked of the reader

// The block the skill asks for. Same conventions as the sibling plugins:
// marker alone on its line, one field per line, template placeholders count
// as empty, the block ends at the first blank line.
/*
 * The marker owns its line, but an agent writing markdown decorates it -
 * `**[X]**`, `## [X]`, a trailing colon. Those are the same block, and
 * refusing them meant a correctly closed turn read as no block at all:
 * a retrospective for a ledger that was written, and under a strict gate,
 * a blocked stop. Backticks stay out of the allowed set, so an inline-code
 * mention is still documentation rather than a closure.
 */
/*
 * The bullet is here for the same reason the heading hashes and the emphasis
 * are: they are all ways of writing the same marker, and the block underneath
 * is unaffected by which one the writer reached for.
 *
 * Measured, not anticipated. One transcript in 51 opened its close with
 * `- [HANDOFF]` and carried the fields as sub-bullets: a complete block,
 * `Status: needs-decision`, no violations once the two characters in front of
 * the marker are removed. It scored as no block at all - and because nothing
 * parsed, nothing complained either, so the run reported the plugin as not
 * having fired. The field parser already tolerated the indent that came with
 * the nesting; only the marker line rejected it.
 *
 * `[-*+][ \t]+` needs the whitespace: without it the `*` would eat the first
 * star of a `**[HANDOFF]**` and the emphasis branch below would never see it.
 */
const BLOCK_RE = /^[ \t]*(?:[-*+][ \t]+)?(?:#{1,6}[ \t]*)?(?:\*\*|__)?\[HANDOFF\](?:[ \t]*:)?(?:\*\*|__)?(?:[ \t]*:)?[ \t]*$(?:\n[ \t]*(?=\n))?([\s\S]*?)(?=\n[ \t]*\n|^[ \t]*(?:[-*+][ \t]+)?(?:#{1,6}[ \t]*)?(?:\*\*|__)?\[HANDOFF\](?:[ \t]*:)?(?:\*\*|__)?(?:[ \t]*:)?[ \t]*$|(?![\s\S]))/gm;
/*
 * `waiting` is the close of a turn whose result is still out: a run, a
 * subagent, a job started this turn, whose result decides what happens next.
 * Before it existed, blocks written in that position had only the other three
 * to choose from: `done` with `Next: nothing`, the agent's own plan for the
 * result in Next, or an invented `in-progress`, which this scanner rejected.
 * Each is a wrong word for the reader to triage on: `done` says nothing is coming,
 * `blocked` says something stops the work.
 */
const STATUSES = ['done', 'waiting', 'needs-decision', 'blocked'];

/*
 * What a run still out sounds like in a block that does not say `waiting`.
 * Read on the block only, after inline code is dropped, and only under `done`
 * or `blocked` with no Waiting-on: under `waiting` or `needs-decision` these
 * words are expected.
 *
 * Measured on the same 259 distinct blocks: 19 of the 20 `done` closes
 * written while something was running, and one false alarm ("this session
 * keeps running the old versions until you restart"). The Spanish "cuando
 * termine" asks for a second-person object near it ("te traigo la tabla
 * cuando termine"), because on its own it also describes a product ("el
 * spinner desaparece cuando termine la carga"); that cost the one miss, a
 * third-person "se lanzan cuando terminen las corridas actuales".
 */
const WHEN_ES = '(?:cuando|apenas|en\\s+cuanto)\\s+(?:termine|terminen|llegue|lleguen|cierre|cierren|vuelva|vuelvan)(?!\\p{L})';
const TO_YOU_ES = '(?<!\\p{L})(?:te|le|les)\\s+\\p{L}+';
const IN_FLIGHT = [
  /\bstill\s+(?:running|in\s+progress|loading|executing|going)\b/i,
  /\b(?:is|are)\s+(?:now\s+)?running\s+in\s+the\s+background\b/i,
  /\b(?:started|launched|kicked\s+off|left\s+running)\b[^.\n]{0,40}\bin\s+the\s+background\b/i,
  /\b(?:is|are)\s+(?:still\s+)?in\s+(?:flight|progress)\b/i,
  /\bI'?(?:ll| will)\s+be\s+notified\b/i,
  /\b(?:I'?m|I\s+am|we'?re|we\s+are|still)\s+waiting\s+(?:for|on)\b/i,
  /\bI'?(?:ll| will)\b[^.\n]{0,60}\b(?:when|once|after)\s+(?:it|the\s+\w+|they)\s+(?:finishes|finish|completes|complete|lands|land|ends|exits|is\s+done|comes\s+back)\b/i,
  /\b(?:when|once)\s+(?:it|the\s+\w+|they)\s+(?:finishes|finish|completes|complete|lands|land|ends|exits|is\s+done)\b[^.\n]{0,40}\bI'?(?:ll| will)\b/i,
  /\b(?:has\s*n[o']t|have\s*n[o']t|not)\s+(?:finished|completed|landed)\s+yet\b/i,

  /(?<!\p{L})(?:est[aá]n?|sigue|siguen)\s+corriendo(?!\p{L})/iu,
  /(?<!\p{L})en\s+(?:curso|vuelo)(?!\p{L})/iu,
  /(?<!\p{L})(?:corre|corren|corriendo|lanzad[oa]s?|qued[oó]|quedaron)\s+en\s+(?:segundo\s+plano|background)(?!\p{L})/iu,
  new RegExp(TO_YOU_ES + '[^.\\n]{0,60}(?<!\\p{L})' + WHEN_ES, 'iu'),
  new RegExp('(?<!\\p{L})' + WHEN_ES + '[^.\\n]{0,60}' + TO_YOU_ES, 'iu'),
  /(?<!\p{L})al\s+(?:terminar|cerrar)\s+(?:la|el|las|los)\s+(?:corrida|corridas|suite|tanda|run|job|import)(?!\p{L})/iu,
  /(?<!\p{L})(?:estoy|quedo|sigo|seguimos|quedamos)\s+esperando(?!\p{L})/iu,
  /(?<!\p{L})(?:todav[ií]a|a[uú]n)\s+no\s+(?:termin[oó]|terminaron|lleg[oó]|llegaron)(?!\p{L})/iu,
];

function inFlight(block) {
  const text = block.replace(/`[^`\n]*`/g, ' ');
  for (const re of IN_FLIGHT) {
    const m = text.match(re);
    if (m) return m[0].replace(/\s+/g, ' ').slice(0, 60);
  }
  return null;
}

const COVERAGE_BLOCK_RE = /^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*|__)?\[COVERAGE CHECK\](?:[ \t]*:)?(?:\*\*|__)?(?:[ \t]*:)?[ \t]*$(?:\n[ \t]*(?=\n))?([\s\S]*?)(?=\n[ \t]*\n|(?![\s\S]))/gm;
const RETURNED_LINE_RE = /^[ \t]*[-*][ \t]*.+?:[ \t]*returned\b/im;

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&'); }

function placeholder(v) {
  return !v || /^<.*>$/.test(v) || /^(n\/a|tbd|-|\?)$/i.test(v);
}

/*
 * The MARKER learned to accept decoration two releases ago; the field names
 * never did. `- **Status:** done` is simply what an agent writing markdown
 * produces, and it parsed as a field that was present and empty - which is a
 * worse outcome than writing no block at all: a retrospective accusing the
 * close of leaving every field blank, and under HANDMON_STRICT, a blocked stop.
 *
 * Found by writing it, not by the eval. The eval's agents happened to write
 * their fields plain, so twelve cases at 100% said nothing about this shape.
 *
 * Emphasis is allowed around the name with the colon inside it or outside,
 * and stripped from a value that is wholly emphasised.
 */
const EM = '(?:\\*\\*|__|\\*|_)?';
const unemphasise = (s) => s.replace(/^(\*\*|__|\*|_)([\s\S]*)\1$/, '$2').trim();

/*
 * A value written as a list under its field is the value:
 *
 *   - Waiting-on:
 *     - the review: its findings go to the author;
 *     - the build: its log is read.
 *
 * Read off the field's own line only, that is an empty field, and a close that
 * named everything still out was told it named nothing. The value is every
 * line below the field indented deeper than the field's own line, up to the
 * first that is not, list markers dropped, joined with "; ".
 */
const SUB_MARK_RE = /^[ \t]*(?:(?:[-*+•]|\d{1,2}[.)])[ \t]+)?/;
const indentOf = (line) => line.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length;
// The index of the first line after lines[i] that is not indented under it.
function subEnd(lines, i) {
  const base = indentOf(lines[i]);
  let j = i + 1;
  while (j < lines.length && lines[j].trim() && indentOf(lines[j]) > base) j++;
  return j;
}

function field(block, name) {
  const re = new RegExp('^[ \t]*[-*]?[ \t]*' + EM + escapeRe(name) + EM + '[ \t]*:' + EM + '[ \t]*(.*)$', 'im');
  const m = block.match(re);
  if (!m) return null;
  let v = unemphasise(m[1].trim());
  if (!v) {
    const lines = block.slice(m.index).split(/\r?\n/);
    v = lines.slice(1, subEnd(lines, 0))
      .map((l) => unemphasise(l.replace(SUB_MARK_RE, '').trim()))
      .filter((s) => !placeholder(s))
      .join('; ');
  }
  return placeholder(v) ? '' : v;
}

/*
 * What waits on the reader beyond this turn's Next: the decisions and actions
 * a larger record (the progress ledger, the plan, a tracker) holds for them.
 * Named for its owner - the reader, whoever that is: the user for the main
 * agent, the agent that started it for a subagent.
 */
const YOUR_PART_FIELD = 'Your part';

// A nothing alone or with only a scope of a few words, and no other sentence:
// "nothing", "nothing for this request", "nada de este pedido", "nada por ahora".
const SCOPED_NOTHING_RE = /^(?:nothing|nada)(?:[ \t]+[\p{L}'’-]+){0,4}[ \t]*[.!]?$/iu;

// The block without one field's line, and the list under it, for a check that
// must not read them.
function withoutField(block, name) {
  const re = new RegExp('^[ \t]*[-*]?[ \t]*' + EM + escapeRe(name) + EM + '[ \t]*:', 'i');
  const lines = block.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!re.test(lines[i])) { out.push(lines[i]); continue; }
    out.push('');
    i = subEnd(lines, i) - 1;
  }
  return out.join('\n');
}

/*
 * Emphasis on BOTH sides, and the closing marks have to be consumed rather
 * than left to `\b`: `_` is a word character, so `__Options__` has no word
 * boundary after `Options` and the line was not recognised as a field at all -
 * its sub-items were then collected as if Options had never been declared.
 * The `**` form worked and the `__` form did not, which is the kind of split a
 * corpus line catches and a hand-written test does not.
 */
const FIELD_RE = /^(?:\*\*|__|\*|_)?(Status|Situation|Options|Default|Waiting-on|Blocked-by|Next)(?:\*\*|__|\*|_)?\b/i;
// An option is a list item of either kind: a bullet, or a number - `1.` or
// `1)` - which is how a close lays out options it refers to by number. Read
// as bullets only, three numbered options were "fewer than two alternatives".
const ITEM = '(?:[-*+]|\\d{1,2}[.)])';
const OPTION_ITEM_RE = new RegExp('^[ \\t]*' + ITEM + '[ \\t]+(\\S.*)$');
const SUB_ITEM_RE = new RegExp('^[ \\t]+' + ITEM + '[ \\t]+\\S');
const ITEM_LEAD_RE = new RegExp('^' + ITEM + '[ \\t]+');

// Options as a list (the form to write): indented under Options, or sibling
// items "- A: …" until the next field. Inline "A | B. Default: A" is still
// accepted so an older close is not a finding; it is not the form to write.
function optionsOf(block) {
  const lines = block.split(/\r?\n/);
  // The third place a field name is matched, and the one the other two fixes
  // missed: `__Options__:` was not found here, so the sub-items below it were
  // never collected and a correct fork read as "fewer than two alternatives".
  const OPTIONS_RE = new RegExp('^[ \t]*[-*]?[ \t]*' + EM + 'Options' + EM + '[ \t]*:', 'i');
  const i = lines.findIndex((l) => OPTIONS_RE.test(l));
  if (i < 0) return null;
  const inline = lines[i].replace(new RegExp('^[ \t]*[-*]?[ \t]*' + EM + 'Options' + EM + '[ \t]*:' + EM + '[ \t]*', 'i'), '').trim();
  const subs = [];
  for (let j = i + 1; j < lines.length; j++) {
    const line = lines[j];
    if (SUB_ITEM_RE.test(line)) { subs.push(line.trim()); continue; }
    const item = line.match(OPTION_ITEM_RE);
    if (item && !FIELD_RE.test(item[1])) { subs.push(line.trim()); continue; }
    break;
  }
  const alts = placeholder(inline) ? [] :
    inline.replace(/\bdefault\s*:.*$/i, '').split(/\s+\|\s+|\s+vs\.?\s+|\s+versus\s+/i).map((s) => s.trim()).filter((s) => !placeholder(s));
  const count = subs.length ? subs.filter((s) => !placeholder(s.replace(ITEM_LEAD_RE, ''))).length : alts.length;
  const hasDefault = /\bdefault\s*:\s*\S/i.test([inline, ...subs].join('\n')) || !!field(block, 'Default');
  return { count, hasDefault };
}

/*
 * Remove what must not be judged: fenced code, inline code, quoted lines, and
 * phrases in double quotes (straight, curly or guillemets). A quoted phrase is
 * cited, not said: measured in a session whose A/B table quoted the detectors'
 * own trigger phrases and drew a retrospective for each one. Same rule as
 * progress's commitments scanner.
 */
const QUOTED_RE = /"[^"\n]{0,200}"|“[^”\n]{0,200}”|«[^»\n]{0,200}»/g;

function prose(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(QUOTED_RE, ' ')
    .split(/\r?\n/).filter((l) => !/^\s*>/.test(l)).join('\n');
}

/*
 * What BLOCK_RE must not read: a fenced example of the block. Showing the
 * format is what documentation and an instruction that teaches it both do, and
 * counting that as a declared block produced violations about a template - a
 * blocked stop, under a strict gate, for explaining the format.
 *
 * Fenced content is blanked character by character with the newlines kept, so
 * the line-anchored patterns still see lines and the markers on them are gone.
 */
function unfenced(text) {
  return text.replace(/```[\s\S]*?```/g, (f) => f.replace(/[^\n]/g, ' '));
}

function withoutBlocks(text) {
  return text.replace(BLOCK_RE, ' ');
}

// A line in the closing lines that ends on a question mark, once trailing
// markdown and punctuation are dropped.
function trailingQuestion(body) {
  const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(-CLOSING_LINES);
  for (const l of lines) {
    const bare = l.replace(/[\s*_)\]"'.]+$/g, '');
    if (/\?$/.test(bare)) return l.replace(/\s+/g, ' ').slice(0, 80);
  }
  return null;
}

function returnedPart(text) {
  let m;
  while ((m = COVERAGE_BLOCK_RE.exec(unfenced(text))) !== null) {
    const line = m[1].match(RETURNED_LINE_RE);
    if (line) { COVERAGE_BLOCK_RE.lastIndex = 0; return line[0].trim().replace(/\s+/g, ' ').slice(0, 80); }
  }
  return null;
}

/*
 * scan(text) -> {
 *   hits:       [{kind, phrase}]   offer / fork / question / returned found in the prose
 *   blocks:     n                  [HANDOFF] blocks found
 *   status:     string|null        Status of the last block, when one was read
 *   yourPart:   string|null        the Your part field, when a block has one (never emitted)
 *   violations: [string]           what the skill asks for and did not get
 * }
 */
function scan(text) {
  const out = { hits: [], blocks: 0, status: null, yourPart: null, violations: [] };
  if (typeof text !== 'string' || !text) return out;
  const body = prose(withoutBlocks(text));

  for (const cat of CATEGORIES) {
    for (const re of cat.re) {
      const m = body.match(re);
      if (m) { out.hits.push({ kind: cat.kind, phrase: m[0].replace(/\s+/g, ' ').slice(0, 80) }); break; }
    }
  }
  const q = trailingQuestion(body);
  if (q) out.hits.push({ kind: 'question', phrase: q });
  const r = returnedPart(text);
  if (r) out.hits.push({ kind: 'returned', phrase: r });

  let m;
  while ((m = BLOCK_RE.exec(unfenced(text))) !== null) {
    out.blocks += 1;
    const b = m[1];
    // A full stop after the value is punctuation, not a qualifier: `Status: done.`
    // is `done`. Measured on the termination scanner, on Codex; same rule here.
    const status = (field(b, 'Status') || '').toLowerCase().replace(/\.$/, '').replace(/\s+/g, '-').slice(0, 40);
    // exact, or the status followed by a qualifier ("done (tests green)")
    // A qualifier may follow the token after any punctuation, comma included:
    // measured on the executive scanner, where the missing comma scored two
    // correct blocks of three as malformed. Same defect, fixed before it bites.
    // ...and a full stop with more after it: `Status: done. The file is written,
    // but ...` is `done` and a sentence about it.
    const known = STATUSES.find((s) => status === s || (status.startsWith(s) && /^(?:[-—–,;:([]|\.-)/.test(status.slice(s.length))));
    out.status = known || status || null;
    if (!known) out.violations.push(`Status must be one of ${STATUSES.join(' | ')}, got "${status || '(empty)'}"`);
    if (!field(b, 'Situation')) out.violations.push('Situation is empty - one sentence, in the reader\'s terms: what do they have now?');
    if (known === 'needs-decision') {
      const opt = optionsOf(b);
      if (!opt || opt.count < 2) out.violations.push('Status is needs-decision but Options has fewer than two alternatives - the fork as a list, one choice per line, Default on its own line');
      else if (!opt.hasDefault) out.violations.push('Options has no Default - which one, and why');
    }
    // The skill's rule 5, where the model reads it: the skill is often not
    // opened, and asking only for the missing field got a Blocked-by filled
    // with any observation ("ls shows the directory is empty") and still
    // nothing delivered.
    if (known === 'blocked' && !field(b, 'Blocked-by')) out.violations.push('Status is blocked but Blocked-by is empty - blocked needs a limit you observed that stops the ask, and the tool that showed it; with none, it is needs-decision, delivered with its default');
    // Waiting-on is required under waiting and allowed under needs-decision
    // (a choice for the reader while a run is out). Under done it contradicts
    // the status; under done or blocked without it, a run still out in the
    // block's own words is the same contradiction, unstated.
    const waitingOn = field(b, 'Waiting-on');
    if (known === 'waiting' && !waitingOn) out.violations.push('Status is waiting but Waiting-on is empty - what is still out (its id), who picks it up when it ends, and what is done with the result');
    // Read with the status alone - what a person looks at first - a bare
    // "nothing" says finished: in a triage reading of 0.5.0 blocks, 6 of 42
    // took `waiting` + `Next: nothing` to mean something was still to come,
    // 17 of 18 when Next said until when (bench/studies/handoff-fidelity/).
    // A nothing with only its scope ("nothing for this request", "nada por
    // ahora") says finished just the same: under waiting it names until when.
    // A Next that goes on to say what comes ("nothing. The loop continues and
    // I report when it ends") already does.
    const next = String(field(b, 'Next') || '').trim();
    if (known === 'waiting' && SCOPED_NOTHING_RE.test(next) && !/(?<!\p{L})(?:until|till|hasta)(?!\p{L})/iu.test(next)) out.violations.push('Status is waiting but Next is a nothing with no until, which reads as finished - say until when: nothing until <what is out> ends');
    if (known === 'done' && waitingOn) out.violations.push('Status is done but Waiting-on names something still out - while it runs, the turn is waiting');
    // Your part (YOUR_PART_FIELD): what waits on the reader beyond Next. It is
    // the reader's queue, so a wait named there ("still waiting on you") is no
    // run in flight.
    const yours = field(b, YOUR_PART_FIELD);
    if (yours !== null) out.yourPart = yours;
    const running = (known === 'done' || known === 'blocked') && !waitingOn ? inFlight(withoutField(b, YOUR_PART_FIELD)) : null;
    if (running) out.violations.push(`Status is ${known} but the block says something is still out ("${running}") - that is waiting, with Waiting-on: what is out, who picks it up, what is done with the result`);
    if (!field(b, 'Next')) out.violations.push('Next is empty - the one action asked of the reader, or: nothing for this request');
  }

  if (out.hits.length && !out.blocks) {
    out.violations.unshift('a decision named without a handoff (' + out.hits.map((h) => `${h.kind}: "${h.phrase}"`).join('; ') +
      ') with no [HANDOFF] block - Status, Situation in the reader\'s terms, Options with a default, Next');
  }
  return out;
}

/*
 * The status a close gives itself: the block's Status, or, when the close has
 * no [HANDOFF] marker, a Status line of its own - the fields written without
 * the marker are still the agent's word on the close.
 */
function closedStatus(res, text) {
  if (res && res.status) return res.status;
  if (res && res.blocks) return null;
  const m = String(text || '').match(/^[ \t]*(?:[-*][ \t]+)?(?:\*\*|__)?status(?:\*\*|__)?[ \t]*:(?:\*\*|__)?[ \t]*(?:\*\*|__)?(done|waiting|needs-decision|blocked)\b/im);
  return m ? m[1].toLowerCase() : null;
}

/*
 * The close that does not stand as it is, read off the close and the turn's
 * own signals. Returns 'asked', 'blocked' or null.
 *
 * 'asked': `needs-decision` in a session nobody attends (lib/attended.js).
 * The options are for a person to choose, and there is none: the Default is
 * what happens. With a person there the choice is theirs, and the close
 * stands, whatever the turn found.
 *
 * 'blocked': `blocked` in a turn whose search found nothing and that wrote
 * nothing - what was not found is a gap to name, not a limit. A turn that
 * wrote something made progress past the empty search: its blocked close is
 * the agent's account of what is left.
 */
function stopHold(res, text, fired, unattended) {
  const status = closedStatus(res, text);
  if (status === 'needs-decision') return unattended ? 'asked' : null;
  if (status === 'blocked' && fired && fired.empty && !fired.wrote) return 'blocked';
  return null;
}

/*
 * The close and the project's ledger (lib/ledger.js read): a close whose block
 * has no Your part, while `.agent/progress.md` holds items returned to the
 * reader. `done` with `Next: nothing` then reads as nothing left, and the
 * decisions waiting in the ledger stay out of sight - the reader has to open
 * the file to learn they exist. Counts only: the message names the file and
 * the numbers, never an item. Age changes nothing: an item is open until
 * someone closes it; the message says when the file was last written.
 * Returns the violation, or null.
 */
function ledgerGap(res, ledger, ageText) {
  if (!res || !res.blocks || res.yourPart !== null) return null;
  if (!ledger || !ledger.exists || !ledger.returned) return null;
  const others = ledger.blocked ? `, and ${ledger.blocked} blocked, not on the reader` : '';
  const age = typeof ageText === 'function' && ledger.ageMs !== null ? ` (last written ${ageText(ledger.ageMs)})` : '';
  return `the block has no ${YOUR_PART_FIELD} while .agent/progress.md${age} holds ${ledger.returned} item${ledger.returned === 1 ? '' : 's'} returned to the reader${others} - ` +
    `a close that reads as nothing left hides them: add ${YOUR_PART_FIELD}: .agent/progress.md - what waits on the reader there, the first one named; Next stays this request's`;
}

/*
 * The close checked against the ledger, once per ledger version: a close that
 * named what waits (a Your part) settles the version, and so does one already
 * told. Pushes the violation into res; returns true when the record `st`
 * changed and wants saving.
 */
function checkLedger(res, st, cwd) {
  if (!res || !res.blocks || !st) return false;
  const ledger = require('./ledger.js');
  const l = ledger.read(cwd);
  if (!l.exists || !l.version || st.ledgerSeen === l.version) return false;
  const gap = ledgerGap(res, l, ledger.ageText);
  if (gap) res.violations.push(gap);
  if (!gap && res.yourPart === null) return false; // nothing returned: no version settled
  st.ledgerSeen = l.version;
  return true;
}

/*
 * The close says something is still out: Status waiting, a Waiting-on line,
 * or one of the in-flight phrases above anywhere in the message. Read when a
 * command started in the background has not ended (lib/background.js).
 */
// Read here only, beside IN_FLIGHT: a close that names the run without the
// words a block over a run in flight uses ("the pilot is running", "espero el
// resultado", "nada hasta que terminen las corridas").
const OUT_TOO = [
  /\b(?:is|are)\s+(?:now\s+|still\s+)?running\b/i,
  /\buntil\s+(?:it|they|the\s+\w+)\s+(?:finishes|finish|ends|end|completes|complete|is\s+done)\b/i,
  /\b(?:will|it'?ll)\s+notify\b/i,
  /\b(?:waiting|wait)\s+for\s+(?:it|the\s+\w+|them)\s+to\s+(?:finish|end|complete)\b/i,
  /(?<!\p{L})(?:espero|esperando|aguardo|aguardando)\s+(?:el|la|los|las|a\s+que)(?!\p{L})/iu,
  /(?<!\p{L})hasta\s+que\s+(?:termine|terminen|acabe|acaben|llegue|lleguen)(?!\p{L})/iu,
  /(?<!\p{L})(?:me\s+)?avisar[aá]n?\s+(?:al\s+terminar|cuando)(?!\p{L})/iu,
];
function saysOut(res, text) {
  if (res && res.status === 'waiting') return true;
  const t = String(text || '');
  return /^\s*[-*]?\s*Waiting-on\s*:/im.test(t) || Boolean(inFlight(t)) || OUT_TOO.some((re) => re.test(t.replace(/`[^`\n]*`/g, ' ')));
}

module.exports = { saysOut, scan, closedStatus, stopHold, ledgerGap, checkLedger, YOUR_PART_FIELD, STATUSES, CLOSING_LINES };
