import type { Entry } from './api';
import { formatBaht } from './format';

export function ownershipLabel(entry: Entry): string {
  if (entry.owner) return 'ของ' + entry.owner.displayName;
  if (entry.shares.length === 1) return 'ของ' + entry.shares[0].member.displayName;
  return entry.shares.map((share) => share.member.displayName + ' ' + formatBaht(share.amountSatang)).join(' · ');
}
