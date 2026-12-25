import { Router } from 'express';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ensureRuntimeSchema, getDb, isDatabaseConfigured } from '../../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  dealers,
  shelves,
  shopInvitations,
  shopMemberships,
  shops,
  users,
} from '../../db/schema.ts';
import {
  AuthenticatedRequest,
  canViewFinancials,
  ensureOwnerAdminAccount,
  formatServerDate,
  formatServerTimestamp,
  getFeatureRestriction,
  hashPassword,
  isBranchManagementAllowed,
  isPgUniqueViolation,
  isPlatformAdminEmail,
  isRequestPlatformAdmin,
  isStaffCreationAllowed,
  issueSessionToken,
  makeId,
  makeInitials,
  requireAuth,
  requireDatabase,
  requireFeature,
  requireShopContext,
  verifyPassword,
} from '../auth.ts';
import { resolveTenantFeatures, createDefaultTenantFeatureConfig, normalizeTenantFeatureConfig } from '../../lib/featureFlags.ts';
import {
  HARDCODED_BRANCH_STAFF_PERMISSIONS,
  HARDCODED_BRANCH_STAFF_ROLE,
  MAX_STAFF_PER_BRANCH,
} from '../../config/ownerPortal.ts';
import { purgeHistoryForTokens } from '../historyCleanup.ts';
import type { UserPermissionOverrides, UserRole } from '../../types/index.ts';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{3,32}$/, 'Username must be 3 to 32 letters, numbers, dots, hyphens, or underscores.')
    .optional(),
  phone: z.string().trim().max(40).optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  shopName: z.string().trim().min(2).max(120).optional(),
  shopCity: z.string().trim().max(80).optional().default(''),
});

const passwordLoginSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
  password: z.string().min(1).max(128),
  preferredShopId: z.string().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

const createShopSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(240).optional().default(''),
  tagline: z.string().trim().max(160).optional(),
});

const inviteEmployeeSchema = z.object({
  email: z.string().trim().email().max(160),
  name: z.string().trim().min(1).max(120).optional().default(''),
  username: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(40).optional().default(''),
  password: z.string().min(8, 'Initial password must be at least 8 characters.').max(128).optional(),
  role: z.enum(['owner', 'manager', 'sales_worker']),
  permissionOverrides: z
    .object({
      canReceivePayments: z.boolean().optional(),
      canAdjustInventory: z.boolean().optional(),
      canViewProfit: z.boolean().optional(),
      canOverrideCreditLimit: z.boolean().optional(),
      canDeleteOrReverse: z.boolean().optional(),
    })
    .optional()
    .default({}),
});

const updateEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(['owner', 'manager', 'sales_worker']).optional(),
  status: z.enum(['active', 'inactive']).optional(),
  password: z.string().min(8, 'New password must be at least 8 characters.').max(128).optional(),
  permissionOverrides: z
    .object({
      canReceivePayments: z.boolean().optional(),
      canAdjustInventory: z.boolean().optional(),
      canViewProfit: z.boolean().optional(),
      canOverrideCreditLimit: z.boolean().optional(),
      canDeleteOrReverse: z.boolean().optional(),
    })
    .optional(),
});

async function loadUserWorkspaces(userId: string, email: string) {
  const db = getDb();

  const membershipRows = await db
    .select({
      membershipId: shopMemberships.id,
      shopId: shops.id,
      shopName: shops.name,
      slug: shops.slug,
      role: shopMemberships.role,
      status: shopMemberships.status,
      permissionOverrides: shopMemberships.permissionOverrides,
      currency: shops.currency,
      city: shops.address,
      shopStatus: shops.status,
      featureConfig: shops.featureConfig,
    })
    .from(shopMemberships)
    .innerJoin(shops, eq(shopMemberships.shopId, shops.id))
    .where(
      and(
        eq(shopMemberships.userId, userId),
        eq(shopMemberships.status, 'active'),
        eq(shops.status, 'active')
      )
    );

  const invitationRows = await db
    .select({
      id: shopInvitations.id,
      shopId: shopInvitations.shopId,
      shopName: shops.name,
      email: shopInvitations.email,
      name: shopInvitations.name,
      role: shopInvitations.role,
      status: shopInvitations.status,
      expiresAt: shopInvitations.expiresAt,
      createdAt: shopInvitations.createdAt,
    })
    .from(shopInvitations)
    .innerJoin(shops, eq(shopInvitations.shopId, shops.id))
    .where(
      and(
        sql`lower(${shopInvitations.email}) = ${email.toLowerCase()}`,
        eq(shopInvitations.status, 'pending')
      )
    )
    .orderBy(desc(shopInvitations.createdAt));

  const featureConfigByShopId = new Map<string, ReturnType<typeof normalizeTenantFeatureConfig>>();
  for (const m of membershipRows) {
    featureConfigByShopId.set(m.shopId, normalizeTenantFeatureConfig(m.featureConfig));
  }

  return {
    shops: membershipRows.map((m) => {
      const role = m.role as UserRole;
      return {
        membershipId: m.membershipId,
        shopId: m.shopId,
        shopName: m.shopName,
        slug: m.slug,
        role,
        permissionOverrides: (
          role === 'sales_worker'
            ? { ...HARDCODED_BRANCH_STAFF_PERMISSIONS }
            : m.permissionOverrides || {}
        ) as UserPermissionOverrides,
        currency: m.currency,
      };
    }),
    featureConfigByShopId,
    pendingInvitations: invitationRows.map((inv) => ({
      id: inv.id,
      shopId: inv.shopId,
      shopName: inv.shopName,
      email: inv.email,
      name: inv.name,
      role: inv.role as UserRole,
      status: inv.status as 'pending',
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString(),
    })),
  };
}

