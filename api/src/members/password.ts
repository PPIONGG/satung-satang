import { randomBytes } from 'node:crypto';
import { type Algorithm, hash, verify } from '@node-rs/argon2';

const ARGON2_OPTIONS = {
  algorithm: 2 satisfies Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith('$argon2')) return false;
  return verify(storedHash, password);
}

let decoyHash: Promise<string> | undefined;

export function decoyHashForUnknownMember(): Promise<string> {
  return (decoyHash ??= hashPassword(randomBytes(16).toString('hex')));
}
