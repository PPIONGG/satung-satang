import { type ChartColour, colourVar } from './chart-colour';

export type LegendSwatch = 'dashed' | 'budget-line' | { line: ChartColour };

function Swatch({ swatch }: { swatch: LegendSwatch }) {
  if (swatch === 'dashed') return <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-ink-2" />;
  if (swatch === 'budget-line') return <span aria-hidden="true" className="h-3 w-0.75 rounded-full bg-ink" />;
  return <span aria-hidden="true" className="h-0.75 w-5 rounded-full" style={{ backgroundColor: colourVar(swatch.line) }} />;
}

export function LegendLine({ swatch, children }: { swatch: LegendSwatch; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-caption text-ink-2">
      <Swatch swatch={swatch} />
      {children}
    </p>
  );
}
