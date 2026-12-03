/** Delay before reconnect attempt `attempt` (0-based): exponential, capped, with optional jitter in [0, 1). */
export function backoffDelay(attempt: number, baseMs: number, capMs: number, jitter = 0): number {
  const exp = baseMs * 2 ** Math.min(Math.max(0, Math.floor(attempt)), 30);
  const withJitter = exp * (1 + Math.min(Math.max(jitter, 0), 0.999) * 0.25);
  return Math.min(capMs, withJitter);
}
