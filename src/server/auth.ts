import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { and, eq, sql } from 'drizzle-orm';
import { ensureRuntimeSchema, getDb, isDatabaseConfigured } from '../db/index.ts';
import { platformSettings, shopMemberships, shops, users } from '../db/schema.ts';
import {
  HARDCODED_BRANCH_STAFF_PERMISSIONS,
  resolveAllowBranchManagement,
  resolveAllowStaffCreation,
} from '../config/ownerPortal.ts';
import {
  ADDON_PACKS,
  FEATURE_DEFINITIONS,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
  type FeatureKey,
  type ResolvedFeatureEntry,
  type ResolvedFeatureMap,
  type TenantFeatureConfig,
} from '../lib/featureFlags.ts';
import type { UserPermissionOverrides, UserRole } from '../types/index.ts';

// Runtime-generated fallback secret when JWT_SECRET is not set in server env
const CONFIGURED_JWT_SECRET = (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) || '';
if (process.env.NODE_ENV === 'production' && CONFIGURED_JWT_SECRET.length < 32) {
  console.warn(
    '[Munshi Security] JWT_SECRET is missing or shorter than 32 characters in production. Using an ephemeral runtime secret; sessions will reset on restart until JWT_SECRET is configured.'
  );
}
const RUNTIME_JWT_SECRET = CONFIGURED_JWT_SECRET || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL = '12h';
const SCRYPT_KEY_LEN = 64;
const SCRYPT_COST = { N: 16384, r: 8, p: 1 };
const DUMMY_SALT = '00112233445566778899aabbccddeeff';

export interface SessionJwtPayload {
  sub: string; // users.id
  email: string;
  name: string;
  shopId?: string;
}

export interface ShopMembershipContext {
  membershipId: string;
  shopId: string;
  shopName: string;
  role: UserRole;
  status: 'active' | 'inactive';
  permissionOverrides: UserPermissionOverrides;
  featureConfig: TenantFeatureConfig;
  resolvedFeatures: ResolvedFeatureMap;
  isSuperAdminView?: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    email: string;
    name: string;
    username: string;
    avatarInitials: string;
    avatarUrl?: string | null;
    phone: string;
    isPlatformAdmin?: boolean;
  };
  shopCtx?: ShopMembershipContext;
  platformAdminActor?: {
    type: 'user' | 'secret_key';
    id: string;
    name: string;
    email?: string;
  };
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, SCRYPT_KEY_LEN, SCRYPT_COST, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyPassword(password: string, storedHash?: string | null): Promise<boolean> {
  return new Promise((resolve) => {
    if (!storedHash || !storedHash.startsWith('scrypt$')) {
      // Constant-time dummy derivation to avoid timing differences for non-existent/unmigrated accounts
      crypto.scrypt(password, DUMMY_SALT, SCRYPT_KEY_LEN, SCRYPT_COST, () => resolve(false));
      return;
    }

    const parts = storedHash.split('$');
    if (parts.length !== 3) {
      crypto.scrypt(password, DUMMY_SALT, SCRYPT_KEY_LEN, SCRYPT_COST, () => resolve(false));
      return;
    }

    const [, salt, expectedHex] = parts;
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (expectedBuf.length !== SCRYPT_KEY_LEN) {
      resolve(false);
      return;
    }

    crypto.scrypt(password, salt, SCRYPT_KEY_LEN, SCRYPT_COST, (err, derivedKey) => {
      if (err || derivedKey.length !== expectedBuf.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(derivedKey, expectedBuf));
    });
  });
}

export function issueSessionToken(payload: SessionJwtPayload): string {
  return jwt.sign(payload, RUNTIME_JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: TOKEN_TTL,
  });
}

export function verifySessionToken(token: string): SessionJwtPayload {
  const decoded = jwt.verify(token, RUNTIME_JWT_SECRET, { algorithms: ['HS256'] });
  if (!decoded || typeof decoded !== 'object' || typeof decoded.sub !== 'string') {
    throw new Error('Malformed session token.');
  }
  return decoded as SessionJwtPayload;
}

export function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

