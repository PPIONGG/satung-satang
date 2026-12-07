'use client';

import { type CSSProperties, useState } from 'react';
import {
  anyClipped,
  type Axis,
  axisPosition,
  barExtent,
  clippedLabelRoom,
  type LinePoint,
  lineRuns,
  referencePlacement,
} from '@/lib/chart-axis';
import { initialReadoutIndex, type ReadoutPoint } from '@/lib/chart-readout';
import { cn } from '@/lib/utils';
import { type ChartColour, colourVar } from './chart-colour';

export interface ChartBar {
  value: number | null;
  colour: ChartColour;
}

export interface ChartColumn {
  key: string;
  spokenLabel: string;
  axisLabel?: string;
  bars?: ChartBar[];
  clippedLabel?: string;
}

export interface ChartLine {
  values: readonly (number | null)[];
  colour: ChartColour;
}

export interface ChartReference {
  value: number;
  colour: ChartColour;
  labelAboveCeiling: string;
}

const VIEWBOX = 100;

export function useChartSelection(
  points: readonly ReadoutPoint[],
  todayKey: string | null,
): [number | null, (index: number) => void] {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const picked = selectedKey === null ? -1 : points.findIndex((point) => point.key === selectedKey);
  const selectedIndex = picked === -1 ? initialReadoutIndex(points, todayKey) : picked;
  return [selectedIndex, (index) => setSelectedKey(points[index]?.key ?? null)];
}

export function ChartReadout({ children }: { children: React.ReactNode }) {
  return (
    <p aria-live="polite" aria-atomic="true" className="min-h-6 text-label">
      {children}
    </p>
  );
}

function percent(fraction: number): string {
  return `${fraction * 100}%`;
}

function svgPoints(points: readonly LinePoint[]): string {
  return points.map((point) => `${point.x * VIEWBOX},${VIEWBOX - point.y * VIEWBOX}`).join(' ');
}

function riseDelay(riseStep: number | null): CSSProperties {
  return riseStep === null ? {} : ({ '--i': riseStep } as CSSProperties);
}

function Bar({ bar, axis, riseStep }: { bar: ChartBar; axis: Axis; riseStep: number | null }) {
  if (bar.value === null) return <span className="flex-1" />;
  const extent = barExtent(bar.value, axis);
  const low = Math.min(extent.start, extent.end);
  const high = Math.max(extent.start, extent.end);

  return (
    <span className="relative h-full flex-1">
      <span
        className={cn('absolute inset-x-0 rounded-t-[3px]', riseStep !== null && 'chart-bar-rise')}
        style={{ bottom: percent(low), height: percent(high - low), backgroundColor: colourVar(bar.colour), ...riseDelay(riseStep) }}
      />
      {extent.clipped && <span className="absolute inset-x-0 top-1.5 h-0.75 bg-card group-aria-pressed:bg-row-sel" />}
    </span>
  );
}

function hasClippedBar(column: ChartColumn, axis: Axis): boolean {
  return anyClipped(
    (column.bars ?? []).map((bar) => bar.value),
    axis,
  );
}

function ClippedLabel({ text, index, count }: { text: string; index: number; count: number }) {
  const room = clippedLabelRoom(index, count);

  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute bottom-full flex',
        room.fromEdge === 'left' ? 'left-0' : 'right-0 flex-row-reverse',
      )}
      style={{ width: percent(room.width) }}
    >
      <span className="money mx-auto shrink-0 text-caption whitespace-nowrap text-ink">{text}</span>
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
  tickSizerLabels = [],
  barsRise = false,
}: {
  axis: Axis;
  columns: readonly ChartColumn[];
  lines?: readonly ChartLine[];
  reference?: ChartReference;
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  tickLabel: (tick: number) => string;
  height?: number;
  tickSizerLabels?: readonly string[];
  barsRise?: boolean;
}) {
  const showsAxisLabels = columns.some((column) => column.axisLabel);
  const referenceAt = reference && referencePlacement(reference.value, axis);

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
      <div aria-hidden="true" className="relative w-max" style={{ height }}>
        {axis.ticks.map((tick) => (
          <span
            key={tick}
            className="money block translate-y-1/2 text-right text-caption leading-none text-ink-2"
            style={{ position: 'absolute', right: 0, bottom: percent(axisPosition(tick, axis)) }}
          >
            {tickLabel(tick)}
          </span>
        ))}
        {[tickLabel(axis.ceiling), tickLabel(axis.floor), ...tickSizerLabels].map((label, index) => (
          <span key={index} className="money invisible block h-0 overflow-hidden text-caption leading-none whitespace-nowrap">
            {label}
          </span>
        ))}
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
          {reference && referenceAt && (
            <line
              x1={0}
              x2={VIEWBOX}
              y1={VIEWBOX - referenceAt.position * VIEWBOX}
              y2={VIEWBOX - referenceAt.position * VIEWBOX}
              vectorEffect="non-scaling-stroke"
              style={{ stroke: colourVar(reference.colour), strokeWidth: 2, strokeDasharray: '5 4' }}
            />
          )}
          {lines.flatMap((line, lineIndex) =>
            lineRuns(line.values, axis).map((run, runIndex) => (
              <polyline
                key={`${lineIndex}-${runIndex}`}
                points={svgPoints(run)}
                fill="none"
                vectorEffect="non-scaling-stroke"
                style={{
                  stroke: colourVar(line.colour),
                  strokeWidth: 2.5,
                  strokeLinejoin: 'round',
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
              className="group relative flex h-full min-w-0 flex-1 justify-center rounded-[4px] aria-pressed:bg-row-sel"
            >
              {column.bars && (
                <span className="flex h-full w-[70%] gap-px">
                  {column.bars.map((bar, barIndex) => (
                    <Bar key={barIndex} bar={bar} axis={axis} riseStep={barsRise ? index : null} />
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
                    style={{ bottom: percent(axisPosition(value, axis)), backgroundColor: colourVar(line.colour) }}
                  />
                );
              })}
            </button>
          ))}
        </div>
        {columns.map(
          (column, index) =>
            column.clippedLabel &&
            hasClippedBar(column, axis) && (
              <ClippedLabel key={column.key} text={column.clippedLabel} index={index} count={columns.length} />
            ),
        )}
        {reference && referenceAt?.aboveCeiling && (
          <span
            aria-hidden="true"
            className="money pointer-events-none absolute top-1 right-0 rounded-[4px] bg-card px-1 text-caption text-ink-2"
          >
            ↑ {reference.labelAboveCeiling}
          </span>
        )}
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
