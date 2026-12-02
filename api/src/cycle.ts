import { calendarDateOf, storedDateOf } from './thai-time';

export const DEFAULT_CYCLE_START_DAY = 27;

export interface Cycle {
  start: string;
  end: string;
  days: number;
  namedAfter: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS_IN_YEAR = 12;
const SATURDAY = 6;
const SUNDAY = 0;

function calendarDate(utcMidnight: number): string {
  return calendarDateOf(new Date(utcMidnight));
}

function monthIndexOf(date: string): number {
  return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
}

function cycleStartDateIn(monthIndex: number, cycleStartDay: number): number {
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex % 12;
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(cycleStartDay, lastDayOfMonth));
}

function actualCycleStart(monthIndex: number, cycleStartDay: number): number {
  const cycleStartDate = cycleStartDateIn(monthIndex, cycleStartDay);
  const weekday = new Date(cycleStartDate).getUTCDay();
  if (weekday === SATURDAY) return cycleStartDate - DAY_MS;
  if (weekday === SUNDAY) return cycleStartDate - 2 * DAY_MS;
  return cycleStartDate;
}

function cycleStartingIn(monthIndex: number, cycleStartDay: number): Cycle {
  const start = actualCycleStart(monthIndex, cycleStartDay);
  const end = actualCycleStart(monthIndex + 1, cycleStartDay) - DAY_MS;
  return {
    start: calendarDate(start),
    end: calendarDate(end),
    days: (end - start) / DAY_MS + 1,
    namedAfter: calendarDate(cycleStartDateIn(monthIndex + 1, cycleStartDay) - DAY_MS).slice(0, 7),
  };
}

function startMonthIndexOf(date: string, cycleStartDay: number): number {
  const day = storedDateOf(date).getTime();
  let monthIndex = monthIndexOf(date) + 1;
  while (actualCycleStart(monthIndex, cycleStartDay) > day) monthIndex -= 1;
  return monthIndex;
}

export function daysElapsed(cycle: Cycle, today: string): number {
  if (today < cycle.start) return 0;
  if (today > cycle.end) return cycle.days;
  return (storedDateOf(today).getTime() - storedDateOf(cycle.start).getTime()) / DAY_MS + 1;
}

export function cycleOf(date: string, cycleStartDay: number): Cycle {
  return cycleStartingIn(startMonthIndexOf(date, cycleStartDay), cycleStartDay);
}

export function previousCycle(cycle: Cycle, cycleStartDay: number): Cycle {
  return cycleStartingIn(startMonthIndexOf(cycle.start, cycleStartDay) - 1, cycleStartDay);
}

export function nextCycle(cycle: Cycle, cycleStartDay: number): Cycle {
  return cycleStartingIn(startMonthIndexOf(cycle.start, cycleStartDay) + 1, cycleStartDay);
}

export function cyclesNamedInYear(year: number, cycleStartDay: number): Cycle[] {
  const january = `${year}-01`;
  let cycle = cycleOf(`${year}-01-15`, cycleStartDay);
  while (cycle.namedAfter > january) cycle = previousCycle(cycle, cycleStartDay);
  const cycles = [cycle];
  while (cycles.length < MONTHS_IN_YEAR) cycles.push(nextCycle(cycles[cycles.length - 1], cycleStartDay));
  return cycles;
}

export function isWithin(cycle: Cycle, date: string): boolean {
  return date >= cycle.start && date <= cycle.end;
}

export function datesOf(cycle: Cycle): string[] {
  const start = storedDateOf(cycle.start).getTime();
  return Array.from({ length: cycle.days }, (_, index) => calendarDate(start + index * DAY_MS));
}
