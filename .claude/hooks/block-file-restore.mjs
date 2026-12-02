import { bashCommandFromStdin, commandParts } from './shell-command-parts.mjs';

const discardsWorkingTreeChanges = commandParts(bashCommandFromStdin()).some((part) => {
  if (/^git\s+checkout\b.*\s--(\s|$)/.test(part)) return true;
  if (/^git\s+checkout\s+\.(\s|$)/.test(part)) return true;
  if (!/^git\s+restore\b/.test(part)) return false;
  const onlyUnstages = /\s(--staged|-S)\b/.test(part) && !/\s(--worktree|-W)\b/.test(part);
  return !onlyUnstages;
});

if (discardsWorkingTreeChanges) {
  process.stderr.write(
    'This command throws away uncommitted edits in the working tree. ' +
      'To undo a temporary change, copy the file before changing it and copy it back, ' +
      'or use `git stash` / `git stash pop`. Ask the owner if discarding the edits is really intended.\n',
  );
  process.exit(2);
}