const APP_TIMEZONE = (process.env.APP_TIMEZONE || 'Asia/Karachi').trim() || 'Asia/Karachi';

function extractZonedParts(date: Date): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  second: string;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    const parts = formatter.formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return {
      year: get('year'),
      month: get('month'),
      day: get('day'),
      hour: get('hour') === '24' ? '00' : get('hour'),
      minute: get('minute'),
      second: get('second'),
    };
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      year: String(date.getFullYear()),
      month: pad(date.getMonth() + 1),
      day: pad(date.getDate()),
      hour: pad(date.getHours()),
      minute: pad(date.getMinutes()),
      second: pad(date.getSeconds()),
    };
  }
}

export function formatServerTimestamp(date: Date = new Date(), withSeconds = false): string {
  const p = extractZonedParts(date);
  return withSeconds
    ? `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`
    : `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function formatServerDate(date: Date = new Date()): string {
  const p = extractZonedParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/**
 * Preserves a valid client business timestamp (e.g. from offline sync or post-closing next-day drawer routing)
 * when formatted as `YYYY-MM-DD HH:mm(:ss)`, falling back to shop-timezone server time otherwise.
 */
export function resolveBusinessTimestamp(
  requested: unknown,
  fallbackDate: Date = new Date()
): string {
  if (typeof requested === 'string') {
    const trimmed = requested.trim();
    if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
      return trimmed.slice(0, 16);
    }
  }
  return formatServerTimestamp(fallbackDate);
}

export function isBranchManagementAllowed(): boolean {
  return resolveAllowBranchManagement(process.env.ALLOW_BRANCH_MANAGEMENT);
}

export function isStaffCreationAllowed(): boolean {
  return resolveAllowStaffCreation(process.env.ALLOW_STAFF_CREATION);
}

export function getDefaultOwnerAdminConfig(): {
  email: string;
  password: string;
  name: string;
} {
  const firstAllowlisted = Array.from(getPlatformAdminEmails())[0];
  const email = (
    process.env.OWNER_ADMIN_EMAIL ||
    firstAllowlisted ||
    'afridi.communication@gmail.com'
  )
    .trim()
    .toLowerCase();
  const password = (process.env.OWNER_ADMIN_PASSWORD || 'Password@123!').trim();
  const name = (process.env.OWNER_ADMIN_NAME || 'Afridi Communication').trim() || 'Afridi Communication';
  return { email, password, name };
}

const OWNER_BOOTSTRAP_SETTING_KEY = 'owner_admin_credentials_v1';
let _ownerAdminEnsuredEmail: string | null = null;
let _ownerAdminEnsurePromise: Promise<void> | null = null;

/**
 * Idempotently provisions the default Owner Dashboard account (afridi.communication@gmail.com)
 * once per database. After initial bootstrap, subsequent Owner password changes are preserved
 * unless `force` is explicitly set (e.g. via `npm run owner:sync`).
 */
export async function ensureOwnerAdminAccount(options?: { force?: boolean }): Promise<void> {
  if (!isDatabaseConfigured()) return;
  const force = Boolean(options?.force);
  const { email: targetEmail, password: targetPassword, name: targetName } =
    getDefaultOwnerAdminConfig();

  if (!force && _ownerAdminEnsuredEmail === targetEmail) {
    return;
  }

  if (!force && _ownerAdminEnsurePromise) {
    return _ownerAdminEnsurePromise;
  }

  const run = (async () => {
    await ensureRuntimeSchema();
    const db = getDb();

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(77420912)`);

      if (!force) {
        const [marker] = await tx
          .select({ value: platformSettings.value })
          .from(platformSettings)
          .where(eq(platformSettings.key, OWNER_BOOTSTRAP_SETTING_KEY))
          .limit(1);

        const syncedEmail =
          marker?.value && typeof marker.value === 'object' && typeof marker.value.email === 'string'
            ? marker.value.email.trim().toLowerCase()
            : '';

        if (syncedEmail === targetEmail) {
          const [existingAdmin] = await tx
            .select({ id: users.id, isPlatformAdmin: users.isPlatformAdmin })
            .from(users)
            .where(sql`lower(${users.email}) = ${targetEmail}`)
            .limit(1);
          if (existingAdmin?.isPlatformAdmin) {
            return;
          }
        }
      }

      const passwordHash = await hashPassword(targetPassword);
      const now = new Date();

      // Revoke platform-admin privileges from legacy/previous admin emails so only the configured owner manages the dashboard
      await tx
        .update(users)
        .set({ isPlatformAdmin: false })
        .where(and(eq(users.isPlatformAdmin, true), sql`lower(${users.email}) <> ${targetEmail}`));

      const [existingTarget] = await tx
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${targetEmail}`)
        .limit(1);

      if (existingTarget) {
        await tx
          .update(users)
          .set({
            name: existingTarget.name?.trim() || targetName,
            passwordHash,
            isPlatformAdmin: true,
          })
          .where(eq(users.id, existingTarget.id));
      } else {
        const baseUsername =
          targetEmail
            .split('@')[0]
            .replace(/[^a-zA-Z0-9._-]/g, '')
            .slice(0, 28) || 'owner_admin';
        const [collision] = await tx
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.username}) = ${baseUsername.toLowerCase()}`)
          .limit(1);
        const finalUsername = collision
          ? `${baseUsername}_${Math.random().toString(36).slice(2, 5)}`
          : baseUsername;

        await tx.insert(users).values({
          id: makeId('own'),
          email: targetEmail,
          passwordHash,
          name: targetName,
          username: finalUsername,
          phone: '',
          avatarInitials: makeInitials(targetName),
          isPlatformAdmin: true,
          createdAt: now,
          lastLoginAt: now,
        });
      }

      await tx
        .insert(platformSettings)
        .values({
          key: OWNER_BOOTSTRAP_SETTING_KEY,
          value: {
            email: targetEmail,
            syncedAt: now.toISOString(),
          },
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            value: {
              email: targetEmail,
              syncedAt: now.toISOString(),
            },
            updatedAt: now,
          },
        });
    });

    _ownerAdminEnsuredEmail = targetEmail;
  })();

  if (!force) {
    _ownerAdminEnsurePromise = run.finally(() => {
      _ownerAdminEnsurePromise = null;
    });
    return _ownerAdminEnsurePromise;
  }

  return run;
}