// Public auth configuration probe (never exposes secrets)
authRouter.get('/auth/config', (_req, res) => {
  res.json({
    authMode: 'password',
    databaseConfigured: isDatabaseConfigured(),
    multiShopEnabled: isBranchManagementAllowed(),
  });
});

// Register a new account with email/username + scrypt password hash (disabled in single-owner mode)
authRouter.post('/auth/register', requireDatabase, async (req, res) => {
  if (process.env.ALLOW_PUBLIC_REGISTRATION !== 'true') {
    return res.status(403).json({
      error: 'Public self-registration is disabled for Afridi Communication. Please sign in with your assigned branch credentials.',
      code: 'PUBLIC_REGISTRATION_DISABLED',
    });
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Please check your registration details.';
    return res.status(400).json({ error: firstIssue });
  }

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const now = new Date();
    const emailNorm = parsed.data.email.toLowerCase();
    const rawUsername =
      parsed.data.username ||
      emailNorm
        .split('@')[0]
        .replace(/[^a-zA-Z0-9._-]/g, '')
        .slice(0, 28) ||
      `user_${Date.now().toString(36)}`;
    const usernameNorm = rawUsername.toLowerCase();

    const existingEmail = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${emailNorm}`)
      .limit(1);
    if (existingEmail.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
    }

    const existingUsername = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.username}) = ${usernameNorm}`)
      .limit(1);
    const finalUsername =
      existingUsername.length > 0 && !parsed.data.username
        ? `${usernameNorm.slice(0, 22)}_${Date.now().toString(36).slice(-4)}`
        : usernameNorm;

    if (existingUsername.length > 0 && parsed.data.username) {
      return res.status(409).json({ error: 'This username is already taken. Please choose another.' });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const userId = makeId('usr');
    const cleanName = parsed.data.name.trim();
    const cleanPhone = parsed.data.phone.trim();

    let createdShopId: string | undefined;

    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        email: emailNorm,
        passwordHash,
        name: cleanName,
        username: finalUsername,
        phone: cleanPhone,
        avatarInitials: makeInitials(cleanName),
        lastLoginAt: now,
      });

      if (parsed.data.shopName && parsed.data.shopName.trim().length >= 2) {
        const shopId = makeId('shop');
        createdShopId = shopId;
        const shopName = parsed.data.shopName.trim();
        const shopCity = parsed.data.shopCity.trim();
        const slugBase = shopName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);
        const slug = `${slugBase || 'munshi-shop'}-${shopId.slice(-5)}`;
        const today = formatServerDate(now);
        const nowTs = formatServerTimestamp(now, true);

        await tx.insert(shops).values({
          id: shopId,
          name: shopName,
          slug,
          tagline: 'Mobile Phones & Accessories Wholesale',
          address: shopCity,
          phone: cleanPhone,
          email: emailNorm,
          currency: 'PKR',
          featureConfig: createDefaultTenantFeatureConfig(),
        });

        await tx.insert(shopMemberships).values({
          id: makeId('mem'),
          shopId,
          userId,
          role: 'owner',
          status: 'active',
          permissionOverrides: {
            canReceivePayments: true,
            canAdjustInventory: true,
            canViewProfit: true,
            canOverrideCreditLimit: true,
            canDeleteOrReverse: true,
          },
        });

        await tx.insert(dealers).values({
          id: `dealer-walkin-${shopId.slice(-6)}`,
          shopId,
          isWalkIn: true,
          businessName: 'Cash Customer',
          contactPerson: 'Counter Customer',
          phone: '',
          whatsapp: '',
          address: shopCity || 'Shop Counter',
          city: shopCity,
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
          actorId: userId,
          actorName: cleanName,
          actorRole: 'owner',
          actionVerb: 'Created',
          entityType: 'Settings',
          entityId: shopId,
          summary: `Registered account and created shop workspace "${shopName}"`,
        });
      }
    });

    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations,
    } = await loadUserWorkspaces(userId, emailNorm);
    const activeShop =
      memberShops.find((s) => s.shopId === createdShopId) || memberShops[0] || null;
    const activeFeatureConfig = activeShop
      ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig()
      : createDefaultTenantFeatureConfig();
    const resolvedFeatures = resolveTenantFeatures(activeFeatureConfig);

    const token = issueSessionToken({
      sub: userId,
      email: emailNorm,
      name: cleanName,
      shopId: activeShop?.shopId,
    });

    return res.status(201).json({
      token,
      user: {
        id: userId,
        name: cleanName,
        username: finalUsername,
        email: emailNorm,
        phone: cleanPhone,
        role: activeShop?.role || 'owner',
        status: 'active',
        joinedDate: formatServerDate(now),
        avatarInitials: makeInitials(cleanName),
        permissionOverrides: activeShop?.permissionOverrides || {},
      },
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures,
      isPlatformAdmin: isPlatformAdminEmail(emailNorm),
    });
  } catch (err: unknown) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: 'An account with this email or username already exists.' });
    }
    console.error('Account registration error:', err);
    return res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

