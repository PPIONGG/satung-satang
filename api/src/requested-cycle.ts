import { type Cycle, cycleOf, DEFAULT_CYCLE_START_DAY, nextCycle, previousCycle } from './cycle';
import { parseCalendarDate, storedDateOf, thaiDate } from './thai-time';

export interface CycleWithNeighbours extends Cycle {
  previousStart: string;
  nextStart: string;
}

export interface RequestedCycle {
  cycle: CycleWithNeighbours;
  previous: Cycle;
}

export function requestedCycle(rawDateInCycle: unknown, now: Date): RequestedCycle {
  const cycleStartDay = DEFAULT_CYCLE_START_DAY;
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
