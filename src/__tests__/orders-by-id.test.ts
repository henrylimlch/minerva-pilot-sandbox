import { afterEach, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createPilotApp, isValidOrderId } from '../server.js';

const servers: Array<ReturnType<typeof createPilotApp>['server']> = [];

afterEach(async () => {
  while (servers.length > 0) {
    const srv = servers.pop()!;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
});

async function startTestApp() {
  const app = createPilotApp();
  servers.push(app.server);
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = app.server.address() as AddressInfo;
  return { baseUrl: `http://127.0.0.1:${port}` };
}

describe('GET /api/orders/:id & security headers', () => {
  it('validates order IDs strictly against ^[a-zA-Z0-9_-]{1,64}$', () => {
    expect(isValidOrderId('ord_101')).toBe(true);
    expect(isValidOrderId('ord-abc-99')).toBe(true);
    expect(isValidOrderId('../etc/passwd')).toBe(false);
    expect(isValidOrderId('<script>alert(1)</script>')).toBe(false);
    expect(isValidOrderId('')).toBe(false);
  });

  it('returns 200 + nosniff header for existing order and 404 for unknown valid ID', async () => {
    const { baseUrl } = await startTestApp();
    const okRes = await fetch(`${baseUrl}/api/orders/ord_101`);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await okRes.json()).toEqual({
      order: { id: 'ord_101', status: 'PAID', amountUsd: 49.0 },
    });

    const missingRes = await fetch(`${baseUrl}/api/orders/ord_999`);
    expect(missingRes.status).toBe(404);
    expect(missingRes.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('rejects malicious order IDs with 400 INVALID_ORDER_ID without echoing raw input', async () => {
    const { baseUrl } = await startTestApp();
    const badRes = await fetch(`${baseUrl}/api/orders/%3Cscript%3Ealert(1)%3C%2Fscript%3E`);
    expect(badRes.status).toBe(400);
    expect(badRes.headers.get('x-content-type-options')).toBe('nosniff');
    const text = await badRes.text();
    expect(text).toContain('INVALID_ORDER_ID');
    expect(text).not.toContain('<script>');
  });
});
