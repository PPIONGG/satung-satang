import { cn } from '@/lib/utils';
import { type ChartColour, colourVar } from './chart-colour';

export function ProgressLine({ label, share, colour, entering }: { label: string; share: number; colour: ChartColour; entering: boolean }) {
  return (
    <div role="img" aria-label={label} className="h-2 overflow-hidden rounded-full bg-track">
      <div
        className={cn('food-line h-full w-full origin-left rounded-full', entering && 'food-line-enter')}
        style={{ transform: `scaleX(${share})`, backgroundColor: colourVar(colour) }}
      />
    </div>
  );
}
