import { readFileSync } from 'node:fs';

const HEREDOC_BODY = /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g;

export function bashCommandFromStdin() {
  const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'));
  return typeof input?.command === 'string' ? input.command : '';
}

export function commandParts(command) {
  return command
    .replace(HEREDOC_BODY, '')
    .split(/&&|\|\||;|\||\n/)
    .map((part) => part.trim());
}
