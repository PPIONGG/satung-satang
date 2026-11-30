import { ImageResponse } from 'next/og';
import { brandColours } from './brand';

export const installIconSizes = [192, 512] as const;

type DayCell = 'past' | 'today' | 'future';

const calendarRows: DayCell[][] = [
  ['past', 'past', 'past'],
  ['past', 'past', 'today'],
  ['future', 'future', 'future'],
];

const cellColour: Record<DayCell, string> = {
  past: brandColours.tickPast,
  today: brandColours.primary,
  future: brandColours.background,
};

export function appIconResponse(size: number): ImageResponse {
  const scale = (fraction: number) => Math.round(size * fraction);
  const sheetFitsMaskableSafeZone = scale(0.56);
  const sheet = sheetFitsMaskableSafeZone;
  const cell = scale(0.1);
  const gap = scale(0.035);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: brandColours.primary,
        }}
      >
        <div style={{ width: sheet, height: sheet, display: 'flex', flexDirection: 'column', background: brandColours.paper }}>
          <div style={{ height: scale(0.1), background: brandColours.ink }} />
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap,
            }}
          >
            {calendarRows.map((row, rowIndex) => (
              <div key={rowIndex} style={{ display: 'flex', gap }}>
                {row.map((day, dayIndex) => (
                  <div
                    key={dayIndex}
                    style={{
                      width: cell,
                      height: cell,
                      background: cellColour[day],
                      border: day === 'today' ? `${Math.max(1, scale(0.015))}px solid ${brandColours.ink}` : 'none',
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
