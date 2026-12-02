import { type BarNote, budgetPace, overWordBesideBar } from '@/lib/budget-pace';
import { cn } from '@/lib/utils';
import { type ChartColour, colourVar } from './chart-colour';

export function BudgetBar({
  description,
  budgetSatang,
  spentSatang,
  expectedSpentSatang,
  colour = 'ok',
  note = null,
}: {
  description: string;
  budgetSatang: number;
  spentSatang: number;
  expectedSpentSatang?: number;
  colour?: ChartColour;
  note?: BarNote | null;
}) {
  const pace = budgetPace({ budgetSatang, spentSatang, expectedSpentSatang });
  const isOver = pace.state !== 'within';
  const spokenWord = overWordBesideBar(pace.state, null);
  const word = overWordBesideBar(pace.state, note);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <div role="img" aria-label={spokenWord ? `${description} ${spokenWord}` : description} className="relative h-3.5 flex-1">
          <div className="absolute inset-0 overflow-hidden rounded-full bg-track">
            <div
              className="h-full rounded-full"
              style={{ width: `${pace.fill * 100}%`, backgroundColor: colourVar(isOver ? 'over' : colour) }}
            />
          </div>
          {pace.line !== null && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -bottom-1 w-0.75 -translate-x-1/2 rounded-full bg-ink"
              style={{ left: `${pace.line * 100}%` }}
            />
          )}
        </div>
        {word && <span className="shrink-0 text-caption font-semibold text-over">{word}</span>}
      </div>
      {note && <span className={cn('money text-label', note.over ? 'font-semibold text-over' : 'text-ink-2')}>{note.text}</span>}
    </div>
  );
}