// Sign in with email or username + password
authRouter.post('/auth/login', requireDatabase, async (req, res) => {
  const parsed = passwordLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please enter your email/username and password.' });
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
      return res.status(401).json({ error: 'Invalid email/username or password.' });
    }

    const now = new Date();
    await db
      .update(users)
      .set({ lastLoginAt: now })
      .where(eq(users.id, userRecord.id));

    const isAdminUser = Boolean(userRecord.isPlatformAdmin) || isPlatformAdminEmail(userRecord.email);

    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations,
    } = await loadUserWorkspaces(userRecord.id, userRecord.email);

    // If a regular user only belongs to suspended shop(s), surface a clear message
    if (!isAdminUser && memberShops.length === 0 && pendingInvitations.length === 0) {
      const suspendedCheck = await db
        .select({ shopName: shops.name, shopStatus: shops.status })
        .from(shopMemberships)
        .innerJoin(shops, eq(shopMemberships.shopId, shops.id))
        .where(
          and(
            eq(shopMemberships.userId, userRecord.id),
            eq(shopMemberships.status, 'active'),
            eq(shops.status, 'suspended')
          )
        )
        .limit(1);
      if (suspendedCheck.length > 0) {
        return res.status(403).json({
          error: `Branch workspace "${suspendedCheck[0].shopName}" is currently suspended. Contact the Owner.`,
          code: 'SHOP_SUSPENDED',
        });
      }
    }

    const activeShop =
      memberShops.find((s) => s.shopId === parsed.data.preferredShopId) || memberShops[0] || null;
    const activeFeatureConfig = activeShop
      ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig()
      : createDefaultTenantFeatureConfig();
    const resolvedFeatures = resolveTenantFeatures(activeFeatureConfig);

    const token = issueSessionToken({
      sub: userRecord.id,
      email: userRecord.email,
      name: userRecord.name,
      shopId: activeShop?.shopId,
    });

    if (activeShop) {
      await db.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: activeShop.shopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: userRecord.id,
        actorName: userRecord.name,
        actorRole: activeShop.role,
        actionVerb: 'Logged In',
        entityType: 'Employee',
        entityId: userRecord.id,
        summary: `${userRecord.name} signed in (${activeShop.role})`,
      });
    }

    return res.json({
      token,
      user: {
        id: userRecord.id,
        name: userRecord.name,
        username: userRecord.username,
        email: userRecord.email,
        phone: userRecord.phone,
        role: activeShop?.role || 'owner',
        status: 'active',
        joinedDate: formatServerDate(userRecord.createdAt),
        avatarInitials: userRecord.avatarInitials,
        permissionOverrides: activeShop?.permissionOverrides || {},
      },
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures,
      isPlatformAdmin: isAdminUser,
    });
  } catch (err) {
    console.error('Password login error:', err);
    return res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

// Change password for authenticated account
authRouter.post('/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Invalid password change request.';
    return res.status(400).json({ error: firstIssue });
  }

  try {
    await ensureRuntimeSchema();
    const authUser = req.authUser!;
    const db = getDb();
    const [record] = await db.select().from(users).where(eq(users.id, authUser.id)).limit(1);
    if (!record) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const ok = await verifyPassword(parsed.data.currentPassword, record.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const nextHash = await hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({ passwordHash: nextHash })
      .where(eq(users.id, authUser.id));

    return res.json({ success: true });
  } catch (err) {
    console.error('Failed to change password:', err);
    return res.status(500).json({ error: 'Unable to update password.' });
  }
});

