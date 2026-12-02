import { budgetPace, type PaceState } from '@/lib/budget-pace';
import { type ChartColour, colourVar } from './chart-colour';

const overWord: Record<PaceState, string | null> = {
  within: null,
  ahead: 'เกินเส้น',
  over: 'เกินงบ',
};

export function BudgetBar({
  description,
  budgetSatang,
  spentSatang,
  expectedSpentSatang,
  colour = 'ok',
  showsWord = true,
}: {
  description: string;
  budgetSatang: number;
  spentSatang: number;
  expectedSpentSatang?: number;
  colour?: ChartColour;
  showsWord?: boolean;
}) {
  const pace = budgetPace({ budgetSatang, spentSatang, expectedSpentSatang });
  const word = overWord[pace.state];

  return (
    <div className="flex items-center gap-3">
      <div role="img" aria-label={word ? `${description} ${word}` : description} className="relative h-3.5 flex-1">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-track">
          <div
            className="h-full rounded-full"
            style={{ width: `${pace.fill * 100}%`, backgroundColor: colourVar(word ? 'over' : colour) }}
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
      {word && showsWord && <span className="shrink-0 text-caption font-semibold text-over">{word}</span>}
    </div>
  );
}
