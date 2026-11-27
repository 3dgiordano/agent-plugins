'use strict';
/*
 * Outputs that look like a failure and are not the result of an attempt.
 *
 * - A command that only prints - a file, a log, a search over files - and
 *   exited 0 shows what is written there. A build log with ERROR lines, a
 *   source file that quotes an error, a test file's assertions: the line was
 *   there before the command ran, and the command worked. One that exited
 *   non-zero (grep with a broken pattern) is still a failure.
 * - A program the shell cannot find ("rev: command not found", PowerShell's
 *   "is not recognized as the name of a cmdlet") names its own cause: there
 *   is no rival explanation to weigh.
 * - A read-only part of the command that found a path absent ("No such file
 *   or directory" from ls, cat, grep) looked for something and learned it is
 *   not there.
 *
 * The shared lib/fail.js keeps reading every one of these lines as a failure:
 * handoff counts a read that found nothing, persistence keys a repeated one.
 * Only this plugin's nudge, which asks for a surprise and its rival, skips them.
 */

const { failureLine } = require('./fail.js');

// One step of a pipeline or a sequence that only prints. find with an action is not one.
// The name ends where the word does: `file-sync` and `gc-tool` are other programs.
const PRINT_RE = /^\s*(?:cd|pushd|popd|pwd|echo|printf|cat|tac|nl|head|tail|less|more|sed\s+-n|grep|egrep|fgrep|rg|ag|ls|dir|tree|wc|sort|uniq|cut|tr|column|jq|stat|file|du|true|find(?![^\n]*\s-(?:exec|execdir|delete|ok)\b)|git\s+(?:diff|log|show|status|grep|ls-files|blame)|Get-Content|gc|Select-String|sls|Get-ChildItem|gci|Get-Item|Format-\w+|Select-Object|Measure-Object|Sort-Object|Out-String|Write-Output|Write-Host)(?![\w.-])/i;
// A step that is only a redirection of a stream, or nothing at all.
const QUOTED_RE = /"(?:[^"\\\n]|\\.)*"|'[^'\n]*'/g;
const REDIRECT_RE = /\s\d?>&\d\b|\s\d?>>?\s*(?:\/dev\/null|\$null|NUL)\b/gi;
const STEP_SPLIT_RE = /&&|\|\||;|\||\r?\n/;

function stepsOf(command) {
  const bare = String(command || '').replace(QUOTED_RE, '""').replace(REDIRECT_RE, ' ');
  return bare.split(STEP_SPLIT_RE).map((s) => s.trim()).filter(Boolean);
}

// Every step of the command only prints. A write into a file (`> out.txt`) is not printing.
function printsOnly(command) {
  const steps = stepsOf(command);
  return steps.length > 0 && steps.every((s) => PRINT_RE.test(s) && !/(?:^|\s)\d?>>?\s*[^\s&]/.test(s));
}

const NOT_FOUND_RE = /\bcommand not found\b|\bis not recognized as the name of a cmdlet\b|^\s*\+\s*(?:CategoryInfo|FullyQualifiedErrorId)\s*:\s*(?:ObjectNotFound|CommandNotFoundException)/i;
const ABSENT_RE = /\bno such file or directory\b|\bcannot access\b/i;

/*
 * Whether every line that reads as a failure is one of the explained kinds
 * above, and there is at least one. An absence counts only when the whole
 * command only reads: `cat a && npm run build` that stops at the cat is a
 * build that did not run, and a program that cannot open its input failed.
 */
function explainedOnly(command, text) {
  const reads = printsOnly(command);
  let seen = false;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!failureLine(line)) continue;
    if (NOT_FOUND_RE.test(line) || (reads && ABSENT_RE.test(line))) { seen = true; continue; }
    return false;
  }
  return seen;
}

module.exports = { printsOnly, explainedOnly };