// Return current authenticated user + available workspaces + pending invites
authRouter.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations,
    } = await loadUserWorkspaces(authUser.id, authUser.email);
    const requestedShopId = String(req.headers['x-shop-id'] || '').trim();
    const activeShop =
      memberShops.find((s) => s.shopId === requestedShopId) || memberShops[0] || null;
    const activeFeatureConfig = activeShop
      ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig()
      : createDefaultTenantFeatureConfig();
    const resolvedFeatures = resolveTenantFeatures(activeFeatureConfig);

    return res.json({
      user: {
        id: authUser.id,
        name: authUser.name,
        username: authUser.username,
        email: authUser.email,
        phone: authUser.phone,
        role: activeShop?.role || 'owner',
        status: 'active',
        joinedDate: formatServerDate(),
        avatarInitials: authUser.avatarInitials,
        permissionOverrides: activeShop?.permissionOverrides || {},
      },
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures,
      isPlatformAdmin: Boolean(authUser.isPlatformAdmin) || isPlatformAdminEmail(authUser.email),
    });
  } catch (err) {
    console.error('Failed to fetch /auth/me:', err);
    return res.status(500).json({ error: 'Unable to load account profile.' });
  }
});

// Create a brand new shop workspace (restricted to Owner when branch management is enabled)
authRouter.post('/shops', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!isRequestPlatformAdmin(req) || !isBranchManagementAllowed()) {
    return res.status(403).json({
      error: 'Branch creation is disabled in owner-config.json.',
      code: 'BRANCH_CREATION_DISABLED',
    });
  }
  const parsed = createShopSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please provide a valid shop name.' });
  }

  try {
    const authUser = req.authUser!;
    const db = getDb();

    // Creating a user's first shop is always allowed; creating additional branches requires platform.multi_shop
    const existingWorkspaces = await loadUserWorkspaces(authUser.id, authUser.email);
    if (existingWorkspaces.shops.length > 0) {
      const requestedShopId = String(req.headers['x-shop-id'] || '').trim();
      const sourceShop =
        existingWorkspaces.shops.find((s) => s.shopId === requestedShopId) ||
        existingWorkspaces.shops[0];
      const sourceConfig =
        existingWorkspaces.featureConfigByShopId.get(sourceShop.shopId) ||
        createDefaultTenantFeatureConfig();
      const restriction = getFeatureRestriction(
        resolveTenantFeatures(sourceConfig),
        'platform.multi_shop'
      );
      if (restriction) {
        return res.status(restriction.status).json(restriction.body);
      }
    }

    const shopId = makeId('shop');
    const slugBase = parsed.data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    const slug = `${slugBase || 'munshi-shop'}-${shopId.slice(-5)}`;
    const today = formatServerDate();
    const nowTs = formatServerTimestamp(new Date(), true);

    await db.transaction(async (tx) => {
      await tx.insert(shops).values({
        id: shopId,
        name: parsed.data.name,
        slug,
        tagline: parsed.data.tagline || 'Mobile Phones & Accessories Wholesale',
        address: parsed.data.address || parsed.data.city || '',
        phone: parsed.data.phone || authUser.phone || '',
        email: authUser.email,
        currency: 'PKR',
        featureConfig: createDefaultTenantFeatureConfig(),
      });

      await tx.insert(shopMemberships).values({
        id: makeId('mem'),
        shopId,
        userId: authUser.id,
        role: 'owner',
        status: 'active',
        permissionOverrides: {
          canReceivePayments: true,
          canAdjustInventory: true,
          canViewProfit: true,
          canOverrideCreditLimit: true,
          canDeleteOrReverse: true,
        },
      });

      // Provision default Cash Customer, default racks, and core Mobile Phones category
      await tx.insert(dealers).values({
        id: `dealer-walkin-${shopId.slice(-6)}`,
        shopId,
        isWalkIn: true,
        businessName: 'Cash Customer',
        contactPerson: 'Counter Customer',
        phone: '',
        whatsapp: '',
        address: parsed.data.city || 'Shop Counter',
        city: parsed.data.city || '',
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
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: 'owner',
        actionVerb: 'Created',
        entityType: 'Settings',
        entityId: shopId,
        summary: `Created shop workspace "${parsed.data.name}"`,
      });
    });

    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations,
    } = await loadUserWorkspaces(authUser.id, authUser.email);
    const activeShop = memberShops.find((s) => s.shopId === shopId) || memberShops[0];
    const activeFeatureConfig = activeShop
      ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig()
      : createDefaultTenantFeatureConfig();
    const token = issueSessionToken({
      sub: authUser.id,
      email: authUser.email,
      name: authUser.name,
      shopId,
    });

    return res.status(201).json({
      token,
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures: resolveTenantFeatures(activeFeatureConfig),
      isPlatformAdmin: Boolean(authUser.isPlatformAdmin) || isPlatformAdminEmail(authUser.email),
    });
  } catch (err) {
    console.error('Failed to create shop workspace:', err);
    return res.status(500).json({ error: 'Unable to create shop workspace.' });
  }
});

