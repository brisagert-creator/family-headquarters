/**
 * Failed-attempt limiter (R7.4, P7.3). At most `max` failures per key in any `windowMs`;
 * after that every attempt is refused until the oldest failure leaves the window.
 * A success clears the key. Pure apart from the injected clock.
 */
export class FailureLimiter {
  private readonly failures = new Map<string, number[]>();

  constructor(
    private readonly max = 5,
    private readonly windowMs = 10 * 60_000,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 1000,
  ) {}

  private recent(key: string, t: number): number[] {
    const list = (this.failures.get(key) ?? []).filter((x) => t - x < this.windowMs);
    if (list.length) this.failures.set(key, list);
    else this.failures.delete(key);
    return list;
  }

  /** 0 if an attempt is allowed now, otherwise milliseconds until one is. */
  retryAfterMs(key: string): number {
    const t = this.now();
    const list = this.recent(key, t);
    if (list.length < this.max) return 0;
    const oldest = list[list.length - this.max] ?? t;
    return Math.max(1, oldest + this.windowMs - t);
  }

  recordFailure(key: string): void {
    const t = this.now();
    const list = this.recent(key, t);
    list.push(t);
    if (!this.failures.has(key) && this.failures.size >= this.maxKeys) {
      const first = this.failures.keys().next().value;
      if (first !== undefined) this.failures.delete(first);
    }
    this.failures.set(key, list.slice(-this.max * 2));
  }

  recordSuccess(key: string): void {
    this.failures.delete(key);
  }
}
