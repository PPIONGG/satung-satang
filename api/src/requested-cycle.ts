import { type Cycle, cycleOf, DEFAULT_CYCLE_START_DAY, nextCycle, previousCycle } from './cycle';
import { parseCalendarDate, storedDateOf, thaiDate } from './thai-time';

export interface CycleWithNeighbours extends Cycle {
  previousStart: string;
  nextStart: string;
}

export function requestedCycle(rawDateInCycle: unknown, now: Date): CycleWithNeighbours {
  const cycleStartDay = DEFAULT_CYCLE_START_DAY;
  const cycle = cycleOf(rawDateInCycle === undefined ? thaiDate(now) : parseCalendarDate(rawDateInCycle), cycleStartDay);
  return {
    ...cycle,
    previousStart: previousCycle(cycle, cycleStartDay).start,
    nextStart: nextCycle(cycle, cycleStartDay).start,
  };
}

export function datesWithin(cycle: Cycle) {
  return { gte: storedDateOf(cycle.start), lte: storedDateOf(cycle.end) };
}
