import type { RateLimiterStats } from './rate-limiter.js';

export interface MetricsSnapshot {
  service: string;
  uptimeSeconds: number;
  requests: {
    total: number;
    byRoute: Record<string, number>;
  };
  rateLimiter: RateLimiterStats;
}

export class MetricsRegistry {
  private readonly startedAtMs: number;
  private totalRequests = 0;
  private readonly byRoute = new Map<string, number>();

  constructor(
    private readonly serviceName: string = 'minerva-pilot-sandbox',
    startedAtMs: number = Date.now(),
  ) {
    this.startedAtMs = startedAtMs;
  }

  recordRequest(method: string, pathname: string): void {
    const key = `${method.toUpperCase()} ${pathname}`;
    this.totalRequests += 1;
    this.byRoute.set(key, (this.byRoute.get(key) ?? 0) + 1);
  }

  snapshot(rateLimiter: RateLimiterStats, nowMs: number = Date.now()): MetricsSnapshot {
    const byRouteObj: Record<string, number> = {};
    for (const [route, count] of Array.from(this.byRoute.entries()).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      byRouteObj[route] = count;
    }

    return {
      service: this.serviceName,
      uptimeSeconds: Math.max(0, Math.floor((nowMs - this.startedAtMs) / 1000)),
      requests: {
        total: this.totalRequests,
        byRoute: byRouteObj,
      },
      rateLimiter,
    };
  }
}
