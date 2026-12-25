import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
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

describe('minerva-pilot-sandbox baseline API', () => {
  it('returns healthy status on GET /health', async () => {
    const { baseUrl } = await startTestApp();
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', service: 'minerva-pilot-sandbox' });
  });

  it('returns sample orders on GET /api/orders and enforces rate limits', async () => {
    const { baseUrl } = await startTestApp({ rateLimitMax: 2 });
    const r1 = await fetch(`${baseUrl}/api/orders`);
    expect(r1.status).toBe(200);
    const body = (await r1.json()) as { orders: Array<{ id: string }> };
    expect(body.orders).toHaveLength(2);

    const r2 = await fetch(`${baseUrl}/api/orders`);
    expect(r2.status).toBe(200);

    const r3 = await fetch(`${baseUrl}/api/orders`);
    expect(r3.status).toBe(429);
  });
});
