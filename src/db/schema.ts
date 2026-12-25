import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  CreditPolicySettings,
  MobileUnitSpecSnapshot,
  PaymentBreakdownPart,
  TenantFeatureConfig,
  UserPermissionOverrides,
} from '../types/index.ts';

// ---------------------------------------------------------------------------
// 1. Tenancy, Authentication & Staff Role Assignment (4 Tables)
// ---------------------------------------------------------------------------

export const shops = pgTable(
  'shops',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    tagline: text('tagline').default('Mobile Phones & Accessories Wholesale'),
    logoUrl: text('logo_url'),
    address: text('address').notNull().default(''),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    currency: text('currency').notNull().default('PKR'),
    ntn: text('ntn'),
    taxNumber: text('tax_number'),
    invoiceFooterText: text('invoice_footer_text')
      .notNull()
      .default('Thank you for your business!'),
    termsConditions: text('terms_conditions')
      .notNull()
      .default('Goods once sold can be exchanged within 7 days with original receipt.'),
    creditPolicy: jsonb('credit_policy')
      .$type<CreditPolicySettings>()
      .notNull()
      .default({
        defaultCreditLimit: 100000,
        creditExceededBehavior: 'manager_approval',
        allowNegativeInventory: false,
        largeOutstandingThreshold: 250000,
        allowExceedWithApproval: true,
        requireManagerOverrideReason: true,
        maxOverLimitPercentage: 25,
      }),
    invoiceSeq: integer('invoice_seq').notNull().default(10000),
    paymentSeq: integer('payment_seq').notNull().default(5000),
    loanSeq: integer('loan_seq').notNull().default(2000),
    purchaseSeq: integer('purchase_seq').notNull().default(3000),
    supplierPaymentSeq: integer('supplier_payment_seq').notNull().default(6000),
    expenseSeq: integer('expense_seq').notNull().default(7000),
    ownerEntrySeq: integer('owner_entry_seq').notNull().default(8000),
    featureConfig: jsonb('feature_config').$type<TenantFeatureConfig | null>(),
    status: text('status').notNull().default('active'), // active | suspended
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('shops_slug_uidx').on(table.slug)]
);

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    googleSub: text('google_sub').unique(),
    email: text('email').notNull(),
    passwordHash: text('password_hash'),
    name: text('name').notNull(),
    username: text('username').notNull(),
    phone: text('phone').notNull().default(''),
    avatarUrl: text('avatar_url'),
    avatarInitials: text('avatar_initials').notNull().default('MU'),
    isPlatformAdmin: boolean('is_platform_admin').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('users_email_lower_uidx').on(sql`lower(${table.email})`)]
);

export const shopMemberships = pgTable(
  'shop_memberships',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('sales_worker'), // owner | manager | sales_worker
    status: text('status').notNull().default('active'), // active | inactive
    displayName: text('display_name'),
    displayPhone: text('display_phone'),
    permissionOverrides: jsonb('permission_overrides')
      .$type<UserPermissionOverrides>()
      .notNull()
      .default({}),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('shop_memberships_shop_user_uidx').on(table.shopId, table.userId),
    index('shop_memberships_user_idx').on(table.userId),
  ]
);

export const shopInvitations = pgTable(
  'shop_invitations',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    name: text('name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    role: text('role').notNull().default('sales_worker'), // owner | manager | sales_worker
    permissionOverrides: jsonb('permission_overrides')
      .$type<UserPermissionOverrides>()
      .notNull()
      .default({}),
    invitedByUserId: text('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: text('status').notNull().default('pending'), // pending | accepted | revoked
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('shop_invitations_email_idx').on(sql`lower(${table.email})`),
    index('shop_invitations_shop_idx').on(table.shopId, table.status),
  ]
);

// ---------------------------------------------------------------------------
// 2. Master Catalog & Multi-Rack Warehouse (5 Tables)
// ---------------------------------------------------------------------------

export const categories = pgTable(
  'categories',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_shop_name_uidx').on(table.shopId, sql`lower(${table.name})`),
  ]
);

export const brands = pgTable(
  'brands',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('brands_shop_name_uidx').on(table.shopId, sql`lower(${table.name})`)]
);

