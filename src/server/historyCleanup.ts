import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { auditLogs, notifications } from '../db/schema.ts';
import type { MunshiDb } from '../db/index.ts';

type DbExecutor = Pick<MunshiDb, 'select' | 'delete'>;

function escapeLikePattern(token: string): string {
  return `%${token.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

/**
 * Permanently removes audit log entries and notifications associated with deleted
 * records inside a shop workspace using indexed SQL deletes (never loading full history into RAM).
 */
export async function purgeHistoryForTokens(
  tx: DbExecutor,
  shopId: string,
  tokens: Array<string | null | undefined>
): Promise<void> {
  const cleanTokens = Array.from(
    new Set(
      tokens
        .map((t) => (t || '').trim())
        .filter((t) => t.length >= 3)
    )
  ).slice(0, 50);
  if (cleanTokens.length === 0) return;

  await tx
    .delete(auditLogs)
    .where(and(eq(auditLogs.shopId, shopId), inArray(auditLogs.entityId, cleanTokens)));

  const likePatterns = cleanTokens.map(escapeLikePattern);
  const auditConditions = likePatterns.map(
    (pat) =>
      sql`(coalesce(${auditLogs.summary}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${auditLogs.beforeState}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${auditLogs.afterState}, '') ILIKE ${pat} ESCAPE '\\')`
  );
  if (auditConditions.length > 0) {
    await tx
      .delete(auditLogs)
      .where(and(eq(auditLogs.shopId, shopId), or(...auditConditions)));
  }

  const notifConditions = likePatterns.map(
    (pat) =>
      sql`(coalesce(${notifications.linkUrl}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${notifications.title}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${notifications.message}, '') ILIKE ${pat} ESCAPE '\\')`
  );
  if (notifConditions.length > 0) {
    await tx
      .delete(notifications)
      .where(and(eq(notifications.shopId, shopId), or(...notifConditions)));
  }
}
