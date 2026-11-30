import type { Member } from '@prisma/client';

/** A member as the API shows them: never the password hash. */
export interface CurrentMember {
  id: string;
  username: string;
  displayName: string;
}

export function toCurrentMember(row: Member): CurrentMember {
  return { id: row.id, username: row.username, displayName: row.displayName };
}