// Switch active shop workspace
authRouter.post('/shops/:shopId/switch', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const authUser = req.authUser!;
    const targetShopId = String(req.params.shopId || '').trim();
    const currentShopId = String(req.headers['x-shop-id'] || '').trim();
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations,
    } = await loadUserWorkspaces(authUser.id, authUser.email);

    const target = memberShops.find((s) => s.shopId === targetShopId);
    if (!target) {
      return res.status(403).json({ error: 'You do not have access to this shop workspace.' });
    }

    if (currentShopId && currentShopId !== targetShopId) {
      const currentConfig = featureConfigByShopId.get(currentShopId);
      if (currentConfig) {
        const restriction = getFeatureRestriction(
          resolveTenantFeatures(currentConfig),
          'platform.multi_shop'
        );
        if (restriction) {
          return res.status(restriction.status).json(restriction.body);
        }
      }
    }

    const targetFeatureConfig =
      featureConfigByShopId.get(target.shopId) || createDefaultTenantFeatureConfig();

    const token = issueSessionToken({
      sub: authUser.id,
      email: authUser.email,
      name: authUser.name,
      shopId: target.shopId,
    });

    return res.json({
      token,
      activeShop: target,
      shops: memberShops,
      pendingInvitations,
      featureConfig: targetFeatureConfig,
      resolvedFeatures: resolveTenantFeatures(targetFeatureConfig),
      isPlatformAdmin: Boolean(authUser.isPlatformAdmin) || isPlatformAdminEmail(authUser.email),
    });
  } catch (err) {
    console.error('Failed to switch shop:', err);
    return res.status(500).json({ error: 'Unable to switch shop workspace.' });
  }
});

// Accept pending staff invitation
authRouter.post(
  '/shops/:shopId/accept-invite',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const authUser = req.authUser!;
      const targetShopId = String(req.params.shopId || '').trim();
      const db = getDb();

      const invites = await db
        .select()
        .from(shopInvitations)
        .where(
          and(
            eq(shopInvitations.shopId, targetShopId),
            sql`lower(${shopInvitations.email}) = ${authUser.email.toLowerCase()}`,
            eq(shopInvitations.status, 'pending')
          )
        )
        .limit(1);

      const invite = invites[0];
      if (!invite) {
        return res.status(404).json({ error: 'No pending invitation found for your email.' });
      }
      if (invite.expiresAt.getTime() < Date.now()) {
        return res.status(410).json({ error: 'This invitation has expired. Ask the owner to resend.' });
      }

      await db.transaction(async (tx) => {
        await tx
          .insert(shopMemberships)
          .values({
            id: makeId('mem'),
            shopId: invite.shopId,
            userId: authUser.id,
            role: invite.role,
            status: 'active',
            permissionOverrides: invite.permissionOverrides || {},
          })
          .onConflictDoUpdate({
            target: [shopMemberships.shopId, shopMemberships.userId],
            set: {
              role: invite.role,
              status: 'active',
              permissionOverrides: invite.permissionOverrides || {},
            },
          });

        await tx
          .update(shopInvitations)
          .set({ status: 'accepted' })
          .where(eq(shopInvitations.id, invite.id));

        if (invite.phone && !authUser.phone) {
          await tx
            .update(users)
            .set({ phone: invite.phone })
            .where(eq(users.id, authUser.id));
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: invite.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: invite.role,
          actionVerb: 'Approved',
          entityType: 'Employee',
          entityId: authUser.id,
          summary: `${authUser.name} (${authUser.email}) joined shop as ${invite.role}`,
        });
      });

      const { shops: memberShops, pendingInvitations } = await loadUserWorkspaces(
        authUser.id,
        authUser.email
      );
      const activeShop = memberShops.find((s) => s.shopId === targetShopId) || memberShops[0];
      const token = issueSessionToken({
        sub: authUser.id,
        email: authUser.email,
        name: authUser.name,
        shopId: targetShopId,
      });

      return res.json({
        token,
        activeShop,
        shops: memberShops,
        pendingInvitations,
      });
    } catch (err) {
      console.error('Failed to accept shop invite:', err);
      return res.status(500).json({ error: 'Unable to accept shop invitation.' });
    }
  }
);

