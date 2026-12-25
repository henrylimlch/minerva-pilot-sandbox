export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
}

export interface RateLimiterStats {
  totalChecked: number;
  totalAllowed: number;
  totalBlocked: number;
  activeKeys: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private totalChecked = 0;
  private totalAllowed = 0;
  private totalBlocked = 0;

  constructor(
    private readonly maxRequests: number = 60,
    private readonly windowMs: number = 60_000,
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
    this.totalChecked += 1;
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      this.totalBlocked += 1;
      return { allowed: false, remaining: 0, limit: this.maxRequests };
    }

    recent.push(now);
    this.hits.set(key, recent);
    this.totalAllowed += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      limit: this.maxRequests,
    };
  }

  getStats(): RateLimiterStats {
    return {
      totalChecked: this.totalChecked,
      totalAllowed: this.totalAllowed,
      totalBlocked: this.totalBlocked,
      activeKeys: this.hits.size,
    };
  }
}
