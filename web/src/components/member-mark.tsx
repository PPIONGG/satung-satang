import type { MemberSlot } from '@/lib/member-slot';
import { cn } from '@/lib/utils';

const markClass: Record<MemberSlot, string> = {
  1: 'rounded-[3px] bg-member-1',
  2: 'rounded-full border-2 border-member-2-edge bg-member-2',
};

export function MemberMark({ slot, className }: { slot: MemberSlot | null; className?: string }) {
  if (slot === null) return null;
  return <span aria-hidden="true" className={cn('inline-block size-3 shrink-0', markClass[slot], className)} />;
}
