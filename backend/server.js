import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import client from 'prom-client';

const app = new Hono();
const port = Number(process.env.PORT ?? 3000);
const randomErrorRate = Number(process.env.RANDOM_ERROR_RATE ?? 0.3);
const memoryLeakChunkKb = Number(process.env.MEMORY_LEAK_CHUNK_KB ?? 64);
const memoryLeakStore = [];

client.collectDefaultMetrics({
  register: client.register,
});

const httpRequestsTotal = new client.Counter({
  name: 'node_api_http_requests_total',
  help: 'Total HTTP requests received by the API',
  labelNames: ['method', 'route', 'status_code'],
});

app.use('*', async (c, next) => {
  await next();

  httpRequestsTotal.inc({
    method: c.req.method,
    route: c.req.routePath || c.req.path,
    status_code: String(c.res.status),
  });
});

app.get('/', (c) => {
  return c.json({
    status: 'ok',
    message: 'baseline response without errors',
  });
});

app.get('/slow', async (c) => {
  const delayMs = Math.floor(Math.random() * (5000 - 3000 + 1)) + 3000;
  await new Promise((resolve) => setTimeout(resolve, delayMs));

  return c.json({
    status: 'ok',
    delayMs,
    message: 'simulated slow operation',
  });
});

app.get('/random-error', (c) => {
  if (Math.random() < randomErrorRate) {
    c.status(500);
    return c.json({
      status: 'error',
      message: 'simulated random internal server error',
    });
  }

  return c.json({
    status: 'ok',
    message: 'unstable endpoint completed successfully',
  });
});

app.get('/memory', (c) => {
  const leakedPayload = 'x'.repeat(memoryLeakChunkKb * 1024);
  memoryLeakStore.push(leakedPayload);

  const memoryUsage = process.memoryUsage();
  return c.json({
    status: 'leak_active',
    leakedKbPerRequest: memoryLeakChunkKb,
    leakItems: memoryLeakStore.length,
    totalLeakedApproxMb: Number(((memoryLeakStore.length * memoryLeakChunkKb) / 1024).toFixed(2)),
    residentSetSizeMb: Number((memoryUsage.rss / 1024 / 1024).toFixed(2)),
    message: 'memory retained globally to simulate a continuous leak',
  });
});

app.get('/metrics', async (c) => {
  c.header('Content-Type', client.register.contentType);
  return c.text(await client.register.metrics());
});

app.onError((err, c) => {
  console.error(err);
  c.status(500);
  return c.json({
    status: 'error',
    message: 'unexpected internal server error',
  });
});

console.log(`Hono API listening on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});
