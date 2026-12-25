import { Router, type NextFunction, type Response } from 'express';
import { and, desc, eq, gte, lt, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ensureRuntimeSchema, getDb, isDatabaseConfigured } from '../../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  dailyRegisters,
  dealerLoans,
  dealers,
  expenses,
  idempotencyKeys,
  inventoryLocations,
  mobileUnits,
  notifications,
  ownerCapitalEntries,
  paymentAllocations,
  payments,
  platformSettings,
  products,
  saleItems,
  sales,
  shelves,
  shopInvitations,
  shopMemberships,
  shops,
  stockAdjustments,
  stockMovements,
  supplierPaymentAllocations,
  supplierPayments,
  supplierPurchases,
  users,
} from '../../db/schema.ts';
import {
  AuthenticatedRequest,
  ensureOwnerAdminAccount,
  formatServerDate,
  formatServerTimestamp,
  getPlatformAdminEmails,
  hashPassword,
  hasValidPlatformAdminKey,
  isBranchManagementAllowed,
  isPgUniqueViolation,
  isPlatformAdminEmail,
  isStaffCreationAllowed,
  issueSessionToken,
  isValidSafeLogoUrl,
  makeId,
  makeInitials,
  requireDatabase,
  requirePlatformAdmin,
  verifyPassword,
} from '../auth.ts';
import {
  ADDON_PACKS,
  ALL_ADDON_PACK_IDS,
  ALL_FEATURE_KEYS,
  createDefaultTenantFeatureConfig,
  FEATURE_DEFINITIONS,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
  summarizeResolvedFeatures,
  type AddonPackId,
  type FeatureKey,
  type TenantFeatureConfig,
} from '../../lib/featureFlags.ts';
import {
  HARDCODED_BRANCH_STAFF_PERMISSIONS,
  HARDCODED_BRANCH_STAFF_ROLE,
  MAX_STAFF_PER_BRANCH,
} from '../../config/ownerPortal.ts';
import type { CreditPolicySettings } from '../../types/index.ts';

export const platformAdminRouter = Router();

function requireBranchManagementEnabled(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!isBranchManagementAllowed()) {
    return res.status(403).json({
      error:
        'Branch management (Create / Edit / Suspend / Delete) is currently disabled. Set "allowBranchManagement": true in owner-config.json to re-enable.',
      code: 'BRANCH_MANAGEMENT_DISABLED',
    });
  }
  return next();
}

const validPackSet = new Set<string>(ALL_ADDON_PACK_IDS);
const validFeatureSet = new Set<string>(ALL_FEATURE_KEYS);

const DEFAULT_CREDIT_POLICY: CreditPolicySettings = {
  defaultCreditLimit: 100000,
  creditExceededBehavior: 'manager_approval',
  allowNegativeInventory: false,
  largeOutstandingThreshold: 250000,
  allowExceedWithApproval: true,
  requireManagerOverrideReason: true,
  maxOverLimitPercentage: 25,
};

const claimSuperAdminSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  phone: z.string().trim().max(40).optional().default(''),
});

const superAdminLoginSchema = z.object({
  identifier: z.string().trim().min(2, 'Enter your Super Admin email or username.').max(160),
  password: z.string().min(1, 'Enter your password.').max(128),
});

const creditPolicyPatchSchema = z
  .object({
    defaultCreditLimit: z.number().int().min(0).max(500_000_000).optional(),
    creditExceededBehavior: z.enum(['block', 'manager_approval', 'owner_approval']).optional(),
    allowNegativeInventory: z.boolean().optional(),
    largeOutstandingThreshold: z.number().int().min(0).max(500_000_000).optional(),
    allowExceedWithApproval: z.boolean().optional(),
    requireManagerOverrideReason: z.boolean().optional(),
    maxOverLimitPercentage: z.number().min(0).max(200).optional(),
  })
  .optional();

const featurePatchSchema = z
  .object({
    enabledPacks: z
      .array(z.string())
      .refine((arr) => arr.every((id) => validPackSet.has(id)), {
        message: 'One or more add-on pack IDs are invalid.',
      })
      .optional(),
    overrides: z
      .record(z.string(), z.union([z.boolean(), z.null()]))
      .refine((rec) => Object.keys(rec).every((k) => validFeatureSet.has(k)), {
        message: 'One or more feature flag keys are invalid.',
      })
      .optional(),
    resetToDefaults: z.boolean().optional(),
  })
  .optional();

const logoUrlSchema = z
  .string()
  .nullable()
  .optional()
  .refine((val) => isValidSafeLogoUrl(val), {
    message: 'Logo must be a valid HTTPS URL or PNG/JPEG/WEBP image under 500KB.',
  });

const ownerProvisionSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('create'),
    name: z.string().trim().min(2, 'Owner name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Please enter a valid owner email.').max(160),
    phone: z.string().trim().max(40).optional().default(''),
    password: z.string().min(8, 'Owner password must be at least 8 characters.').max(128),
  }),
  z.object({
    mode: z.literal('link'),
    email: z.string().trim().email('Please enter a valid existing user email.').max(160),
  }),
  z.object({
    mode: z.literal('none'),
  }),
]);

const createPlatformShopSchema = z.object({
  name: z.string().trim().min(2, 'Shop name must be at least 2 characters.').max(120),
  tagline: z.string().trim().max(160).optional(),
  logoUrl: logoUrlSchema,
  address: z.string().trim().max(240).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  currency: z.enum(['PKR', 'USD', 'AED', 'SAR', 'GBP']).optional().default('PKR'),
  ntn: z.string().trim().max(80).nullable().optional(),
  taxNumber: z.string().trim().max(80).nullable().optional(),
  invoiceFooterText: z.string().trim().max(240).optional(),
  termsConditions: z.string().trim().max(500).optional(),
  status: z.enum(['active', 'suspended']).optional().default('active'),
  creditPolicy: creditPolicyPatchSchema,
  featureConfig: featurePatchSchema,
  owner: ownerProvisionSchema.optional().default({ mode: 'none' }),
});

const updatePlatformShopSchema = z.object({
  name: z.string().trim().min(2, 'Shop name must be at least 2 characters.').max(120).optional(),
  tagline: z.string().trim().max(160).nullable().optional(),
  logoUrl: logoUrlSchema,
  address: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(160).optional(),
  currency: z.enum(['PKR', 'USD', 'AED', 'SAR', 'GBP']).optional(),
  ntn: z.string().trim().max(80).nullable().optional(),
  taxNumber: z.string().trim().max(80).nullable().optional(),
  invoiceFooterText: z.string().trim().max(240).optional(),
  termsConditions: z.string().trim().max(500).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  creditPolicy: creditPolicyPatchSchema,
  featureConfig: featurePatchSchema,
});

const addShopOwnerSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('create'),
    name: z.string().trim().min(2, 'Owner name must be at least 2 characters.').max(120),
    email: z.string().trim().email('Please enter a valid owner email.').max(160),
    phone: z.string().trim().max(40).optional().default(''),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    role: z.enum(['owner', 'manager', 'sales_worker']).optional().default('owner'),
  }),
  z.object({
    mode: z.literal('link'),
    email: z.string().trim().email('Please enter a valid user email.').max(160),
    role: z.enum(['owner', 'manager', 'sales_worker']).optional().default('owner'),
  }),
]);

const updateShopMemberSchema = z.object({
  name: z.string().trim().min(2, 'Staff name must be at least 2 characters.').max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  password: z.string().min(8, 'New password must be at least 8 characters.').max(128).optional(),
  role: z.enum(['owner', 'manager', 'sales_worker']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

type AnalyticsPeriod =
  | 'today'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'all_time';

const APP_TZ_OFFSET_MS = 5 * 60 * 60 * 1000; // Asia/Karachi (UTC+5, no DST)

function getPktDateParts(d: Date = new Date()): { year: number; month: number; day: number } {
  const pkt = new Date(d.getTime() + APP_TZ_OFFSET_MS);
  return {
    year: pkt.getUTCFullYear(),
    month: pkt.getUTCMonth(),
    day: pkt.getUTCDate(),
  };
}

function pktMidnightToUtc(year: number, month: number, day: number = 1): Date {
  return new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - APP_TZ_OFFSET_MS);
}

function parsePeriodBounds(rawPeriod: unknown): {
  period: AnalyticsPeriod;
  start: Date | null;
  end: Date | null;
  label: string;
} {
  const periodStr = String(rawPeriod || 'this_month').trim().toLowerCase();
  const { year, month, day } = getPktDateParts(new Date());

  switch (periodStr) {
    case 'today': {
      const start = pktMidnightToUtc(year, month, day);
      return { period: 'today', start, end: null, label: 'Today' };
    }
    case 'last_month': {
      const start = pktMidnightToUtc(year, month - 1, 1);
      const end = pktMidnightToUtc(year, month, 1);
      return { period: 'last_month', start, end, label: 'Last Month' };
    }
    case 'last_3_months': {
      const start = pktMidnightToUtc(year, month - 2, 1);
      return { period: 'last_3_months', start, end: null, label: 'Last 3 Months' };
    }
    case 'last_6_months': {
      const start = pktMidnightToUtc(year, month - 5, 1);
      return { period: 'last_6_months', start, end: null, label: 'Last 6 Months' };
    }
    case 'all_time':
      return { period: 'all_time', start: null, end: null, label: 'All Time' };
    case 'this_month':
    default: {
      const start = pktMidnightToUtc(year, month, 1);
      return { period: 'this_month', start, end: null, label: 'This Month' };
    }
  }
}

function buildMonthBuckets(count: number = 6): Array<{ key: string; label: string; start: Date }> {
  const { year, month } = getPktDateParts(new Date());
  const buckets: Array<{ key: string; label: string; start: Date }> = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let i = count - 1; i >= 0; i -= 1) {
    const utcMonthDate = new Date(Date.UTC(year, month - i, 1));
    const y = utcMonthDate.getUTCFullYear();
    const m = utcMonthDate.getUTCMonth();
    const start = pktMidnightToUtc(y, m, 1);
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const label = `${monthNames[m]} ${y}`;
    buckets.push({ key, label, start });
  }
  return buckets;
}

function makeShopSlug(name: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36) || 'shop';
  return `${base}-${Date.now().toString(36).slice(-4)}`;
}

function buildNextFeatureConfig(
  prevConfig: TenantFeatureConfig,
  patch?: z.infer<typeof featurePatchSchema>
): TenantFeatureConfig {
  if (!patch) return prevConfig;
  if (patch.resetToDefaults) return createDefaultTenantFeatureConfig();

  const nextEnabledPacks: AddonPackId[] =
    patch.enabledPacks !== undefined
      ? Array.from(new Set(patch.enabledPacks as AddonPackId[]))
      : [...prevConfig.enabledPacks];

  const nextOverrides: Partial<Record<FeatureKey, boolean>> = { ...prevConfig.overrides };
  if (patch.overrides !== undefined) {
    for (const [k, v] of Object.entries(patch.overrides)) {
      const key = k as FeatureKey;
      if (v === null) {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = v;
      }
    }
  }

  return normalizeTenantFeatureConfig({
    planId: 'base',
    enabledPacks: nextEnabledPacks,
    overrides: nextOverrides,
    updatedAt: new Date().toISOString(),
  });
}

