import { execFileSync } from 'node:child_process';
import { bashCommandFromStdin, commandParts } from './shell-command-parts.mjs';

const pushes = commandParts(bashCommandFromStdin()).some((part) => /^git\s+(-C\s+\S+\s+)?push\b/.test(part));
if (!pushes) process.exit(0);

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const upstream = (() => {
  try {
    return git('rev-parse', '--abbrev-ref', '@{upstream}');
  } catch {
    return 'origin/main';
  }
})();

if (!git('rev-list', `${upstream}..HEAD`)) process.exit(0);
if (git('log', '-1', '--format=%(trailers:key=Review-findings,valueonly)', 'HEAD')) process.exit(0);

process.stderr.write(
  `The newest commit has no Review-findings trailer, so these commits have not been reviewed. ` +
    `Run the code-review skill on ${upstream}..HEAD, fix what it finds, then mark the newest commit with ` +
    `git commit --amend --no-edit --trailer "Review-findings: <n>", where <n> is how many findings the review reported (0 if none). ` +
    `If the owner wants to push without a review, they push from their own terminal.\n`,
);
process.exit(2);
