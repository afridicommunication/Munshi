import 'dotenv/config';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { AnyPgTable } from 'drizzle-orm/pg-core';
import { ensureRuntimeSchema, getDb, getPool } from '../src/db/index.ts';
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
} from '../src/db/schema.ts';

interface CliOptions {
  help: boolean;
  list: boolean;
  shopId?: string;
  confirm?: string;
  includeCatalogSetup: boolean;
  keepSequences: boolean;
}

interface DeleteStepResult {
  label: string;
  deleted: number;
}

const DEFAULT_SEQUENCES = {
  invoiceSeq: 10000,
  paymentSeq: 5000,
  loanSeq: 2000,
  purchaseSeq: 3000,
  supplierPaymentSeq: 6000,
  expenseSeq: 7000,
  ownerEntrySeq: 8000,
} as const;

function printUsage(): void {
  console.log(`
Munshi Wholesale CRM — Tenant Data Wipe Utility
================================================
Deletes all operational/business data for a single tenant (shopId) inside an
atomic transaction while preserving:
  - Tenant record & configuration (shops: name, profile, tax/NTN, footer, terms, creditPolicy, featureConfig)
  - Staff & authentication (users, shop_memberships, shop_invitations)
  - Default Cash Customer (dealers where is_walk_in = true)
  - Warehouse/catalog setup by default (shelves, categories, brands)

Usage:
  npx tsx scripts/wipeTenantData.ts --list
  npx tsx scripts/wipeTenantData.ts <shopId>                        (Dry-run preview)
  npx tsx scripts/wipeTenantData.ts <shopId> --confirm=<shopId>     (Execute wipe)

Options:
  --shop-id=<id>           Target tenant ID (alternative to positional <shopId>)
  --confirm=<id>           Required to execute deletion; must match <shopId>
  --include-catalog-setup  Also delete shelves, categories, and brands for this tenant
  --keep-sequences         Do not reset invoice/payment/loan/purchase/expense/owner sequence counters
  --list                   List all tenants in the database (id, slug, name, status)
  -h, --help               Show this help message

Examples:
  npm run tenant:wipe -- --list
  npm run tenant:wipe -- shop_yousafzai_cell_hub
  npm run tenant:wipe -- shop_yousafzai_cell_hub --confirm=shop_yousafzai_cell_hub
  npm run tenant:wipe -- shop_yousafzai_cell_hub --confirm=shop_yousafzai_cell_hub --include-catalog-setup
`);
}

function readFlagValue(args: string[], index: number, flagName: string): { value: string; nextIndex: number } {
  const arg = args[index];
  const eqIndex = arg.indexOf('=');
  if (eqIndex !== -1) {
    const val = arg.slice(eqIndex + 1).trim();
    if (!val) {
      throw new Error(`Flag ${flagName} requires a non-empty value.`);
    }
    return { value: val, nextIndex: index };
  }

  const next = args[index + 1];
  if (!next || next.startsWith('-')) {
    throw new Error(`Flag ${flagName} requires a value.`);
  }
  return { value: next.trim(), nextIndex: index + 1 };
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    help: false,
    list: false,
    includeCatalogSetup: false,
    keepSequences: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;

    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }

    if (arg === '--list') {
      opts.list = true;
      continue;
    }

    if (arg === '--include-catalog-setup') {
      opts.includeCatalogSetup = true;
      continue;
    }

    if (arg === '--keep-sequences') {
      opts.keepSequences = true;
      continue;
    }

    if (arg === '--shop-id' || arg.startsWith('--shop-id=')) {
      const { value, nextIndex } = readFlagValue(argv, i, '--shop-id');
      opts.shopId = value;
      i = nextIndex;
      continue;
    }

    if (arg === '--confirm' || arg.startsWith('--confirm=')) {
      const { value, nextIndex } = readFlagValue(argv, i, '--confirm');
      opts.confirm = value;
      i = nextIndex;
      continue;
    }

    if (arg.startsWith('-')) {
      throw new Error(`Unknown flag: ${arg}`);
    }

    if (!opts.shopId) {
      opts.shopId = arg.trim();
    } else {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
  }

  return opts;
}

async function countWhere(table: AnyPgTable, condition: SQL): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(table)
    .where(condition);
  return Number(rows[0]?.count ?? 0);
}

function extractRowCount(result: unknown): number {
  if (result && typeof result === 'object' && 'rowCount' in result) {
    const raw = (result as { rowCount?: number | null }).rowCount;
    return typeof raw === 'number' ? raw : 0;
  }
  return 0;
}

