import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MetricsRegistry } from '../metrics.js';
import { createPilotApp } from '../server.js';

const servers: Array<ReturnType<typeof createPilotApp>['server']> = [];

afterEach(async () => {
  while (servers.length > 0) {
    const srv = servers.pop()!;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
});

async function startTestApp(opts?: { rateLimitMax?: number }) {
  const app = createPilotApp(opts);
  servers.push(app.server);
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = app.server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}`, ...app };
}

describe('GET /api/metrics', () => {
  it('computes deterministic uptime and sorted per-route counters in MetricsRegistry', () => {
    const reg = new MetricsRegistry('minerva-pilot-sandbox', 1_000);
    reg.recordRequest('get', '/api/orders');
    reg.recordRequest('GET', '/health');
    reg.recordRequest('GET', '/api/orders');

    const snap = reg.snapshot(
      { totalChecked: 2, totalAllowed: 2, totalBlocked: 0, activeKeys: 1 },
      16_500,
    );
    expect(snap).toEqual({
      service: 'minerva-pilot-sandbox',
      uptimeSeconds: 15,
      requests: {
        total: 3,
        byRoute: {
          'GET /api/orders': 2,
          'GET /health': 1,
        },
      },
      rateLimiter: {
        totalChecked: 2,
        totalAllowed: 2,
        totalBlocked: 0,
        activeKeys: 1,
      },
    });
  });

  it('tracks allowed + 429-blocked /api/orders calls and never rate-limits /api/metrics', async () => {
    const { baseUrl } = await startTestApp({ rateLimitMax: 2 });

    expect((await fetch(`${baseUrl}/api/orders`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/orders`)).status).toBe(200);
    expect((await fetch(`${baseUrl}/api/orders`)).status).toBe(429);

    // Call /api/metrics repeatedly past the rateLimitMax=2 cap to confirm bypass
    for (let i = 0; i < 3; i++) {
      const mRes = await fetch(`${baseUrl}/api/metrics`);
      expect(mRes.status).toBe(200);
    }

    const finalRes = await fetch(`${baseUrl}/api/metrics`);
    expect(finalRes.status).toBe(200);
    const body = (await finalRes.json()) as {
      service: string;
      uptimeSeconds: number;
      requests: { total: number; byRoute: Record<string, number> };
      rateLimiter: { totalChecked: number; totalAllowed: number; totalBlocked: number; activeKeys: number };
    };

    expect(body.service).toBe('minerva-pilot-sandbox');
    expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(body.requests.byRoute['GET /api/orders']).toBe(3);
    expect(body.requests.byRoute['GET /api/metrics']).toBe(4);
    expect(body.requests.total).toBe(7);
    expect(body.rateLimiter).toEqual({
      totalChecked: 3,
      totalAllowed: 2,
      totalBlocked: 1,
      activeKeys: 1,
    });
  });
});
