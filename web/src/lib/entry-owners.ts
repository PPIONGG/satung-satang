import type { Entry } from './api';

export function ownerIdsOf(entry: Pick<Entry, 'owner' | 'shares'>): string[] {
  if (entry.owner) return [entry.owner.id];
  return entry.shares.map((share) => share.member.id);
}
