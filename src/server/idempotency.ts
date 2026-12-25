import crypto from 'node:crypto';
import type { Request } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { idempotencyKeys } from '../db/schema.ts';

export function extractIdempotencyKey(req: Request): string | null {
  const headerKey = req.headers['idempotency-key'];
  if (typeof headerKey === 'string' && headerKey.trim().length > 0) {
    return headerKey.trim().slice(0, 128);
  }
  const bodyKey =
    req.body && typeof req.body === 'object' && typeof req.body.idempotencyKey === 'string'
      ? req.body.idempotencyKey.trim()
      : '';
  return bodyKey ? bodyKey.slice(0, 128) : null;
}

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableSerialize(v)}`).join(',')}}`;
}

export function hashIdempotencyPayload(payload: unknown): string {
  return crypto.createHash('sha256').update(stableSerialize(payload ?? {})).digest('hex');
}

export interface IdempotentExecutionResult {
  status: number;
  body: Record<string, unknown>;
  replayed?: boolean;
}

/**
 * Executes a transactional write with PostgreSQL advisory-locked idempotency protection.
 * - Acquires a transaction-scoped advisory lock per (shopId, idempotencyKey) so concurrent
 *   double-submit requests serialize cleanly instead of racing past the initial lookup.
 * - Rejects key reuse with a different endpoint or payload with HTTP 409 Conflict.
 * - Replays the original response cleanly when the exact same request is retried.
 */
export async function executeIdempotent(params: {
  shopId: string;
  idempotencyKey: string | null;
  endpoint: string;
  requestBody: unknown;
  run: (tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0]) => Promise<{
    status?: number;
    body: Record<string, unknown>;
  }>;
}): Promise<IdempotentExecutionResult> {
  const db = getDb();
  const { shopId, idempotencyKey, endpoint, requestBody, run } = params;
  const reqHash = hashIdempotencyPayload(requestBody);

  return db.transaction(async (tx) => {
    if (idempotencyKey) {
      const lockScope = `idem:${shopId}:${idempotencyKey}`;
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockScope}))`);

      const existing = await tx
        .select()
        .from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.shopId, shopId), eq(idempotencyKeys.key, idempotencyKey)))
        .limit(1);

      if (existing[0]) {
        if (existing[0].endpoint !== endpoint || existing[0].requestHash !== reqHash) {
          return {
            status: 409,
            body: {
              error: 'Idempotency key was already used for a different request payload.',
              code: 'IDEMPOTENCY_CONFLICT',
            },
            replayed: false,
          };
        }
        return {
          status: existing[0].responseStatus,
          body: { ...existing[0].responseBody, _idempotentReplay: true },
          replayed: true,
        };
      }
    }

    const result = await run(tx);
    const status = result.status ?? 200;

    if (idempotencyKey && status >= 200 && status < 300) {
      await tx
        .insert(idempotencyKeys)
        .values({
          shopId,
          key: idempotencyKey,
          endpoint,
          requestHash: reqHash,
          responseStatus: status,
          responseBody: result.body,
        })
        .onConflictDoNothing();
    }

    return { status, body: result.body, replayed: false };
  });
}
