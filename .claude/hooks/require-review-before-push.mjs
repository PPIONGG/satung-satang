import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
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

const REVIEW_FINDINGS_COUNT = /^\s*review-findings:\s*\d+\s*$/im;

const reviewFindingsOf = (sha) => git('log', '-1', '--format=%(trailers:key=Review-findings,valueonly)', sha);

function misplacedReviewFindings(commits) {
  return commits.filter((sha) => REVIEW_FINDINGS_COUNT.test(git('log', '-1', '--format=%B', sha)) && !reviewFindingsOf(sha));
}

let range;
let reviewFindings;
let misplaced;
try {
  range = unpushedRange();
  const commits = git('rev-list', range).split('\n').filter(Boolean);
  if (commits.length === 0) process.exit(0);
  misplaced = misplacedReviewFindings(commits).map((sha) => git('log', '-1', '--format=%h %s', sha));
  reviewFindings = reviewFindingsOf('HEAD');
} catch {
  block('The review check could not tell which commits are unpushed, so it blocks this push.');
}

if (misplaced.length > 0) {
  block(
    `Review-findings is not a trailer in ${misplaced.join(', ')}: it is not in the block of trailer lines that ends the message, ` +
      `so git log cannot count it. Put it in the same last paragraph as Co-Authored-By, or add it with git commit --trailer "Review-findings: <n>".`,
  );
}

if (!reviewFindings) {
  block(
    `The newest commit has no Review-findings trailer, so ${range} has not been reviewed. ` +
      `Run the code-review skill on ${range}, fix what it finds, then mark the newest commit with ` +
      `git commit --amend --no-edit --trailer "Review-findings: <n>", where <n> is how many findings the review reported (0 if none). ` +
      `Run that as its own command, then push in the next one: this check reads the commit before the command it is checking starts.`,
  );
}

const conditions = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/check-conditions.mjs', import.meta.url)), range.split('..')[0]], {
  encoding: 'utf8',
});
if (conditions.status !== 0) {
  block(
    `pnpm check:conditions found conditions in web/src/lib or api/src that no test guards:\n${conditions.stdout}${conditions.stderr}\n` +
      `Add a test for each, or explain it in scripts/conditions-without-tests.json when removing it changes nothing. ` +
      `An API file with conditions needs its tests listed in scripts/api-condition-tests.json.`,
  );
}