export const shelves = pgTable(
  'shelves',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    shelfNumber: text('shelf_number').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    warehouseId: text('warehouse_id').notNull().default('wh-main'),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('shelves_shop_number_uidx').on(table.shopId, table.shelfNumber)]
);

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    sku: text('sku').notNull(),
    barcode: text('barcode').notNull().default(''),
    name: text('name').notNull(),
    brandId: text('brand_id').references(() => brands.id, { onDelete: 'set null' }),
    brandName: text('brand_name').notNull().default(''),
    categoryId: text('category_id').references(() => categories.id, { onDelete: 'set null' }),
    categoryName: text('category_name').notNull().default(''),
    description: text('description').notNull().default(''),
    purchaseCost: bigint('purchase_cost', { mode: 'number' }).notNull().default(0),
    sellingPrice: bigint('selling_price', { mode: 'number' }).notNull().default(0),
    dozenPrice: bigint('dozen_price', { mode: 'number' }),
    cartonPrice: bigint('carton_price', { mode: 'number' }),
    minStockLevel: integer('min_stock_level').notNull().default(5),
    unit: text('unit').notNull().default('Piece'),
    cartonPackSize: integer('carton_pack_size').default(50),
    trackingType: text('tracking_type').notNull().default('quantity'), // quantity | serialized
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('products_shop_sku_uidx').on(table.shopId, table.sku),
    index('products_shop_barcode_idx').on(table.shopId, table.barcode),
    index('products_shop_tracking_idx').on(table.shopId, table.trackingType),
  ]
);

export const inventoryLocations = pgTable(
  'inventory_locations',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    shelfId: text('shelf_id')
      .notNull()
      .references(() => shelves.id, { onDelete: 'cascade' }),
    shelfNumber: text('shelf_number').notNull(),
    quantity: integer('quantity').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('inv_loc_shop_prod_shelf_uidx').on(table.shopId, table.productId, table.shelfId),
    index('inv_loc_shop_shelf_idx').on(table.shopId, table.shelfId),
  ]
);

// ---------------------------------------------------------------------------
// 3. Serialized Mobile Phones (IMEI & Lots) (1 Table)
// ---------------------------------------------------------------------------

