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

const REVIEW_FINDINGS_LINE = /^Review-findings:/m;

function misplacedReviewFindings(commits) {
  return commits.filter((sha) => {
    const message = git('log', '-1', '--format=%B', sha);
    const trailer = git('log', '-1', '--format=%(trailers:key=Review-findings,valueonly)', sha);
    return REVIEW_FINDINGS_LINE.test(message) && !trailer;
  });
}

let range;
let reviewFindings;
let misplaced;
try {
  range = unpushedRange();
  const commits = git('rev-list', range).split('\n').filter(Boolean);
  if (commits.length === 0) process.exit(0);
  misplaced = misplacedReviewFindings(commits).map((sha) => git('log', '-1', '--format=%h %s', sha));
  reviewFindings = git('log', '-1', '--format=%(trailers:key=Review-findings,valueonly)', 'HEAD');
} catch {
  block('The review check could not tell which commits are unpushed, so it blocks this push.');
}

if (misplaced.length > 0) {
  block(
    `Review-findings is not a trailer in ${misplaced.join(', ')}: a blank line separates it from the last paragraph, ` +
      `so git log cannot count it. Put it in the same paragraph as Co-Authored-By, or add it with git commit --trailer "Review-findings: <n>".`,
  );
}

if (!reviewFindings) {
  block(
    `The newest commit has no Review-findings trailer, so ${range} has not been reviewed. ` +
      `Run the code-review skill on ${range}, fix what it finds, then mark the newest commit with ` +
      `git commit --amend --no-edit --trailer "Review-findings: <n>", where <n> is how many findings the review reported (0 if none).`,
  );
}
