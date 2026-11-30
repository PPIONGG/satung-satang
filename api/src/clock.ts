/**
 * The API's one source of the current time. Every module injects CLOCK and asks it
 * for `now()` instead of calling `new Date()` or `Date.now()` directly, so tests can
 * pin the time (see test/harness.ts TestClock) and check rules such as which day or
 * which cycle "today" falls in.
 *
 * Usage in a provider: constructor(@Inject(CLOCK) private readonly clock: Clock) {}
 */
export const CLOCK = Symbol('CLOCK');

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