// ---------------------------------------------------------------------------
// Owner Dashboard Governance (Separated from Branch Staff Roles)
// ---------------------------------------------------------------------------

export function getPlatformAdminEmails(): Set<string> {
  return new Set(
    (process.env.PLATFORM_ADMIN_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isPlatformAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const allowlist = getPlatformAdminEmails();
  return allowlist.has(email.trim().toLowerCase());
}

export function hasValidPlatformAdminKey(req: Request): boolean {
  const configuredSecret = (process.env.PLATFORM_ADMIN_SECRET || '').trim();
  if (!configuredSecret) return false;

  const providedHeader = req.headers['x-platform-admin-key'];
  const provided =
    typeof providedHeader === 'string'
      ? providedHeader.trim()
      : Array.isArray(providedHeader)
        ? (providedHeader[0] || '').trim()
        : '';
  if (!provided) return false;

  const expectedDigest = crypto.createHash('sha256').update(configuredSecret).digest();
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

const MAX_LOGO_DATA_URL_LENGTH = 700_000;

/**
 * Validates shop logo URLs to prevent XSS/script vectors.
 * Allows empty/null, valid https:// URLs, or base64 raster data URLs (PNG/JPEG/WEBP).
 */
export function isValidSafeLogoUrl(raw?: string | null): boolean {
  if (raw === undefined || raw === null) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_LOGO_DATA_URL_LENGTH) return false;

  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export function isRequestPlatformAdmin(req: AuthenticatedRequest): boolean {
  if (hasValidPlatformAdminKey(req)) return true;
  if (req.authUser?.isPlatformAdmin) return true;
  if (req.authUser && isPlatformAdminEmail(req.authUser.email)) return true;
  return false;
}

export async function requirePlatformAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error: 'Neon PostgreSQL database is not configured yet. Set DATABASE_URL in server secrets.',
      code: 'DB_UNCONFIGURED',
    });
  }

  // Path 1: Valid server-side Platform Admin key header
  if (hasValidPlatformAdminKey(req)) {
    req.platformAdminActor = {
      type: 'secret_key',
      id: 'platform-admin-key',
      name: 'Platform Admin',
    };
    return next();
  }

  // Path 2: Authenticated user with DB is_platform_admin flag OR email in PLATFORM_ADMIN_EMAILS
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(403).json({
      error: 'Forbidden: Owner privileges are required to access this dashboard.',
      code: 'PLATFORM_ADMIN_REQUIRED',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(403).json({
      error: 'Forbidden: Owner privileges are required to access this dashboard.',
      code: 'PLATFORM_ADMIN_REQUIRED',
    });
  }

  let claims: SessionJwtPayload;
  try {
    claims = verifySessionToken(token);
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Session expired or invalid token.' });
  }

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const [userRow] = await db.select().from(users).where(eq(users.id, claims.sub)).limit(1);
    const isAdmin = Boolean(userRow && (userRow.isPlatformAdmin || isPlatformAdminEmail(userRow.email)));
    if (!userRow || !isAdmin) {
      return res.status(403).json({
        error: 'Forbidden: Owner Dashboard privileges are required for this action.',
        code: 'PLATFORM_ADMIN_REQUIRED',
      });
    }

    req.authUser = {
      id: userRow.id,
      email: userRow.email,
      name: userRow.name,
      username: userRow.username,
      avatarInitials: userRow.avatarInitials,
      avatarUrl: userRow.avatarUrl,
      phone: userRow.phone,
      isPlatformAdmin: true,
    };
    req.platformAdminActor = {
      type: 'user',
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
    };
    return next();
  } catch (err) {
    console.error('Platform admin DB auth check failed:', err);
    return res.status(503).json({ error: 'Database temporarily unavailable. Please retry.' });
  }
}