// List active/inactive staff members and pending invitations for current shop
authRouter.get(
  '/employees',
  requireAuth,
  requireShopContext,
  requireFeature('admin.staff_management'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: 'Staff directory is restricted to Owner and Manager roles.',
        });
      }
      const { shopId } = ctx;
      const db = getDb();

      const members = await db
        .select({
          membershipId: shopMemberships.id,
          userId: users.id,
          name: users.name,
          displayName: shopMemberships.displayName,
          username: users.username,
          email: users.email,
          phone: users.phone,
          displayPhone: shopMemberships.displayPhone,
          role: shopMemberships.role,
          status: shopMemberships.status,
          joinedAt: shopMemberships.joinedAt,
          avatarInitials: users.avatarInitials,
          permissionOverrides: shopMemberships.permissionOverrides,
        })
        .from(shopMemberships)
        .innerJoin(users, eq(shopMemberships.userId, users.id))
        .where(eq(shopMemberships.shopId, shopId));

      const invites = await db
        .select()
        .from(shopInvitations)
        .where(and(eq(shopInvitations.shopId, shopId), eq(shopInvitations.status, 'pending')))
        .orderBy(desc(shopInvitations.createdAt));

      return res.json({
        employees: members.map((m) => {
          const resolvedName = (m.displayName || '').trim() || m.name;
          const resolvedPhone = m.displayPhone !== null && m.displayPhone !== undefined ? m.displayPhone : m.phone;
          return {
            id: m.membershipId,
            userId: m.userId,
            name: resolvedName,
            username: m.username,
            email: m.email,
            phone: resolvedPhone,
            role: m.role as UserRole,
            status: m.status as 'active' | 'inactive',
            joinedDate: formatServerDate(m.joinedAt),
            avatarInitials: m.displayName ? makeInitials(resolvedName) : m.avatarInitials,
            permissionOverrides: m.permissionOverrides || {},
          };
        }),
        invitations: invites.map((inv) => ({
          id: inv.id,
          shopId: inv.shopId,
          email: inv.email,
          name: inv.name,
          phone: inv.phone,
          role: inv.role as UserRole,
          permissionOverrides: inv.permissionOverrides || {},
          status: inv.status,
          expiresAt: inv.expiresAt.toISOString(),
          createdAt: inv.createdAt.toISOString(),
        })),
      });
    } catch (err) {
      console.error('Failed to list employees:', err);
      return res.status(500).json({ error: 'Unable to load employees.' });
    }
  }
);

