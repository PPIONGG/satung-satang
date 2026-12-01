import { segmentLayout } from '@/lib/segments';
import { type ChartColour, colourVar, type OnChartColour } from './chart-colour';

export interface Segment {
  label: string;
  value: number;
  percentText: string;
  valueText?: string;
  colour: ChartColour;
  textColour: OnChartColour;
  marker?: React.ReactNode;
}

export function SegmentBar({ title, segments }: { title: string; segments: readonly Segment[] }) {
  const layout = segmentLayout(segments.map((segment) => segment.value));
  const spoken = segments.map((segment) => `${segment.label} ${segment.percentText}`).join(', ');

  return (
    <figure className="flex flex-col gap-2">
      <div role="img" aria-label={`${title}: ${spoken}`} className="flex h-7 overflow-hidden rounded-full bg-track">
        {segments.map((segment, index) => (
          <span
            key={segment.label}
            className="money flex items-center justify-center overflow-hidden text-caption font-semibold whitespace-nowrap"
            style={{
              width: `${layout[index].share * 100}%`,
              backgroundColor: colourVar(segment.colour),
              color: colourVar(segment.textColour),
            }}
          >
            {layout[index].labelInside && segment.percentText}
          </span>
        ))}
      </div>
      <figcaption>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption">
          {segments.map((segment, index) => (
            <li key={segment.label} className="flex items-center gap-1.5">
              {segment.marker ?? (
                <span aria-hidden="true" className="size-3 rounded-[3px]" style={{ backgroundColor: colourVar(segment.colour) }} />
              )}
              <span>{segment.label}</span>
              {!layout[index].labelInside && <span className="money text-ink-2">{segment.percentText}</span>}
              {segment.valueText && <span className="money">{segment.valueText}</span>}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