export function requireDatabase(_req: Request, res: Response, next: NextFunction) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error: 'Neon PostgreSQL database is not configured yet. Set DATABASE_URL in server secrets.',
      code: 'DB_UNCONFIGURED',
    });
  }
  return next();
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error: 'Neon PostgreSQL database is not configured yet. Set DATABASE_URL in server secrets.',
      code: 'DB_UNCONFIGURED',
    });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing Bearer token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty Bearer token.' });
  }

  let claims: SessionJwtPayload;
  try {
    claims = verifySessionToken(token);
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Session expired or invalid token.' });
  }

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const [userRow] = await db.select().from(users).where(eq(users.id, claims.sub)).limit(1);

    if (!userRow) {
      return res.status(401).json({ error: 'Unauthorized: User account no longer exists.' });
    }

    req.authUser = {
      id: userRow.id,
      email: userRow.email,
      name: userRow.name,
      username: userRow.username,
      avatarInitials: userRow.avatarInitials,
      avatarUrl: userRow.avatarUrl,
      phone: userRow.phone,
      isPlatformAdmin: Boolean(userRow.isPlatformAdmin) || isPlatformAdminEmail(userRow.email),
    };

    // Pass claimed shopId forward as fallback if header is omitted
    if (!req.headers['x-shop-id'] && claims.shopId) {
      req.headers['x-shop-id'] = claims.shopId;
    }

    return next();
  } catch (err) {
    console.error('Auth user lookup failed:', err);
    return res.status(503).json({ error: 'Database temporarily unavailable. Please retry.' });
  }
}

