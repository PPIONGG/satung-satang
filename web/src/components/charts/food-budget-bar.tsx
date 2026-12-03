import type { CSSProperties } from 'react';
import { foodBudgetParts, type FoodBudgetPartKey, type FoodBudgetSplit, overFoodBudgetNote } from '@/lib/daily-food';
import { segmentLayout } from '@/lib/segments';
import { BudgetBar } from './budget-bar';
import { type ChartColour, colourVar } from './chart-colour';

const SAVED_STRIPES = `repeating-linear-gradient(135deg, transparent 0 3px, ${colourVar('track')} 3px 5px)`;

function fillOf(key: FoodBudgetPartKey, spentColour: ChartColour): CSSProperties {
  if (key === 'spent') return { backgroundColor: colourVar(spentColour) };
  if (key === 'saved') return { backgroundColor: colourVar('ok'), backgroundImage: SAVED_STRIPES };
  return { backgroundColor: colourVar('track') };
}

export function FoodBudgetBar({
  description,
  budgetSatang,
  row,
  colour,
}: {
  description: string;
  budgetSatang: number;
  row: FoodBudgetSplit;
  colour: ChartColour;
}) {
  const parts = foodBudgetParts(row);
  if (parts === null) {
    return (
      <BudgetBar description={description} budgetSatang={budgetSatang} spentSatang={row.spentSatang} colour={colour} note={overFoodBudgetNote(row)} />
    );
  }
  const layout = segmentLayout(parts.map((part) => part.amountSatang));
  const spoken = parts.map((part) => `${part.label} ${part.amountText}`).join(', ');

  return (
    <figure className="flex flex-col gap-2">
      <div role="img" aria-label={`${description}: ${spoken}`} className="flex h-3.5 overflow-hidden rounded-full bg-track">
        {parts.map((part, index) => (
          <span key={part.key} style={{ width: `${layout[index].share * 100}%`, ...fillOf(part.key, colour) }} />
        ))}
      </div>
      <figcaption>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption">
          {parts.map((part) => (
            <li key={part.key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-3 rounded-[3px] border border-line" style={fillOf(part.key, colour)} />
              <span className="text-ink-2">{part.label}</span>
              <span className="money">{part.amountText}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
