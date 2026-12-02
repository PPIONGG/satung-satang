import { type ChartColour, colourVar } from './chart-colour';

export function ShareBar({ share, colour }: { share: number; colour: ChartColour }) {
  return (
    <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-track">
      <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, backgroundColor: colourVar(colour) }} />
    </span>
  );
}