// Owner-only: add or invite a staff member by email (optionally creating credentials directly)
authRouter.post(
  '/employees/invite',
  requireAuth,
  requireShopContext,
  requireFeature('admin.staff_management'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;

    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can add or invite staff members.' });
    }

    if (!isStaffCreationAllowed()) {
      return res.status(403).json({
        error: 'Staff creation is disabled in owner-config.json (branch staff accounts are already provisioned).',
        code: 'STAFF_CREATION_DISABLED',
      });
    }

    const parsed = inviteEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || 'Please enter a valid email and role.';
      return res.status(400).json({ error: firstIssue });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetEmail = parsed.data.email.toLowerCase();

      // Strictly enforce hardcoded MAX 1 staff account per branch (even for Owner/Admin)
      const [existingMembers, existingPendingInvites] = await Promise.all([
        db
          .select({ id: shopMemberships.id, userId: shopMemberships.userId })
          .from(shopMemberships)
          .where(eq(shopMemberships.shopId, ctx.shopId)),
        db
          .select({ id: shopInvitations.id, email: shopInvitations.email })
          .from(shopInvitations)
          .where(and(eq(shopInvitations.shopId, ctx.shopId), eq(shopInvitations.status, 'pending'))),
      ]);

      // If this user already has an account, link them directly as an active member
      const [existingUser] = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${targetEmail}`)
        .limit(1);

      const isAlreadyMember = Boolean(
        existingUser && existingMembers.some((m) => m.userId === existingUser.id)
      );
      const isUpdatingSameInvite = existingPendingInvites.some(
        (inv) => inv.email.toLowerCase() === targetEmail
      );
      const occupiedSlots =
        existingMembers.length +
        existingPendingInvites.filter((inv) => inv.email.toLowerCase() !== targetEmail).length;

      if (!isAlreadyMember && occupiedSlots >= MAX_STAFF_PER_BRANCH && !isUpdatingSameInvite) {
        return res.status(403).json({
          error: `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Each branch allows only ${MAX_STAFF_PER_BRANCH} staff account.`,
          code: 'MAX_STAFF_PER_BRANCH_REACHED',
        });
      }

      // Hardcode branch staff role & operational permissions
      const hardcodedRole = HARDCODED_BRANCH_STAFF_ROLE;
      const hardcodedPerms: UserPermissionOverrides = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };

      if (existingUser) {
        const membershipId = makeId('mem');
        await db.transaction(async (tx) => {
          await tx
            .insert(shopMemberships)
            .values({
              id: membershipId,
              shopId: ctx.shopId,
              userId: existingUser.id,
              role: hardcodedRole,
              status: 'active',
              displayName: parsed.data.name.trim() || null,
              displayPhone: parsed.data.phone.trim() || null,
              permissionOverrides: hardcodedPerms,
            })
            .onConflictDoUpdate({
              target: [shopMemberships.shopId, shopMemberships.userId],
              set: {
                role: hardcodedRole,
                status: 'active',
                permissionOverrides: hardcodedPerms,
              },
            });

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(new Date(), true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Created',
            entityType: 'Employee',
            entityId: existingUser.id,
            summary: `Added ${existingUser.name} (${targetEmail}) as branch staff`,
          });
        });

        return res.status(201).json({
          mode: 'linked_directly',
          employee: {
            id: membershipId,
            name: parsed.data.name.trim() || existingUser.name,
            username: existingUser.username,
            email: existingUser.email,
            phone: parsed.data.phone.trim() || existingUser.phone,
            role: hardcodedRole,
            status: 'active',
            joinedDate: formatServerDate(),
            avatarInitials: existingUser.avatarInitials,
            permissionOverrides: hardcodedPerms,
          },
        });
      }

      // If the owner supplied an initial password, provision the staff user account immediately
      if (parsed.data.password) {
        const newUserId = makeId('usr');
        const membershipId = makeId('mem');
        const staffName = parsed.data.name.trim() || targetEmail.split('@')[0];
        const baseUsername = (
          parsed.data.username?.trim() ||
          targetEmail
            .split('@')[0]
            .replace(/[^a-zA-Z0-9._-]/g, '')
            .slice(0, 26) ||
          `staff_${Date.now().toString(36)}`
        ).toLowerCase();
        const existingUname = await db
          .select({ id: users.id })
          .from(users)
          .where(sql`lower(${users.username}) = ${baseUsername}`)
          .limit(1);
        const finalUsername =
          existingUname.length > 0
            ? `${baseUsername.slice(0, 22)}_${Date.now().toString(36).slice(-4)}`
            : baseUsername;
        const passwordHash = await hashPassword(parsed.data.password);
        const initials = makeInitials(staffName);

        await db.transaction(async (tx) => {
          await tx.insert(users).values({
            id: newUserId,
            email: targetEmail,
            passwordHash,
            name: staffName,
            username: finalUsername,
            phone: parsed.data.phone.trim(),
            avatarInitials: initials,
          });

          await tx.insert(shopMemberships).values({
            id: membershipId,
            shopId: ctx.shopId,
            userId: newUserId,
            role: hardcodedRole,
            status: 'active',
            permissionOverrides: hardcodedPerms,
          });

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(new Date(), true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Created',
            entityType: 'Employee',
            entityId: newUserId,
            summary: `Created branch staff account for ${staffName} (${targetEmail})`,
          });
        });

        return res.status(201).json({
          mode: 'linked_directly',
          employee: {
            id: membershipId,
            name: staffName,
            username: finalUsername,
            email: targetEmail,
            phone: parsed.data.phone.trim(),
            role: hardcodedRole,
            status: 'active',
            joinedDate: formatServerDate(),
            avatarInitials: initials,
            permissionOverrides: hardcodedPerms,
          },
        });
      }

      // Otherwise create/refresh a pending 14-day email invitation
      const invitationId = makeId('inv');
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

      await db.transaction(async (tx) => {
        await tx
          .update(shopInvitations)
          .set({ status: 'revoked' })
          .where(
            and(
              eq(shopInvitations.shopId, ctx.shopId),
              sql`lower(${shopInvitations.email}) = ${targetEmail}`,
              eq(shopInvitations.status, 'pending')
            )
          );

        await tx.insert(shopInvitations).values({
          id: invitationId,
          shopId: ctx.shopId,
          email: targetEmail,
          name: parsed.data.name || targetEmail.split('@')[0],
          phone: parsed.data.phone,
          role: hardcodedRole,
          permissionOverrides: hardcodedPerms,
          invitedByUserId: authUser.id,
          status: 'pending',
          expiresAt,
        });

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Employee',
          entityId: invitationId,
          summary: `Invited ${targetEmail} as branch staff`,
        });
      });

      return res.status(201).json({
        mode: 'invited',
        invitation: {
          id: invitationId,
          shopId: ctx.shopId,
          email: targetEmail,
          name: parsed.data.name || targetEmail.split('@')[0],
          phone: parsed.data.phone,
          role: hardcodedRole,
          permissionOverrides: hardcodedPerms,
          status: 'pending',
          expiresAt: expiresAt.toISOString(),
          createdAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error('Failed to invite employee:', err);
      return res.status(500).json({ error: 'Unable to invite staff member.' });
    }
  }
);

// Owner-only: update staff role, active status, or permission overrides
authRouter.patch(
  '/employees/:membershipId',
  requireAuth,
  requireShopContext,
  requireFeature('admin.staff_management'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;

    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can modify staff roles.' });
    }

    const parsed = updateEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid employee update payload.' });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const membershipId = String(req.params.membershipId || '').trim();

      const outcome = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(shopMemberships)
          .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, ctx.shopId)))
          .for('update')
          .limit(1);

        if (!existing) {
          return { status: 404, body: { error: 'Staff member not found in this shop.' } };
        }

        const nextRole = HARDCODED_BRANCH_STAFF_ROLE;
        const nextStatus = parsed.data.status ?? existing.status;

        if (existing.userId === authUser.id && nextStatus === 'inactive') {
          return { status: 400, body: { error: 'You cannot deactivate your own account.' } };
        }

        if (parsed.data.password && existing.userId !== authUser.id) {
          const otherShopMemberships = await tx
            .select({ id: shopMemberships.id })
            .from(shopMemberships)
            .where(
              and(eq(shopMemberships.userId, existing.userId), ne(shopMemberships.shopId, ctx.shopId))
            )
            .limit(1);
          if (otherShopMemberships.length > 0) {
            return {
              status: 403,
              body: {
                error:
                  'Cannot reset password because this account belongs to multiple branches. Ask the user to change their password from Account Settings.',
              },
            };
          }
        }

        const mergedPermissions: UserPermissionOverrides = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };

        await tx
          .update(shopMemberships)
          .set({
            role: nextRole,
            status: nextStatus,
            permissionOverrides: mergedPermissions,
            // Keep name/phone edits scoped to this shop membership so other shops are never mutated
            ...(parsed.data.name !== undefined ? { displayName: parsed.data.name.trim() || null } : {}),
            ...(parsed.data.phone !== undefined ? { displayPhone: parsed.data.phone.trim() } : {}),
          })
          .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, ctx.shopId)));

        if (parsed.data.password) {
          const nextHash = await hashPassword(parsed.data.password);
          await tx
            .update(users)
            .set({ passwordHash: nextHash })
            .where(eq(users.id, existing.userId));
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Updated',
          entityType: 'Employee',
          entityId: membershipId,
          summary: parsed.data.password
            ? `Updated staff membership and reset password (${nextRole}, ${nextStatus})`
            : `Updated staff membership (${nextRole}, ${nextStatus})`,
        });

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Failed to update employee:', err);
      return res.status(500).json({ error: 'Unable to update staff member.' });
    }
  }
);

// Owner-only: permanently remove a staff membership & clean up history
authRouter.delete(
  '/employees/:membershipId',
  requireAuth,
  requireShopContext,
  requireFeature('admin.staff_management'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can remove staff members.' });
    }

    const membershipId = String(req.params.membershipId || '').trim();
    if (!membershipId) {
      return res.status(400).json({ error: 'Invalid employee membership ID.' });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();

      const outcome = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(shopMemberships)
          .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, ctx.shopId)))
          .for('update')
          .limit(1);

        if (!existing) {
          return { status: 404, body: { error: 'Staff member not found in this shop.' } };
        }
        if (existing.userId === authUser.id) {
          return { status: 400, body: { error: 'You cannot delete your own owner account.' } };
        }
        if (existing.role === 'owner' && existing.status === 'active') {
          const activeOwners = await tx
            .select({ id: shopMemberships.id })
            .from(shopMemberships)
            .where(
              and(
                eq(shopMemberships.shopId, ctx.shopId),
                eq(shopMemberships.role, 'owner'),
                eq(shopMemberships.status, 'active')
              )
            )
            .for('update');
          if (activeOwners.length <= 1) {
            return {
              status: 400,
              body: { error: 'Cannot remove the last active Shop Owner.' },
            };
          }
        }

        const [userRow] = await tx
          .select({ email: users.email, name: users.name })
          .from(users)
          .where(eq(users.id, existing.userId))
          .limit(1);

        await tx
          .delete(shopMemberships)
          .where(and(eq(shopMemberships.id, membershipId), eq(shopMemberships.shopId, ctx.shopId)));

        if (userRow?.email) {
          await tx
            .delete(shopInvitations)
            .where(
              and(
                eq(shopInvitations.shopId, ctx.shopId),
                sql`lower(${shopInvitations.email}) = ${userRow.email.toLowerCase()}`
              )
            );
        }

        await purgeHistoryForTokens(tx, ctx.shopId, [
          membershipId,
          existing.userId,
          existing.displayName,
          userRow?.name,
          userRow?.email,
        ]);

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Failed to delete employee:', err);
      return res.status(500).json({ error: 'Unable to delete staff member.' });
    }
  }
);

// Owner-only: revoke a pending invitation
authRouter.delete(
  '/employees/invitations/:id',
  requireAuth,
  requireShopContext,
  requireFeature('admin.staff_management'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can revoke invitations.' });
    }

    try {
      const db = getDb();
      const inviteId = String(req.params.id || '').trim();
      await db
        .update(shopInvitations)
        .set({ status: 'revoked' })
        .where(and(eq(shopInvitations.id, inviteId), eq(shopInvitations.shopId, ctx.shopId)));
      return res.json({ success: true });
    } catch (err) {
      console.error('Failed to revoke invitation:', err);
      return res.status(500).json({ error: 'Unable to revoke invitation.' });
    }
  }
);