export async function requireShopContext(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }

  const requestedShopId = String(req.headers['x-shop-id'] || '').trim();
  if (!requestedShopId) {
    return res.status(400).json({ error: 'Missing active shop workspace (X-Shop-Id header).' });
  }

  try {
    const db = getDb();
    const isAdmin = isRequestPlatformAdmin(req);

    const rows = await db
      .select({
        membershipId: shopMemberships.id,
        shopId: shopMemberships.shopId,
        shopName: shops.name,
        shopStatus: shops.status,
        featureConfig: shops.featureConfig,
        role: shopMemberships.role,
        status: shopMemberships.status,
        permissionOverrides: shopMemberships.permissionOverrides,
      })
      .from(shopMemberships)
      .innerJoin(shops, eq(shopMemberships.shopId, shops.id))
      .where(
        and(
          eq(shopMemberships.shopId, requestedShopId),
          eq(shopMemberships.userId, req.authUser.id)
        )
      )
      .limit(1);

    const membership = rows[0];
    if (!membership) {
      // Allow authenticated Super Admin one-click inspection into any shop POS without creating fake memberships
      if (isAdmin) {
        const [targetShop] = await db
          .select({
            id: shops.id,
            name: shops.name,
            status: shops.status,
            featureConfig: shops.featureConfig,
          })
          .from(shops)
          .where(eq(shops.id, requestedShopId))
          .limit(1);

        if (!targetShop) {
          return res.status(404).json({ error: 'Target shop workspace not found.' });
        }

        const featureConfig = normalizeTenantFeatureConfig(targetShop.featureConfig);
        const resolvedFeatures = resolveTenantFeatures(featureConfig);

        req.shopCtx = {
          membershipId: `superadmin-view-${targetShop.id}`,
          shopId: targetShop.id,
          shopName: targetShop.name,
          role: 'owner',
          status: 'active',
          permissionOverrides: {
            canReceivePayments: true,
            canAdjustInventory: true,
            canViewProfit: true,
            canOverrideCreditLimit: true,
            canDeleteOrReverse: true,
          },
          featureConfig,
          resolvedFeatures,
          isSuperAdminView: true,
        };
        return next();
      }

      return res.status(403).json({ error: 'Forbidden: You do not belong to this shop workspace.' });
    }
    if (membership.status !== 'active' && !isAdmin) {
      return res.status(403).json({ error: 'Forbidden: Your staff account in this shop is inactive.' });
    }
    if (membership.shopStatus !== 'active' && !isAdmin) {
      return res.status(403).json({
        error: 'This branch workspace is currently suspended. Contact the Owner for reactivation.',
        code: 'SHOP_SUSPENDED',
      });
    }

    const featureConfig = normalizeTenantFeatureConfig(membership.featureConfig);
    const resolvedFeatures = resolveTenantFeatures(featureConfig);

    const resolvedRole = membership.role as UserRole;
    const effectivePermissions: UserPermissionOverrides =
      resolvedRole === 'sales_worker'
        ? { ...HARDCODED_BRANCH_STAFF_PERMISSIONS }
        : membership.permissionOverrides || {};

    req.shopCtx = {
      membershipId: membership.membershipId,
      shopId: membership.shopId,
      shopName: membership.shopName,
      role: resolvedRole,
      status: membership.status as 'active' | 'inactive',
      permissionOverrides: effectivePermissions,
      featureConfig,
      resolvedFeatures,
      isSuperAdminView: false,
    };

    return next();
  } catch (err) {
    console.error('Shop context lookup failed:', err);
    return res.status(500).json({ error: 'Unable to verify shop workspace access.' });
  }
}

// ---------------------------------------------------------------------------
// Backend Feature Flag Enforcement (Separated from User RBAC)
// ---------------------------------------------------------------------------

export function buildFeatureRestrictedPayload(entry: ResolvedFeatureEntry) {
  const def = FEATURE_DEFINITIONS[entry.key];
  const reqPack = entry.requiredPackId ? ADDON_PACKS[entry.requiredPackId] : undefined;
  const isLocked = entry.state === 'locked';

  return {
    error: isLocked
      ? `${def.name} requires the "${reqPack?.name || 'Add-On'}" pack on this shop's subscription.`
      : `${def.name} is currently disabled for this shop workspace.`,
    code: isLocked ? 'FEATURE_UPGRADE_REQUIRED' : 'FEATURE_DISABLED',
    featureKey: entry.key,
    featureName: def.name,
    state: entry.state,
    reason: entry.reason,
    requiredPackId: entry.requiredPackId,
    requiredPackName: reqPack?.name,
    blockedByDependency: entry.blockedByDependency,
  };
}

