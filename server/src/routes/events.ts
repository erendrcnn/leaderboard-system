// AI-assisted (Cursor): Server-Sent Events channel for live rank/pool deltas (RFC §4.6).
// Human override: chose SSE (one-directional, proxy/CDN-friendly) over WebSockets;
//                 the client keeps a short-interval polling fallback. A dedicated
//                 Redis subscriber fans pub/sub messages out to connected clients.
import { Router, type Request, type Response } from 'express';
import { Redis } from 'ioredis';
import { config } from '../config/index.js';
import { KEYS } from '../redis/client.js';

export const eventsRouter = Router();

// GET /leaderboard/stream — SSE stream of rank/pool deltas.
eventsRouter.get('/leaderboard/stream', (req: Request, res: Response) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write(': connected\n\n');

  // Each connection gets its own subscriber so a slow client can't block others.
  const subscriber = new Redis(config.REDIS_URL);
  void subscriber.subscribe(KEYS.liveChannel);
  subscriber.on('message', (_channel, message) => {
    res.write(`data: ${message}\n\n`);
  });

  // Heartbeat keeps proxies from dropping an idle connection.
  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, 15_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    void subscriber.quit();
    res.end();
  });
});