function buildConfirmCommand(opts: CliOptions, shopId: string): string {
  const parts = [`npx tsx scripts/wipeTenantData.ts ${shopId} --confirm=${shopId}`];
  if (opts.includeCatalogSetup) parts.push('--include-catalog-setup');
  if (opts.keepSequences) parts.push('--keep-sequences');
  return parts.join(' ');
}

async function listTenants(): Promise<void> {
  const db = getDb();
  const rows = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      status: shops.status,
      currency: shops.currency,
      createdAt: shops.createdAt,
    })
    .from(shops)
    .orderBy(shops.createdAt);

  if (rows.length === 0) {
    console.log('No tenants found in shops table.');
    return;
  }

  console.log(`\nFound ${rows.length} tenant(s):`);
  console.table(
    rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      status: r.status,
      currency: r.currency,
      createdAt: r.createdAt.toISOString(),
    }))
  );
}

async function main(): Promise<void> {
  let opts: CliOptions;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (opts.help) {
    printUsage();
    return;
  }

  if (!opts.list && !opts.shopId) {
    console.error('Error: Please provide a target <shopId> (or use --list to inspect available tenants).');
    printUsage();
    process.exitCode = 1;
    return;
  }

  if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
    console.error('Error: DATABASE_URL is not set in the environment.');
    process.exitCode = 1;
    return;
  }

  let dbInitialized = false;

  try {
    await ensureRuntimeSchema();
    dbInitialized = true;
    const db = getDb();

    if (opts.list) {
      await listTenants();
      return;
    }

    const targetShopId = opts.shopId!;
    const [shop] = await db
      .select({
        id: shops.id,
        name: shops.name,
        slug: shops.slug,
        status: shops.status,
        currency: shops.currency,
      })
      .from(shops)
      .where(eq(shops.id, targetShopId))
      .limit(1);

    if (!shop) {
      console.error(`Error: Tenant with ID "${targetShopId}" was not found.`);
      console.error('Run "npx tsx scripts/wipeTenantData.ts --list" to see valid tenant IDs.');
      process.exitCode = 1;
      return;
    }

    if (opts.confirm !== undefined && opts.confirm !== shop.id) {
      console.error(
        `Error: Confirmation mismatch. --confirm="${opts.confirm}" does not match target shop ID "${shop.id}". Aborting.`
      );
      process.exitCode = 1;
      return;
    }

    console.log('\nTarget Tenant:');
    console.log(`  ID       : ${shop.id}`);
    console.log(`  Name     : ${shop.name}`);
    console.log(`  Slug     : ${shop.slug}`);
    console.log(`  Status   : ${shop.status} (${shop.currency})`);
    console.log(`  Mode     : ${opts.confirm ? 'EXECUTE WIPE' : 'DRY RUN (no changes will be written)'}`);

    // Pre-delete preview counts strictly scoped to target shop.id
    const operationalTargets: Array<{ label: string; table: AnyPgTable; condition: SQL }> = [
      { label: 'payment_allocations', table: paymentAllocations, condition: eq(paymentAllocations.shopId, shop.id) },
      {
        label: 'supplier_payment_allocations',
        table: supplierPaymentAllocations,
        condition: eq(supplierPaymentAllocations.shopId, shop.id),
      },
      { label: 'supplier_payments', table: supplierPayments, condition: eq(supplierPayments.shopId, shop.id) },
      { label: 'supplier_purchases', table: supplierPurchases, condition: eq(supplierPurchases.shopId, shop.id) },
      { label: 'sale_items', table: saleItems, condition: eq(saleItems.shopId, shop.id) },
      { label: 'mobile_units', table: mobileUnits, condition: eq(mobileUnits.shopId, shop.id) },
      { label: 'payments', table: payments, condition: eq(payments.shopId, shop.id) },
      { label: 'dealer_loans', table: dealerLoans, condition: eq(dealerLoans.shopId, shop.id) },
      { label: 'sales', table: sales, condition: eq(sales.shopId, shop.id) },
      { label: 'expenses', table: expenses, condition: eq(expenses.shopId, shop.id) },
      {
        label: 'owner_capital_entries',
        table: ownerCapitalEntries,
        condition: eq(ownerCapitalEntries.shopId, shop.id),
      },
      { label: 'daily_registers', table: dailyRegisters, condition: eq(dailyRegisters.shopId, shop.id) },
      { label: 'stock_movements', table: stockMovements, condition: eq(stockMovements.shopId, shop.id) },
      { label: 'stock_adjustments', table: stockAdjustments, condition: eq(stockAdjustments.shopId, shop.id) },
      {
        label: 'inventory_locations',
        table: inventoryLocations,
        condition: eq(inventoryLocations.shopId, shop.id),
      },
      { label: 'products', table: products, condition: eq(products.shopId, shop.id) },
      {
        label: 'dealers (non-walk-in)',
        table: dealers,
        condition: and(eq(dealers.shopId, shop.id), eq(dealers.isWalkIn, false))!,
      },
      { label: 'audit_logs', table: auditLogs, condition: eq(auditLogs.shopId, shop.id) },
      { label: 'notifications', table: notifications, condition: eq(notifications.shopId, shop.id) },
      { label: 'idempotency_keys', table: idempotencyKeys, condition: eq(idempotencyKeys.shopId, shop.id) },
    ];

    const catalogSetupTargets: Array<{ label: string; table: AnyPgTable; condition: SQL }> = [
      { label: 'shelves', table: shelves, condition: eq(shelves.shopId, shop.id) },
      { label: 'categories', table: categories, condition: eq(categories.shopId, shop.id) },
      { label: 'brands', table: brands, condition: eq(brands.shopId, shop.id) },
    ];

    const deleteTargets = opts.includeCatalogSetup
      ? [...operationalTargets, ...catalogSetupTargets]
      : operationalTargets;

    const preservedTargets: Array<{ label: string; count: number; notes: string }> = [
      { label: 'shops', count: 1, notes: 'Tenant profile, creditPolicy, featureConfig, settings' },
      {
        label: 'shop_memberships',
        count: await countWhere(shopMemberships, eq(shopMemberships.shopId, shop.id)),
        notes: 'Owner & staff role assignments',
      },
      {
        label: 'shop_invitations',
        count: await countWhere(shopInvitations, eq(shopInvitations.shopId, shop.id)),
        notes: 'Pending/historical staff invites',
      },
      {
        label: 'dealers (walk-in)',
        count: await countWhere(dealers, and(eq(dealers.shopId, shop.id), eq(dealers.isWalkIn, true))!),
        notes: 'Default Cash Customer for POS',
      },
    ];

    if (!opts.includeCatalogSetup) {
      for (const item of catalogSetupTargets) {
        preservedTargets.push({
          label: item.label,
          count: await countWhere(item.table, item.condition),
          notes: 'Catalog/warehouse setup (pass --include-catalog-setup to delete)',
        });
      }
    }

    const deleteCounts = await Promise.all(
      deleteTargets.map(async (target) => ({
        table: target.label,
        rowsToDelete: await countWhere(target.table, target.condition),
      }))
    );

    const totalToDelete = deleteCounts.reduce((sum, r) => sum + r.rowsToDelete, 0);

    console.log('\nRecords to DELETE:');
    console.table(deleteCounts);
    console.log(`Total operational rows targeted for deletion: ${totalToDelete}`);
    console.log(
      `Sequence counters on shops: ${opts.keepSequences ? 'PRESERVED (--keep-sequences)' : 'RESET to default starting numbers'
      }`
    );

    console.log('\nRecords PRESERVED (untouched):');
    console.table(preservedTargets);

    if (!opts.confirm) {
      console.log('DRY RUN COMPLETE — Zero records were deleted.');
      console.log('To permanently delete these records for this tenant, run:');
      console.log(`  ${buildConfirmCommand(opts, shop.id)}\n`);
      return;
    }

    // Execute atomic wipe inside a single transaction in strict FK-safe order
    const deletedResults: DeleteStepResult[] = [];

    await db.transaction(async (tx) => {
      for (const target of deleteTargets) {
        const res = await tx.delete(target.table).where(target.condition);
        deletedResults.push({
          label: target.label,
          deleted: extractRowCount(res),
        });
      }

      if (!opts.keepSequences) {
        await tx
          .update(shops)
          .set({
            ...DEFAULT_SEQUENCES,
            updatedAt: new Date(),
          })
          .where(eq(shops.id, shop.id));
      }
    });

    const grandTotalDeleted = deletedResults.reduce((sum, r) => sum + r.deleted, 0);

    console.log('\nWipe Transaction Committed Successfully:');
    console.table(deletedResults);
    console.log(`Total rows deleted: ${grandTotalDeleted}`);
    if (!opts.keepSequences) {
      console.log('Shop document sequence counters reset to defaults (10000/5000/2000/3000/6000/7000/8000).');
    }
    console.log(
      '\nNote: If any user is currently signed into this tenant in a browser, ask them to refresh/re-login so local IndexedDB cache reflects the clean state.\n'
    );
  } finally {
    if (dbInitialized) {
      await getPool().end().catch(() => { });
    }
  }
}

main().catch((err) => {
  console.error('Tenant wipe script failed:', err);
  process.exitCode = 1;
});