export const mobileUnits = pgTable(
  'mobile_units',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    imei: text('imei').notNull(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    modelName: text('model_name').notNull(),
    brandName: text('brand_name').notNull().default(''),
    phoneType: text('phone_type').notNull().default('iphone'), // 'iphone' | 'android' | 'keypad'
    ram: text('ram').notNull().default(''),
    storage: text('storage').notNull().default(''),
    color: text('color').notNull().default(''),
    batteryHealth: smallint('battery_health'),
    ptaStatus: text('pta_status').notNull().default('Non-PTA'), // PTA Approved | Non-PTA | JV / Locked
    lotNumber: text('lot_number').notNull(),
    supplier: text('supplier'),
    supplierPhone: text('supplier_phone'),
    supplierDealerId: text('supplier_dealer_id'),
    supplierPurchaseId: text('supplier_purchase_id'),
    shelfId: text('shelf_id')
      .notNull()
      .references(() => shelves.id, { onDelete: 'restrict' }),
    shelfNumber: text('shelf_number').notNull(),
    purchaseCost: bigint('purchase_cost', { mode: 'number' }).notNull().default(0),
    sellingPrice: bigint('selling_price', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('available'), // available | sold | returned
    addedAt: text('added_at').notNull(),
    addedBy: text('added_by').notNull(),
    soldSaleId: text('sold_sale_id'),
    soldInvoiceNumber: text('sold_invoice_number'),
    soldToDealerId: text('sold_to_dealer_id'),
    soldToDealerName: text('sold_to_dealer_name'),
    soldAt: text('sold_at'),
    soldPrice: bigint('sold_price', { mode: 'number' }),
    notes: text('notes'),
    idempotencyKey: text('idempotency_key'),
    // Customer purchase / Resell & CPLC verification
    sourceType: text('source_type').notNull().default('wholesale_lot'),
    sellerName: text('seller_name'),
    sellerPhone: text('seller_phone'),
    sellerCnic: text('seller_cnic'),
    isCplcClear: boolean('is_cplc_clear').notNull().default(false),
    cplcStatus: text('cplc_status').notNull().default('not_applicable'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('mobile_units_shop_imei_uidx').on(table.shopId, table.imei),
    index('mobile_units_shop_status_idx').on(table.shopId, table.status),
    index('mobile_units_shop_lot_idx').on(table.shopId, table.lotNumber),
    index('mobile_units_shop_product_idx').on(table.shopId, table.productId),
  ]
);

// ---------------------------------------------------------------------------
// 4. CRM Dealers, POS Sales, Payments & Cash Loans (6 Tables)
// ---------------------------------------------------------------------------

export const dealers = pgTable(
  'dealers',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    isWalkIn: boolean('is_walk_in').notNull().default(false),
    businessName: text('business_name').notNull(),
    accountType: text('account_type').notNull().default('customer'), // 'customer' | 'supplier' | 'both'
    contactPerson: text('contact_person').notNull().default(''),
    phone: text('phone').notNull().default(''),
    whatsapp: text('whatsapp').notNull().default(''),
    address: text('address').notNull().default(''),
    city: text('city').notNull().default(''),
    notes: text('notes').notNull().default(''),
    creditLimit: bigint('credit_limit', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('active'),
    createdAt: text('created_at').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('dealers_shop_idx').on(table.shopId, table.status),
    index('dealers_shop_phone_idx').on(table.shopId, table.phone),
  ]
);

export const sales = pgTable(
  'sales',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    invoiceNumber: text('invoice_number').notNull(),
    dealerId: text('dealer_id')
      .notNull()
      .references(() => dealers.id, { onDelete: 'restrict' }),
    dealerName: text('dealer_name').notNull(),
    customerName: text('customer_name'),
    customerPhone: text('customer_phone'),
    employeeId: text('employee_id').notNull(),
    employeeName: text('employee_name').notNull(),
    createdAt: text('created_at').notNull(),
    subtotal: bigint('subtotal', { mode: 'number' }).notNull(),
    discount: bigint('discount', { mode: 'number' }).notNull().default(0),
    total: bigint('total', { mode: 'number' }).notNull(),
    amountPaid: bigint('amount_paid', { mode: 'number' }).notNull().default(0),
    outstandingAmount: bigint('outstanding_amount', { mode: 'number' }).notNull().default(0),
    paymentMethod: text('payment_method').notNull(),
    paymentBreakdown: jsonb('payment_breakdown').$type<PaymentBreakdownPart[]>(),
    status: text('status').notNull(), // paid | partial | outstanding
    notes: text('notes'),
    idempotencyKey: text('idempotency_key'),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('sales_shop_invoice_uidx').on(table.shopId, table.invoiceNumber),
    uniqueIndex('sales_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('sales_shop_dealer_idx').on(table.shopId, table.dealerId),
    index('sales_shop_customer_phone_idx').on(table.shopId, table.customerPhone),
    index('sales_shop_created_idx').on(table.shopId, table.createdAtTs),
  ]
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    saleId: text('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    shelfId: text('shelf_id').notNull(),
    shelfNumber: text('shelf_number').notNull(),
    quantity: integer('quantity').notNull(),
    unit: text('unit'), // piece | dozen | carton
    unitCount: integer('unit_count'),
    unitPrice: bigint('unit_price', { mode: 'number' }).notNull(),
    discount: bigint('discount', { mode: 'number' }).notNull().default(0),
    lineTotal: bigint('line_total', { mode: 'number' }).notNull(),
    mobileUnitIds: jsonb('mobile_unit_ids').$type<string[]>(),
    imeisSnapshot: jsonb('imeis_snapshot').$type<MobileUnitSpecSnapshot[]>(),
  },
  (table) => [index('sale_items_sale_idx').on(table.shopId, table.saleId)]
);

export const payments = pgTable(
  'payments',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    paymentNumber: text('payment_number').notNull(),
    dealerId: text('dealer_id')
      .notNull()
      .references(() => dealers.id, { onDelete: 'restrict' }),
    dealerName: text('dealer_name').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').notNull(),
    paymentBreakdown: jsonb('payment_breakdown').$type<PaymentBreakdownPart[]>(),
    referenceNumber: text('reference_number').notNull().default(''),
    receivedById: text('received_by_id').notNull(),
    receivedByName: text('received_by_name').notNull(),
    receivedAt: text('received_at').notNull(),
    notes: text('notes').notNull().default(''),
    idempotencyKey: text('idempotency_key'),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('payments_shop_number_uidx').on(table.shopId, table.paymentNumber),
    uniqueIndex('payments_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('payments_shop_dealer_idx').on(table.shopId, table.dealerId),
  ]
);

export const paymentAllocations = pgTable(
  'payment_allocations',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    paymentId: text('payment_id')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade' }),
    saleId: text('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    invoiceNumber: text('invoice_number').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('payment_alloc_payment_idx').on(table.shopId, table.paymentId),
    index('payment_alloc_sale_idx').on(table.shopId, table.saleId),
  ]
);

export const dealerLoans = pgTable(
  'dealer_loans',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    loanNumber: text('loan_number').notNull(),
    dealerId: text('dealer_id')
      .notNull()
      .references(() => dealers.id, { onDelete: 'restrict' }),
    dealerName: text('dealer_name').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').notNull(),
    referenceNumber: text('reference_number').notNull().default(''),
    dueDate: text('due_date'),
    notes: text('notes').notNull().default(''),
    givenById: text('given_by_id').notNull(),
    givenByName: text('given_by_name').notNull(),
    givenAt: text('given_at').notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('dealer_loans_shop_number_uidx').on(table.shopId, table.loanNumber),
    uniqueIndex('dealer_loans_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('dealer_loans_shop_dealer_idx').on(table.shopId, table.dealerId),
  ]
);

export const supplierPurchases = pgTable(
  'supplier_purchases',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    purchaseNumber: text('purchase_number').notNull(),
    dealerId: text('dealer_id')
      .notNull()
      .references(() => dealers.id, { onDelete: 'restrict' }),
    dealerName: text('dealer_name').notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    amountPaid: bigint('amount_paid', { mode: 'number' }).notNull().default(0),
    balanceOwed: bigint('balance_owed', { mode: 'number' }).notNull().default(0),
    status: text('status').notNull().default('unpaid'), // paid | partial | unpaid
    paymentMethod: text('payment_method').notNull().default('Credit'),
    paymentBreakdown: jsonb('payment_breakdown').$type<PaymentBreakdownPart[]>(),
    cashSource: text('cash_source').notNull().default('drawer'), // drawer | external
    referenceNumber: text('reference_number').notNull().default(''),
    lotNumber: text('lot_number'),
    itemsSummary: text('items_summary'),
    notes: text('notes').notNull().default(''),
    recordedById: text('recorded_by_id').notNull(),
    recordedByName: text('recorded_by_name').notNull(),
    purchasedAt: text('purchased_at').notNull(),
    idempotencyKey: text('idempotency_key'),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_purchases_shop_number_uidx').on(table.shopId, table.purchaseNumber),
    uniqueIndex('supplier_purchases_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('supplier_purchases_shop_dealer_idx').on(table.shopId, table.dealerId),
  ]
);

export const supplierPayments = pgTable(
  'supplier_payments',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    paymentNumber: text('payment_number').notNull(),
    dealerId: text('dealer_id')
      .notNull()
      .references(() => dealers.id, { onDelete: 'restrict' }),
    dealerName: text('dealer_name').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').notNull(),
    paymentBreakdown: jsonb('payment_breakdown').$type<PaymentBreakdownPart[]>(),
    cashSource: text('cash_source').notNull().default('drawer'), // drawer | external
    referenceNumber: text('reference_number').notNull().default(''),
    paidById: text('paid_by_id').notNull(),
    paidByName: text('paid_by_name').notNull(),
    paidAt: text('paid_at').notNull(),
    notes: text('notes').notNull().default(''),
    purchaseId: text('purchase_id'),
    idempotencyKey: text('idempotency_key'),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('supplier_payments_shop_number_uidx').on(table.shopId, table.paymentNumber),
    uniqueIndex('supplier_payments_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('supplier_payments_shop_dealer_idx').on(table.shopId, table.dealerId),
  ]
);

export const supplierPaymentAllocations = pgTable(
  'supplier_payment_allocations',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    supplierPaymentId: text('supplier_payment_id')
      .notNull()
      .references(() => supplierPayments.id, { onDelete: 'cascade' }),
    purchaseId: text('purchase_id')
      .notNull()
      .references(() => supplierPurchases.id, { onDelete: 'cascade' }),
    purchaseNumber: text('purchase_number').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
  },
  (table) => [
    index('supplier_pay_alloc_payment_idx').on(table.shopId, table.supplierPaymentId),
    index('supplier_pay_alloc_purchase_idx').on(table.shopId, table.purchaseId),
  ]
);

// ---------------------------------------------------------------------------
// 5. Warehouse Operations, Audit, Notifications & Idempotency (5 Tables)
// ---------------------------------------------------------------------------

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    fromShelfId: text('from_shelf_id').notNull(),
    fromShelfNumber: text('from_shelf_number').notNull(),
    toShelfId: text('to_shelf_id').notNull(),
    toShelfNumber: text('to_shelf_number').notNull(),
    quantity: integer('quantity').notNull(),
    performedById: text('performed_by_id').notNull(),
    performedByName: text('performed_by_name').notNull(),
    createdAt: text('created_at').notNull(),
    notes: text('notes'),
    idempotencyKey: text('idempotency_key'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('stock_movements_shop_idx').on(table.shopId, table.createdAtTs)]
);

