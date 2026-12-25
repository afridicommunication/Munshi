import 'dotenv/config';
import { and, eq, sql } from 'drizzle-orm';
import { ensureRuntimeSchema, getDb, getPool, isDatabaseConfigured } from '../src/db/index.ts';
import {
  brands,
  categories,
  dealers,
  shelves,
  shopMemberships,
  shops,
  users,
} from '../src/db/schema.ts';
import {
  ensureOwnerAdminAccount,
  formatServerDate,
  hashPassword,
  makeId,
  makeInitials,
} from '../src/server/auth.ts';
import {
  createDefaultTenantFeatureConfig,
  normalizeTenantFeatureConfig,
} from '../src/lib/featureFlags.ts';
import {
  HARDCODED_BRANCH_STAFF_PERMISSIONS,
  HARDCODED_BRANCH_STAFF_ROLE,
} from '../src/config/ownerPortal.ts';

interface BranchSeedSpec {
  name: string;
  slug: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  staff: {
    name: string;
    email: string;
    username: string;
    phone: string;
    password: string;
  };
}

const AFRIDI_BRANCHES: BranchSeedSpec[] = [
  {
    name: 'Afridi Communication Branch 1',
    slug: 'afridi-communication-branch-1',
    tagline: 'Mobile Phones & Accessories',
    address: 'Branch 1',
    phone: '',
    email: 'branch1@afridicomm.com',
    staff: {
      name: 'Branch 1 Staff',
      email: 'branch1@afridicomm.com',
      username: 'branch1.staff',
      phone: '',
      password: process.env.BRANCH_1_STAFF_PASSWORD || 'Branch1@123!',
    },
  },
  {
    name: 'Afridi Communication Branch 2',
    slug: 'afridi-communication-branch-2',
    tagline: 'Mobile Phones & Accessories',
    address: 'Branch 2',
    phone: '',
    email: 'branch2@afridicomm.com',
    staff: {
      name: 'Branch 2 Staff',
      email: 'branch2@afridicomm.com',
      username: 'branch2.staff',
      phone: '',
      password: process.env.BRANCH_2_STAFF_PASSWORD || 'Branch2@123!',
    },
  },
];

