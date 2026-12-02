import { execFileSync } from 'node:child_process';
import { bashCommandFromStdin, commandParts } from './shell-command-parts.mjs';

const GIT_PUSH = /^git\s+(?:-[cC]\s+\S+\s+)*push\b/;

function block(reason) {
  process.stderr.write(`${reason} If the owner wants to push without a review, they push from their own terminal.\n`);
  process.exit(2);
}

if (!commandParts(bashCommandFromStdin()).some((part) => GIT_PUSH.test(part))) process.exit(0);

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function unpushedRange() {
  try {
    return `${git('rev-parse', '--abbrev-ref', '@{upstream}')}..HEAD`;
  } catch {
    return 'origin/main..HEAD';
  }
}

let range;
let reviewFindings;
try {
  range = unpushedRange();
  if (!git('rev-list', range)) process.exit(0);
  reviewFindings = git('log', '-1', '--format=%(trailers:key=Review-findings,valueonly)', 'HEAD');
} catch {
  block('The review check could not tell which commits are unpushed, so it blocks this push.');
}

if (!reviewFindings) {
  block(
    `The newest commit has no Review-findings trailer, so ${range} has not been reviewed. ` +
      `Run the code-review skill on ${range}, fix what it finds, then mark the newest commit with ` +
      `git commit --amend --no-edit --trailer "Review-findings: <n>", where <n> is how many findings the review reported (0 if none).`,
  );
}
