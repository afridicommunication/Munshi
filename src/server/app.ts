import crypto from 'node:crypto';
import zlib from 'node:zlib';
import express from 'express';
import {
  cleanupExpiredIdempotencyKeys,
  ensureRuntimeSchema,
  getPool,
  isDatabaseConfigured,
} from '../db/index.ts';
import { isBranchManagementAllowed } from './auth.ts';
import { authRouter } from './routes/authRoutes.ts';
import { commerceRouter } from './routes/commerceRoutes.ts';
import { featureRouter } from './routes/featureRoutes.ts';
import { platformAdminRouter } from './routes/platformAdminRoutes.ts';
import { inventoryAdminRouter } from './routes/inventoryAndAdminRoutes.ts';

const COMPRESSION_MIN_BYTES = 1024;

function jsonCompressionAndEtagMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent) {
      return originalJson(body);
    }

    const jsonStr = JSON.stringify(body);
    if (jsonStr === undefined) {
      return originalJson(body);
    }
    const rawBuf = Buffer.from(jsonStr, 'utf8');

    // Weak ETag + 304 Not Modified for cacheable GET API responses
    if (req.method === 'GET' && res.statusCode >= 200 && res.statusCode < 300) {
      const etag = `W/"${rawBuf.length.toString(16)}-${crypto
        .createHash('sha1')
        .update(rawBuf)
        .digest('base64url')
        .slice(0, 16)}"`;
      res.setHeader('ETag', etag);
      const ifNoneMatch = req.headers['if-none-match'];
      if (typeof ifNoneMatch === 'string' && ifNoneMatch.trim() === etag) {
        return res.status(304).end();
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Vary', 'Accept-Encoding');

    if (rawBuf.length < COMPRESSION_MIN_BYTES || req.headers['x-no-compression']) {
      res.setHeader('Content-Length', String(rawBuf.length));
      return res.send(rawBuf);
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '').toLowerCase();
    if (acceptEncoding.includes('br')) {
      zlib.brotliCompress(
        rawBuf,
        {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
          },
        },
        (err, compressed) => {
          if (err || res.headersSent) {
            if (!res.headersSent) res.send(rawBuf);
            return;
          }
          res.setHeader('Content-Encoding', 'br');
          res.setHeader('Content-Length', String(compressed.length));
          res.send(compressed);
        }
      );
      return res;
    }

    if (acceptEncoding.includes('gzip')) {
      zlib.gzip(rawBuf, { level: 6 }, (err, compressed) => {
        if (err || res.headersSent) {
          if (!res.headersSent) res.send(rawBuf);
          return;
        }
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Content-Length', String(compressed.length));
        res.send(compressed);
      });
      return res;
    }

    res.setHeader('Content-Length', String(rawBuf.length));
    return res.send(rawBuf);
  }) as express.Response['json'];

  next();
}

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Parse JSON payloads with safe upper bound + built-in Brotli/Gzip + ETag for API responses
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', jsonCompressionAndEtagMiddleware);
  app.use('/v1', jsonCompressionAndEtagMiddleware);

  // Hardened security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=()');
    next();
  });

  // Explicit CORS policy (same-origin allowed automatically, plus allowedOrigins from env)
  const allowedOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const corsHandler: express.RequestHandler = (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const forwardedHost = (req.get('x-forwarded-host') || req.get('host') || '')
        .split(',')[0]
        .trim();
      let isSameHost = false;
      try {
        const parsedOrigin = new URL(origin);
        if (
          forwardedHost &&
          (parsedOrigin.host === forwardedHost ||
            origin === `${req.protocol}://${forwardedHost}` ||
            origin === `https://${forwardedHost}` ||
            origin === `http://${forwardedHost}`)
        ) {
          isSameHost = true;
        }
      } catch {
        isSameHost = false;
      }

      if (isSameHost || allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type,Authorization,X-Shop-Id,Idempotency-Key,X-Requested-With,X-Platform-Admin-Key'
        );
      } else if (req.method === 'OPTIONS') {
        return res.status(403).json({ error: 'Origin not allowed.' });
      }
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    return next();
  };

  app.use('/api', corsHandler);
  app.use('/v1', corsHandler);

  // In-memory sliding-window rate limiter for auth & write routes
  const createRateLimiter = (
    maxRequests: number,
    windowMs: number,
    message: string,
    keyGenerator?: (req: express.Request) => string
  ) => {
    const buckets = new Map<string, { count: number; resetAt: number }>();
    return (req: express.Request, res: express.Response, next: express.NextFunction) => {
      const key = keyGenerator ? keyGenerator(req) : req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      if (buckets.size > 500) {
        for (const [k, b] of buckets.entries()) {
          if (b.resetAt <= now) buckets.delete(k);
        }
      }
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return next();
      }
      if (existing.count >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({ error: message });
      }
      existing.count += 1;
      return next();
    };
  };

  const getWriteRateLimitKey = (req: express.Request): string => {
    const shopHeader = typeof req.headers['x-shop-id'] === 'string' ? req.headers['x-shop-id'].trim() : '';
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    if (authHeader.startsWith('Bearer ') && authHeader.length > 10) {
      const tokenHash = crypto.createHash('sha256').update(authHeader).digest('hex').slice(0, 12);
      return `shop:${shopHeader || 'default'}:tok:${tokenHash}`;
    }
    return `shop:${shopHeader || 'default'}:ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
  };

  const authRateLimit = createRateLimiter(
    30,
    15 * 60 * 1000,
    'Too many sign-in attempts. Please wait a few minutes and try again.'
  );
  const writeRateLimit = createRateLimiter(
    240,
    60 * 1000,
    'Too many requests in a short window. Please slow down briefly.',
    getWriteRateLimitKey
  );

  let lastIdempotencySweepMs = 0;
  const maybeSweepExpiredIdempotency = () => {
    const now = Date.now();
    if (now - lastIdempotencySweepMs < 6 * 60 * 60 * 1000) return;
    lastIdempotencySweepMs = now;
    void cleanupExpiredIdempotencyKeys(30).catch(() => {});
  };

  for (const prefix of ['/api/v1', '/v1']) {
    app.use(`${prefix}/auth/login`, authRateLimit);
    app.use(`${prefix}/auth/register`, authRateLimit);
    app.use(`${prefix}/auth/change-password`, authRateLimit);
    app.use(`${prefix}/platform/auth/login`, authRateLimit);
    app.use(`${prefix}/platform/auth/claim`, authRateLimit);
    app.use(prefix, (req, res, next) => {
      if (req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE') {
        maybeSweepExpiredIdempotency();
        return writeRateLimit(req, res, next);
      }
      return next();
    });
  }

  // Health & Readiness endpoint
  const healthHandler: express.RequestHandler = async (_req, res) => {
    const dbConfigured = isDatabaseConfigured();

    if (!dbConfigured) {
      return res.status(200).json({
        ok: true,
        service: 'munshi-erp-api',
        database: 'unconfigured',
        authMode: 'password',
        multiShop: isBranchManagementAllowed(),
        message: 'Express API running. Add DATABASE_URL (Neon PostgreSQL) to activate cloud persistence.',
      });
    }

    try {
      const pool = getPool();
      const started = Date.now();
      await pool.query('SELECT 1');
      await ensureRuntimeSchema();
      return res.status(200).json({
        ok: true,
        service: 'munshi-erp-api',
        database: 'connected',
        latencyMs: Date.now() - started,
        authMode: 'password',
        multiShop: isBranchManagementAllowed(),
      });
    } catch (err) {
      console.error('Neon health check failed:', err);
      return res.status(503).json({
        ok: false,
        service: 'munshi-erp-api',
        database: 'unreachable',
        authMode: 'password',
        error: 'Unable to reach Neon PostgreSQL database.',
      });
    }
  };

  app.get('/api/v1/health', healthHandler);
  app.get('/v1/health', healthHandler);
  app.get('/api/health', healthHandler);
  app.get('/health', healthHandler);

  // Mount API v1 routers on both /api/v1 and /v1 (covers all Vercel rewrite shapes)
  for (const prefix of ['/api/v1', '/v1']) {
    app.use(prefix, authRouter);
    app.use(prefix, platformAdminRouter);
    app.use(prefix, featureRouter);
    app.use(prefix, commerceRouter);
    app.use(prefix, inventoryAdminRouter);
  }

  // Unknown API route JSON 404
  app.use(['/api', '/v1'], (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Final sanitized error handler
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error('Unhandled server error:', err);
      if (res.headersSent) return;
      res.status(500).json({ error: 'Internal server error.' });
    }
  );

  return app;
}