export function isShopFeatureEnabled(ctx: ShopMembershipContext, key: FeatureKey): boolean {
  return ctx.resolvedFeatures[key]?.state === 'enabled';
}

export function getFeatureRestriction(
  resolvedFeatures: ResolvedFeatureMap,
  key: FeatureKey
): { status: 403; body: ReturnType<typeof buildFeatureRestrictedPayload> } | null {
  const entry = resolvedFeatures[key];
  if (!entry || entry.state === 'enabled') return null;
  return {
    status: 403,
    body: buildFeatureRestrictedPayload(entry),
  };
}

export function requireFeature(key: FeatureKey) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const ctx = req.shopCtx;
    if (!ctx) {
      return res.status(400).json({ error: 'Missing active shop workspace context.' });
    }
    const restriction = getFeatureRestriction(ctx.resolvedFeatures, key);
    if (restriction) {
      return res.status(restriction.status).json(restriction.body);
    }
    return next();
  };
}

export function requireAnyFeature(keys: readonly FeatureKey[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const ctx = req.shopCtx;
    if (!ctx) {
      return res.status(400).json({ error: 'Missing active shop workspace context.' });
    }
    let firstLocked: ResolvedFeatureEntry | undefined;
    let firstDisabled: ResolvedFeatureEntry | undefined;
    for (const key of keys) {
      const entry = ctx.resolvedFeatures[key];
      if (entry?.state === 'enabled') {
        return next();
      }
      if (entry?.state === 'locked' && !firstLocked) firstLocked = entry;
      if (entry?.state === 'disabled' && !firstDisabled) firstDisabled = entry;
    }
    const chosen = firstLocked || firstDisabled;
    if (chosen) {
      return res.status(403).json(buildFeatureRestrictedPayload(chosen));
    }
    return next();
  };
}

// ---------------------------------------------------------------------------
// User-Level Role & Permission Helpers (Independent of Feature Availability)
// ---------------------------------------------------------------------------

export function canViewFinancials(ctx: ShopMembershipContext): boolean {
  return ctx.role === 'owner' || ctx.role === 'manager';
}

export function canViewProfit(ctx: ShopMembershipContext): boolean {
  // Hardcoded restriction: branch staff (sales_worker) can never view profit, COGS, or purchase costs
  if (ctx.role === 'sales_worker') return false;
  if (ctx.role === 'owner' || ctx.role === 'manager') return true;
  return Boolean(ctx.permissionOverrides.canViewProfit);
}

export function canReverseTransactions(ctx: ShopMembershipContext): boolean {
  if (ctx.role === 'owner') return true;
  if (ctx.role === 'manager') return Boolean(ctx.permissionOverrides.canDeleteOrReverse ?? true);
  return false;
}

export function canAdjustInventory(ctx: ShopMembershipContext): boolean {
  if (ctx.role === 'owner' || ctx.role === 'manager') return true;
  return Boolean(ctx.permissionOverrides.canAdjustInventory);
}

export function canReceivePayments(ctx: ShopMembershipContext): boolean {
  if (ctx.role === 'owner' || ctx.role === 'manager') return true;
  return ctx.permissionOverrides.canReceivePayments !== false;
}

export function canOverrideCreditLimit(ctx: ShopMembershipContext): boolean {
  if (ctx.role === 'owner' || ctx.role === 'manager') return true;
  return Boolean(ctx.permissionOverrides.canOverrideCreditLimit);
}

export function canManageDealers(ctx: ShopMembershipContext): boolean {
  return ctx.role === 'owner' || ctx.role === 'manager';
}

export function canDisburseLoans(ctx: ShopMembershipContext): boolean {
  return ctx.role === 'owner' || ctx.role === 'manager';
}

export function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; cause?: { code?: string } };
  return e.code === '23505' || e.cause?.code === '23505';
}

export function redactCost<T extends { purchaseCost?: number }>(
  item: T,
  ctx: ShopMembershipContext
): T {
  if (canViewProfit(ctx)) return item;
  return { ...item, purchaseCost: 0 };
}
