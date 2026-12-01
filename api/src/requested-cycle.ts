import { type Cycle, cycleOf, nextCycle, previousCycle } from './cycle';
import { parseCalendarDate, storedDateOf, thaiDate } from './thai-time';

export interface CycleWithNeighbours extends Cycle {
  previousStart: string;
  nextStart: string;
}

export interface RequestedCycle {
  cycle: CycleWithNeighbours;
  previous: Cycle;
}

export function requestedCycle(rawDateInCycle: unknown, now: Date, cycleStartDay: number): RequestedCycle {
  const cycle = cycleOf(rawDateInCycle === undefined ? thaiDate(now) : parseCalendarDate(rawDateInCycle), cycleStartDay);
  const previous = previousCycle(cycle, cycleStartDay);
  return {
    cycle: { ...cycle, previousStart: previous.start, nextStart: nextCycle(cycle, cycleStartDay).start },
    previous,
  };
}

export function datesWithin(cycle: Cycle) {
  return { gte: storedDateOf(cycle.start), lte: storedDateOf(cycle.end) };
}
