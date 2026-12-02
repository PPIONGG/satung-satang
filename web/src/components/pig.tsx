import { pigFigureSvg } from '@/lib/pig-art';
import type { PigMoodName } from '@/lib/pig-mood';
import { cn } from '@/lib/utils';

const moodWords: Record<PigMoodName, string> = {
  glad: 'ดีใจ',
  coping: 'พอไหว',
  worried: 'กังวล',
};

export function Pig({ mood, className }: { mood: PigMoodName; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`หมูออมสินหน้า${moodWords[mood]}`}
      data-mood={mood}
      className={cn('flex aspect-square shrink-0 items-center justify-center rounded-full bg-pig-halo p-[6%]', className)}
      dangerouslySetInnerHTML={{ __html: pigFigureSvg(mood) }}
    />
  );
}
