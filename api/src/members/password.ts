import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

// Passwords are stored as argon2id hashes (ADR 0006). argon2id is slow and
// memory-hungry on purpose, so someone holding a copy of the database cannot
// try many guesses quickly. Each hash carries its own random salt and settings,
// so stronger settings later still verify old hashes.

export function hashPassword(password: string): Promise<string> {
  // @node-rs/argon2 defaults to argon2id with OWASP-recommended cost settings.
  return hash(password);
}

/** true when the password matches the stored hash. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    return await verify(stored, password);
  } catch {
    // A malformed hash in the row is a failed login, not a server error.
    return false;
  }
}

// A hash of a password nobody knows. Logging in with a username that does not
// exist still checks a password against it, so the reply takes as long as a
// wrong password and an outsider cannot tell which usernames exist.
let unknownMemberHash: Promise<string> | undefined;
export function hashForUnknownMember(): Promise<string> {
  return (unknownMemberHash ??= hashPassword(randomBytes(16).toString('hex')));
}
