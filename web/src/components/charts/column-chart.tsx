'use client';

import { useState } from 'react';
import { type Axis, axisPosition, barExtent } from '@/lib/chart-axis';
import { initialReadoutIndex, type ReadoutPoint } from '@/lib/chart-readout';
import { type ChartColour, colourVar } from './chart-colour';

export interface ChartBar {
  value: number | null;
  colour: ChartColour;
  clippedLabel?: string;
}

export interface ChartColumn {
  key: string;
  spokenLabel: string;
  axisLabel?: string;
  bars?: ChartBar[];
}

export interface ChartLine {
  values: readonly (number | null)[];
  colour: ChartColour;
  dashed?: boolean;
}

export interface ChartReference {
  value: number;
  colour: ChartColour;
}

const VIEWBOX = 100;

export function useChartSelection(points: readonly ReadoutPoint[], todayKey: string | null) {
  return useState<number | null>(() => initialReadoutIndex(points, todayKey));
}

export function ChartReadout({ children }: { children: React.ReactNode }) {
  return (
    <p aria-live="polite" aria-atomic="true" className="min-h-6 text-label">
      {children}
    </p>
  );
}

function heightPercent(fraction: number): string {
  return `${fraction * 100}%`;
}

function columnCentre(index: number, count: number): number {
  return ((index + 0.5) / count) * VIEWBOX;
}

function linePoints(values: readonly (number | null)[], axis: Axis): string[] {
  const runs: string[] = [];
  let run: string[] = [];
  values.forEach((value, index) => {
    if (value === null) {
      if (run.length > 0) runs.push(run.join(' '));
      run = [];
      return;
    }
    run.push(`${columnCentre(index, values.length)},${VIEWBOX - axisPosition(value, axis) * VIEWBOX}`);
  });
  if (run.length > 0) runs.push(run.join(' '));
  return runs;
}

function Bar({ bar, axis }: { bar: ChartBar; axis: Axis }) {
  if (bar.value === null) return <span className="flex-1" />;
  const extent = barExtent(bar.value, axis);
  const low = Math.min(extent.start, extent.end);
  const high = Math.max(extent.start, extent.end);

  return (
    <span className="relative h-full flex-1">
      <span
        className="absolute inset-x-0 rounded-t-[3px]"
        style={{ bottom: heightPercent(low), height: heightPercent(high - low), backgroundColor: colourVar(bar.colour) }}
      />
      {extent.clipped && (
        <>
          <span className="absolute inset-x-0 top-1.5 h-0.75 bg-card" />
          {bar.clippedLabel && (
            <span className="money absolute bottom-full left-1/2 -translate-x-1/2 text-caption whitespace-nowrap text-ink">
              {bar.clippedLabel}
            </span>
          )}
        </>
      )}
    </span>
  );
}

export function ColumnChart({
  axis,
  columns,
  lines = [],
  reference,
  selectedIndex,
  onSelect,
  tickLabel,
  height = 160,
}: {
  axis: Axis;
  columns: readonly ChartColumn[];
  lines?: readonly ChartLine[];
  reference?: ChartReference;
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  tickLabel: (tick: number) => string;
  height?: number;
}) {
  const showsAxisLabels = columns.some((column) => column.axisLabel);

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
      <div aria-hidden="true" className="relative w-max" style={{ height }}>
        {axis.ticks.map((tick) => (
          <span
            key={tick}
            className="money block translate-y-1/2 text-right text-caption leading-none text-ink-2"
            style={{ position: 'absolute', right: 0, bottom: heightPercent(axisPosition(tick, axis)) }}
          >
            {tickLabel(tick)}
          </span>
        ))}
        <span className="money invisible block text-caption leading-none">{tickLabel(axis.ceiling)}</span>
      </div>

      <div className="relative" style={{ height }}>
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          {axis.ticks.map((tick) => (
            <line
              key={tick}
              x1={0}
              x2={VIEWBOX}
              y1={VIEWBOX - axisPosition(tick, axis) * VIEWBOX}
              y2={VIEWBOX - axisPosition(tick, axis) * VIEWBOX}
              vectorEffect="non-scaling-stroke"
              style={{ stroke: colourVar(tick === 0 ? 'ink-2' : 'line'), strokeWidth: 1 }}
            />
          ))}
          {reference && (
            <line
              x1={0}
              x2={VIEWBOX}
              y1={VIEWBOX - axisPosition(reference.value, axis) * VIEWBOX}
              y2={VIEWBOX - axisPosition(reference.value, axis) * VIEWBOX}
              vectorEffect="non-scaling-stroke"
              style={{ stroke: colourVar(reference.colour), strokeWidth: 2, strokeDasharray: '5 4' }}
            />
          )}
          {lines.flatMap((line, lineIndex) =>
            linePoints(line.values, axis).map((points, runIndex) => (
              <polyline
                key={`${lineIndex}-${runIndex}`}
                points={points}
                fill="none"
                vectorEffect="non-scaling-stroke"
                style={{
                  stroke: colourVar(line.colour),
                  strokeWidth: 2.5,
                  strokeLinejoin: 'round',
                  strokeDasharray: line.dashed ? '6 5' : undefined,
                }}
              />
            )),
          )}
        </svg>

        <div className="absolute inset-0 flex">
          {columns.map((column, index) => (
            <button
              key={column.key}
              type="button"
              aria-label={column.spokenLabel}
              aria-pressed={selectedIndex === index}
              onClick={() => onSelect(index)}
              className="relative flex h-full min-w-0 flex-1 justify-center rounded-[4px] aria-pressed:bg-row-sel"
            >
              {column.bars && (
                <span className="flex h-full w-[70%] gap-px">
                  {column.bars.map((bar, barIndex) => (
                    <Bar key={barIndex} bar={bar} axis={axis} />
                  ))}
                </span>
              )}
              {lines.map((line, lineIndex) => {
                const value = line.values[index];
                if (value === null || value === undefined) return null;
                return (
                  <span
                    key={lineIndex}
                    className="absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-card"
                    style={{ bottom: heightPercent(axisPosition(value, axis)), backgroundColor: colourVar(line.colour) }}
                  />
                );
              })}
            </button>
          ))}
        </div>
      </div>

      {showsAxisLabels && (
        <div aria-hidden="true" className="col-start-2 flex">
          {columns.map((column) => (
            <span key={column.key} className="min-w-0 flex-1 text-center text-caption whitespace-nowrap text-ink-2">
              {column.axisLabel}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
