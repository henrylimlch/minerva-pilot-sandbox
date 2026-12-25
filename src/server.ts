import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { MetricsRegistry } from './metrics.js';
import { SlidingWindowRateLimiter } from './rate-limiter.js';

export interface PilotAppOptions {
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
}

export interface PilotApp {
  server: Server;
  rateLimiter: SlidingWindowRateLimiter;
  metrics: MetricsRegistry;
}

const SAMPLE_ORDERS = [
  { id: 'ord_101', status: 'PAID', amountUsd: 49.0 },
  { id: 'ord_102', status: 'PENDING', amountUsd: 125.5 },
];

function sendJson(res: ServerResponse, statusCode: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

export function createPilotApp(options: PilotAppOptions = {}): PilotApp {
  const rateLimiter = new SlidingWindowRateLimiter(
    options.rateLimitMax ?? 60,
    options.rateLimitWindowMs ?? 60_000,
  );
  const metrics = new MetricsRegistry('minerva-pilot-sandbox');

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const pathname = url.pathname;

    metrics.recordRequest(method, pathname);

    if (method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { status: 'ok', service: 'minerva-pilot-sandbox' });
      return;
    }

    if (method === 'GET' && pathname === '/api/metrics') {
      sendJson(res, 200, metrics.snapshot(rateLimiter.getStats()));
      return;
    }

    const clientKey = req.socket.remoteAddress ?? 'unknown';
    const rl = rateLimiter.check(clientKey);
    res.setHeader('X-RateLimit-Limit', String(rl.limit));
    res.setHeader('X-RateLimit-Remaining', String(rl.remaining));

    if (!rl.allowed) {
      sendJson(res, 429, { error: 'RATE_LIMITED', message: 'Too many requests' });
      return;
    }

    if (method === 'GET' && pathname === '/api/orders') {
      sendJson(res, 200, { orders: SAMPLE_ORDERS });
      return;
    }

    sendJson(res, 404, { error: 'NOT_FOUND', path: pathname });
  });

  return { server, rateLimiter, metrics };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT ?? 8080);
  const { server } = createPilotApp();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[minerva-pilot-sandbox] listening on http://0.0.0.0:${port}`);
  });
}