export const stockAdjustments = pgTable(
  'stock_adjustments',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    productId: text('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    productName: text('product_name').notNull(),
    sku: text('sku').notNull(),
    shelfId: text('shelf_id').notNull(),
    shelfNumber: text('shelf_number').notNull(),
    previousQuantity: integer('previous_quantity').notNull(),
    newQuantity: integer('new_quantity').notNull(),
    difference: integer('difference').notNull(),
    reason: text('reason').notNull(),
    performedById: text('performed_by_id').notNull(),
    performedByName: text('performed_by_name').notNull(),
    createdAt: text('created_at').notNull(),
    approvalStatus: text('approval_status').notNull().default('approved'),
    approvedBy: text('approved_by'),
    notes: text('notes'),
    idempotencyKey: text('idempotency_key'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('stock_adjustments_shop_idx').on(table.shopId, table.createdAtTs)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    timestamp: text('timestamp').notNull(),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    actionVerb: text('action_verb').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    summary: text('summary').notNull(),
    beforeState: text('before_state'),
    afterState: text('after_state'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('audit_logs_shop_ts_idx').on(table.shopId, table.createdAtTs)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    type: text('type').notNull(), // low_stock | credit_limit | large_balance | stock_adjustment | system
    title: text('title').notNull(),
    message: text('message').notNull(),
    linkUrl: text('link_url').notNull(),
    timestamp: text('timestamp').notNull(),
    read: boolean('read').notNull().default(false),
    severity: text('severity').notNull().default('info'), // info | warning | danger
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notifications_shop_read_idx').on(table.shopId, table.read, table.createdAtTs)]
);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    endpoint: text('endpoint').notNull(),
    requestHash: text('request_hash').notNull(),
    responseStatus: integer('response_status').notNull(),
    responseBody: jsonb('response_body').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.shopId, table.key] })]
);