// ---------------------------------------------------------------------------
// 1. Public Super Admin Auth Status, First-Run Claim & Login
// ---------------------------------------------------------------------------

const replaceFailBucket = new Map<string, { count: number; resetAt: number }>();
const REPLACE_MAX_FAILURES = 5;
const REPLACE_WINDOW_MS = 15 * 60 * 1000;

function checkReplaceRateLimit(ipKey: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = replaceFailBucket.get(ipKey);
  if (!entry || now >= entry.resetAt) {
    return { allowed: true };
  }
  if (entry.count >= REPLACE_MAX_FAILURES) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true };
}

function recordReplaceFailure(ipKey: string): void {
  const now = Date.now();
  const entry = replaceFailBucket.get(ipKey);
  if (!entry || now >= entry.resetAt) {
    replaceFailBucket.set(ipKey, { count: 1, resetAt: now + REPLACE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

platformAdminRouter.get('/platform/auth/status', async (_req, res) => {
  const dbConfigured = isDatabaseConfigured();
  const recoveryKeyConfigured = Boolean((process.env.PLATFORM_ADMIN_SECRET || '').trim());
  const envAdminsConfigured = getPlatformAdminEmails().size > 0 || recoveryKeyConfigured;

  if (!dbConfigured) {
    return res.json({
      databaseConfigured: false,
      hasSuperAdmin: false,
      canClaimInitialAdmin: false,
      envAdminsConfigured,
      recoveryKeyConfigured,
    });
  }

  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.isPlatformAdmin, true));

    const hasDbSuperAdmin = Number(countRow?.count || 0) > 0;
    return res.json({
      databaseConfigured: true,
      hasSuperAdmin: hasDbSuperAdmin || envAdminsConfigured,
      canClaimInitialAdmin: !hasDbSuperAdmin,
      envAdminsConfigured,
      recoveryKeyConfigured,
    });
  } catch (err) {
    console.error('Failed to check Owner status:', err);
    return res.status(500).json({ error: 'Unable to check Owner setup status.' });
  }
});

// One-time atomic bootstrap: creates the first Super Admin account when none exists in DB
platformAdminRouter.post('/platform/auth/claim', requireDatabase, async (req, res) => {
  const parsed = claimSuperAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid Super Admin setup details.',
    });
  }

  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const now = new Date();
    const emailNorm = parsed.data.email.toLowerCase();
    const cleanName = parsed.data.name.trim();
    const cleanPhone = parsed.data.phone.trim();
    const passwordHash = await hashPassword(parsed.data.password);

    const claimedUser = await db.transaction(async (tx) => {
      // Lock/check atomically so only one initial claim can ever succeed
      await tx.execute(sql`SELECT pg_advisory_xact_lock(77420911)`);

      const [existingAdmins] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.isPlatformAdmin, true));

      if (Number(existingAdmins?.count || 0) > 0) {
        return { conflict: 'ALREADY_CLAIMED' as const };
      }

      const [existingByEmail] = await tx
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${emailNorm}`)
        .limit(1);

      if (existingByEmail) {
        // Upgrade existing account to Super Admin and set its hashed password
        await tx
          .update(users)
          .set({
            name: cleanName,
            phone: cleanPhone || existingByEmail.phone,
            passwordHash,
            isPlatformAdmin: true,
            lastLoginAt: now,
          })
          .where(eq(users.id, existingByEmail.id));

        return {
          conflict: null,
          user: {
            id: existingByEmail.id,
            name: cleanName,
            username: existingByEmail.username,
            email: existingByEmail.email,
            phone: cleanPhone || existingByEmail.phone,
            avatarInitials: makeInitials(cleanName),
            createdAt: existingByEmail.createdAt,
          },
        };
      }

      const userId = makeId('adm');
      const rawUsername =
        emailNorm
          .split('@')[0]
          .replace(/[^a-zA-Z0-9._-]/g, '')
          .slice(0, 28) || `admin_${Date.now().toString(36)}`;
      const [usernameCollision] = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.username}) = ${rawUsername.toLowerCase()}`)
        .limit(1);
      const finalUsername = usernameCollision
        ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}`
        : rawUsername;

      await tx.insert(users).values({
        id: userId,
        email: emailNorm,
        passwordHash,
        name: cleanName,
        username: finalUsername,
        phone: cleanPhone,
        avatarInitials: makeInitials(cleanName),
        isPlatformAdmin: true,
        createdAt: now,
        lastLoginAt: now,
      });

      return {
        conflict: null,
        user: {
          id: userId,
          name: cleanName,
          username: finalUsername,
          email: emailNorm,
          phone: cleanPhone,
          avatarInitials: makeInitials(cleanName),
          createdAt: now,
        },
      };
    });

    if (claimedUser.conflict === 'ALREADY_CLAIMED' || !claimedUser.user) {
      return res.status(409).json({
        error: 'A Super Admin account has already been configured. Please sign in instead.',
        code: 'SUPER_ADMIN_ALREADY_CLAIMED',
      });
    }

    const token = issueSessionToken({
      sub: claimedUser.user.id,
      email: claimedUser.user.email,
      name: claimedUser.user.name,
    });

    return res.status(201).json({
      token,
      user: {
        id: claimedUser.user.id,
        name: claimedUser.user.name,
        username: claimedUser.user.username,
        email: claimedUser.user.email,
        phone: claimedUser.user.phone,
        role: 'owner',
        status: 'active',
        joinedDate: formatServerDate(claimedUser.user.createdAt),
        avatarInitials: claimedUser.user.avatarInitials,
        permissionOverrides: {},
      },
      isPlatformAdmin: true,
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: 'Account with this email or username already exists.' });
    }
    console.error('Super Admin claim failed:', err);
    return res.status(500).json({ error: 'Unable to complete Super Admin setup.' });
  }
});

// Recovery-key-protected Super Admin replacement: removes/demotes previous Super Admins and creates a fresh one
platformAdminRouter.post('/platform/auth/replace', requireDatabase, async (req, res) => {
  const configuredSecret = (process.env.PLATFORM_ADMIN_SECRET || '').trim();
  if (!configuredSecret) {
    return res.status(503).json({
      error:
        'Super Admin recovery is not enabled yet. Set PLATFORM_ADMIN_SECRET in Settings -> Secrets first, then enter that key here.',
      code: 'RECOVERY_SECRET_NOT_CONFIGURED',
    });
  }

  const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
  const limit = checkReplaceRateLimit(clientIp);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec || 900));
    return res.status(429).json({
      error: 'Too many invalid recovery attempts. Please wait 15 minutes and try again.',
    });
  }

  if (!hasValidPlatformAdminKey(req)) {
    recordReplaceFailure(clientIp);
    return res.status(403).json({
      error: 'Invalid Recovery Key. Enter the exact PLATFORM_ADMIN_SECRET from Settings -> Secrets.',
    });
  }
  replaceFailBucket.delete(clientIp);

  const parsed = claimSuperAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid Super Admin details.',
    });
  }

  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const now = new Date();
    const emailNorm = parsed.data.email.toLowerCase();
    const cleanName = parsed.data.name.trim();
    const cleanPhone = parsed.data.phone.trim();
    const passwordHash = await hashPassword(parsed.data.password);

    const replaced = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(77420911)`);

      const existingAdmins = await tx
        .select()
        .from(users)
        .where(eq(users.isPlatformAdmin, true));

      let removedOrDemoted = 0;

      for (const oldAdmin of existingAdmins) {
        const isSameTargetEmail = oldAdmin.email.toLowerCase() === emailNorm;
        const [invRef] = await tx
          .select({ id: shopInvitations.id })
          .from(shopInvitations)
          .where(eq(shopInvitations.invitedByUserId, oldAdmin.id))
          .limit(1);
        const [memRef] = await tx
          .select({ id: shopMemberships.id })
          .from(shopMemberships)
          .where(eq(shopMemberships.userId, oldAdmin.id))
          .limit(1);

        if (!invRef && !memRef) {
          // Pure Super Admin account with no shop memberships or invitations: delete completely
          await tx.delete(users).where(eq(users.id, oldAdmin.id));
          removedOrDemoted += 1;
        } else if (!isSameTargetEmail) {
          // Preserve linked shop/invitation history while revoking Super Admin privileges
          await tx
            .update(users)
            .set({
              isPlatformAdmin: false,
              ...(!memRef ? { passwordHash: null } : {}),
            })
            .where(eq(users.id, oldAdmin.id));
          removedOrDemoted += 1;
        }
      }

      // Check if a user row still exists with the target email (e.g. had shop memberships/invitations)
      const [existingByEmail] = await tx
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${emailNorm}`)
        .limit(1);

      if (existingByEmail) {
        await tx
          .update(users)
          .set({
            name: cleanName,
            phone: cleanPhone || existingByEmail.phone,
            passwordHash,
            avatarInitials: makeInitials(cleanName),
            isPlatformAdmin: true,
            lastLoginAt: now,
          })
          .where(eq(users.id, existingByEmail.id));

        return {
          removedOrDemoted,
          user: {
            id: existingByEmail.id,
            name: cleanName,
            username: existingByEmail.username,
            email: existingByEmail.email,
            phone: cleanPhone || existingByEmail.phone,
            avatarInitials: makeInitials(cleanName),
            createdAt: existingByEmail.createdAt,
          },
        };
      }

      const userId = makeId('adm');
      const rawUsername =
        emailNorm
          .split('@')[0]
          .replace(/[^a-zA-Z0-9._-]/g, '')
          .slice(0, 28) || `admin_${Date.now().toString(36)}`;
      const [usernameCollision] = await tx
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.username}) = ${rawUsername.toLowerCase()}`)
        .limit(1);
      const finalUsername = usernameCollision
        ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}`
        : rawUsername;

      await tx.insert(users).values({
        id: userId,
        email: emailNorm,
        passwordHash,
        name: cleanName,
        username: finalUsername,
        phone: cleanPhone,
        avatarInitials: makeInitials(cleanName),
        isPlatformAdmin: true,
        createdAt: now,
        lastLoginAt: now,
      });

      return {
        removedOrDemoted,
        user: {
          id: userId,
          name: cleanName,
          username: finalUsername,
          email: emailNorm,
          phone: cleanPhone,
          avatarInitials: makeInitials(cleanName),
          createdAt: now,
        },
      };
    });

    const token = issueSessionToken({
      sub: replaced.user.id,
      email: replaced.user.email,
      name: replaced.user.name,
    });

    return res.json({
      token,
      user: {
        id: replaced.user.id,
        name: replaced.user.name,
        username: replaced.user.username,
        email: replaced.user.email,
        phone: replaced.user.phone,
        role: 'owner',
        status: 'active',
        joinedDate: formatServerDate(replaced.user.createdAt),
        avatarInitials: replaced.user.avatarInitials,
        permissionOverrides: {},
      },
      isPlatformAdmin: true,
      removedOrDemoted: replaced.removedOrDemoted,
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: 'Account with this email or username already exists.' });
    }
    console.error('Super Admin replace failed:', err);
    return res.status(500).json({ error: 'Unable to replace Super Admin account.' });
  }
});

async function fetchPlatformStockCostsByShop(db: ReturnType<typeof getDb>) {
  const [accRows, phoneRows] = await Promise.all([
    db
      .select({
        shopId: products.shopId,
        cost: sql<string>`coalesce(sum(coalesce(${inventoryLocations.quantity}, 0) * ${products.purchaseCost}), 0)`,
      })
      .from(products)
      .leftJoin(
        inventoryLocations,
        and(
          eq(inventoryLocations.productId, products.id),
          eq(inventoryLocations.shopId, products.shopId)
        )
      )
      .where(ne(products.trackingType, 'serialized'))
      .groupBy(products.shopId),
    db
      .select({
        shopId: mobileUnits.shopId,
        cost: sql<string>`coalesce(sum(${mobileUnits.purchaseCost}), 0)`,
      })
      .from(mobileUnits)
      .where(eq(mobileUnits.status, 'available'))
      .groupBy(mobileUnits.shopId),
  ]);

  const accMap = new Map(accRows.map((r) => [r.shopId, Math.round(Number(r.cost || 0))]));
  const phoneMap = new Map(phoneRows.map((r) => [r.shopId, Math.round(Number(r.cost || 0))]));

  return (shopId: string) => {
    const accessoriesCost = accMap.get(shopId) || 0;
    const phonesCost = phoneMap.get(shopId) || 0;
    return {
      accessoriesCost,
      phonesCost,
      totalStockCost: accessoriesCost + phonesCost,
    };
  };
}

// Dedicated Super Admin Sign-In
platformAdminRouter.post('/platform/auth/login', requireDatabase, async (req, res) => {
  const parsed = superAdminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Enter your Super Admin email and password.',
    });
  }

  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const identifierNorm = parsed.data.identifier.toLowerCase();

    const rows = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${identifierNorm} OR lower(${users.username}) = ${identifierNorm}`)
      .limit(1);

    const userRecord = rows[0];
    const isValid = await verifyPassword(parsed.data.password, userRecord?.passwordHash);
    if (!userRecord || !isValid) {
      return res.status(401).json({ error: 'Invalid Owner email or password.' });
    }

    const isAdmin = Boolean(userRecord.isPlatformAdmin) || isPlatformAdminEmail(userRecord.email);
    if (!isAdmin) {
      return res.status(403).json({
        error: 'Access denied. This account does not have Owner Dashboard privileges.',
        code: 'PLATFORM_ADMIN_REQUIRED',
      });
    }

    const now = new Date();
    await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, userRecord.id));

    const token = issueSessionToken({
      sub: userRecord.id,
      email: userRecord.email,
      name: userRecord.name,
    });

    return res.json({
      token,
      user: {
        id: userRecord.id,
        name: userRecord.name,
        username: userRecord.username,
        email: userRecord.email,
        phone: userRecord.phone,
        role: 'owner',
        status: 'active',
        joinedDate: formatServerDate(userRecord.createdAt),
        avatarInitials: userRecord.avatarInitials,
        permissionOverrides: {},
      },
      isPlatformAdmin: true,
    });
  } catch (err) {
    console.error('Super Admin login error:', err);
    return res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

// ---------------------------------------------------------------------------
// 2. Platform Overview & Monthly Sales Analytics
// ---------------------------------------------------------------------------

platformAdminRouter.get(
  '/platform/overview',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const { period, start, end, label } = parsePeriodBounds(req.query.period);

      const periodConditions = [eq(sales.isReversed, false)];
      if (start) periodConditions.push(gte(sales.createdAtTs, start));
      if (end) periodConditions.push(lt(sales.createdAtTs, end));

      const payConditions = [eq(payments.isReversed, false)];
      if (start) payConditions.push(gte(payments.createdAtTs, start));
      if (end) payConditions.push(lt(payments.createdAtTs, end));

      const expConditions = [eq(expenses.isReversed, false)];
      if (start) expConditions.push(gte(expenses.createdAtTs, start));
      if (end) expConditions.push(lt(expenses.createdAtTs, end));

      const buckets = buildMonthBuckets(6);
      const sixMonthStart = buckets[0].start;

      const [
        allShops,
        periodSalesRows,
        allTimeSalesRows,
        periodPaymentsRows,
        periodExpensesRows,
        dealerCountsByShop,
        staffCountsByShop,
        productCountsByShop,
        mobileCountsByShop,
        monthlySalesRows,
        monthlyPayRows,
        monthlyExpRows,
        getShopStockCost,
      ] = await Promise.all([
        db
          .select({
            id: shops.id,
            name: shops.name,
            slug: shops.slug,
            logoUrl: shops.logoUrl,
            currency: shops.currency,
            status: shops.status,
            featureConfig: shops.featureConfig,
            createdAt: shops.createdAt,
          })
          .from(shops)
          .orderBy(desc(shops.createdAt)),
        db
          .select({
            shopId: sales.shopId,
            grossSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
            outstanding: sql<string>`coalesce(sum(${sales.outstandingAmount}), 0)`,
            invoiceCount: sql<number>`count(*)::int`,
          })
          .from(sales)
          .where(and(...periodConditions))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: sales.shopId,
            grossSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
            invoiceCount: sql<number>`count(*)::int`,
          })
          .from(sales)
          .where(eq(sales.isReversed, false))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: payments.shopId,
            totalPayments: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(and(...payConditions))
          .groupBy(payments.shopId),
        db
          .select({
            shopId: expenses.shopId,
            totalExpenses: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          })
          .from(expenses)
          .where(and(...expConditions))
          .groupBy(expenses.shopId),
        db
          .select({
            shopId: dealers.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(dealers)
          .where(eq(dealers.isWalkIn, false))
          .groupBy(dealers.shopId),
        db
          .select({
            shopId: shopMemberships.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(shopMemberships)
          .where(eq(shopMemberships.status, 'active'))
          .groupBy(shopMemberships.shopId),
        db
          .select({
            shopId: products.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(products)
          .groupBy(products.shopId),
        db
          .select({
            shopId: mobileUnits.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(mobileUnits)
          .where(eq(mobileUnits.status, 'available'))
          .groupBy(mobileUnits.shopId),
        db
          .select({
            monthKey: sql<string>`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
            grossSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
            invoiceCount: sql<number>`count(*)::int`,
            activeShops: sql<number>`count(distinct ${sales.shopId})::int`,
          })
          .from(sales)
          .where(and(eq(sales.isReversed, false), gte(sales.createdAtTs, sixMonthStart)))
          .groupBy(sql`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db
          .select({
            monthKey: sql<string>`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
            paymentsCollected: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(and(eq(payments.isReversed, false), gte(payments.createdAtTs, sixMonthStart)))
          .groupBy(sql`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db
          .select({
            monthKey: sql<string>`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
            totalExpenses: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          })
          .from(expenses)
          .where(and(eq(expenses.isReversed, false), gte(expenses.createdAtTs, sixMonthStart)))
          .groupBy(sql`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        fetchPlatformStockCostsByShop(db),
      ]);

      const activeShopsCount = allShops.filter((s) => s.status === 'active').length;
      const suspendedShopsCount = allShops.length - activeShopsCount;

      const salesByMonth = new Map(monthlySalesRows.map((r) => [r.monthKey, r]));
      const payByMonth = new Map(monthlyPayRows.map((r) => [r.monthKey, Number(r.paymentsCollected || 0)]));
      const expByMonth = new Map(monthlyExpRows.map((r) => [r.monthKey, Number(r.totalExpenses || 0)]));

      // NOTE: POST /sales already records upfront cash/bank payments as rows in `payments`,
      // so `payments.amount` alone represents total cash/payments collected (never add sales.amountPaid).
      const monthlySeries = buckets.map((b) => {
        const sRow = salesByMonth.get(b.key);
        const grossSales = Number(sRow?.grossSales || 0);
        const cashCollected = payByMonth.get(b.key) || 0;
        const monthExpenses = expByMonth.get(b.key) || 0;
        return {
          monthKey: b.key,
          label: b.label,
          grossSales,
          cashCollected,
          expenses: monthExpenses,
          netCashFlow: cashCollected - monthExpenses,
          invoiceCount: Number(sRow?.invoiceCount || 0),
          activeShops: Number(sRow?.activeShops || 0),
        };
      });

      const periodMap = new Map(periodSalesRows.map((r) => [r.shopId, r]));
      const allTimeMap = new Map(allTimeSalesRows.map((r) => [r.shopId, r]));
      const periodPayMap = new Map(periodPaymentsRows.map((r) => [r.shopId, Number(r.totalPayments || 0)]));
      const periodExpMap = new Map(periodExpensesRows.map((r) => [r.shopId, Number(r.totalExpenses || 0)]));
      const dealerShopMap = new Map(dealerCountsByShop.map((r) => [r.shopId, Number(r.count || 0)]));
      const staffShopMap = new Map(staffCountsByShop.map((r) => [r.shopId, Number(r.count || 0)]));
      const productShopMap = new Map(productCountsByShop.map((r) => [r.shopId, Number(r.count || 0)]));
      const mobileShopMap = new Map(mobileCountsByShop.map((r) => [r.shopId, Number(r.count || 0)]));

      let periodGrossSales = 0;
      let periodOutstanding = 0;
      let periodInvoiceCount = 0;
      let allTimeGrossSales = 0;

      for (const r of periodSalesRows) {
        periodGrossSales += Number(r.grossSales || 0);
        periodOutstanding += Number(r.outstanding || 0);
        periodInvoiceCount += Number(r.invoiceCount || 0);
      }
      for (const r of allTimeSalesRows) {
        allTimeGrossSales += Number(r.grossSales || 0);
      }

      const periodCashCollected = periodPaymentsRows.reduce(
        (sum, r) => sum + Number(r.totalPayments || 0),
        0
      );
      const periodExpenses = periodExpensesRows.reduce(
        (sum, r) => sum + Number(r.totalExpenses || 0),
        0
      );
      const periodNetCashFlow = periodCashCollected - periodExpenses;
      const collectionRate =
        periodGrossSales > 0 ? Math.round((periodCashCollected / periodGrossSales) * 1000) / 10 : 0;

      const totalDealers = dealerCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const totalStaff = staffCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const totalProducts = productCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const totalAvailableMobiles = mobileCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);

      const topShops = allShops
        .map((s) => {
          const pRow = periodMap.get(s.id);
          const aRow = allTimeMap.get(s.id);
          const cfg = normalizeTenantFeatureConfig(s.featureConfig);
          const summary = summarizeResolvedFeatures(resolveTenantFeatures(cfg));
          const pSales = Number(pRow?.grossSales || 0);
          const pCash = periodPayMap.get(s.id) || 0;
          const pExp = periodExpMap.get(s.id) || 0;
          const stockCost = getShopStockCost(s.id);
          return {
            shopId: s.id,
            shopName: s.name,
            slug: s.slug,
            logoUrl: s.logoUrl || null,
            currency: s.currency,
            status: s.status,
            periodSales: pSales,
            periodCashCollected: pCash,
            periodExpenses: pExp,
            periodNetCashFlow: pCash - pExp,
            periodOutstanding: Number(pRow?.outstanding || 0),
            periodInvoices: Number(pRow?.invoiceCount || 0),
            allTimeSales: Number(aRow?.grossSales || 0),
            allTimeInvoices: Number(aRow?.invoiceCount || 0),
            staffCount: staffShopMap.get(s.id) || 0,
            dealerCount: dealerShopMap.get(s.id) || 0,
            productCount: productShopMap.get(s.id) || 0,
            availableMobileCount: mobileShopMap.get(s.id) || 0,
            accessoriesCost: stockCost.accessoriesCost,
            phonesCost: stockCost.phonesCost,
            totalStockCost: stockCost.totalStockCost,
            enabledPacksCount: cfg.enabledPacks.length,
            enabledFeaturesCount: summary.enabled,
            totalFeaturesCount: summary.total,
            createdAt: s.createdAt.toISOString(),
          };
        })
        .sort((a, b) => b.periodSales - a.periodSales || b.allTimeSales - a.allTimeSales);

      const totalAccessoriesCost = topShops.reduce((sum, s) => sum + s.accessoriesCost, 0);
      const totalPhonesCost = topShops.reduce((sum, s) => sum + s.phonesCost, 0);

      return res.json({
        period,
        periodLabel: label,
        allowBranchManagement: isBranchManagementAllowed(),
        kpis: {
          totalShops: allShops.length,
          activeShops: activeShopsCount,
          suspendedShops: suspendedShopsCount,
          periodGrossSales,
          periodCashCollected,
          periodOutstanding,
          periodExpenses,
          periodNetCashFlow,
          collectionRate,
          periodInvoiceCount,
          allTimeGrossSales,
          totalDealers,
          totalStaff,
          totalProducts,
          totalAvailableMobiles,
          accessoriesCost: totalAccessoriesCost,
          phonesCost: totalPhonesCost,
          totalStockCost: totalAccessoriesCost + totalPhonesCost,
        },
        monthlySeries,
        topShops,
      });
    } catch (err) {
      console.error('Failed to load platform overview:', err);
      return res.status(500).json({ error: 'Unable to load platform overview metrics.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 3. Enriched Shops Directory (backward-compatible with FeatureFlagsAdminPanel)
// ---------------------------------------------------------------------------

platformAdminRouter.get(
  '/platform/shops',
  requirePlatformAdmin,
  async (_req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();

      const { year: pktYear, month: pktMonth } = getPktDateParts(new Date());
      const thisMonthStart = pktMidnightToUtc(pktYear, pktMonth, 1);

      const [
        shopRows,
        membershipRows,
        thisMonthSalesRows,
        thisMonthPaymentsRows,
        thisMonthExpensesRows,
        allTimeSalesRows,
        dealerCounts,
        mobileCounts,
      ] = await Promise.all([
        db.select().from(shops).orderBy(desc(shops.createdAt)),
        db
          .select({
            membershipId: shopMemberships.id,
            shopId: shopMemberships.shopId,
            userId: shopMemberships.userId,
            role: shopMemberships.role,
            status: shopMemberships.status,
            displayName: shopMemberships.displayName,
            displayPhone: shopMemberships.displayPhone,
            name: users.name,
            email: users.email,
            phone: users.phone,
          })
          .from(shopMemberships)
          .innerJoin(users, eq(shopMemberships.userId, users.id)),
        db
          .select({
            shopId: sales.shopId,
            total: sql<string>`coalesce(sum(${sales.total}), 0)`,
            outstanding: sql<string>`coalesce(sum(${sales.outstandingAmount}), 0)`,
            count: sql<number>`count(*)::int`,
          })
          .from(sales)
          .where(and(eq(sales.isReversed, false), gte(sales.createdAtTs, thisMonthStart)))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: payments.shopId,
            totalPayments: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(and(eq(payments.isReversed, false), gte(payments.createdAtTs, thisMonthStart)))
          .groupBy(payments.shopId),
        db
          .select({
            shopId: expenses.shopId,
            totalExpenses: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          })
          .from(expenses)
          .where(and(eq(expenses.isReversed, false), gte(expenses.createdAtTs, thisMonthStart)))
          .groupBy(expenses.shopId),
        db
          .select({
            shopId: sales.shopId,
            total: sql<string>`coalesce(sum(${sales.total}), 0)`,
            count: sql<number>`count(*)::int`,
          })
          .from(sales)
          .where(eq(sales.isReversed, false))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: dealers.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(dealers)
          .where(eq(dealers.isWalkIn, false))
          .groupBy(dealers.shopId),
        db
          .select({
            shopId: mobileUnits.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(mobileUnits)
          .where(eq(mobileUnits.status, 'available'))
          .groupBy(mobileUnits.shopId),
        fetchPlatformStockCostsByShop(db),
      ]);

      const membersByShop = new Map<string, typeof membershipRows>();
      for (const m of membershipRows) {
        const list = membersByShop.get(m.shopId) || [];
        list.push(m);
        membersByShop.set(m.shopId, list);
      }

      const monthSalesMap = new Map(thisMonthSalesRows.map((r) => [r.shopId, r]));
      const monthPayMap = new Map(thisMonthPaymentsRows.map((r) => [r.shopId, Number(r.totalPayments || 0)]));
      const monthExpMap = new Map(thisMonthExpensesRows.map((r) => [r.shopId, Number(r.totalExpenses || 0)]));
      const allSalesMap = new Map(allTimeSalesRows.map((r) => [r.shopId, r]));
      const dealerCountMap = new Map(dealerCounts.map((r) => [r.shopId, Number(r.count || 0)]));
      const mobileCountMap = new Map(mobileCounts.map((r) => [r.shopId, Number(r.count || 0)]));

      return res.json({
        allowBranchManagement: isBranchManagementAllowed(),
        shops: shopRows.map((row) => {
          const config = normalizeTenantFeatureConfig(row.featureConfig);
          const resolved = resolveTenantFeatures(config);
          const members = membersByShop.get(row.id) || [];
          const activeMembers = members.filter((m) => m.status === 'active');
          const primaryContacts =
            activeMembers.length > 0 ? activeMembers : members;
          const mSales = monthSalesMap.get(row.id);
          const aSales = allSalesMap.get(row.id);
          const thisMonthCashCollected = monthPayMap.get(row.id) || 0;

          return {
            shopId: row.id,
            shopName: row.name,
            slug: row.slug,
            tagline: row.tagline || '',
            logoUrl: row.logoUrl || null,
            address: row.address,
            phone: row.phone,
            email: row.email,
            currency: row.currency,
            ntn: row.ntn || '',
            taxNumber: row.taxNumber || '',
            invoiceFooterText: row.invoiceFooterText,
            termsConditions: row.termsConditions,
            creditPolicy: row.creditPolicy || DEFAULT_CREDIT_POLICY,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            config,
            resolved,
            summary: summarizeResolvedFeatures(resolved),
            owners: primaryContacts.map((o) => ({
              membershipId: o.membershipId,
              userId: o.userId,
              name: (o.displayName || '').trim() || o.name,
              email: o.email,
              phone:
                o.displayPhone !== null && o.displayPhone !== undefined
                  ? o.displayPhone
                  : o.phone,
            })),
            staffCount: members.length,
            dealerCount: dealerCountMap.get(row.id) || 0,
            availableMobileCount: mobileCountMap.get(row.id) || 0,
            thisMonthSales: Number(mSales?.total || 0),
            thisMonthCashCollected,
            thisMonthExpenses: monthExpMap.get(row.id) || 0,
            thisMonthOutstanding: Number(mSales?.outstanding || 0),
            thisMonthInvoices: Number(mSales?.count || 0),
            allTimeSales: Number(aSales?.total || 0),
            allTimeInvoices: Number(aSales?.count || 0),
          };
        }),
        packs: ADDON_PACKS,
        definitions: FEATURE_DEFINITIONS,
      });
    } catch (err) {
      console.error('Failed to list platform shops:', err);
      return res.status(500).json({ error: 'Unable to load tenant shops.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 4. Single Shop Full Detail (with members + 6-month sales history)
// ---------------------------------------------------------------------------

platformAdminRouter.get(
  '/platform/shops/:shopId',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || '').trim();
      if (!shopId) {
        return res.status(400).json({ error: 'Missing shopId.' });
      }

      const [shopRow] = await db.select().from(shops).where(eq(shops.id, shopId)).limit(1);
      if (!shopRow) {
        return res.status(404).json({ error: 'Shop workspace not found.' });
      }

      const buckets = buildMonthBuckets(6);
      const [rawMembers, monthlyRows, monthlyPayRows, [totalsRow], [dealerCount], [productCount]] =
        await Promise.all([
          db
            .select({
              membershipId: shopMemberships.id,
              userId: shopMemberships.userId,
              role: shopMemberships.role,
              status: shopMemberships.status,
              joinedAt: shopMemberships.joinedAt,
              displayName: shopMemberships.displayName,
              displayPhone: shopMemberships.displayPhone,
              name: users.name,
              email: users.email,
              phone: users.phone,
              username: users.username,
            })
            .from(shopMemberships)
            .innerJoin(users, eq(shopMemberships.userId, users.id))
            .where(eq(shopMemberships.shopId, shopId))
            .orderBy(desc(shopMemberships.joinedAt)),
          db
            .select({
              monthKey: sql<string>`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
              grossSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
              invoiceCount: sql<number>`count(*)::int`,
            })
            .from(sales)
            .where(
              and(
                eq(sales.shopId, shopId),
                eq(sales.isReversed, false),
                gte(sales.createdAtTs, buckets[0].start)
              )
            )
            .groupBy(
              sql`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`
            ),
          db
            .select({
              monthKey: sql<string>`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
              paymentsCollected: sql<string>`coalesce(sum(${payments.amount}), 0)`,
            })
            .from(payments)
            .where(
              and(
                eq(payments.shopId, shopId),
                eq(payments.isReversed, false),
                gte(payments.createdAtTs, buckets[0].start)
              )
            )
            .groupBy(
              sql`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`
            ),
          db
            .select({
              allTimeSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
              allTimeInvoices: sql<number>`count(*)::int`,
            })
            .from(sales)
            .where(and(eq(sales.shopId, shopId), eq(sales.isReversed, false))),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(dealers)
            .where(and(eq(dealers.shopId, shopId), eq(dealers.isWalkIn, false))),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(products)
            .where(eq(products.shopId, shopId)),
        ]);

      const members = rawMembers.map((m) => ({
        membershipId: m.membershipId,
        userId: m.userId,
        role: m.role,
        status: m.status,
        joinedAt: m.joinedAt,
        name: (m.displayName || '').trim() || m.name,
        email: m.email,
        phone:
          m.displayPhone !== null && m.displayPhone !== undefined ? m.displayPhone : m.phone,
        username: m.username,
      }));

      const monthMap = new Map(monthlyRows.map((r) => [r.monthKey, r]));
      const monthPayMap = new Map(
        monthlyPayRows.map((r) => [r.monthKey, Number(r.paymentsCollected || 0)])
      );
      const monthlySales = buckets.map((b) => {
        const r = monthMap.get(b.key);
        return {
          monthKey: b.key,
          label: b.label,
          grossSales: Number(r?.grossSales || 0),
          cashCollected: monthPayMap.get(b.key) || 0,
          invoiceCount: Number(r?.invoiceCount || 0),
        };
      });

      const config = normalizeTenantFeatureConfig(shopRow.featureConfig);
      const resolved = resolveTenantFeatures(config);

      return res.json({
        shop: {
          shopId: shopRow.id,
          shopName: shopRow.name,
          slug: shopRow.slug,
          tagline: shopRow.tagline || '',
          logoUrl: shopRow.logoUrl || null,
          address: shopRow.address,
          phone: shopRow.phone,
          email: shopRow.email,
          currency: shopRow.currency,
          ntn: shopRow.ntn || '',
          taxNumber: shopRow.taxNumber || '',
          invoiceFooterText: shopRow.invoiceFooterText,
          termsConditions: shopRow.termsConditions,
          creditPolicy: shopRow.creditPolicy || DEFAULT_CREDIT_POLICY,
          status: shopRow.status,
          createdAt: shopRow.createdAt.toISOString(),
          updatedAt: shopRow.updatedAt.toISOString(),
          config,
          resolved,
          summary: summarizeResolvedFeatures(resolved),
          allTimeSales: Number(totalsRow?.allTimeSales || 0),
          allTimeInvoices: Number(totalsRow?.allTimeInvoices || 0),
          dealerCount: Number(dealerCount?.count || 0),
          productCount: Number(productCount?.count || 0),
        },
        members: members.map((m) => ({
          ...m,
          joinedAt: m.joinedAt.toISOString(),
        })),
        monthlySales,
      });
    } catch (err) {
      console.error('Failed to fetch platform shop detail:', err);
      return res.status(500).json({ error: 'Unable to load shop details.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 5. Create Shop Directly from Super Admin (with Logo, Owner, Modules, Credit)
// ---------------------------------------------------------------------------

platformAdminRouter.post(
  '/platform/shops',
  requirePlatformAdmin,
  requireBranchManagementEnabled,
  async (req: AuthenticatedRequest, res) => {
    const parsed = createPlatformShopSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please check the shop details and try again.',
      });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const data = parsed.data;
      const now = new Date();
      const today = formatServerDate(now);
      const nowTs = formatServerTimestamp(now, true);
      const shopId = makeId('shop');
      const slug = makeShopSlug(data.name);

      const initialFeatureConfig = buildNextFeatureConfig(
        createDefaultTenantFeatureConfig(),
        data.featureConfig
      );
      const initialCreditPolicy: CreditPolicySettings = {
        ...DEFAULT_CREDIT_POLICY,
        ...(data.creditPolicy || {}),
      };

      const ownerPasswordHash =
        data.owner.mode === 'create' ? await hashPassword(data.owner.password) : null;

      const actor = req.platformAdminActor || {
        id: 'platform-admin',
        name: 'Super Admin',
      };

      const outcome = await db.transaction(async (tx) => {
        let ownerUserId: string | null = null;
        let ownerSummary: { userId: string; name: string; email: string; phone: string } | null = null;

        if (data.owner.mode === 'create') {
          const emailNorm = data.owner.email.toLowerCase();
          const [existing] = await tx
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(${users.email}) = ${emailNorm}`)
            .limit(1);
          if (existing) {
            return {
              errorStatus: 409 as const,
              errorMessage:
                'An account with this owner email already exists. Switch to "Link Existing User" to attach them.',
            };
          }

          ownerUserId = makeId('usr');
          const rawUsername =
            emailNorm
              .split('@')[0]
              .replace(/[^a-zA-Z0-9._-]/g, '')
              .slice(0, 28) || `owner_${Date.now().toString(36)}`;
          const [usernameCheck] = await tx
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(${users.username}) = ${rawUsername.toLowerCase()}`)
            .limit(1);
          const finalUsername = usernameCheck
            ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}`
            : rawUsername;

          await tx.insert(users).values({
            id: ownerUserId,
            email: emailNorm,
            passwordHash: ownerPasswordHash,
            name: data.owner.name,
            username: finalUsername,
            phone: data.owner.phone || '',
            avatarInitials: makeInitials(data.owner.name),
            isPlatformAdmin: false,
            createdAt: now,
            lastLoginAt: now,
          });
          ownerSummary = {
            userId: ownerUserId,
            name: data.owner.name,
            email: emailNorm,
            phone: data.owner.phone || '',
          };
        } else if (data.owner.mode === 'link') {
          const emailNorm = data.owner.email.toLowerCase();
          const [existing] = await tx
            .select()
            .from(users)
            .where(sql`lower(${users.email}) = ${emailNorm}`)
            .limit(1);
          if (!existing) {
            return {
              errorStatus: 404 as const,
              errorMessage: `No existing user found with email "${emailNorm}". Switch to "Create New Owner" instead.`,
            };
          }
          ownerUserId = existing.id;
          ownerSummary = {
            userId: existing.id,
            name: existing.name,
            email: existing.email,
            phone: existing.phone,
          };
        }

        await tx.insert(shops).values({
          id: shopId,
          name: data.name,
          slug,
          tagline: data.tagline || 'Mobile Phones & Accessories Wholesale',
          logoUrl: data.logoUrl ? data.logoUrl.trim() : null,
          address: data.address || '',
          phone: data.phone || '',
          email: data.email || ownerSummary?.email || '',
          currency: data.currency || 'PKR',
          ntn: data.ntn || null,
          taxNumber: data.taxNumber || null,
          invoiceFooterText: data.invoiceFooterText || 'Thank you for your business!',
          termsConditions:
            data.termsConditions ||
            'Goods once sold can be exchanged within 7 days with original receipt.',
          creditPolicy: initialCreditPolicy,
          featureConfig: initialFeatureConfig,
          status: data.status || 'active',
          createdAt: now,
          updatedAt: now,
        });

        if (ownerUserId) {
          await tx.insert(shopMemberships).values({
            id: makeId('mem'),
            shopId,
            userId: ownerUserId,
            role: HARDCODED_BRANCH_STAFF_ROLE,
            status: 'active',
            permissionOverrides: { ...HARDCODED_BRANCH_STAFF_PERMISSIONS },
          });
        }

        // Seed essential starter data for the new shop
        await tx.insert(dealers).values({
          id: `dealer-walkin-${shopId.slice(-6)}`,
          shopId,
          isWalkIn: true,
          businessName: 'Cash Customer',
          contactPerson: 'Counter Customer',
          phone: '',
          whatsapp: '',
          address: data.address || 'Shop Counter',
          city: data.address || '',
          notes: 'Default cash counter account (no credit ledger)',
          creditLimit: 0,
          status: 'active',
          createdAt: today,
        });

        await tx.insert(shelves).values([
          {
            id: makeId('shf'),
            shopId,
            shelfNumber: 'SH-01',
            name: 'Main Display Counter',
            description: 'Fast-moving accessories and counter display',
            warehouseId: 'wh-main',
            status: 'active',
          },
          {
            id: makeId('shf'),
            shopId,
            shelfNumber: 'VLT-01',
            name: 'Mobile Phone Vault',
            description: 'Secured serialized IMEI phones and Dubai lots',
            warehouseId: 'wh-main',
            status: 'active',
          },
        ]);

        await tx.insert(categories).values([
          {
            id: makeId('cat'),
            shopId,
            name: 'Mobile Phones',
            description: 'Serialized IMEI smartphones (PTA, Non-PTA, JV)',
            status: 'active',
          },
          {
            id: makeId('cat'),
            shopId,
            name: 'Chargers & Cables',
            description: 'Fast adapters, PD cables, and car chargers',
            status: 'active',
          },
        ]);

        await tx.insert(brands).values([
          { id: makeId('brd'), shopId, name: 'Apple', status: 'active' },
          { id: makeId('brd'), shopId, name: 'Samsung', status: 'active' },
          { id: makeId('brd'), shopId, name: 'Generic', status: 'active' },
        ]);

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId,
          timestamp: nowTs,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: 'platform_admin',
          actionVerb: 'Created',
          entityType: 'Settings',
          entityId: shopId,
          summary: `Super Admin provisioned shop "${data.name}" (${initialFeatureConfig.enabledPacks.length} add-on packs)`,
        });

        return { errorStatus: null, ownerSummary };
      });

      if (outcome.errorStatus) {
        return res.status(outcome.errorStatus).json({ error: outcome.errorMessage });
      }

      const resolved = resolveTenantFeatures(initialFeatureConfig);
      return res.status(201).json({
        shop: {
          shopId,
          shopName: data.name,
          slug,
          tagline: data.tagline || 'Mobile Phones & Accessories Wholesale',
          logoUrl: data.logoUrl ? data.logoUrl.trim() : null,
          address: data.address || '',
          phone: data.phone || '',
          email: data.email || outcome.ownerSummary?.email || '',
          currency: data.currency || 'PKR',
          ntn: data.ntn || '',
          taxNumber: data.taxNumber || '',
          invoiceFooterText: data.invoiceFooterText || 'Thank you for your business!',
          termsConditions:
            data.termsConditions ||
            'Goods once sold can be exchanged within 7 days with original receipt.',
          creditPolicy: initialCreditPolicy,
          status: data.status || 'active',
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          config: initialFeatureConfig,
          resolved,
          summary: summarizeResolvedFeatures(resolved),
          owners: outcome.ownerSummary
            ? [{ membershipId: '', ...outcome.ownerSummary }]
            : [],
          staffCount: outcome.ownerSummary ? 1 : 0,
          dealerCount: 0,
          thisMonthSales: 0,
          thisMonthInvoices: 0,
          allTimeSales: 0,
          allTimeInvoices: 0,
        },
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'Shop slug or owner email already exists.' });
      }
      console.error('Super Admin create shop failed:', err);
      return res.status(500).json({ error: 'Unable to create shop workspace.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 6. Update Branch Profile, Logo, Credit Policy & Feature Flags (Always allowed for Owner;
//    status suspend/reactivate respects owner-config.json allowBranchManagement)
// ---------------------------------------------------------------------------

platformAdminRouter.patch(
  '/platform/shops/:shopId',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    const parsed = updatePlatformShopSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid branch update payload.',
      });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetShopId = String(req.params.shopId || '').trim();
      if (!targetShopId) {
        return res.status(400).json({ error: 'Missing target shopId.' });
      }

      const [existingShop] = await db
        .select()
        .from(shops)
        .where(eq(shops.id, targetShopId))
        .limit(1);

      if (!existingShop) {
        return res.status(404).json({ error: 'Branch workspace not found.' });
      }

      const data = parsed.data;
      if (
        data.status !== undefined &&
        data.status !== existingShop.status &&
        !isBranchManagementAllowed()
      ) {
        return res.status(403).json({
          error:
            'Branch suspension/reactivation is disabled in owner-config.json. Set "allowBranchManagement": true to re-enable.',
          code: 'BRANCH_MANAGEMENT_DISABLED',
        });
      }
      const now = new Date();
      const prevConfig = normalizeTenantFeatureConfig(existingShop.featureConfig);
      const nextConfig = buildNextFeatureConfig(prevConfig, data.featureConfig);
      const nextCreditPolicy: CreditPolicySettings = data.creditPolicy
        ? {
          ...(existingShop.creditPolicy || DEFAULT_CREDIT_POLICY),
          ...data.creditPolicy,
        }
        : existingShop.creditPolicy || DEFAULT_CREDIT_POLICY;

      const updateValues: Partial<typeof shops.$inferInsert> = {
        updatedAt: now,
      };
      if (data.name !== undefined) updateValues.name = data.name;
      if (data.tagline !== undefined) updateValues.tagline = data.tagline;
      if (data.logoUrl !== undefined) {
        updateValues.logoUrl = data.logoUrl && data.logoUrl.trim() ? data.logoUrl.trim() : null;
      }
      if (data.address !== undefined) updateValues.address = data.address;
      if (data.phone !== undefined) updateValues.phone = data.phone;
      if (data.email !== undefined) updateValues.email = data.email;
      if (data.currency !== undefined) updateValues.currency = data.currency;
      if (data.ntn !== undefined) updateValues.ntn = data.ntn || null;
      if (data.taxNumber !== undefined) updateValues.taxNumber = data.taxNumber || null;
      if (data.invoiceFooterText !== undefined) updateValues.invoiceFooterText = data.invoiceFooterText;
      if (data.termsConditions !== undefined) updateValues.termsConditions = data.termsConditions;
      if (data.status !== undefined) updateValues.status = data.status;
      if (data.creditPolicy !== undefined) updateValues.creditPolicy = nextCreditPolicy;
      if (data.featureConfig !== undefined) updateValues.featureConfig = nextConfig;

      await db.update(shops).set(updateValues).where(eq(shops.id, targetShopId));

      const actor = req.platformAdminActor || {
        id: 'platform-admin',
        name: 'Super Admin',
      };
      const changedSections: string[] = [];
      if (data.name !== undefined || data.logoUrl !== undefined || data.phone !== undefined) {
        changedSections.push('profile/branding');
      }
      if (data.status !== undefined && data.status !== existingShop.status) {
        changedSections.push(`status -> ${data.status}`);
      }
      if (data.featureConfig !== undefined) changedSections.push('modules/flags');
      if (data.creditPolicy !== undefined) changedSections.push('credit policy');

      await db.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: targetShopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: actor.id,
        actorName: actor.name,
        actorRole: 'platform_admin',
        actionVerb: 'Updated',
        entityType: 'Settings',
        entityId: targetShopId,
        summary: `Super Admin updated ${changedSections.join(', ') || 'shop settings'}`,
      });

      const [updated] = await db.select().from(shops).where(eq(shops.id, targetShopId)).limit(1);
      const finalConfig = normalizeTenantFeatureConfig(updated.featureConfig);
      const resolved = resolveTenantFeatures(finalConfig);

      return res.json({
        shop: {
          shopId: updated.id,
          shopName: updated.name,
          slug: updated.slug,
          tagline: updated.tagline || '',
          logoUrl: updated.logoUrl || null,
          address: updated.address,
          phone: updated.phone,
          email: updated.email,
          currency: updated.currency,
          ntn: updated.ntn || '',
          taxNumber: updated.taxNumber || '',
          invoiceFooterText: updated.invoiceFooterText,
          termsConditions: updated.termsConditions,
          creditPolicy: updated.creditPolicy || DEFAULT_CREDIT_POLICY,
          status: updated.status,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
          config: finalConfig,
          resolved,
          summary: summarizeResolvedFeatures(resolved),
        },
      });
    } catch (err) {
      console.error('Super Admin update shop failed:', err);
      return res.status(500).json({ error: 'Unable to save shop updates.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 6b. Permanently Delete Branch Workspace (Guarded by owner-config.json)
// ---------------------------------------------------------------------------

platformAdminRouter.delete(
  '/platform/shops/:shopId',
  requirePlatformAdmin,
  requireBranchManagementEnabled,
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetShopId = String(req.params.shopId || '').trim();
      if (!targetShopId) {
        return res.status(400).json({ error: 'Missing branch ID.' });
      }

      const [existingShop] = await db
        .select({ id: shops.id, name: shops.name })
        .from(shops)
        .where(eq(shops.id, targetShopId))
        .limit(1);

      if (!existingShop) {
        return res.status(404).json({ error: 'Branch workspace not found.' });
      }

      await db.transaction(async (tx) => {
        await tx.delete(paymentAllocations).where(eq(paymentAllocations.shopId, targetShopId));
        await tx
          .delete(supplierPaymentAllocations)
          .where(eq(supplierPaymentAllocations.shopId, targetShopId));
        await tx.delete(supplierPayments).where(eq(supplierPayments.shopId, targetShopId));
        await tx.delete(supplierPurchases).where(eq(supplierPurchases.shopId, targetShopId));
        await tx.delete(saleItems).where(eq(saleItems.shopId, targetShopId));
        await tx.delete(mobileUnits).where(eq(mobileUnits.shopId, targetShopId));
        await tx.delete(payments).where(eq(payments.shopId, targetShopId));
        await tx.delete(dealerLoans).where(eq(dealerLoans.shopId, targetShopId));
        await tx.delete(sales).where(eq(sales.shopId, targetShopId));
        await tx.delete(expenses).where(eq(expenses.shopId, targetShopId));
        await tx.delete(ownerCapitalEntries).where(eq(ownerCapitalEntries.shopId, targetShopId));
        await tx.delete(dailyRegisters).where(eq(dailyRegisters.shopId, targetShopId));
        await tx.delete(stockMovements).where(eq(stockMovements.shopId, targetShopId));
        await tx.delete(stockAdjustments).where(eq(stockAdjustments.shopId, targetShopId));
        await tx.delete(inventoryLocations).where(eq(inventoryLocations.shopId, targetShopId));
        await tx.delete(products).where(eq(products.shopId, targetShopId));
        await tx.delete(dealers).where(eq(dealers.shopId, targetShopId));
        await tx.delete(shelves).where(eq(shelves.shopId, targetShopId));
        await tx.delete(categories).where(eq(categories.shopId, targetShopId));
        await tx.delete(brands).where(eq(brands.shopId, targetShopId));
        await tx.delete(auditLogs).where(eq(auditLogs.shopId, targetShopId));
        await tx.delete(notifications).where(eq(notifications.shopId, targetShopId));
        await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.shopId, targetShopId));
        await tx.delete(shopInvitations).where(eq(shopInvitations.shopId, targetShopId));
        await tx.delete(shopMemberships).where(eq(shopMemberships.shopId, targetShopId));
        await tx.delete(shops).where(eq(shops.id, targetShopId));
      });

      return res.json({
        success: true,
        deletedShopId: existingShop.id,
        deletedShopName: existingShop.name,
      });
    } catch (err) {
      console.error('Owner delete branch failed:', err);
      return res.status(500).json({ error: 'Unable to delete branch workspace.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 7. Manage Branch Staff Directly from Owner Dashboard (Hardcoded MAX 1 Staff per Branch)
// ---------------------------------------------------------------------------

platformAdminRouter.post(
  '/platform/shops/:shopId/owners',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    if (!isStaffCreationAllowed()) {
      return res.status(403).json({
        error: 'Staff creation is disabled in owner-config.json (branch staff accounts are already provisioned).',
        code: 'STAFF_CREATION_DISABLED',
      });
    }

    const parsed = addShopOwnerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid branch staff details.',
      });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || '').trim();
      const [shopRow] = await db
        .select({ id: shops.id, name: shops.name })
        .from(shops)
        .where(eq(shops.id, shopId))
        .limit(1);
      if (!shopRow) {
        return res.status(404).json({ error: 'Branch workspace not found.' });
      }

      const data = parsed.data;
      const emailNorm = data.email.toLowerCase();
      const now = new Date();
      const pwHash = data.mode === 'create' ? await hashPassword(data.password) : null;

      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(77420913)`);

        // Strictly enforce hardcoded limit: MAX 1 staff account per branch (even for Owner/Admin)
        const existingBranchMembers = await tx
          .select({
            id: shopMemberships.id,
            userId: shopMemberships.userId,
          })
          .from(shopMemberships)
          .where(eq(shopMemberships.shopId, shopId));

        let userId: string;
        let userName: string;
        let userPhone: string;

        if (data.mode === 'create') {
          if (existingBranchMembers.length >= MAX_STAFF_PER_BRANCH) {
            return {
              errorStatus: 403 as const,
              errorMessage: `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Only ${MAX_STAFF_PER_BRANCH} staff account is allowed per branch. Edit or remove the existing staff account first.`,
            };
          }

          const [existing] = await tx
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(${users.email}) = ${emailNorm}`)
            .limit(1);
          if (existing) {
            return {
              errorStatus: 409 as const,
              errorMessage: 'An account with this email already exists. Use "Link Existing Account" instead.',
            };
          }

          userId = makeId('usr');
          userName = data.name;
          userPhone = data.phone || '';
          const rawUsername =
            emailNorm
              .split('@')[0]
              .replace(/[^a-zA-Z0-9._-]/g, '')
              .slice(0, 28) || `staff_${Date.now().toString(36)}`;
          const [collision] = await tx
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(${users.username}) = ${rawUsername.toLowerCase()}`)
            .limit(1);
          const finalUsername = collision
            ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}`
            : rawUsername;

          await tx.insert(users).values({
            id: userId,
            email: emailNorm,
            passwordHash: pwHash,
            name: userName,
            username: finalUsername,
            phone: userPhone,
            avatarInitials: makeInitials(userName),
            isPlatformAdmin: false,
            createdAt: now,
            lastLoginAt: now,
          });
        } else {
          const [existing] = await tx
            .select()
            .from(users)
            .where(sql`lower(${users.email}) = ${emailNorm}`)
            .limit(1);
          if (!existing) {
            return {
              errorStatus: 404 as const,
              errorMessage: `No account found for "${emailNorm}". Switch to "Create New Staff".`,
            };
          }
          userId = existing.id;
          userName = existing.name;
          userPhone = existing.phone;
        }

        const existingSameMember = existingBranchMembers.find((m) => m.userId === userId);
        if (!existingSameMember && existingBranchMembers.length >= MAX_STAFF_PER_BRANCH) {
          return {
            errorStatus: 403 as const,
            errorMessage: `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Only ${MAX_STAFF_PER_BRANCH} staff account is allowed per branch. Edit or remove the existing staff account first.`,
          };
        }

        // Hardcode branch staff role & operational permissions
        const hardcodedRole = HARDCODED_BRANCH_STAFF_ROLE;
        const hardcodedPerms = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };

        if (existingSameMember) {
          await tx
            .update(shopMemberships)
            .set({
              role: hardcodedRole,
              status: 'active',
              permissionOverrides: hardcodedPerms,
            })
            .where(eq(shopMemberships.id, existingSameMember.id));
          return {
            errorStatus: null,
            member: {
              membershipId: existingSameMember.id,
              userId,
              name: userName,
              email: emailNorm,
              phone: userPhone,
              role: hardcodedRole,
              status: 'active',
            },
          };
        }

        const membershipId = makeId('mem');
        await tx.insert(shopMemberships).values({
          id: membershipId,
          shopId,
          userId,
          role: hardcodedRole,
          status: 'active',
          permissionOverrides: hardcodedPerms,
        });

        return {
          errorStatus: null,
          member: {
            membershipId,
            userId,
            name: userName,
            email: emailNorm,
            phone: userPhone,
            role: hardcodedRole,
            status: 'active',
          },
        };
      });

      if (result.errorStatus) {
        return res.status(result.errorStatus).json({ error: result.errorMessage });
      }

      return res.status(201).json({ member: result.member });
    } catch (err) {
      console.error('Failed to add branch staff:', err);
      return res.status(500).json({ error: 'Unable to add staff account to branch.' });
    }
  }
);

platformAdminRouter.patch(
  '/platform/shops/:shopId/members/:membershipId',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    const parsed = updateShopMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid staff update payload.',
      });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || '').trim();
      const membershipId = String(req.params.membershipId || '').trim();

      const [existing] = await db
        .select()
        .from(shopMemberships)
        .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, shopId)))
        .limit(1);

      if (!existing) {
        return res.status(404).json({ error: 'Branch staff member not found.' });
      }

      const patch: Partial<typeof shopMemberships.$inferInsert> = {
        // Keep role and operational restrictions strictly hardcoded
        role: HARDCODED_BRANCH_STAFF_ROLE,
        permissionOverrides: { ...HARDCODED_BRANCH_STAFF_PERMISSIONS },
      };
      if (parsed.data.status) patch.status = parsed.data.status;
      if (parsed.data.name !== undefined) patch.displayName = parsed.data.name.trim() || null;
      if (parsed.data.phone !== undefined) patch.displayPhone = parsed.data.phone.trim();

      await db.transaction(async (tx) => {
        await tx.update(shopMemberships).set(patch).where(eq(shopMemberships.id, membershipId));

        if (parsed.data.name || parsed.data.phone !== undefined || parsed.data.password) {
          const userPatch: Partial<typeof users.$inferInsert> = {};
          if (parsed.data.name) {
            userPatch.name = parsed.data.name.trim();
            userPatch.avatarInitials = makeInitials(parsed.data.name.trim());
          }
          if (parsed.data.phone !== undefined) userPatch.phone = parsed.data.phone.trim();
          if (parsed.data.password) {
            userPatch.passwordHash = await hashPassword(parsed.data.password);
          }
          await tx.update(users).set(userPatch).where(eq(users.id, existing.userId));
        }
      });

      return res.json({ success: true });
    } catch (err) {
      console.error('Failed to update branch staff:', err);
      return res.status(500).json({ error: 'Unable to update branch staff.' });
    }
  }
);

platformAdminRouter.delete(
  '/platform/shops/:shopId/members/:membershipId',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || '').trim();
      const membershipId = String(req.params.membershipId || '').trim();

      const [existing] = await db
        .select()
        .from(shopMemberships)
        .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, shopId)))
        .limit(1);

      if (!existing) {
        return res.status(404).json({ error: 'Branch staff member not found.' });
      }

      await db
        .delete(shopMemberships)
        .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, shopId)));

      return res.json({ success: true });
    } catch (err) {
      console.error('Failed to remove branch staff:', err);
      return res.status(500).json({ error: 'Unable to remove branch staff.' });
    }
  }
);

// ---------------------------------------------------------------------------
// 8. Cross-Shop Monthly Sales & Revenue Analytics
// ---------------------------------------------------------------------------

platformAdminRouter.get(
  '/platform/sales',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const { period, start, end, label } = parsePeriodBounds(req.query.period);
      const filterShopId = String(req.query.shopId || '').trim();

      const allShops = await db
        .select({
          id: shops.id,
          name: shops.name,
          logoUrl: shops.logoUrl,
          currency: shops.currency,
          status: shops.status,
        })
        .from(shops)
        .orderBy(desc(shops.createdAt));

      const buckets = buildMonthBuckets(12);
      const twelveMonthStart = buckets[0].start;

      const seriesConditions = [eq(sales.isReversed, false), gte(sales.createdAtTs, twelveMonthStart)];
      if (filterShopId) seriesConditions.push(eq(sales.shopId, filterShopId));

      const paySeriesConditions = [eq(payments.isReversed, false), gte(payments.createdAtTs, twelveMonthStart)];
      if (filterShopId) paySeriesConditions.push(eq(payments.shopId, filterShopId));

      const expSeriesConditions = [eq(expenses.isReversed, false), gte(expenses.createdAtTs, twelveMonthStart)];
      if (filterShopId) expSeriesConditions.push(eq(expenses.shopId, filterShopId));

      const periodSaleConds = [eq(sales.isReversed, false)];
      if (start) periodSaleConds.push(gte(sales.createdAtTs, start));
      if (end) periodSaleConds.push(lt(sales.createdAtTs, end));
      if (filterShopId) periodSaleConds.push(eq(sales.shopId, filterShopId));

      const periodPayConds = [eq(payments.isReversed, false)];
      if (start) periodPayConds.push(gte(payments.createdAtTs, start));
      if (end) periodPayConds.push(lt(payments.createdAtTs, end));
      if (filterShopId) periodPayConds.push(eq(payments.shopId, filterShopId));

      const periodExpConds = [eq(expenses.isReversed, false)];
      if (start) periodExpConds.push(gte(expenses.createdAtTs, start));
      if (end) periodExpConds.push(lt(expenses.createdAtTs, end));
      if (filterShopId) periodExpConds.push(eq(expenses.shopId, filterShopId));

      const revConds = [eq(sales.isReversed, true)];
      if (start) revConds.push(gte(sales.createdAtTs, start));
      if (end) revConds.push(lt(sales.createdAtTs, end));
      if (filterShopId) revConds.push(eq(sales.shopId, filterShopId));

      const [
        monthlySalesRows,
        monthlyPayRows,
        monthlyExpRows,
        perShopSales,
        perShopPays,
        perShopExps,
        perShopReversals,
        allTimePerShop,
        staffPerShop,
        dealersPerShop,
        productsPerShop,
        mobilesPerShop,
        getShopStockCost,
      ] = await Promise.all([
        db
          .select({
            monthKey: sql<string>`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
            grossSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
            outstanding: sql<string>`coalesce(sum(${sales.outstandingAmount}), 0)`,
            invoiceCount: sql<number>`count(*)::int`,
          })
          .from(sales)
          .where(and(...seriesConditions))
          .groupBy(sql`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db
          .select({
            monthKey: sql<string>`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
            paymentsCollected: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(and(...paySeriesConditions))
          .groupBy(sql`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db
          .select({
            monthKey: sql<string>`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
            totalExpenses: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          })
          .from(expenses)
          .where(and(...expSeriesConditions))
          .groupBy(sql`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db
          .select({
            shopId: sales.shopId,
            grossSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
            outstanding: sql<string>`coalesce(sum(${sales.outstandingAmount}), 0)`,
            invoiceCount: sql<number>`count(*)::int`,
          })
          .from(sales)
          .where(and(...periodSaleConds))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: payments.shopId,
            paymentsCollected: sql<string>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(and(...periodPayConds))
          .groupBy(payments.shopId),
        db
          .select({
            shopId: expenses.shopId,
            totalExpenses: sql<string>`coalesce(sum(${expenses.amount}), 0)`,
          })
          .from(expenses)
          .where(and(...periodExpConds))
          .groupBy(expenses.shopId),
        db
          .select({
            shopId: sales.shopId,
            reversedCount: sql<number>`count(*)::int`,
            reversedTotal: sql<string>`coalesce(sum(${sales.total}), 0)`,
          })
          .from(sales)
          .where(and(...revConds))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: sales.shopId,
            allTimeSales: sql<string>`coalesce(sum(${sales.total}), 0)`,
          })
          .from(sales)
          .where(eq(sales.isReversed, false))
          .groupBy(sales.shopId),
        db
          .select({
            shopId: shopMemberships.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(shopMemberships)
          .where(eq(shopMemberships.status, 'active'))
          .groupBy(shopMemberships.shopId),
        db
          .select({
            shopId: dealers.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(dealers)
          .where(eq(dealers.isWalkIn, false))
          .groupBy(dealers.shopId),
        db
          .select({
            shopId: products.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(products)
          .groupBy(products.shopId),
        db
          .select({
            shopId: mobileUnits.shopId,
            count: sql<number>`count(*)::int`,
          })
          .from(mobileUnits)
          .where(eq(mobileUnits.status, 'available'))
          .groupBy(mobileUnits.shopId),
        fetchPlatformStockCostsByShop(db),
      ]);

      const salesMonthMap = new Map(monthlySalesRows.map((r) => [r.monthKey, r]));
      const payMonthMap = new Map(monthlyPayRows.map((r) => [r.monthKey, Number(r.paymentsCollected || 0)]));
      const expMonthMap = new Map(monthlyExpRows.map((r) => [r.monthKey, Number(r.totalExpenses || 0)]));

      const monthlySeries = buckets.map((b) => {
        const sRow = salesMonthMap.get(b.key);
        const cashCollected = payMonthMap.get(b.key) || 0;
        const monthExpenses = expMonthMap.get(b.key) || 0;
        return {
          monthKey: b.key,
          label: b.label,
          grossSales: Number(sRow?.grossSales || 0),
          cashCollected,
          expenses: monthExpenses,
          netCashFlow: cashCollected - monthExpenses,
          outstanding: Number(sRow?.outstanding || 0),
          invoiceCount: Number(sRow?.invoiceCount || 0),
        };
      });

      const saleMap = new Map(perShopSales.map((r) => [r.shopId, r]));
      const payMap = new Map(perShopPays.map((r) => [r.shopId, Number(r.paymentsCollected || 0)]));
      const expMap = new Map(perShopExps.map((r) => [r.shopId, Number(r.totalExpenses || 0)]));
      const revMap = new Map(perShopReversals.map((r) => [r.shopId, r]));
      const allTimeMap = new Map(allTimePerShop.map((r) => [r.shopId, Number(r.allTimeSales || 0)]));
      const staffMap = new Map(staffPerShop.map((r) => [r.shopId, Number(r.count || 0)]));
      const dealerMap = new Map(dealersPerShop.map((r) => [r.shopId, Number(r.count || 0)]));
      const productMap = new Map(productsPerShop.map((r) => [r.shopId, Number(r.count || 0)]));
      const mobileMap = new Map(mobilesPerShop.map((r) => [r.shopId, Number(r.count || 0)]));

      const rawBreakdown = allShops
        .filter((s) => !filterShopId || s.id === filterShopId)
        .map((s) => {
          const sRow = saleMap.get(s.id);
          const pVal = payMap.get(s.id) || 0;
          const eVal = expMap.get(s.id) || 0;
          const rRow = revMap.get(s.id);
          const grossSales = Number(sRow?.grossSales || 0);
          const cashCollected = pVal;
          const outstanding = Number(sRow?.outstanding || 0);
          const invoiceCount = Number(sRow?.invoiceCount || 0);
          const netCashFlow = cashCollected - eVal;
          const collectionRate =
            grossSales > 0 ? Math.round((cashCollected / grossSales) * 1000) / 10 : 0;
          const stockCost = getShopStockCost(s.id);
          return {
            shopId: s.id,
            shopName: s.name,
            logoUrl: s.logoUrl || null,
            currency: s.currency,
            status: s.status,
            grossSales,
            cashCollected,
            expenses: eVal,
            netCashFlow,
            collectionRate,
            revenueSharePct: 0,
            outstanding,
            invoiceCount,
            avgInvoiceValue: invoiceCount > 0 ? Math.round(grossSales / invoiceCount) : 0,
            reversedCount: Number(rRow?.reversedCount || 0),
            reversedTotal: Number(rRow?.reversedTotal || 0),
            allTimeSales: allTimeMap.get(s.id) || 0,
            staffCount: staffMap.get(s.id) || 0,
            dealerCount: dealerMap.get(s.id) || 0,
            productCount: productMap.get(s.id) || 0,
            availableMobileCount: mobileMap.get(s.id) || 0,
            accessoriesCost: stockCost.accessoriesCost,
            phonesCost: stockCost.phonesCost,
            totalStockCost: stockCost.totalStockCost,
          };
        })
        .sort((a, b) => b.grossSales - a.grossSales);

      const combinedGross = rawBreakdown.reduce((sum, r) => sum + r.grossSales, 0);
      const shopBreakdown = rawBreakdown.map((row) => ({
        ...row,
        revenueSharePct:
          combinedGross > 0 ? Math.round((row.grossSales / combinedGross) * 1000) / 10 : 0,
      }));

      const rawTotals = shopBreakdown.reduce(
        (acc, row) => ({
          grossSales: acc.grossSales + row.grossSales,
          cashCollected: acc.cashCollected + row.cashCollected,
          expenses: acc.expenses + row.expenses,
          outstanding: acc.outstanding + row.outstanding,
          invoiceCount: acc.invoiceCount + row.invoiceCount,
          reversedCount: acc.reversedCount + row.reversedCount,
          accessoriesCost: acc.accessoriesCost + row.accessoriesCost,
          phonesCost: acc.phonesCost + row.phonesCost,
          totalStockCost: acc.totalStockCost + row.totalStockCost,
        }),
        {
          grossSales: 0,
          cashCollected: 0,
          expenses: 0,
          outstanding: 0,
          invoiceCount: 0,
          reversedCount: 0,
          accessoriesCost: 0,
          phonesCost: 0,
          totalStockCost: 0,
        }
      );

      const totals = {
        ...rawTotals,
        netCashFlow: rawTotals.cashCollected - rawTotals.expenses,
        collectionRate:
          rawTotals.grossSales > 0
            ? Math.round((rawTotals.cashCollected / rawTotals.grossSales) * 1000) / 10
            : 0,
        avgInvoiceValue:
          rawTotals.invoiceCount > 0
            ? Math.round(rawTotals.grossSales / rawTotals.invoiceCount)
            : 0,
      };

      return res.json({
        period,
        periodLabel: label,
        allowBranchManagement: isBranchManagementAllowed(),
        shopId: filterShopId || null,
        totals,
        monthlySeries,
        shopBreakdown,
      });
    } catch (err) {
      console.error('Failed to load platform sales analytics:', err);
      return res.status(500).json({ error: 'Unable to load monthly sales analytics.' });
    }
  }
);

const DEMO_CONFIG_KEY = 'demo_sandbox_config';
const DEFAULT_ALLOWED_DEMO_ROLES = ['owner', 'manager', 'sales'] as const;

interface StoredDemoSandboxConfig {
  featureConfig: TenantFeatureConfig;
  allowedDemoRoles: Array<'owner' | 'manager' | 'sales'>;
  presetLabel?: string;
  updatedAt?: string;
}

function normalizeDemoSandboxConfig(raw: unknown): StoredDemoSandboxConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const featureConfig = normalizeTenantFeatureConfig(obj.featureConfig);
  const rawRoles = Array.isArray(obj.allowedDemoRoles) ? obj.allowedDemoRoles : [];
  const validRoles = Array.from(
    new Set(
      rawRoles.filter(
        (r): r is 'owner' | 'manager' | 'sales' =>
          r === 'owner' || r === 'manager' || r === 'sales'
      )
    )
  );
  return {
    featureConfig,
    allowedDemoRoles:
      validRoles.length > 0 ? validRoles : [...DEFAULT_ALLOWED_DEMO_ROLES],
    presetLabel: typeof obj.presetLabel === 'string' ? obj.presetLabel.slice(0, 80) : undefined,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };
}

async function readDemoSandboxConfig(): Promise<StoredDemoSandboxConfig> {
  if (!isDatabaseConfigured()) {
    return normalizeDemoSandboxConfig({});
  }
  await ensureRuntimeSchema();
  const db = getDb();
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, DEMO_CONFIG_KEY))
    .limit(1);
  return normalizeDemoSandboxConfig(row?.value);
}

platformAdminRouter.get('/public/demo-config', async (_req, res) => {
  try {
    const config = await readDemoSandboxConfig();
    const resolvedFeatures = resolveTenantFeatures(config.featureConfig);
    return res.json({
      ...config,
      resolvedFeatures,
    });
  } catch (err) {
    console.warn('Fallback default demo-config due to read error:', err);
    const fallback = normalizeDemoSandboxConfig({});
    return res.json({
      ...fallback,
      resolvedFeatures: resolveTenantFeatures(fallback.featureConfig),
    });
  }
});

platformAdminRouter.get(
  '/platform/demo-config',
  requireDatabase,
  requirePlatformAdmin,
  async (_req: AuthenticatedRequest, res) => {
    try {
      const config = await readDemoSandboxConfig();
      const resolvedFeatures = resolveTenantFeatures(config.featureConfig);
      return res.json({
        ...config,
        resolvedFeatures,
      });
    } catch (err) {
      console.error('Failed to read platform demo config:', err);
      return res.status(500).json({ error: 'Unable to load demo sandbox configuration.' });
    }
  }
);

const demoConfigPatchSchema = z.object({
  enabledPacks: z
    .array(z.string())
    .refine((arr) => arr.every((id) => validPackSet.has(id)), {
      message: 'One or more add-on pack IDs are invalid.',
    })
    .optional(),
  overrides: z
    .record(z.string(), z.union([z.boolean(), z.null()]))
    .refine((rec) => Object.keys(rec).every((k) => validFeatureSet.has(k)), {
      message: 'One or more feature keys are invalid.',
    })
    .optional(),
  allowedDemoRoles: z
    .array(z.enum(['owner', 'manager', 'sales']))
    .min(1, 'Select at least one demo role.')
    .optional(),
  presetLabel: z.string().trim().max(80).optional(),
});

platformAdminRouter.patch(
  '/platform/demo-config',
  requireDatabase,
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    const parsed = demoConfigPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid demo configuration payload.',
      });
    }

    try {
      const current = await readDemoSandboxConfig();
      const nextOverrides: Partial<Record<FeatureKey, boolean>> = {
        ...current.featureConfig.overrides,
      };
      if (parsed.data.overrides) {
        for (const [key, val] of Object.entries(parsed.data.overrides)) {
          if (val === null) {
            delete nextOverrides[key as FeatureKey];
          } else {
            nextOverrides[key as FeatureKey] = val;
          }
        }
      }

      const nextFeatureConfig = normalizeTenantFeatureConfig({
        plan: 'base',
        enabledPacks: parsed.data.enabledPacks ?? current.featureConfig.enabledPacks,
        overrides: nextOverrides,
      });

      const nextPayload: StoredDemoSandboxConfig = {
        featureConfig: nextFeatureConfig,
        allowedDemoRoles:
          parsed.data.allowedDemoRoles ?? current.allowedDemoRoles,
        presetLabel:
          parsed.data.presetLabel !== undefined
            ? parsed.data.presetLabel
            : current.presetLabel,
        updatedAt: formatServerTimestamp(),
      };

      await ensureRuntimeSchema();
      const db = getDb();
      await db
        .insert(platformSettings)
        .values({
          key: DEMO_CONFIG_KEY,
          value: nextPayload as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            value: nextPayload as unknown as Record<string, unknown>,
            updatedAt: new Date(),
          },
        });

      return res.json({
        ...nextPayload,
        resolvedFeatures: resolveTenantFeatures(nextPayload.featureConfig),
      });
    } catch (err) {
      console.error('Failed to update platform demo config:', err);
      return res.status(500).json({ error: 'Unable to update demo sandbox configuration.' });
    }
  }
);
