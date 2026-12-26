/**
 * Rolling-window rate limiter keyed per authenticated userId.
 * Default requirement: max 5 messages per rolling 10-second window.
 */
export class RollingWindowRateLimiter {
  private readonly timestampsByUser = new Map<string, number[]>();

  constructor(
    private readonly maxRequests = 5,
    private readonly windowMs = 10_000,
    private readonly nowFn: () => number = () => Date.now(),
  ) {}

  consume(userId: string): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const now = this.nowFn();
    const cutoff = now - this.windowMs;
    const recent = (this.timestampsByUser.get(userId) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldestInWindow = recent[0];
      const retryAfterMs = Math.max(100, oldestInWindow + this.windowMs - now);
      this.timestampsByUser.set(userId, recent);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        remaining: 0,
      };
    }

    recent.push(now);
    this.timestampsByUser.set(userId, recent);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - recent.length),
    };
  }

  reset(userId?: string): void {
    if (userId) {
      this.timestampsByUser.delete(userId);
    } else {
      this.timestampsByUser.clear();
    }
  }
}