export const dailyRegisters = pgTable(
  'daily_registers',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    businessDate: text('business_date').notNull(), // YYYY-MM-DD
    status: text('status').notNull().default('open'), // open | closed
    openingCash: bigint('opening_cash', { mode: 'number' }).notNull().default(0),
    openedById: text('opened_by_id').notNull(),
    openedByName: text('opened_by_name').notNull(),
    openedAt: text('opened_at').notNull(),
    openingNotes: text('opening_notes').notNull().default(''),
    cashSalesTotal: bigint('cash_sales_total', { mode: 'number' }).notNull().default(0),
    cashPaymentsReceived: bigint('cash_payments_received', { mode: 'number' }).notNull().default(0),
    cashLoansGiven: bigint('cash_loans_given', { mode: 'number' }).notNull().default(0),
    cashSupplierPayments: bigint('cash_supplier_payments', { mode: 'number' }).notNull().default(0),
    cashExpenses: bigint('cash_expenses', { mode: 'number' }).notNull().default(0),
    ownerCashAdded: bigint('owner_cash_added', { mode: 'number' }).notNull().default(0),
    ownerDrawingsCash: bigint('owner_drawings_cash', { mode: 'number' }).notNull().default(0),
    expectedClosingCash: bigint('expected_closing_cash', { mode: 'number' }).notNull().default(0),
    actualClosingCash: bigint('actual_closing_cash', { mode: 'number' }),
    variance: bigint('variance', { mode: 'number' }),
    closedById: text('closed_by_id'),
    closedByName: text('closed_by_name'),
    closedAt: text('closed_at'),
    closingNotes: text('closing_notes').notNull().default(''),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('daily_registers_shop_date_uidx').on(table.shopId, table.businessDate),
    index('daily_registers_shop_ts_idx').on(table.shopId, table.createdAtTs),
  ]
);

