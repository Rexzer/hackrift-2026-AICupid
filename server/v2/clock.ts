// All v2 time comes from a Clock, so tests (and the demo's expiry hook) can move time.
export interface Clock {
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() };

/** A clock that only moves when told to. */
export class TestClock implements Clock {
  constructor(private t = Date.UTC(2026, 11, 8, 10, 0, 0)) {}
  now(): number {
    return this.t;
  }
  advance(ms: number): void {
    this.t += ms;
  }
}

export const HOUR = 3_600_000;

/** Retention rule (DESIGN.md §7): the 72-hour promise, or 24 hours after the date if that is sooner. */
export function expiresAt(createdAt: number, scheduledAt: number): number {
  return Math.min(createdAt + 72 * HOUR, scheduledAt + 24 * HOUR);
}
