import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _munshiNeonPool: Pool | undefined;
  var _munshiRuntimeSchemaPromise: Promise<void> | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

function shouldUseSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (lower.includes('sslmode=disable')) return false;
  if (lower.includes('localhost') || lower.includes('127.0.0.1')) return false;
  return true;
}

/**
 * Lazily creates and caches the Neon PostgreSQL connection pool.
 * Never executes startup probes or reconnect loops (Neon scales to zero and wakes on first query).
 */
export function getPool(): Pool {
  const connectionString = (process.env.DATABASE_URL || '').trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.');
  }

  if (!global._munshiNeonPool) {
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const maxConnections = Number(process.env.PG_POOL_MAX) || (isServerless ? 5 : 10);
    global._munshiNeonPool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: true } : false,
      max: maxConnections,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000,
      statement_timeout: 25_000,
      allowExitOnIdle: isServerless,
    });

    global._munshiNeonPool.on('error', (err) => {
      console.error('Unexpected error on idle Neon PostgreSQL pool client:', err.message);
    });
  }

  return global._munshiNeonPool;
}

export type MunshiDb = NodePgDatabase<typeof schema>;

export function getDb(): MunshiDb {
  return drizzle(getPool(), { schema });
}

const POST_CORE_TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS supplier_purchases (
    id text PRIMARY KEY,
    shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    purchase_number text NOT NULL,
    dealer_id text NOT NULL REFERENCES dealers(id) ON DELETE RESTRICT,
    dealer_name text NOT NULL,
    total_amount bigint NOT NULL,
    amount_paid bigint NOT NULL DEFAULT 0,
    balance_owed bigint NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'unpaid',
    payment_method text NOT NULL DEFAULT 'Credit',
    payment_breakdown jsonb,
    cash_source text NOT NULL DEFAULT 'drawer',
    reference_number text NOT NULL DEFAULT '',
    lot_number text,
    items_summary text,
    notes text NOT NULL DEFAULT '',
    recorded_by_id text NOT NULL,
    recorded_by_name text NOT NULL,
    purchased_at text NOT NULL,
    idempotency_key text,
    is_reversed boolean NOT NULL DEFAULT false,
    reversed_at text,
    reversed_by text,
    reversal_reason text,
    created_at_ts timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS supplier_payments (
    id text PRIMARY KEY,
    shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    payment_number text NOT NULL,
    dealer_id text NOT NULL REFERENCES dealers(id) ON DELETE RESTRICT,
    dealer_name text NOT NULL,
    amount bigint NOT NULL,
    payment_method text NOT NULL,
    payment_breakdown jsonb,
    cash_source text NOT NULL DEFAULT 'drawer',
    reference_number text NOT NULL DEFAULT '',
    paid_by_id text NOT NULL,
    paid_by_name text NOT NULL,
    paid_at text NOT NULL,
    notes text NOT NULL DEFAULT '',
    purchase_id text,
    idempotency_key text,
    is_reversed boolean NOT NULL DEFAULT false,
    reversed_at text,
    reversed_by text,
    reversal_reason text,
    created_at_ts timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS supplier_payment_allocations (
    id text PRIMARY KEY,
    shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    supplier_payment_id text NOT NULL REFERENCES supplier_payments(id) ON DELETE CASCADE,
    purchase_id text NOT NULL REFERENCES supplier_purchases(id) ON DELETE CASCADE,
    purchase_number text NOT NULL,
    amount bigint NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS daily_registers (
    id text PRIMARY KEY,
    shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    business_date text NOT NULL,
    status text NOT NULL DEFAULT 'open',
    opening_cash bigint NOT NULL DEFAULT 0,
    opened_by_id text NOT NULL,
    opened_by_name text NOT NULL,
    opened_at text NOT NULL,
    opening_notes text NOT NULL DEFAULT '',
    cash_sales_total bigint NOT NULL DEFAULT 0,
    cash_payments_received bigint NOT NULL DEFAULT 0,
    cash_loans_given bigint NOT NULL DEFAULT 0,
    cash_supplier_payments bigint NOT NULL DEFAULT 0,
    cash_expenses bigint NOT NULL DEFAULT 0,
    owner_cash_added bigint NOT NULL DEFAULT 0,
    owner_drawings_cash bigint NOT NULL DEFAULT 0,
    expected_closing_cash bigint NOT NULL DEFAULT 0,
    actual_closing_cash bigint,
    variance bigint,
    closed_by_id text,
    closed_by_name text,
    closed_at text,
    closing_notes text NOT NULL DEFAULT '',
    created_at_ts timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id text PRIMARY KEY,
    shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    expense_number text NOT NULL,
    category text NOT NULL,
    title text NOT NULL,
    amount bigint NOT NULL,
    payment_method text NOT NULL DEFAULT 'Cash',
    expense_date text NOT NULL,
    recorded_at text NOT NULL,
    recorded_by_id text NOT NULL,
    recorded_by_name text NOT NULL,
    reference_number text NOT NULL DEFAULT '',
    notes text NOT NULL DEFAULT '',
    idempotency_key text NOT NULL,
    is_reversed boolean NOT NULL DEFAULT false,
    reversed_at text,
    reversed_by text,
    reversal_reason text,
    created_at_ts timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS owner_capital_entries (
    id text PRIMARY KEY,
    shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    entry_number text NOT NULL,
    entry_type text NOT NULL,
    amount bigint NOT NULL,
    payment_method text NOT NULL DEFAULT 'Cash',
    entry_date text NOT NULL,
    recorded_at text NOT NULL,
    recorded_by_id text NOT NULL,
    recorded_by_name text NOT NULL,
    notes text NOT NULL DEFAULT '',
    idempotency_key text NOT NULL,
    is_reversed boolean NOT NULL DEFAULT false,
    reversed_at text,
    reversed_by text,
    reversal_reason text,
    created_at_ts timestamptz NOT NULL DEFAULT now()
  )`,
];

const ADDITIVE_COLUMNS_SQL = `
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS feature_config jsonb;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS purchase_seq integer NOT NULL DEFAULT 3000;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS supplier_payment_seq integer NOT NULL DEFAULT 6000;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS expense_seq integer NOT NULL DEFAULT 7000;
  ALTER TABLE shops ADD COLUMN IF NOT EXISTS owner_entry_seq integer NOT NULL DEFAULT 8000;
  ALTER TABLE supplier_purchases ADD COLUMN IF NOT EXISTS cash_source text NOT NULL DEFAULT 'drawer';
  ALTER TABLE supplier_payments ADD COLUMN IF NOT EXISTS cash_source text NOT NULL DEFAULT 'drawer';
  ALTER TABLE sales ADD COLUMN IF NOT EXISTS payment_breakdown jsonb;
  ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_breakdown jsonb;
  ALTER TABLE supplier_purchases ADD COLUMN IF NOT EXISTS payment_breakdown jsonb;
  ALTER TABLE supplier_payments ADD COLUMN IF NOT EXISTS payment_breakdown jsonb;
  ALTER TABLE daily_registers ADD COLUMN IF NOT EXISTS cash_supplier_payments bigint NOT NULL DEFAULT 0;
  ALTER TABLE daily_registers ADD COLUMN IF NOT EXISTS owner_cash_added bigint NOT NULL DEFAULT 0;
  ALTER TABLE daily_registers ADD COLUMN IF NOT EXISTS owner_drawings_cash bigint NOT NULL DEFAULT 0;
  ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_name text;
  ALTER TABLE sales ADD COLUMN IF NOT EXISTS customer_phone text;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS is_platform_admin boolean NOT NULL DEFAULT false;
  ALTER TABLE shop_memberships ADD COLUMN IF NOT EXISTS display_name text;
  ALTER TABLE shop_memberships ADD COLUMN IF NOT EXISTS display_phone text;
  ALTER TABLE dealers ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'customer';
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS phone_type text NOT NULL DEFAULT 'iphone';
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS ram text NOT NULL DEFAULT '';
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS supplier_phone text;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS supplier_dealer_id text;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS supplier_purchase_id text;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS source_type text NOT NULL DEFAULT 'wholesale_lot';
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS seller_name text;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS seller_phone text;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS seller_cnic text;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS is_cplc_clear boolean NOT NULL DEFAULT false;
  ALTER TABLE mobile_units ADD COLUMN IF NOT EXISTS cplc_status text NOT NULL DEFAULT 'not_applicable';
  ALTER TABLE mobile_units ALTER COLUMN battery_health DROP NOT NULL;
  ALTER TABLE mobile_units ALTER COLUMN battery_health DROP DEFAULT;
  ALTER TABLE mobile_units ALTER COLUMN brand_name SET DEFAULT '';
  ALTER TABLE mobile_units ALTER COLUMN storage SET DEFAULT '';
  ALTER TABLE mobile_units ALTER COLUMN color SET DEFAULT '';
`;

const POST_CORE_STANDARD_INDEXES = [
  `CREATE INDEX IF NOT EXISTS supplier_purchases_shop_dealer_idx ON supplier_purchases (shop_id, dealer_id)`,
  `CREATE INDEX IF NOT EXISTS supplier_payments_shop_dealer_idx ON supplier_payments (shop_id, dealer_id)`,
  `CREATE INDEX IF NOT EXISTS supplier_pay_alloc_payment_idx ON supplier_payment_allocations (shop_id, supplier_payment_id)`,
  `CREATE INDEX IF NOT EXISTS supplier_pay_alloc_purchase_idx ON supplier_payment_allocations (shop_id, purchase_id)`,
  `CREATE INDEX IF NOT EXISTS daily_registers_shop_ts_idx ON daily_registers (shop_id, created_at_ts)`,
  `CREATE INDEX IF NOT EXISTS expenses_shop_date_idx ON expenses (shop_id, expense_date)`,
  `CREATE INDEX IF NOT EXISTS owner_capital_entries_shop_date_idx ON owner_capital_entries (shop_id, entry_date)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_shop_created_idx ON mobile_units (shop_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_shop_added_idx ON mobile_units (shop_id, added_at)`,
  `CREATE INDEX IF NOT EXISTS sales_shop_bizdate_idx ON sales (shop_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS payments_shop_created_idx ON payments (shop_id, created_at_ts)`,
  `CREATE INDEX IF NOT EXISTS supplier_purchases_shop_created_idx ON supplier_purchases (shop_id, created_at_ts)`,
  `CREATE INDEX IF NOT EXISTS supplier_payments_shop_created_idx ON supplier_payments (shop_id, created_at_ts)`,
  `CREATE INDEX IF NOT EXISTS dealer_loans_shop_created_idx ON dealer_loans (shop_id, created_at_ts)`,
  `CREATE INDEX IF NOT EXISTS idempotency_keys_created_idx ON idempotency_keys (created_at)`,
  `CREATE INDEX IF NOT EXISTS dealers_shop_type_name_idx ON dealers (shop_id, account_type, business_name)`,
  `CREATE INDEX IF NOT EXISTS products_shop_cat_brand_idx ON products (shop_id, category_id, brand_id)`,
  `CREATE INDEX IF NOT EXISTS payments_shop_dealer_created_idx ON payments (shop_id, dealer_id, created_at_ts)`,
  `CREATE TABLE IF NOT EXISTS platform_settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // 5-Year Scale Composite, Partial & FK Indexes
  `CREATE INDEX IF NOT EXISTS sales_shop_active_ts_idx ON sales (shop_id, created_at_ts DESC) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS sales_shop_active_bizdate_idx ON sales (shop_id, created_at) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS sales_shop_status_active_ts_idx ON sales (shop_id, status, created_at_ts DESC) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS sales_active_ts_idx ON sales (created_at_ts) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS sales_payment_breakdown_gin ON sales USING GIN (payment_breakdown jsonb_path_ops)`,
  `CREATE INDEX IF NOT EXISTS sale_items_shop_product_idx ON sale_items (shop_id, product_id)`,
  `CREATE INDEX IF NOT EXISTS payments_shop_active_received_idx ON payments (shop_id, received_at) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS payments_shop_active_ts_idx ON payments (shop_id, created_at_ts DESC) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS payments_shop_method_active_ts_idx ON payments (shop_id, payment_method, created_at_ts DESC) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS payments_active_ts_idx ON payments (created_at_ts) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS mobile_units_shop_status_created_idx ON mobile_units (shop_id, status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_shop_shelf_idx ON mobile_units (shop_id, shelf_id)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_shop_purchase_idx ON mobile_units (shop_id, supplier_purchase_id)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_shop_sup_dealer_idx ON mobile_units (shop_id, supplier_dealer_id)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_status_shop_idx ON mobile_units (status, shop_id)`,
  `CREATE INDEX IF NOT EXISTS expenses_shop_ts_desc_idx ON expenses (shop_id, created_at_ts DESC)`,
  `CREATE INDEX IF NOT EXISTS expenses_shop_active_ts_idx ON expenses (shop_id, created_at_ts DESC) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS expenses_shop_active_date_idx ON expenses (shop_id, expense_date) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS expenses_active_ts_idx ON expenses (created_at_ts) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS owner_capital_shop_ts_desc_idx ON owner_capital_entries (shop_id, created_at_ts DESC)`,
  `CREATE INDEX IF NOT EXISTS owner_capital_shop_active_date_idx ON owner_capital_entries (shop_id, entry_date) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS audit_logs_shop_entity_id_idx ON audit_logs (shop_id, entity_id)`,
  `CREATE INDEX IF NOT EXISTS audit_logs_shop_entity_type_ts_idx ON audit_logs (shop_id, entity_type, created_at_ts DESC)`,
  `CREATE INDEX IF NOT EXISTS supplier_purchases_open_balance_idx ON supplier_purchases (shop_id, dealer_id) WHERE is_reversed = false AND balance_owed > 0`,
  `CREATE INDEX IF NOT EXISTS supplier_payments_shop_purchase_idx ON supplier_payments (shop_id, purchase_id)`,
  `CREATE INDEX IF NOT EXISTS supplier_payments_shop_active_paid_idx ON supplier_payments (shop_id, paid_at) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS dealer_loans_shop_active_given_idx ON dealer_loans (shop_id, given_at) WHERE is_reversed = false`,
  `CREATE INDEX IF NOT EXISTS stock_movements_shop_product_idx ON stock_movements (shop_id, product_id)`,
  `CREATE INDEX IF NOT EXISTS stock_movements_shop_from_shelf_idx ON stock_movements (shop_id, from_shelf_id)`,
  `CREATE INDEX IF NOT EXISTS stock_movements_shop_to_shelf_idx ON stock_movements (shop_id, to_shelf_id)`,
  `CREATE INDEX IF NOT EXISTS stock_adjustments_shop_product_idx ON stock_adjustments (shop_id, product_id)`,
  `CREATE INDEX IF NOT EXISTS stock_adjustments_shop_shelf_idx ON stock_adjustments (shop_id, shelf_id)`,
  `CREATE INDEX IF NOT EXISTS notifications_shop_ts_desc_idx ON notifications (shop_id, created_at_ts DESC)`,
  `CREATE INDEX IF NOT EXISTS products_shop_tracking_name_idx ON products (shop_id, tracking_type, name)`,
  `CREATE INDEX IF NOT EXISTS products_shop_brand_idx ON products (shop_id, brand_id)`,
];

const PG_TRGM_INDEX_STATEMENTS = [
  `CREATE INDEX IF NOT EXISTS sales_invoice_trgm_idx ON sales USING GIN (invoice_number gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS sales_dealer_name_trgm_idx ON sales USING GIN (dealer_name gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS sales_customer_name_trgm_idx ON sales USING GIN (customer_name gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS sales_customer_phone_trgm_idx ON sales USING GIN (customer_phone gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS payments_number_trgm_idx ON payments USING GIN (payment_number gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS payments_dealer_name_trgm_idx ON payments USING GIN (dealer_name gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS payments_ref_trgm_idx ON payments USING GIN (reference_number gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_imei_trgm_idx ON mobile_units USING GIN (imei gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_model_trgm_idx ON mobile_units USING GIN (model_name gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_brand_trgm_idx ON mobile_units USING GIN (brand_name gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_lot_trgm_idx ON mobile_units USING GIN (lot_number gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS mobile_units_supplier_trgm_idx ON mobile_units USING GIN (supplier gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS expenses_title_trgm_idx ON expenses USING GIN (title gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS expenses_number_trgm_idx ON expenses USING GIN (expense_number gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS audit_logs_summary_trgm_idx ON audit_logs USING GIN (summary gin_trgm_ops)`,
  `CREATE INDEX IF NOT EXISTS audit_logs_actor_trgm_idx ON audit_logs USING GIN (actor_name gin_trgm_ops)`,
];

const RUNTIME_SCHEMA_VERSION = '2026.12.25.v1';

async function applyTrigramIndexes(pool: Pool): Promise<void> {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await pool.query(PG_TRGM_INDEX_STATEMENTS.join(';\n'));
  } catch (err) {
    console.warn(
      '[Munshi Schema] pg_trgm extension or trigram GIN indexes skipped:',
      err instanceof Error ? err.message : err
    );
  }
}

async function recordRuntimeSchemaVersion(pool: Pool): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO platform_settings (key, value, updated_at)
       VALUES ('runtime_schema_version', jsonb_build_object('version', $1::text), now())
       ON CONFLICT (key) DO UPDATE SET value = jsonb_build_object('version', $1::text), updated_at = now()`,
      [RUNTIME_SCHEMA_VERSION]
    );
  } catch (err) {
    console.warn(
      '[Munshi Schema] Failed to record runtime_schema_version:',
      err instanceof Error ? err.message : err
    );
  }
}

const POST_CORE_UNIQUE_INDEXES = [
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_purchases_shop_number_uidx ON supplier_purchases (shop_id, purchase_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_purchases_shop_idempotency_uidx ON supplier_purchases (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_payments_shop_number_uidx ON supplier_payments (shop_id, payment_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_payments_shop_idempotency_uidx ON supplier_payments (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS expenses_shop_number_uidx ON expenses (shop_id, expense_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS expenses_shop_idempotency_uidx ON expenses (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS owner_capital_entries_shop_number_uidx ON owner_capital_entries (shop_id, entry_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS owner_capital_entries_shop_idempotency_uidx ON owner_capital_entries (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS daily_registers_shop_date_uidx ON daily_registers (shop_id, business_date)`,
];

/**
 * Ensures all required tables, additive columns, and unique indexes exist in Neon PostgreSQL
 * without blocking server boot. Runs at most once per process lifetime.
 */
export async function ensureRuntimeSchema(): Promise<void> {
  if (!isDatabaseConfigured()) return;
  if (!global._munshiRuntimeSchemaPromise) {
    global._munshiRuntimeSchemaPromise = (async () => {
      const pool = getPool();

      // Ultra-fast path: 1 lightweight read-only SELECT with zero DDL locks when already at current schema version
      try {
        const verRes = await pool.query(
          `SELECT value->>'version' AS v FROM platform_settings WHERE key = 'runtime_schema_version' LIMIT 1`
        );
        if (verRes.rows[0]?.v === RUNTIME_SCHEMA_VERSION) {
          return;
        }
      } catch {
        // platform_settings table may not exist yet; proceed to schema check
      }

      // Fast-path: Check if core schema has already been initialized in the database
      try {
        const check = await pool.query(`SELECT to_regclass('public.shops') AS table_exists`);
        if (check.rows[0]?.table_exists) {
          // Schema already exists: apply all post-core tables, additive columns, and indexes cleanly
          await pool.query(
            [
              ...POST_CORE_TABLE_STATEMENTS,
              ADDITIVE_COLUMNS_SQL,
              ...POST_CORE_STANDARD_INDEXES,
            ].join(';\n')
          );
          for (const stmt of POST_CORE_UNIQUE_INDEXES) {
            try {
              await pool.query(stmt);
            } catch (idxErr) {
              console.warn(
                '[Munshi Schema] Deferred unique index creation due to existing duplicate rows:',
                idxErr instanceof Error ? idxErr.message : idxErr
              );
            }
          }
          await applyTrigramIndexes(pool);
          await recordRuntimeSchemaVersion(pool);
          return;
        }
      } catch (fastErr) {
        console.warn(
          '[Munshi Schema] Fast-path schema migration notice, falling through to full init:',
          fastErr instanceof Error ? fastErr.message : fastErr
        );
      }

      const tableStatements = [
        `CREATE TABLE IF NOT EXISTS shops (
          id text PRIMARY KEY,
          name text NOT NULL,
          slug text NOT NULL UNIQUE,
          tagline text DEFAULT 'Mobile Phones & Accessories Wholesale',
          logo_url text,
          address text NOT NULL DEFAULT '',
          phone text NOT NULL DEFAULT '',
          email text NOT NULL DEFAULT '',
          currency text NOT NULL DEFAULT 'PKR',
          ntn text,
          tax_number text,
          invoice_footer_text text NOT NULL DEFAULT 'Thank you for your business!',
          terms_conditions text NOT NULL DEFAULT 'Goods once sold can be exchanged within 7 days with original receipt.',
          credit_policy jsonb NOT NULL DEFAULT '{"defaultCreditLimit":100000,"creditExceededBehavior":"manager_approval","allowNegativeInventory":false,"largeOutstandingThreshold":250000,"allowExceedWithApproval":true,"requireManagerOverrideReason":true,"maxOverLimitPercentage":25}'::jsonb,
          invoice_seq integer NOT NULL DEFAULT 10000,
          payment_seq integer NOT NULL DEFAULT 5000,
          loan_seq integer NOT NULL DEFAULT 2000,
          purchase_seq integer NOT NULL DEFAULT 3000,
          supplier_payment_seq integer NOT NULL DEFAULT 6000,
          expense_seq integer NOT NULL DEFAULT 7000,
          owner_entry_seq integer NOT NULL DEFAULT 8000,
          feature_config jsonb,
          status text NOT NULL DEFAULT 'active',
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS users (
          id text PRIMARY KEY,
          google_sub text UNIQUE,
          email text NOT NULL,
          password_hash text,
          name text NOT NULL,
          username text NOT NULL,
          phone text NOT NULL DEFAULT '',
          avatar_url text,
          avatar_initials text NOT NULL DEFAULT 'MU',
          is_platform_admin boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now(),
          last_login_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS shop_memberships (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role text NOT NULL DEFAULT 'sales_worker',
          status text NOT NULL DEFAULT 'active',
          display_name text,
          display_phone text,
          permission_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
          joined_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS shop_invitations (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          email text NOT NULL,
          name text NOT NULL DEFAULT '',
          phone text NOT NULL DEFAULT '',
          role text NOT NULL DEFAULT 'sales_worker',
          permission_overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
          invited_by_user_id text NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          status text NOT NULL DEFAULT 'pending',
          expires_at timestamptz NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS categories (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          name text NOT NULL,
          description text NOT NULL DEFAULT '',
          status text NOT NULL DEFAULT 'active',
          created_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS brands (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          name text NOT NULL,
          status text NOT NULL DEFAULT 'active',
          created_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS shelves (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          shelf_number text NOT NULL,
          name text NOT NULL,
          description text NOT NULL DEFAULT '',
          warehouse_id text NOT NULL DEFAULT 'wh-main',
          status text NOT NULL DEFAULT 'active',
          created_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS products (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          sku text NOT NULL,
          barcode text NOT NULL DEFAULT '',
          name text NOT NULL,
          brand_id text REFERENCES brands(id) ON DELETE SET NULL,
          brand_name text NOT NULL DEFAULT '',
          category_id text REFERENCES categories(id) ON DELETE SET NULL,
          category_name text NOT NULL DEFAULT '',
          description text NOT NULL DEFAULT '',
          purchase_cost bigint NOT NULL DEFAULT 0,
          selling_price bigint NOT NULL DEFAULT 0,
          dozen_price bigint,
          carton_price bigint,
          min_stock_level integer NOT NULL DEFAULT 5,
          unit text NOT NULL DEFAULT 'Piece',
          carton_pack_size integer DEFAULT 50,
          tracking_type text NOT NULL DEFAULT 'quantity',
          status text NOT NULL DEFAULT 'active',
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS inventory_locations (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          shelf_id text NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
          shelf_number text NOT NULL,
          quantity integer NOT NULL DEFAULT 0,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS mobile_units (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          imei text NOT NULL,
          product_id text NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          model_name text NOT NULL,
          brand_name text NOT NULL DEFAULT '',
          phone_type text NOT NULL DEFAULT 'iphone',
          ram text NOT NULL DEFAULT '',
          storage text NOT NULL DEFAULT '',
          color text NOT NULL DEFAULT '',
          battery_health smallint,
          pta_status text NOT NULL DEFAULT 'Non-PTA',
          lot_number text NOT NULL,
          supplier text,
          supplier_phone text,
          supplier_dealer_id text,
          supplier_purchase_id text,
          shelf_id text NOT NULL REFERENCES shelves(id) ON DELETE RESTRICT,
          shelf_number text NOT NULL,
          purchase_cost bigint NOT NULL DEFAULT 0,
          selling_price bigint NOT NULL DEFAULT 0,
          status text NOT NULL DEFAULT 'available',
          added_at text NOT NULL,
          added_by text NOT NULL,
          sold_sale_id text,
          sold_invoice_number text,
          sold_to_dealer_id text,
          sold_to_dealer_name text,
          sold_at text,
          sold_price bigint,
          notes text,
          idempotency_key text,
          source_type text NOT NULL DEFAULT 'wholesale_lot',
          seller_name text,
          seller_phone text,
          seller_cnic text,
          is_cplc_clear boolean NOT NULL DEFAULT false,
          cplc_status text NOT NULL DEFAULT 'not_applicable',
          created_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS dealers (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          is_walk_in boolean NOT NULL DEFAULT false,
          account_type text NOT NULL DEFAULT 'customer',
          business_name text NOT NULL,
          contact_person text NOT NULL DEFAULT '',
          phone text NOT NULL DEFAULT '',
          whatsapp text NOT NULL DEFAULT '',
          address text NOT NULL DEFAULT '',
          city text NOT NULL DEFAULT '',
          notes text NOT NULL DEFAULT '',
          credit_limit bigint NOT NULL DEFAULT 0,
          status text NOT NULL DEFAULT 'active',
          created_at text NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS sales (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          invoice_number text NOT NULL,
          dealer_id text NOT NULL REFERENCES dealers(id) ON DELETE RESTRICT,
          dealer_name text NOT NULL,
          customer_name text,
          customer_phone text,
          employee_id text NOT NULL,
          employee_name text NOT NULL,
          created_at text NOT NULL,
          subtotal bigint NOT NULL,
          discount bigint NOT NULL DEFAULT 0,
          total bigint NOT NULL,
          amount_paid bigint NOT NULL DEFAULT 0,
          outstanding_amount bigint NOT NULL DEFAULT 0,
          payment_method text NOT NULL,
          payment_breakdown jsonb,
          status text NOT NULL,
          notes text,
          idempotency_key text,
          is_reversed boolean NOT NULL DEFAULT false,
          reversed_at text,
          reversed_by text,
          reversal_reason text,
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS sale_items (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          sale_id text NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          product_id text NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          product_name text NOT NULL,
          sku text NOT NULL,
          shelf_id text NOT NULL,
          shelf_number text NOT NULL,
          quantity integer NOT NULL,
          unit text,
          unit_count integer,
          unit_price bigint NOT NULL,
          discount bigint NOT NULL DEFAULT 0,
          line_total bigint NOT NULL,
          mobile_unit_ids jsonb,
          imeis_snapshot jsonb
        )`,
        `CREATE TABLE IF NOT EXISTS payments (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          payment_number text NOT NULL,
          dealer_id text NOT NULL REFERENCES dealers(id) ON DELETE RESTRICT,
          dealer_name text NOT NULL,
          amount bigint NOT NULL,
          payment_method text NOT NULL,
          payment_breakdown jsonb,
          reference_number text NOT NULL DEFAULT '',
          received_by_id text NOT NULL,
          received_by_name text NOT NULL,
          received_at text NOT NULL,
          notes text NOT NULL DEFAULT '',
          idempotency_key text,
          is_reversed boolean NOT NULL DEFAULT false,
          reversed_at text,
          reversed_by text,
          reversal_reason text,
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS payment_allocations (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          payment_id text NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
          sale_id text NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          invoice_number text NOT NULL,
          amount bigint NOT NULL
        )`,
        `CREATE TABLE IF NOT EXISTS dealer_loans (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          loan_number text NOT NULL,
          dealer_id text NOT NULL REFERENCES dealers(id) ON DELETE RESTRICT,
          dealer_name text NOT NULL,
          amount bigint NOT NULL,
          payment_method text NOT NULL,
          reference_number text NOT NULL DEFAULT '',
          due_date text,
          notes text NOT NULL DEFAULT '',
          given_by_id text NOT NULL,
          given_by_name text NOT NULL,
          given_at text NOT NULL,
          idempotency_key text NOT NULL,
          is_reversed boolean NOT NULL DEFAULT false,
          reversed_at text,
          reversed_by text,
          reversal_reason text,
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS stock_movements (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          product_id text NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          product_name text NOT NULL,
          sku text NOT NULL,
          from_shelf_id text NOT NULL,
          from_shelf_number text NOT NULL,
          to_shelf_id text NOT NULL,
          to_shelf_number text NOT NULL,
          quantity integer NOT NULL,
          performed_by_id text NOT NULL,
          performed_by_name text NOT NULL,
          created_at text NOT NULL,
          notes text,
          idempotency_key text,
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS stock_adjustments (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          product_id text NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          product_name text NOT NULL,
          sku text NOT NULL,
          shelf_id text NOT NULL,
          shelf_number text NOT NULL,
          previous_quantity integer NOT NULL,
          new_quantity integer NOT NULL,
          difference integer NOT NULL,
          reason text NOT NULL,
          performed_by_id text NOT NULL,
          performed_by_name text NOT NULL,
          created_at text NOT NULL,
          approval_status text NOT NULL DEFAULT 'approved',
          approved_by text,
          notes text,
          idempotency_key text,
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS audit_logs (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          timestamp text NOT NULL,
          actor_id text NOT NULL,
          actor_name text NOT NULL,
          actor_role text NOT NULL,
          action_verb text NOT NULL,
          entity_type text NOT NULL,
          entity_id text NOT NULL,
          summary text NOT NULL,
          before_state text,
          after_state text,
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS notifications (
          id text PRIMARY KEY,
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          type text NOT NULL,
          title text NOT NULL,
          message text NOT NULL,
          link_url text NOT NULL,
          timestamp text NOT NULL,
          read boolean NOT NULL DEFAULT false,
          severity text NOT NULL DEFAULT 'info',
          created_at_ts timestamptz NOT NULL DEFAULT now()
        )`,
        `CREATE TABLE IF NOT EXISTS idempotency_keys (
          shop_id text NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
          key text NOT NULL,
          endpoint text NOT NULL,
          request_hash text NOT NULL,
          response_status integer NOT NULL,
          response_body jsonb NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (shop_id, key)
        )`,
        ...POST_CORE_TABLE_STATEMENTS,
      ];

      // Create all tables in a single batched query
      await pool.query(tableStatements.join(';\n'));

      // Additive columns for pre-existing databases in a single batched query
      await pool.query(ADDITIVE_COLUMNS_SQL);

      // Non-unique operational indexes in a single batched query
      const standardIndexes = [
        `CREATE INDEX IF NOT EXISTS shop_memberships_user_idx ON shop_memberships (user_id)`,
        `CREATE INDEX IF NOT EXISTS shop_invitations_email_idx ON shop_invitations (lower(email))`,
        `CREATE INDEX IF NOT EXISTS shop_invitations_shop_idx ON shop_invitations (shop_id, status)`,
        `CREATE INDEX IF NOT EXISTS products_shop_barcode_idx ON products (shop_id, barcode)`,
        `CREATE INDEX IF NOT EXISTS products_shop_tracking_idx ON products (shop_id, tracking_type)`,
        `CREATE INDEX IF NOT EXISTS inv_loc_shop_shelf_idx ON inventory_locations (shop_id, shelf_id)`,
        `CREATE INDEX IF NOT EXISTS mobile_units_shop_status_idx ON mobile_units (shop_id, status)`,
        `CREATE INDEX IF NOT EXISTS mobile_units_shop_lot_idx ON mobile_units (shop_id, lot_number)`,
        `CREATE INDEX IF NOT EXISTS mobile_units_shop_product_idx ON mobile_units (shop_id, product_id)`,
        `CREATE INDEX IF NOT EXISTS dealers_shop_idx ON dealers (shop_id, status)`,
        `CREATE INDEX IF NOT EXISTS dealers_shop_phone_idx ON dealers (shop_id, phone)`,
        `CREATE INDEX IF NOT EXISTS sales_shop_dealer_idx ON sales (shop_id, dealer_id)`,
        `CREATE INDEX IF NOT EXISTS sales_shop_customer_phone_idx ON sales (shop_id, customer_phone)`,
        `CREATE INDEX IF NOT EXISTS sales_shop_created_idx ON sales (shop_id, created_at_ts)`,
        `CREATE INDEX IF NOT EXISTS sale_items_sale_idx ON sale_items (shop_id, sale_id)`,
        `CREATE INDEX IF NOT EXISTS payments_shop_dealer_idx ON payments (shop_id, dealer_id)`,
        `CREATE INDEX IF NOT EXISTS payment_alloc_payment_idx ON payment_allocations (shop_id, payment_id)`,
        `CREATE INDEX IF NOT EXISTS payment_alloc_sale_idx ON payment_allocations (shop_id, sale_id)`,
        `CREATE INDEX IF NOT EXISTS dealer_loans_shop_dealer_idx ON dealer_loans (shop_id, dealer_id)`,
        `CREATE INDEX IF NOT EXISTS stock_movements_shop_idx ON stock_movements (shop_id, created_at_ts)`,
        `CREATE INDEX IF NOT EXISTS stock_adjustments_shop_idx ON stock_adjustments (shop_id, created_at_ts)`,
        `CREATE INDEX IF NOT EXISTS audit_logs_shop_ts_idx ON audit_logs (shop_id, created_at_ts)`,
        `CREATE INDEX IF NOT EXISTS notifications_shop_read_idx ON notifications (shop_id, read, created_at_ts)`,
        ...POST_CORE_STANDARD_INDEXES,
      ];
      await pool.query(standardIndexes.join(';\n'));

      // Strict per-shop and auth uniqueness guards (best-effort so pre-existing dev rows never crash boot)
      const uniqueIndexStatements = [
        `CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_uidx ON users (lower(email))`,
        `CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_uidx ON users (lower(trim(username)))`,
        `CREATE UNIQUE INDEX IF NOT EXISTS shop_memberships_shop_user_uidx ON shop_memberships (shop_id, user_id)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS categories_shop_name_uidx ON categories (shop_id, lower(name))`,
        `CREATE UNIQUE INDEX IF NOT EXISTS brands_shop_name_uidx ON brands (shop_id, lower(name))`,
        `CREATE UNIQUE INDEX IF NOT EXISTS shelves_shop_number_uidx ON shelves (shop_id, shelf_number)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS inv_loc_shop_prod_shelf_uidx ON inventory_locations (shop_id, product_id, shelf_id)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS mobile_units_shop_imei_uidx ON mobile_units (shop_id, imei)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS sales_shop_invoice_uidx ON sales (shop_id, invoice_number)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS sales_shop_idempotency_uidx ON sales (shop_id, idempotency_key)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS payments_shop_number_uidx ON payments (shop_id, payment_number)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS payments_shop_idempotency_uidx ON payments (shop_id, idempotency_key)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS dealer_loans_shop_number_uidx ON dealer_loans (shop_id, loan_number)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS dealer_loans_shop_idempotency_uidx ON dealer_loans (shop_id, idempotency_key)`,
        `CREATE UNIQUE INDEX IF NOT EXISTS products_shop_sku_lower_uidx ON products (shop_id, lower(trim(sku)))`,
        `CREATE UNIQUE INDEX IF NOT EXISTS products_shop_barcode_lower_uidx ON products (shop_id, lower(trim(barcode))) WHERE trim(barcode) <> ''`,
        `CREATE UNIQUE INDEX IF NOT EXISTS dealers_shop_phone_norm_uidx ON dealers (shop_id, regexp_replace(phone, '[^0-9]', '', 'g')) WHERE is_walk_in = false AND length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 7`,
        ...POST_CORE_UNIQUE_INDEXES,
      ];
      for (const stmt of uniqueIndexStatements) {
        try {
          await pool.query(stmt);
        } catch (idxErr) {
          console.warn(
            '[Munshi Schema] Deferred unique index creation due to existing duplicate rows:',
            idxErr instanceof Error ? idxErr.message : idxErr
          );
        }
      }
      await applyTrigramIndexes(pool);
      await recordRuntimeSchemaVersion(pool);
    })().catch((err) => {
      global._munshiRuntimeSchemaPromise = undefined;
      throw err;
    });
  }
  return global._munshiRuntimeSchemaPromise;
}

/**
 * Deletes idempotency_keys older than `retentionDays` (default 30) so high-volume
 * multi-tenant write responses do not grow PostgreSQL JSONB storage indefinitely.
 */
export async function cleanupExpiredIdempotencyKeys(retentionDays = 30): Promise<number> {
  if (!isDatabaseConfigured()) return 0;
  const safeDays = Math.max(7, Math.min(365, Math.floor(retentionDays)));
  const pool = getPool();
  const res = await pool.query(
    `DELETE FROM idempotency_keys
     WHERE ctid IN (
       SELECT ctid FROM idempotency_keys
       WHERE created_at < NOW() - ($1::int * INTERVAL '1 day')
       LIMIT 1000
     )`,
    [safeDays]
  );
  return res.rowCount ?? 0;
}