async function seedBranch(spec: BranchSeedSpec) {
  const db = getDb();
  const today = formatServerDate();
  const passwordHash = await hashPassword(spec.staff.password);
  const staffEmailNorm = spec.staff.email.toLowerCase();

  return db.transaction(async (tx) => {
    const [existingShop] = await tx
      .select()
      .from(shops)
      .where(eq(shops.slug, spec.slug))
      .limit(1);

    let shopId = existingShop?.id;
    let shopAction: 'created' | 'existing' = 'existing';

    if (!shopId) {
      shopId = makeId('shop');
      shopAction = 'created';
      await tx.insert(shops).values({
        id: shopId,
        name: spec.name,
        slug: spec.slug,
        tagline: spec.tagline,
        address: spec.address,
        phone: spec.phone,
        email: spec.email,
        currency: 'PKR',
        status: 'active',
        featureConfig: createDefaultTenantFeatureConfig(),
      });
    } else {
      // Ensure existing branch featureConfig strips hidden packs/features (Spare Parts & Thermal Printer)
      const cleanedConfig = normalizeTenantFeatureConfig(existingShop.featureConfig);
      await tx
        .update(shops)
        .set({ featureConfig: cleanedConfig, updatedAt: new Date() })
        .where(eq(shops.id, shopId));
    }

    // Seed starter Walk-in customer if missing
    const existingWalkIn = await tx
      .select({ id: dealers.id })
      .from(dealers)
      .where(and(eq(dealers.shopId, shopId), eq(dealers.isWalkIn, true)))
      .limit(1);

    if (existingWalkIn.length === 0) {
      await tx.insert(dealers).values({
        id: `dealer-walkin-${shopId.slice(-6)}`,
        shopId,
        isWalkIn: true,
        businessName: 'Cash Customer',
        contactPerson: 'Counter Customer',
        phone: '',
        whatsapp: '',
        address: spec.address,
        city: '',
        notes: 'Default cash counter account',
        creditLimit: 0,
        status: 'active',
        createdAt: today,
      });
    }

    // Seed starter shelves if missing
    const existingShelves = await tx
      .select({ id: shelves.id })
      .from(shelves)
      .where(eq(shelves.shopId, shopId))
      .limit(1);

    if (existingShelves.length === 0) {
      await tx.insert(shelves).values([
        {
          id: makeId('shf'),
          shopId,
          shelfNumber: 'SH-01',
          name: 'Main Display Counter',
          description: 'Front counter display rack',
          warehouseId: 'wh-main',
          status: 'active',
        },
        {
          id: makeId('shf'),
          shopId,
          shelfNumber: 'VLT-01',
          name: 'Mobile Phone Vault',
          description: 'Primary storage for mobile phones & IMEI lots',
          warehouseId: 'wh-main',
          status: 'active',
        },
      ]);
    }

    // Seed starter categories if missing
    const existingCats = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.shopId, shopId))
      .limit(1);

    if (existingCats.length === 0) {
      await tx.insert(categories).values([
        {
          id: makeId('cat'),
          shopId,
          name: 'Mobile Phones',
          description: 'Serialized IMEI mobile devices',
          status: 'active',
        },
        {
          id: makeId('cat'),
          shopId,
          name: 'Accessories',
          description: 'Chargers, cables, handsfree & covers',
          status: 'active',
        },
      ]);
    }

    // Seed starter brands if missing
    const existingBrands = await tx
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.shopId, shopId))
      .limit(1);

    if (existingBrands.length === 0) {
      await tx.insert(brands).values([
        { id: makeId('brd'), shopId, name: 'Apple', status: 'active' },
        { id: makeId('brd'), shopId, name: 'Samsung', status: 'active' },
        { id: makeId('brd'), shopId, name: 'Generic', status: 'active' },
      ]);
    }

    // Ensure strictly 1 hardcoded branch staff user & membership for this branch
    const [existingStaffUser] = await tx
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${staffEmailNorm}`)
      .limit(1);

    let staffUserId = existingStaffUser?.id;
    let staffAction: 'created' | 'updated' = 'updated';

    if (!staffUserId) {
      staffUserId = makeId('usr');
      staffAction = 'created';
      await tx.insert(users).values({
        id: staffUserId,
        email: staffEmailNorm,
        passwordHash,
        name: spec.staff.name,
        username: spec.staff.username,
        phone: spec.staff.phone,
        avatarInitials: makeInitials(spec.staff.name),
        isPlatformAdmin: false,
      });
    } else {
      await tx
        .update(users)
        .set({
          name: spec.staff.name,
          passwordHash,
          isPlatformAdmin: false,
        })
        .where(eq(users.id, staffUserId));
    }

    const existingBranchMembers = await tx
      .select()
      .from(shopMemberships)
      .where(eq(shopMemberships.shopId, shopId));

    const alreadyLinked = existingBranchMembers.find((m) => m.userId === staffUserId);

    if (alreadyLinked) {
      await tx
        .update(shopMemberships)
        .set({
          role: HARDCODED_BRANCH_STAFF_ROLE,
          status: 'active',
          displayName: spec.staff.name,
          permissionOverrides: { ...HARDCODED_BRANCH_STAFF_PERMISSIONS },
        })
        .where(eq(shopMemberships.id, alreadyLinked.id));
    } else if (existingBranchMembers.length === 0) {
      await tx.insert(shopMemberships).values({
        id: makeId('mem'),
        shopId,
        userId: staffUserId,
        role: HARDCODED_BRANCH_STAFF_ROLE,
        status: 'active',
        displayName: spec.staff.name,
        displayPhone: spec.staff.phone || null,
        permissionOverrides: { ...HARDCODED_BRANCH_STAFF_PERMISSIONS },
      });
    }

    return {
      shopId,
      shopName: spec.name,
      shopAction,
      staffEmail: staffEmailNorm,
      staffAction,
      staffCount: alreadyLinked ? existingBranchMembers.length : Math.max(1, existingBranchMembers.length),
    };
  });
}

async function main() {
  if (!isDatabaseConfigured()) {
    console.error('Error: DATABASE_URL is not configured in .env.');
    process.exitCode = 1;
    return;
  }

  console.log('Ensuring database schema & Owner Dashboard account...');
  await ensureRuntimeSchema();
  await ensureOwnerAdminAccount({ force: true });

  for (const branch of AFRIDI_BRANCHES) {
    const res = await seedBranch(branch);
    console.log(
      `[OK] ${res.shopName} (${res.shopAction}, id=${res.shopId}) -> Staff: ${res.staffEmail} (${res.staffAction}, role=${HARDCODED_BRANCH_STAFF_ROLE}, staff=${res.staffCount}/1)`
    );
  }

  console.log('Done! Both Afridi Communication branches and their 1/1 staff accounts are seeded.');
}

main()
  .catch((err) => {
    console.error('Failed to seed Afridi Communication branches:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (isDatabaseConfigured()) {
      await getPool().end().catch(() => { });
    }
  });