export const expenses = pgTable(
  'expenses',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    expenseNumber: text('expense_number').notNull(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    expenseDate: text('expense_date').notNull(),
    recordedAt: text('recorded_at').notNull(),
    recordedById: text('recorded_by_id').notNull(),
    recordedByName: text('recorded_by_name').notNull(),
    referenceNumber: text('reference_number').notNull().default(''),
    notes: text('notes').notNull().default(''),
    idempotencyKey: text('idempotency_key').notNull(),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('expenses_shop_number_uidx').on(table.shopId, table.expenseNumber),
    uniqueIndex('expenses_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('expenses_shop_date_idx').on(table.shopId, table.expenseDate),
  ]
);

export const ownerCapitalEntries = pgTable(
  'owner_capital_entries',
  {
    id: text('id').primaryKey(),
    shopId: text('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    entryNumber: text('entry_number').notNull(),
    entryType: text('entry_type').notNull(), // withdrawal | deposit
    amount: bigint('amount', { mode: 'number' }).notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    entryDate: text('entry_date').notNull(),
    recordedAt: text('recorded_at').notNull(),
    recordedById: text('recorded_by_id').notNull(),
    recordedByName: text('recorded_by_name').notNull(),
    notes: text('notes').notNull().default(''),
    idempotencyKey: text('idempotency_key').notNull(),
    isReversed: boolean('is_reversed').notNull().default(false),
    reversedAt: text('reversed_at'),
    reversedBy: text('reversed_by'),
    reversalReason: text('reversal_reason'),
    createdAtTs: timestamp('created_at_ts', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('owner_capital_entries_shop_number_uidx').on(table.shopId, table.entryNumber),
    uniqueIndex('owner_capital_entries_shop_idempotency_uidx').on(table.shopId, table.idempotencyKey),
    index('owner_capital_entries_shop_date_idx').on(table.shopId, table.entryDate),
  ]
);

export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ---------------------------------------------------------------------------
// Drizzle Relations
// ---------------------------------------------------------------------------

export const shopsRelations = relations(shops, ({ many }) => ({
  memberships: many(shopMemberships),
  invitations: many(shopInvitations),
  dealers: many(dealers),
  products: many(products),
  sales: many(sales),
  payments: many(payments),
  loans: many(dealerLoans),
  supplierPurchases: many(supplierPurchases),
  supplierPayments: many(supplierPayments),
  expenses: many(expenses),
  ownerCapitalEntries: many(ownerCapitalEntries),
}));

export const shopMembershipsRelations = relations(shopMemberships, ({ one }) => ({
  shop: one(shops, { fields: [shopMemberships.shopId], references: [shops.id] }),
  user: one(users, { fields: [shopMemberships.userId], references: [users.id] }),
}));

export const salesRelations = relations(sales, ({ many }) => ({
  items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, { fields: [saleItems.saleId], references: [sales.id] }),
}));

export const paymentsRelations = relations(payments, ({ many }) => ({
  allocations: many(paymentAllocations),
}));

export const paymentAllocationsRelations = relations(paymentAllocations, ({ one }) => ({
  payment: one(payments, { fields: [paymentAllocations.paymentId], references: [payments.id] }),
}));

export const supplierPaymentsRelations = relations(supplierPayments, ({ many }) => ({
  allocations: many(supplierPaymentAllocations),
}));

export const supplierPaymentAllocationsRelations = relations(
  supplierPaymentAllocations,
  ({ one }) => ({
    payment: one(supplierPayments, {
      fields: [supplierPaymentAllocations.supplierPaymentId],
      references: [supplierPayments.id],
    }),
  })
);
