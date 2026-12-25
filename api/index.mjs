var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/server/vercelEntry.ts
import "dotenv/config";

// src/server/app.ts
import crypto3 from "node:crypto";
import zlib from "node:zlib";
import express from "express";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  auditLogs: () => auditLogs,
  brands: () => brands,
  categories: () => categories,
  dailyRegisters: () => dailyRegisters,
  dealerLoans: () => dealerLoans,
  dealers: () => dealers,
  expenses: () => expenses,
  idempotencyKeys: () => idempotencyKeys,
  inventoryLocations: () => inventoryLocations,
  mobileUnits: () => mobileUnits,
  notifications: () => notifications,
  ownerCapitalEntries: () => ownerCapitalEntries,
  paymentAllocations: () => paymentAllocations,
  paymentAllocationsRelations: () => paymentAllocationsRelations,
  payments: () => payments,
  paymentsRelations: () => paymentsRelations,
  platformSettings: () => platformSettings,
  products: () => products,
  saleItems: () => saleItems,
  saleItemsRelations: () => saleItemsRelations,
  sales: () => sales,
  salesRelations: () => salesRelations,
  shelves: () => shelves,
  shopInvitations: () => shopInvitations,
  shopMemberships: () => shopMemberships,
  shopMembershipsRelations: () => shopMembershipsRelations,
  shops: () => shops,
  shopsRelations: () => shopsRelations,
  stockAdjustments: () => stockAdjustments,
  stockMovements: () => stockMovements,
  supplierPaymentAllocations: () => supplierPaymentAllocations,
  supplierPaymentAllocationsRelations: () => supplierPaymentAllocationsRelations,
  supplierPayments: () => supplierPayments,
  supplierPaymentsRelations: () => supplierPaymentsRelations,
  supplierPurchases: () => supplierPurchases,
  users: () => users
});
import { relations, sql } from "drizzle-orm";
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
  uniqueIndex
} from "drizzle-orm/pg-core";
var shops = pgTable(
  "shops",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    tagline: text("tagline").default("Mobile Phones & Accessories Wholesale"),
    logoUrl: text("logo_url"),
    address: text("address").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    currency: text("currency").notNull().default("PKR"),
    ntn: text("ntn"),
    taxNumber: text("tax_number"),
    invoiceFooterText: text("invoice_footer_text").notNull().default("Thank you for your business!"),
    termsConditions: text("terms_conditions").notNull().default("Goods once sold can be exchanged within 7 days with original receipt."),
    creditPolicy: jsonb("credit_policy").$type().notNull().default({
      defaultCreditLimit: 1e5,
      creditExceededBehavior: "manager_approval",
      allowNegativeInventory: false,
      largeOutstandingThreshold: 25e4,
      allowExceedWithApproval: true,
      requireManagerOverrideReason: true,
      maxOverLimitPercentage: 25
    }),
    invoiceSeq: integer("invoice_seq").notNull().default(1e4),
    paymentSeq: integer("payment_seq").notNull().default(5e3),
    loanSeq: integer("loan_seq").notNull().default(2e3),
    purchaseSeq: integer("purchase_seq").notNull().default(3e3),
    supplierPaymentSeq: integer("supplier_payment_seq").notNull().default(6e3),
    expenseSeq: integer("expense_seq").notNull().default(7e3),
    ownerEntrySeq: integer("owner_entry_seq").notNull().default(8e3),
    featureConfig: jsonb("feature_config").$type(),
    status: text("status").notNull().default("active"),
    // active | suspended
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [uniqueIndex("shops_slug_uidx").on(table.slug)]
);
var users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    googleSub: text("google_sub").unique(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    name: text("name").notNull(),
    username: text("username").notNull(),
    phone: text("phone").notNull().default(""),
    avatarUrl: text("avatar_url"),
    avatarInitials: text("avatar_initials").notNull().default("MU"),
    isPlatformAdmin: boolean("is_platform_admin").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [uniqueIndex("users_email_lower_uidx").on(sql`lower(${table.email})`)]
);
var shopMemberships = pgTable(
  "shop_memberships",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("sales_worker"),
    // owner | manager | sales_worker
    status: text("status").notNull().default("active"),
    // active | inactive
    displayName: text("display_name"),
    displayPhone: text("display_phone"),
    permissionOverrides: jsonb("permission_overrides").$type().notNull().default({}),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("shop_memberships_shop_user_uidx").on(table.shopId, table.userId),
    index("shop_memberships_user_idx").on(table.userId)
  ]
);
var shopInvitations = pgTable(
  "shop_invitations",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    name: text("name").notNull().default(""),
    phone: text("phone").notNull().default(""),
    role: text("role").notNull().default("sales_worker"),
    // owner | manager | sales_worker
    permissionOverrides: jsonb("permission_overrides").$type().notNull().default({}),
    invitedByUserId: text("invited_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    status: text("status").notNull().default("pending"),
    // pending | accepted | revoked
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("shop_invitations_email_idx").on(sql`lower(${table.email})`),
    index("shop_invitations_shop_idx").on(table.shopId, table.status)
  ]
);
var categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("categories_shop_name_uidx").on(table.shopId, sql`lower(${table.name})`)
  ]
);
var brands = pgTable(
  "brands",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [uniqueIndex("brands_shop_name_uidx").on(table.shopId, sql`lower(${table.name})`)]
);
var shelves = pgTable(
  "shelves",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    shelfNumber: text("shelf_number").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    warehouseId: text("warehouse_id").notNull().default("wh-main"),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [uniqueIndex("shelves_shop_number_uidx").on(table.shopId, table.shelfNumber)]
);
var products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    barcode: text("barcode").notNull().default(""),
    name: text("name").notNull(),
    brandId: text("brand_id").references(() => brands.id, { onDelete: "set null" }),
    brandName: text("brand_name").notNull().default(""),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    categoryName: text("category_name").notNull().default(""),
    description: text("description").notNull().default(""),
    purchaseCost: bigint("purchase_cost", { mode: "number" }).notNull().default(0),
    sellingPrice: bigint("selling_price", { mode: "number" }).notNull().default(0),
    dozenPrice: bigint("dozen_price", { mode: "number" }),
    cartonPrice: bigint("carton_price", { mode: "number" }),
    minStockLevel: integer("min_stock_level").notNull().default(5),
    unit: text("unit").notNull().default("Piece"),
    cartonPackSize: integer("carton_pack_size").default(50),
    trackingType: text("tracking_type").notNull().default("quantity"),
    // quantity | serialized
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("products_shop_sku_uidx").on(table.shopId, table.sku),
    index("products_shop_barcode_idx").on(table.shopId, table.barcode),
    index("products_shop_tracking_idx").on(table.shopId, table.trackingType)
  ]
);
var inventoryLocations = pgTable(
  "inventory_locations",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    shelfId: text("shelf_id").notNull().references(() => shelves.id, { onDelete: "cascade" }),
    shelfNumber: text("shelf_number").notNull(),
    quantity: integer("quantity").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("inv_loc_shop_prod_shelf_uidx").on(table.shopId, table.productId, table.shelfId),
    index("inv_loc_shop_shelf_idx").on(table.shopId, table.shelfId)
  ]
);
var mobileUnits = pgTable(
  "mobile_units",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    imei: text("imei").notNull(),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    modelName: text("model_name").notNull(),
    brandName: text("brand_name").notNull().default(""),
    phoneType: text("phone_type").notNull().default("iphone"),
    // 'iphone' | 'android' | 'keypad'
    ram: text("ram").notNull().default(""),
    storage: text("storage").notNull().default(""),
    color: text("color").notNull().default(""),
    batteryHealth: smallint("battery_health"),
    ptaStatus: text("pta_status").notNull().default("Non-PTA"),
    // PTA Approved | Non-PTA | JV / Locked
    lotNumber: text("lot_number").notNull(),
    supplier: text("supplier"),
    supplierPhone: text("supplier_phone"),
    supplierDealerId: text("supplier_dealer_id"),
    supplierPurchaseId: text("supplier_purchase_id"),
    shelfId: text("shelf_id").notNull().references(() => shelves.id, { onDelete: "restrict" }),
    shelfNumber: text("shelf_number").notNull(),
    purchaseCost: bigint("purchase_cost", { mode: "number" }).notNull().default(0),
    sellingPrice: bigint("selling_price", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("available"),
    // available | sold | returned
    addedAt: text("added_at").notNull(),
    addedBy: text("added_by").notNull(),
    soldSaleId: text("sold_sale_id"),
    soldInvoiceNumber: text("sold_invoice_number"),
    soldToDealerId: text("sold_to_dealer_id"),
    soldToDealerName: text("sold_to_dealer_name"),
    soldAt: text("sold_at"),
    soldPrice: bigint("sold_price", { mode: "number" }),
    notes: text("notes"),
    idempotencyKey: text("idempotency_key"),
    // Customer purchase / Resell & CPLC verification
    sourceType: text("source_type").notNull().default("wholesale_lot"),
    sellerName: text("seller_name"),
    sellerPhone: text("seller_phone"),
    sellerCnic: text("seller_cnic"),
    isCplcClear: boolean("is_cplc_clear").notNull().default(false),
    cplcStatus: text("cplc_status").notNull().default("not_applicable"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("mobile_units_shop_imei_uidx").on(table.shopId, table.imei),
    index("mobile_units_shop_status_idx").on(table.shopId, table.status),
    index("mobile_units_shop_lot_idx").on(table.shopId, table.lotNumber),
    index("mobile_units_shop_product_idx").on(table.shopId, table.productId)
  ]
);
var dealers = pgTable(
  "dealers",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    isWalkIn: boolean("is_walk_in").notNull().default(false),
    businessName: text("business_name").notNull(),
    accountType: text("account_type").notNull().default("customer"),
    // 'customer' | 'supplier' | 'both'
    contactPerson: text("contact_person").notNull().default(""),
    phone: text("phone").notNull().default(""),
    whatsapp: text("whatsapp").notNull().default(""),
    address: text("address").notNull().default(""),
    city: text("city").notNull().default(""),
    notes: text("notes").notNull().default(""),
    creditLimit: bigint("credit_limit", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("active"),
    createdAt: text("created_at").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("dealers_shop_idx").on(table.shopId, table.status),
    index("dealers_shop_phone_idx").on(table.shopId, table.phone)
  ]
);
var sales = pgTable(
  "sales",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    invoiceNumber: text("invoice_number").notNull(),
    dealerId: text("dealer_id").notNull().references(() => dealers.id, { onDelete: "restrict" }),
    dealerName: text("dealer_name").notNull(),
    customerName: text("customer_name"),
    customerPhone: text("customer_phone"),
    employeeId: text("employee_id").notNull(),
    employeeName: text("employee_name").notNull(),
    createdAt: text("created_at").notNull(),
    subtotal: bigint("subtotal", { mode: "number" }).notNull(),
    discount: bigint("discount", { mode: "number" }).notNull().default(0),
    total: bigint("total", { mode: "number" }).notNull(),
    amountPaid: bigint("amount_paid", { mode: "number" }).notNull().default(0),
    outstandingAmount: bigint("outstanding_amount", { mode: "number" }).notNull().default(0),
    paymentMethod: text("payment_method").notNull(),
    paymentBreakdown: jsonb("payment_breakdown").$type(),
    status: text("status").notNull(),
    // paid | partial | outstanding
    notes: text("notes"),
    idempotencyKey: text("idempotency_key"),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("sales_shop_invoice_uidx").on(table.shopId, table.invoiceNumber),
    uniqueIndex("sales_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("sales_shop_dealer_idx").on(table.shopId, table.dealerId),
    index("sales_shop_customer_phone_idx").on(table.shopId, table.customerPhone),
    index("sales_shop_created_idx").on(table.shopId, table.createdAtTs)
  ]
);
var saleItems = pgTable(
  "sale_items",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    saleId: text("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    sku: text("sku").notNull(),
    shelfId: text("shelf_id").notNull(),
    shelfNumber: text("shelf_number").notNull(),
    quantity: integer("quantity").notNull(),
    unit: text("unit"),
    // piece | dozen | carton
    unitCount: integer("unit_count"),
    unitPrice: bigint("unit_price", { mode: "number" }).notNull(),
    discount: bigint("discount", { mode: "number" }).notNull().default(0),
    lineTotal: bigint("line_total", { mode: "number" }).notNull(),
    mobileUnitIds: jsonb("mobile_unit_ids").$type(),
    imeisSnapshot: jsonb("imeis_snapshot").$type()
  },
  (table) => [index("sale_items_sale_idx").on(table.shopId, table.saleId)]
);
var payments = pgTable(
  "payments",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    paymentNumber: text("payment_number").notNull(),
    dealerId: text("dealer_id").notNull().references(() => dealers.id, { onDelete: "restrict" }),
    dealerName: text("dealer_name").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: text("payment_method").notNull(),
    paymentBreakdown: jsonb("payment_breakdown").$type(),
    referenceNumber: text("reference_number").notNull().default(""),
    receivedById: text("received_by_id").notNull(),
    receivedByName: text("received_by_name").notNull(),
    receivedAt: text("received_at").notNull(),
    notes: text("notes").notNull().default(""),
    idempotencyKey: text("idempotency_key"),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("payments_shop_number_uidx").on(table.shopId, table.paymentNumber),
    uniqueIndex("payments_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("payments_shop_dealer_idx").on(table.shopId, table.dealerId)
  ]
);
var paymentAllocations = pgTable(
  "payment_allocations",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    paymentId: text("payment_id").notNull().references(() => payments.id, { onDelete: "cascade" }),
    saleId: text("sale_id").notNull().references(() => sales.id, { onDelete: "cascade" }),
    invoiceNumber: text("invoice_number").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull()
  },
  (table) => [
    index("payment_alloc_payment_idx").on(table.shopId, table.paymentId),
    index("payment_alloc_sale_idx").on(table.shopId, table.saleId)
  ]
);
var dealerLoans = pgTable(
  "dealer_loans",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    loanNumber: text("loan_number").notNull(),
    dealerId: text("dealer_id").notNull().references(() => dealers.id, { onDelete: "restrict" }),
    dealerName: text("dealer_name").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: text("payment_method").notNull(),
    referenceNumber: text("reference_number").notNull().default(""),
    dueDate: text("due_date"),
    notes: text("notes").notNull().default(""),
    givenById: text("given_by_id").notNull(),
    givenByName: text("given_by_name").notNull(),
    givenAt: text("given_at").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("dealer_loans_shop_number_uidx").on(table.shopId, table.loanNumber),
    uniqueIndex("dealer_loans_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("dealer_loans_shop_dealer_idx").on(table.shopId, table.dealerId)
  ]
);
var supplierPurchases = pgTable(
  "supplier_purchases",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    purchaseNumber: text("purchase_number").notNull(),
    dealerId: text("dealer_id").notNull().references(() => dealers.id, { onDelete: "restrict" }),
    dealerName: text("dealer_name").notNull(),
    totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
    amountPaid: bigint("amount_paid", { mode: "number" }).notNull().default(0),
    balanceOwed: bigint("balance_owed", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("unpaid"),
    // paid | partial | unpaid
    paymentMethod: text("payment_method").notNull().default("Credit"),
    paymentBreakdown: jsonb("payment_breakdown").$type(),
    cashSource: text("cash_source").notNull().default("drawer"),
    // drawer | external
    referenceNumber: text("reference_number").notNull().default(""),
    lotNumber: text("lot_number"),
    itemsSummary: text("items_summary"),
    notes: text("notes").notNull().default(""),
    recordedById: text("recorded_by_id").notNull(),
    recordedByName: text("recorded_by_name").notNull(),
    purchasedAt: text("purchased_at").notNull(),
    idempotencyKey: text("idempotency_key"),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("supplier_purchases_shop_number_uidx").on(table.shopId, table.purchaseNumber),
    uniqueIndex("supplier_purchases_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("supplier_purchases_shop_dealer_idx").on(table.shopId, table.dealerId)
  ]
);
var supplierPayments = pgTable(
  "supplier_payments",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    paymentNumber: text("payment_number").notNull(),
    dealerId: text("dealer_id").notNull().references(() => dealers.id, { onDelete: "restrict" }),
    dealerName: text("dealer_name").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: text("payment_method").notNull(),
    paymentBreakdown: jsonb("payment_breakdown").$type(),
    cashSource: text("cash_source").notNull().default("drawer"),
    // drawer | external
    referenceNumber: text("reference_number").notNull().default(""),
    paidById: text("paid_by_id").notNull(),
    paidByName: text("paid_by_name").notNull(),
    paidAt: text("paid_at").notNull(),
    notes: text("notes").notNull().default(""),
    purchaseId: text("purchase_id"),
    idempotencyKey: text("idempotency_key"),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("supplier_payments_shop_number_uidx").on(table.shopId, table.paymentNumber),
    uniqueIndex("supplier_payments_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("supplier_payments_shop_dealer_idx").on(table.shopId, table.dealerId)
  ]
);
var supplierPaymentAllocations = pgTable(
  "supplier_payment_allocations",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    supplierPaymentId: text("supplier_payment_id").notNull().references(() => supplierPayments.id, { onDelete: "cascade" }),
    purchaseId: text("purchase_id").notNull().references(() => supplierPurchases.id, { onDelete: "cascade" }),
    purchaseNumber: text("purchase_number").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull()
  },
  (table) => [
    index("supplier_pay_alloc_payment_idx").on(table.shopId, table.supplierPaymentId),
    index("supplier_pay_alloc_purchase_idx").on(table.shopId, table.purchaseId)
  ]
);
var stockMovements = pgTable(
  "stock_movements",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    sku: text("sku").notNull(),
    fromShelfId: text("from_shelf_id").notNull(),
    fromShelfNumber: text("from_shelf_number").notNull(),
    toShelfId: text("to_shelf_id").notNull(),
    toShelfNumber: text("to_shelf_number").notNull(),
    quantity: integer("quantity").notNull(),
    performedById: text("performed_by_id").notNull(),
    performedByName: text("performed_by_name").notNull(),
    createdAt: text("created_at").notNull(),
    notes: text("notes"),
    idempotencyKey: text("idempotency_key"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("stock_movements_shop_idx").on(table.shopId, table.createdAtTs)]
);
var stockAdjustments = pgTable(
  "stock_adjustments",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    productName: text("product_name").notNull(),
    sku: text("sku").notNull(),
    shelfId: text("shelf_id").notNull(),
    shelfNumber: text("shelf_number").notNull(),
    previousQuantity: integer("previous_quantity").notNull(),
    newQuantity: integer("new_quantity").notNull(),
    difference: integer("difference").notNull(),
    reason: text("reason").notNull(),
    performedById: text("performed_by_id").notNull(),
    performedByName: text("performed_by_name").notNull(),
    createdAt: text("created_at").notNull(),
    approvalStatus: text("approval_status").notNull().default("approved"),
    approvedBy: text("approved_by"),
    notes: text("notes"),
    idempotencyKey: text("idempotency_key"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("stock_adjustments_shop_idx").on(table.shopId, table.createdAtTs)]
);
var auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    timestamp: text("timestamp").notNull(),
    actorId: text("actor_id").notNull(),
    actorName: text("actor_name").notNull(),
    actorRole: text("actor_role").notNull(),
    actionVerb: text("action_verb").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    beforeState: text("before_state"),
    afterState: text("after_state"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("audit_logs_shop_ts_idx").on(table.shopId, table.createdAtTs)]
);
var notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    // low_stock | credit_limit | large_balance | stock_adjustment | system
    title: text("title").notNull(),
    message: text("message").notNull(),
    linkUrl: text("link_url").notNull(),
    timestamp: text("timestamp").notNull(),
    read: boolean("read").notNull().default(false),
    severity: text("severity").notNull().default("info"),
    // info | warning | danger
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("notifications_shop_read_idx").on(table.shopId, table.read, table.createdAtTs)]
);
var idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    endpoint: text("endpoint").notNull(),
    requestHash: text("request_hash").notNull(),
    responseStatus: integer("response_status").notNull(),
    responseBody: jsonb("response_body").$type().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [primaryKey({ columns: [table.shopId, table.key] })]
);
var dailyRegisters = pgTable(
  "daily_registers",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    businessDate: text("business_date").notNull(),
    // YYYY-MM-DD
    status: text("status").notNull().default("open"),
    // open | closed
    openingCash: bigint("opening_cash", { mode: "number" }).notNull().default(0),
    openedById: text("opened_by_id").notNull(),
    openedByName: text("opened_by_name").notNull(),
    openedAt: text("opened_at").notNull(),
    openingNotes: text("opening_notes").notNull().default(""),
    cashSalesTotal: bigint("cash_sales_total", { mode: "number" }).notNull().default(0),
    cashPaymentsReceived: bigint("cash_payments_received", { mode: "number" }).notNull().default(0),
    cashLoansGiven: bigint("cash_loans_given", { mode: "number" }).notNull().default(0),
    cashSupplierPayments: bigint("cash_supplier_payments", { mode: "number" }).notNull().default(0),
    cashExpenses: bigint("cash_expenses", { mode: "number" }).notNull().default(0),
    ownerCashAdded: bigint("owner_cash_added", { mode: "number" }).notNull().default(0),
    ownerDrawingsCash: bigint("owner_drawings_cash", { mode: "number" }).notNull().default(0),
    expectedClosingCash: bigint("expected_closing_cash", { mode: "number" }).notNull().default(0),
    actualClosingCash: bigint("actual_closing_cash", { mode: "number" }),
    variance: bigint("variance", { mode: "number" }),
    closedById: text("closed_by_id"),
    closedByName: text("closed_by_name"),
    closedAt: text("closed_at"),
    closingNotes: text("closing_notes").notNull().default(""),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("daily_registers_shop_date_uidx").on(table.shopId, table.businessDate),
    index("daily_registers_shop_ts_idx").on(table.shopId, table.createdAtTs)
  ]
);
var expenses = pgTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    expenseNumber: text("expense_number").notNull(),
    category: text("category").notNull(),
    title: text("title").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: text("payment_method").notNull().default("Cash"),
    expenseDate: text("expense_date").notNull(),
    recordedAt: text("recorded_at").notNull(),
    recordedById: text("recorded_by_id").notNull(),
    recordedByName: text("recorded_by_name").notNull(),
    referenceNumber: text("reference_number").notNull().default(""),
    notes: text("notes").notNull().default(""),
    idempotencyKey: text("idempotency_key").notNull(),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("expenses_shop_number_uidx").on(table.shopId, table.expenseNumber),
    uniqueIndex("expenses_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("expenses_shop_date_idx").on(table.shopId, table.expenseDate)
  ]
);
var ownerCapitalEntries = pgTable(
  "owner_capital_entries",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id, { onDelete: "cascade" }),
    entryNumber: text("entry_number").notNull(),
    entryType: text("entry_type").notNull(),
    // withdrawal | deposit
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentMethod: text("payment_method").notNull().default("Cash"),
    entryDate: text("entry_date").notNull(),
    recordedAt: text("recorded_at").notNull(),
    recordedById: text("recorded_by_id").notNull(),
    recordedByName: text("recorded_by_name").notNull(),
    notes: text("notes").notNull().default(""),
    idempotencyKey: text("idempotency_key").notNull(),
    isReversed: boolean("is_reversed").notNull().default(false),
    reversedAt: text("reversed_at"),
    reversedBy: text("reversed_by"),
    reversalReason: text("reversal_reason"),
    createdAtTs: timestamp("created_at_ts", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    uniqueIndex("owner_capital_entries_shop_number_uidx").on(table.shopId, table.entryNumber),
    uniqueIndex("owner_capital_entries_shop_idempotency_uidx").on(table.shopId, table.idempotencyKey),
    index("owner_capital_entries_shop_date_idx").on(table.shopId, table.entryDate)
  ]
);
var platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var shopsRelations = relations(shops, ({ many }) => ({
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
  ownerCapitalEntries: many(ownerCapitalEntries)
}));
var shopMembershipsRelations = relations(shopMemberships, ({ one }) => ({
  shop: one(shops, { fields: [shopMemberships.shopId], references: [shops.id] }),
  user: one(users, { fields: [shopMemberships.userId], references: [users.id] })
}));
var salesRelations = relations(sales, ({ many }) => ({
  items: many(saleItems)
}));
var saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, { fields: [saleItems.saleId], references: [sales.id] })
}));
var paymentsRelations = relations(payments, ({ many }) => ({
  allocations: many(paymentAllocations)
}));
var paymentAllocationsRelations = relations(paymentAllocations, ({ one }) => ({
  payment: one(payments, { fields: [paymentAllocations.paymentId], references: [payments.id] })
}));
var supplierPaymentsRelations = relations(supplierPayments, ({ many }) => ({
  allocations: many(supplierPaymentAllocations)
}));
var supplierPaymentAllocationsRelations = relations(
  supplierPaymentAllocations,
  ({ one }) => ({
    payment: one(supplierPayments, {
      fields: [supplierPaymentAllocations.supplierPaymentId],
      references: [supplierPayments.id]
    })
  })
);

// src/db/index.ts
function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}
function shouldUseSsl(connectionString) {
  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable")) return false;
  if (lower.includes("localhost") || lower.includes("127.0.0.1")) return false;
  return true;
}
function getPool() {
  const connectionString = (process.env.DATABASE_URL || "").trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
  }
  if (!global._munshiNeonPool) {
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const maxConnections = Number(process.env.PG_POOL_MAX) || (isServerless ? 5 : 10);
    global._munshiNeonPool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: true } : false,
      max: maxConnections,
      idleTimeoutMillis: 2e4,
      connectionTimeoutMillis: 15e3,
      statement_timeout: 25e3,
      allowExitOnIdle: isServerless
    });
    global._munshiNeonPool.on("error", (err) => {
      console.error("Unexpected error on idle Neon PostgreSQL pool client:", err.message);
    });
  }
  return global._munshiNeonPool;
}
function getDb() {
  return drizzle(getPool(), { schema: schema_exports });
}
var POST_CORE_TABLE_STATEMENTS = [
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
  )`
];
var ADDITIVE_COLUMNS_SQL = `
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
var POST_CORE_STANDARD_INDEXES = [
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
  `CREATE INDEX IF NOT EXISTS products_shop_brand_idx ON products (shop_id, brand_id)`
];
var PG_TRGM_INDEX_STATEMENTS = [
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
  `CREATE INDEX IF NOT EXISTS audit_logs_actor_trgm_idx ON audit_logs USING GIN (actor_name gin_trgm_ops)`
];
var RUNTIME_SCHEMA_VERSION = "2026.12.25.v1";
async function applyTrigramIndexes(pool) {
  try {
    await pool.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await pool.query(PG_TRGM_INDEX_STATEMENTS.join(";\n"));
  } catch (err) {
    console.warn(
      "[Munshi Schema] pg_trgm extension or trigram GIN indexes skipped:",
      err instanceof Error ? err.message : err
    );
  }
}
async function recordRuntimeSchemaVersion(pool) {
  try {
    await pool.query(
      `INSERT INTO platform_settings (key, value, updated_at)
       VALUES ('runtime_schema_version', jsonb_build_object('version', $1::text), now())
       ON CONFLICT (key) DO UPDATE SET value = jsonb_build_object('version', $1::text), updated_at = now()`,
      [RUNTIME_SCHEMA_VERSION]
    );
  } catch (err) {
    console.warn(
      "[Munshi Schema] Failed to record runtime_schema_version:",
      err instanceof Error ? err.message : err
    );
  }
}
var POST_CORE_UNIQUE_INDEXES = [
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_purchases_shop_number_uidx ON supplier_purchases (shop_id, purchase_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_purchases_shop_idempotency_uidx ON supplier_purchases (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_payments_shop_number_uidx ON supplier_payments (shop_id, payment_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS supplier_payments_shop_idempotency_uidx ON supplier_payments (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS expenses_shop_number_uidx ON expenses (shop_id, expense_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS expenses_shop_idempotency_uidx ON expenses (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS owner_capital_entries_shop_number_uidx ON owner_capital_entries (shop_id, entry_number)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS owner_capital_entries_shop_idempotency_uidx ON owner_capital_entries (shop_id, idempotency_key)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS daily_registers_shop_date_uidx ON daily_registers (shop_id, business_date)`
];
async function ensureRuntimeSchema() {
  if (!isDatabaseConfigured()) return;
  if (!global._munshiRuntimeSchemaPromise) {
    global._munshiRuntimeSchemaPromise = (async () => {
      const pool = getPool();
      try {
        const verRes = await pool.query(
          `SELECT value->>'version' AS v FROM platform_settings WHERE key = 'runtime_schema_version' LIMIT 1`
        );
        if (verRes.rows[0]?.v === RUNTIME_SCHEMA_VERSION) {
          return;
        }
      } catch {
      }
      try {
        const check = await pool.query(`SELECT to_regclass('public.shops') AS table_exists`);
        if (check.rows[0]?.table_exists) {
          await pool.query(
            [
              ...POST_CORE_TABLE_STATEMENTS,
              ADDITIVE_COLUMNS_SQL,
              ...POST_CORE_STANDARD_INDEXES
            ].join(";\n")
          );
          for (const stmt of POST_CORE_UNIQUE_INDEXES) {
            try {
              await pool.query(stmt);
            } catch (idxErr) {
              console.warn(
                "[Munshi Schema] Deferred unique index creation due to existing duplicate rows:",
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
          "[Munshi Schema] Fast-path schema migration notice, falling through to full init:",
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
        ...POST_CORE_TABLE_STATEMENTS
      ];
      await pool.query(tableStatements.join(";\n"));
      await pool.query(ADDITIVE_COLUMNS_SQL);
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
        ...POST_CORE_STANDARD_INDEXES
      ];
      await pool.query(standardIndexes.join(";\n"));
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
        ...POST_CORE_UNIQUE_INDEXES
      ];
      for (const stmt of uniqueIndexStatements) {
        try {
          await pool.query(stmt);
        } catch (idxErr) {
          console.warn(
            "[Munshi Schema] Deferred unique index creation due to existing duplicate rows:",
            idxErr instanceof Error ? idxErr.message : idxErr
          );
        }
      }
      await applyTrigramIndexes(pool);
      await recordRuntimeSchemaVersion(pool);
    })().catch((err) => {
      global._munshiRuntimeSchemaPromise = void 0;
      throw err;
    });
  }
  return global._munshiRuntimeSchemaPromise;
}
async function cleanupExpiredIdempotencyKeys(retentionDays = 30) {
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

// src/server/auth.ts
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { and, eq, sql as sql2 } from "drizzle-orm";

// owner-config.json
var owner_config_default = {
  allowBranchManagement: false,
  allowStaffCreation: false
};

// src/config/ownerPortal.ts
function parseOptionalBoolean(raw) {
  if (typeof raw === "boolean") return raw;
  if (typeof raw !== "string") return void 0;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
  if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  return void 0;
}
var MAX_STAFF_PER_BRANCH = 1;
var HARDCODED_BRANCH_STAFF_ROLE = "sales_worker";
var HARDCODED_BRANCH_STAFF_PERMISSIONS = {
  canReceivePayments: true,
  canAdjustInventory: true,
  canViewProfit: false,
  canOverrideCreditLimit: false,
  canDeleteOrReverse: false
};
function resolveAllowBranchManagement(envOverride) {
  const fromEnv = parseOptionalBoolean(envOverride);
  if (fromEnv !== void 0) return fromEnv;
  return Boolean(owner_config_default.allowBranchManagement);
}
function resolveAllowStaffCreation(envOverride) {
  const fromEnv = parseOptionalBoolean(envOverride);
  if (fromEnv !== void 0) return fromEnv;
  return Boolean(owner_config_default.allowStaffCreation);
}
var viteEnv = typeof import.meta !== "undefined" && typeof import.meta.env !== "undefined" ? import.meta.env : void 0;
var viteEnvOverride = viteEnv?.VITE_ALLOW_BRANCH_MANAGEMENT;
var viteStaffEnvOverride = viteEnv?.VITE_ALLOW_STAFF_CREATION;
var OWNER_PORTAL_CONFIG = {
  /** Flip `allowBranchManagement` in `/owner-config.json` to `true` to re-enable Create / Suspend / Delete Branch controls. */
  allowBranchManagement: resolveAllowBranchManagement(viteEnvOverride),
  /** Flip `allowStaffCreation` in `/owner-config.json` to `true` to re-enable Add / Invite Staff controls. */
  allowStaffCreation: resolveAllowStaffCreation(viteStaffEnvOverride),
  /** Hardcoded maximum number of staff accounts allowed per branch. */
  maxStaffPerBranch: MAX_STAFF_PER_BRANCH
};

// src/lib/featureFlags.ts
var ALL_ADDON_PACK_IDS = [
  "pack_pos_pro",
  "pack_dealer_khata",
  "pack_serialized_mobiles",
  "pack_warehouse_stock",
  "pack_spare_parts",
  "pack_reports_analytics",
  "pack_expense_management",
  "pack_team_governance",
  "pack_cloud_enterprise",
  "pack_thermal_printing"
];
var HIDDEN_ADDON_PACK_IDS = [
  "pack_spare_parts"
];
var HIDDEN_FEATURE_KEYS = [
  "inventory.spare_parts"
];
var HIDDEN_PACK_SET = new Set(HIDDEN_ADDON_PACK_IDS);
var HIDDEN_FEATURE_SET = new Set(HIDDEN_FEATURE_KEYS);
var VISIBLE_ADDON_PACK_IDS = ALL_ADDON_PACK_IDS.filter(
  (id) => !HIDDEN_PACK_SET.has(id)
);
var ADDON_PACKS = {
  pack_pos_pro: {
    id: "pack_pos_pro",
    name: "POS Pro Tools",
    tagline: "Hold bills and scan barcodes at speed",
    description: "Adds multi-bill parking (F6 hold & swap) and live Camera / USB barcode scanning directly inside the POS checkout.",
    badgeColor: "amber"
  },
  pack_dealer_khata: {
    id: "pack_dealer_khata",
    name: "Dealers & Khata",
    tagline: "Wholesale dealer accounts, credit limits & loans",
    description: "Unlocks the Dealer directory, running Khata ledger, credit-limit controls, dealer cash loans (Udhaar), and WhatsApp/printable statements.",
    badgeColor: "blue"
  },
  pack_serialized_mobiles: {
    id: "pack_serialized_mobiles",
    name: "Serialized Phones & IMEI",
    tagline: "Unit-level IMEI tracking, PTA status & lot intake",
    description: "Tracks individual mobile phones by 15-digit IMEI, battery health, PTA/JV status, rack location, and fast multi-unit QR/barcode lot intake.",
    badgeColor: "violet"
  },
  pack_warehouse_stock: {
    id: "pack_warehouse_stock",
    name: "Warehouse & Accessories",
    tagline: "SKU catalog, wholesale packs, racks & stock alerts",
    description: "Enables accessory SKU catalog, dozen/carton pricing, multi-rack warehouse tracking, rack transfers, stock adjustments, categories/brands, and low-stock alerts.",
    badgeColor: "emerald"
  },
  pack_reports_analytics: {
    id: "pack_reports_analytics",
    name: "Reports & Analytics",
    tagline: "Sales totals, aging dues, stock value & staff stats",
    description: "Provides the Reports Hub with Sales Summary, Receivables Aging (0-30 / 30+ days), Stock Valuation & projected profit, and Staff Performance.",
    badgeColor: "cyan"
  },
  pack_expense_management: {
    id: "pack_expense_management",
    name: "Expense Management",
    tagline: "Utility bills, Wi-Fi, rent, food, salaries & daily P&L expenses",
    description: "Unlocks the standalone Expenses ledger (utilities, Wi-Fi, rent, food/tea, rider, salaries) plus Daily Cash Expenses inside Daily Closing and Net Profit deduction.",
    badgeColor: "rose"
  },
  pack_team_governance: {
    id: "pack_team_governance",
    name: "Team & Governance",
    tagline: "Staff invites, role overrides, audit trail & alerts",
    description: "Enables staff member invitations, granular RBAC permission overrides, immutable activity audit logs, and system notifications.",
    badgeColor: "indigo"
  },
  pack_cloud_enterprise: {
    id: "pack_cloud_enterprise",
    name: "Cloud & Enterprise Ops",
    tagline: "Offline sync outbox, integrity audit & multi-shop",
    description: "Unlocks offline outbox queueing & cloud sync, financial integrity auditing, multi-shop switching/creation, and workspace data tools.",
    badgeColor: "slate"
  },
  pack_thermal_printing: {
    id: "pack_thermal_printing",
    name: "Thermal Receipt Printer",
    tagline: "Direct 80mm / 58mm silent thermal receipt printing",
    description: "Connects Munshi POS via IndexedDB queue to the local Windows Printer Service (Black Copper BC-87AC & ESC/POS thermal printers) for instant 80mm/58mm receipts without browser print dialogs.",
    badgeColor: "teal"
  },
  pack_spare_parts: {
    id: "pack_spare_parts",
    name: "Mobile Spare Parts",
    tagline: "LCD panels, batteries, charging strips & repair parts stock",
    description: "Enables mobile repair spare parts catalog (LCD/OLED panels, batteries, charging ports, back glass, repair tools) with dynamic Spare Parts / Accessories & Spare Parts labeling.",
    badgeColor: "orange"
  }
};
var FEATURE_DEFINITIONS = {
  // ---- Base Plan (12) ----
  "dashboard.overview": {
    key: "dashboard.overview",
    name: "Dashboard Overview",
    shortName: "Dashboard",
    module: "Dashboard",
    packId: "base",
    description: "Home dashboard with KPI summary cards, date filtering, and recent bills.",
    dependsOn: []
  },
  "dashboard.analytics_charts": {
    key: "dashboard.analytics_charts",
    name: "Dashboard Analytics Charts",
    shortName: "Dashboard Charts",
    module: "Dashboard",
    packId: "base",
    description: "Interactive revenue trend, category mix, and top-selling product charts on Dashboard.",
    dependsOn: ["dashboard.overview"]
  },
  "pos.checkout": {
    key: "pos.checkout",
    name: "POS Billing & Checkout",
    shortName: "POS Billing",
    module: "POS",
    packId: "base",
    description: "Create bills, manage cart items, accept Cash/Bank/Easypaisa/JazzCash payments, and save invoices.",
    dependsOn: []
  },
  "pos.walkin_customer_capture": {
    key: "pos.walkin_customer_capture",
    name: "Walk-in Customer Name & Phone",
    shortName: "Walk-in Capture",
    module: "POS",
    packId: "base",
    description: "Capture optional walk-in customer name and phone number on POS bills and printed receipts.",
    dependsOn: ["pos.checkout"]
  },
  "pos.invoice_discounts": {
    key: "pos.invoice_discounts",
    name: "POS Bill & Line Discounts",
    shortName: "Discounts",
    module: "POS",
    packId: "base",
    description: "Apply item-level and invoice-level discounts during POS checkout.",
    dependsOn: ["pos.checkout"]
  },
  "pos.invoice_printing": {
    key: "pos.invoice_printing",
    name: "Receipt & A4 Invoice Printing",
    shortName: "Invoice Printing",
    module: "POS",
    packId: "base",
    description: "View and print thermal receipts and A4 invoices across POS, Sales History, and Dealer Detail.",
    dependsOn: []
  },
  "pos.live_profit_preview": {
    key: "pos.live_profit_preview",
    name: "POS Live Cost & Profit Preview",
    shortName: "Live Profit Bar",
    module: "POS",
    packId: "base",
    description: "Collapsible real-time cost, profit, and margin summary bar on the POS screen for authorized roles.",
    dependsOn: ["pos.checkout"]
  },
  "sales.history": {
    key: "sales.history",
    name: "Sales History & Invoices",
    shortName: "Sales History",
    module: "Sales",
    packId: "base",
    description: "Search, filter, and inspect completed and partial invoices.",
    dependsOn: []
  },
  "sales.reversals": {
    key: "sales.reversals",
    name: "Bill Cancellation & Reversals",
    shortName: "Bill Reversals",
    module: "Sales",
    packId: "base",
    description: "Reverse/cancel sales bills with automatic stock restoration and audit logging.",
    dependsOn: ["sales.history"]
  },
  "payments.receipts": {
    key: "payments.receipts",
    name: "Payment Receipts & Collections",
    shortName: "Payments",
    module: "Payments",
    packId: "base",
    description: "Record cash/bank collections against dealer balances, allocate to open bills, and reverse receipts.",
    dependsOn: []
  },
  "cash.owner_drawings": {
    key: "cash.owner_drawings",
    name: "Owner Profit Drawings & Capital Deposits",
    shortName: "Owner Drawings",
    module: "Cash",
    packId: "base",
    description: "Withdraw personal profit from business cash/bank without lowering sales profit, and deposit returned cash back into the business drawer.",
    dependsOn: []
  },
  "settings.business_profile": {
    key: "settings.business_profile",
    name: "Store Info & Invoice Settings",
    shortName: "Store Profile",
    module: "Settings",
    packId: "base",
    description: "Configure shop name, address, phone, currency, NTN/Tax ID, and invoice footer/terms.",
    dependsOn: []
  },
  "platform.command_palette": {
    key: "platform.command_palette",
    name: "Quick Search & Command Palette",
    shortName: "Command Palette",
    module: "Platform",
    packId: "base",
    description: "Global Topbar search and Cmd/Ctrl+K quick navigation palette.",
    dependsOn: []
  },
  // ---- Add-On Pack 1: POS Pro Tools (2) ----
  "pos.parked_bills": {
    key: "pos.parked_bills",
    name: "Parked / Held Bills (F6)",
    shortName: "Parked Bills",
    module: "POS",
    packId: "pack_pos_pro",
    description: "Park multiple in-progress POS carts and swap or resume customers effortlessly.",
    dependsOn: ["pos.checkout"]
  },
  "pos.barcode_scanner": {
    key: "pos.barcode_scanner",
    name: "Camera & USB Barcode Scanner",
    shortName: "Barcode Scanner",
    module: "POS",
    packId: "pack_pos_pro",
    description: "Scan SKU barcodes and 15-digit IMEIs using device camera (Alt+C) or USB hardware scanner.",
    dependsOn: ["pos.checkout"]
  },
  // ---- Add-On Pack 2: Dealers & Khata (4) ----
  "dealers.directory": {
    key: "dealers.directory",
    name: "Dealers Directory & Profiles",
    shortName: "Dealers",
    module: "Dealers",
    packId: "pack_dealer_khata",
    description: "Maintain wholesale dealer contacts, cities, notes, and quick preview drawers.",
    dependsOn: []
  },
  "dealers.credit_ledger": {
    key: "dealers.credit_ledger",
    name: "Dealer Khata Ledger & Credit Limits",
    shortName: "Credit Khata",
    module: "Dealers",
    packId: "pack_dealer_khata",
    description: "Track running dealer balances, Baqi credit sales, credit limits, and Credit Policy settings.",
    dependsOn: ["dealers.directory"]
  },
  "dealers.cash_loans": {
    key: "dealers.cash_loans",
    name: "Dealer Cash Loans (Udhaar)",
    shortName: "Cash Loans",
    module: "Dealers",
    packId: "pack_dealer_khata",
    description: "Disburse direct cash/bank loans to dealers, track due dates, and reverse loan entries.",
    dependsOn: ["dealers.credit_ledger"]
  },
  "dealers.whatsapp_statements": {
    key: "dealers.whatsapp_statements",
    name: "WhatsApp & Printable Statements",
    shortName: "Statements",
    module: "Dealers",
    packId: "pack_dealer_khata",
    description: "Share formatted Khata balance reminders via WhatsApp and print formal dealer statements.",
    dependsOn: ["dealers.credit_ledger"]
  },
  // ---- Add-On Pack 3: Serialized Phones & IMEI (2) ----
  "mobiles.imei_inventory": {
    key: "mobiles.imei_inventory",
    name: "Mobile Phones & IMEI Inventory",
    shortName: "IMEI Phones",
    module: "Mobiles",
    packId: "pack_serialized_mobiles",
    description: "Manage individual IMEI phone units with PTA status, battery health, color, storage, and POS lookup.",
    dependsOn: []
  },
  "mobiles.lot_qr_intake": {
    key: "mobiles.lot_qr_intake",
    name: "Batch Phone Lot & QR Intake",
    shortName: "Lot QR Intake",
    module: "Mobiles",
    packId: "pack_serialized_mobiles",
    description: "Batch-register incoming phone lots with sequential IMEI scanning and auto-generated lot numbers.",
    dependsOn: ["mobiles.imei_inventory"]
  },
  // ---- Add-On Pack 4: Warehouse & Accessories (8) ----
  "inventory.products_catalog": {
    key: "inventory.products_catalog",
    name: "Products Catalog Engine",
    shortName: "Products Catalog",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Manage quantity-based SKUs, barcodes, pricing, quick restock, and POS billing.",
    dependsOn: []
  },
  "inventory.accessories": {
    key: "inventory.accessories",
    name: "Mobile Accessories Stock",
    shortName: "Accessories",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Enable mobile accessories catalog (cables, chargers, handsfree, power banks, covers, protectors).",
    dependsOn: ["inventory.products_catalog"]
  },
  "inventory.spare_parts": {
    key: "inventory.spare_parts",
    name: "Mobile Spare Parts Stock",
    shortName: "Spare Parts",
    module: "Inventory",
    packId: "pack_spare_parts",
    description: "Enable mobile repairing spare parts catalog (LCD panels, batteries, charging strips, back glass, tools).",
    dependsOn: []
  },
  "inventory.wholesale_packaging": {
    key: "inventory.wholesale_packaging",
    name: "Wholesale Dozen & Carton Pricing",
    shortName: "Dozen / Carton",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Configure Dozen and Carton bundle prices and sell in 1 Pc / 1 Doz / 1 Ctn units in POS.",
    dependsOn: ["inventory.products_catalog"]
  },
  "inventory.racks_shelves": {
    key: "inventory.racks_shelves",
    name: "Warehouse Racks & Shelves",
    shortName: "Racks & Shelves",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Organize inventory across physical racks and shelves with per-rack quantity visibility.",
    dependsOn: []
  },
  "inventory.stock_movements": {
    key: "inventory.stock_movements",
    name: "Rack-to-Rack Stock Transfers",
    shortName: "Stock Transfers",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Move stock quantities between warehouse racks with full movement history logs.",
    dependsOn: ["inventory.products_catalog", "inventory.racks_shelves"]
  },
  "inventory.stock_adjustments": {
    key: "inventory.stock_adjustments",
    name: "Stock Count Adjustments",
    shortName: "Stock Adjustments",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Record damaged, missing, or count-correction stock adjustments with reason codes.",
    dependsOn: ["inventory.products_catalog"]
  },
  "inventory.low_stock_alerts": {
    key: "inventory.low_stock_alerts",
    name: "Low Stock Alerts & Drawer",
    shortName: "Low Stock Alerts",
    module: "Inventory",
    packId: "pack_warehouse_stock",
    description: "Monitor products below minimum stock thresholds via Topbar drawer and Dashboard widgets.",
    dependsOn: ["inventory.products_catalog"]
  },
  "catalog.categories_brands": {
    key: "catalog.categories_brands",
    name: "Categories & Brands Management",
    shortName: "Categories & Brands",
    module: "Catalog",
    packId: "pack_warehouse_stock",
    description: "Create and organize product categories and brands across the catalog.",
    dependsOn: []
  },
  // ---- Add-On Pack 5: Reports & Analytics (4) ----
  "reports.sales_summary": {
    key: "reports.sales_summary",
    name: "Sales Summary & Top Products Report",
    shortName: "Sales Report",
    module: "Reports",
    packId: "pack_reports_analytics",
    description: "Revenue, collected cash, pending dues, top-selling products, and printable reports.",
    dependsOn: []
  },
  "reports.receivables_aging": {
    key: "reports.receivables_aging",
    name: "Receivables Aging Report",
    shortName: "Aging Report",
    module: "Reports",
    packId: "pack_reports_analytics",
    description: "Breakdown of dealer Baqi receivables into 0-30 day and 30+ day overdue buckets.",
    dependsOn: ["dealers.credit_ledger"]
  },
  "reports.stock_valuation": {
    key: "reports.stock_valuation",
    name: "Stock Valuation & Projected Profit",
    shortName: "Stock Valuation",
    module: "Reports",
    packId: "pack_reports_analytics",
    description: "Total inventory cost value, retail value, and projected profit margin per SKU.",
    dependsOn: ["inventory.products_catalog"]
  },
  "reports.staff_performance": {
    key: "reports.staff_performance",
    name: "Staff Performance Report",
    shortName: "Staff Report",
    module: "Reports",
    packId: "pack_reports_analytics",
    description: "Per-employee bill counts, sales volume, and cash collection metrics.",
    dependsOn: ["admin.staff_management"]
  },
  // ---- Add-On Pack 6: Expense Management (1) ----
  "expenses.management": {
    key: "expenses.management",
    name: "Standalone Expenses & Daily Closing Expenses",
    shortName: "Expenses",
    module: "Expenses",
    packId: "pack_expense_management",
    description: "Manage shop expenses (utility bills, Wi-Fi, food/tea, rent, salaries) and show cash expense deduction inside Daily Closing & Net Profit.",
    dependsOn: []
  },
  // ---- Add-On Pack 7: Team & Governance (3) ----
  "admin.staff_management": {
    key: "admin.staff_management",
    name: "Staff Directory, Invites & Roles",
    shortName: "Staff & Roles",
    module: "Team",
    packId: "pack_team_governance",
    description: "Invite employees, assign Owner/Manager/Worker roles, and customize per-user permission overrides.",
    dependsOn: []
  },
  "admin.audit_log": {
    key: "admin.audit_log",
    name: "Activity & Audit Trail",
    shortName: "Audit Log",
    module: "Team",
    packId: "pack_team_governance",
    description: "Immutable chronological record of sales, reversals, stock edits, settings, and admin changes.",
    dependsOn: []
  },
  "admin.notifications": {
    key: "admin.notifications",
    name: "Alerts & Notifications Center",
    shortName: "Notifications",
    module: "Team",
    packId: "pack_team_governance",
    description: "Topbar notification bell and full notifications center for operational alerts.",
    dependsOn: []
  },
  // ---- Add-On Pack 7: Cloud & Enterprise Ops (4) ----
  "platform.offline_sync": {
    key: "platform.offline_sync",
    name: "Offline Queue & Cloud Sync Outbox",
    shortName: "Offline Sync",
    module: "Platform",
    packId: "pack_cloud_enterprise",
    description: "Queue POS sales offline when disconnected, manage retry outbox, and configure backend sync.",
    dependsOn: []
  },
  "platform.integrity_audit": {
    key: "platform.integrity_audit",
    name: "Financial Integrity Audit",
    shortName: "Integrity Audit",
    module: "Platform",
    packId: "pack_cloud_enterprise",
    description: "Verify ledger math, payment allocations, stock consistency, and duplicate protection health.",
    dependsOn: []
  },
  "platform.multi_shop": {
    key: "platform.multi_shop",
    name: "Multi-Shop Workspace Switching",
    shortName: "Multi-Shop",
    module: "Platform",
    packId: "pack_cloud_enterprise",
    description: "Create additional shop branches and switch workspaces from the Topbar menu.",
    dependsOn: []
  },
  "platform.data_tools": {
    key: "platform.data_tools",
    name: "Workspace Data & Reset Tools",
    shortName: "Data Tools",
    module: "Platform",
    packId: "pack_cloud_enterprise",
    description: "Reset shop transactions to zero, load demo sample data, or run local stress benchmarks.",
    dependsOn: []
  },
  // ---- Add-On Pack 9: Thermal Receipt Printer (1) ----
  "pos.thermal_printer": {
    key: "pos.thermal_printer",
    name: "Direct Thermal Receipt Printer (80mm/58mm)",
    shortName: "Thermal Printer",
    module: "POS",
    packId: "pack_thermal_printing",
    description: "Silent direct thermal receipt printing via local Printer Service & IndexedDB queue (Black Copper 87AC / 80mm / 58mm).",
    dependsOn: ["pos.invoice_printing"]
  }
};
var ALL_FEATURE_KEYS = Object.keys(
  FEATURE_DEFINITIONS
);
var VISIBLE_FEATURE_KEYS = ALL_FEATURE_KEYS.filter(
  (key) => !HIDDEN_FEATURE_SET.has(key)
);
var PACK_FEATURE_KEYS = (() => {
  const map = {
    base: [],
    pack_pos_pro: [],
    pack_dealer_khata: [],
    pack_serialized_mobiles: [],
    pack_warehouse_stock: [],
    pack_spare_parts: [],
    pack_reports_analytics: [],
    pack_expense_management: [],
    pack_team_governance: [],
    pack_cloud_enterprise: [],
    pack_thermal_printing: []
  };
  for (const key of ALL_FEATURE_KEYS) {
    const def = FEATURE_DEFINITIONS[key];
    map[def.packId].push(key);
  }
  return map;
})();
var VALID_PACK_SET = new Set(ALL_ADDON_PACK_IDS);
var VALID_FEATURE_SET = new Set(ALL_FEATURE_KEYS);
function createDefaultTenantFeatureConfig() {
  return {
    plan: "base",
    enabledPacks: [...VISIBLE_ADDON_PACK_IDS],
    overrides: {}
  };
}
var DEFAULT_TENANT_FEATURE_CONFIG = createDefaultTenantFeatureConfig();
function normalizeTenantFeatureConfig(raw) {
  if (!raw || typeof raw !== "object") {
    return createDefaultTenantFeatureConfig();
  }
  const obj = raw;
  const enabledPacks = Array.isArray(obj.enabledPacks) ? Array.from(
    new Set(
      obj.enabledPacks.filter(
        (id) => typeof id === "string" && VALID_PACK_SET.has(id) && !HIDDEN_PACK_SET.has(id)
      )
    )
  ) : [...VISIBLE_ADDON_PACK_IDS];
  const overrides = {};
  if (obj.overrides && typeof obj.overrides === "object" && !Array.isArray(obj.overrides)) {
    for (const [k, v] of Object.entries(obj.overrides)) {
      if (VALID_FEATURE_SET.has(k) && !HIDDEN_FEATURE_SET.has(k) && typeof v === "boolean") {
        overrides[k] = v;
      }
    }
  }
  return {
    plan: "base",
    enabledPacks,
    overrides
  };
}
function resolveTenantFeatures(rawConfig) {
  const config = normalizeTenantFeatureConfig(rawConfig);
  const activePackSet = new Set(config.enabledPacks);
  const resolved = {};
  for (const key of ALL_FEATURE_KEYS) {
    const def = FEATURE_DEFINITIONS[key];
    if (HIDDEN_FEATURE_SET.has(key)) {
      resolved[key] = {
        key,
        state: "disabled",
        reason: "disabled_by_admin",
        packId: def.packId,
        override: false
      };
      continue;
    }
    const override = config.overrides[key];
    if (override === false) {
      resolved[key] = {
        key,
        state: "disabled",
        reason: "disabled_by_admin",
        packId: def.packId,
        override: false
      };
    } else if (override === true) {
      resolved[key] = {
        key,
        state: "enabled",
        reason: "admin_override_enabled",
        packId: def.packId,
        override: true
      };
    } else if (def.packId === "base") {
      resolved[key] = {
        key,
        state: "enabled",
        reason: "base_plan",
        packId: "base"
      };
    } else if (activePackSet.has(def.packId)) {
      resolved[key] = {
        key,
        state: "enabled",
        reason: "pack_included",
        packId: def.packId
      };
    } else {
      resolved[key] = {
        key,
        state: "locked",
        reason: "upgrade_required",
        packId: def.packId,
        requiredPackId: def.packId
      };
    }
  }
  if (resolved["inventory.spare_parts"]?.state === "enabled" && resolved["inventory.products_catalog"]?.state === "locked") {
    resolved["inventory.products_catalog"] = {
      key: "inventory.products_catalog",
      state: "enabled",
      reason: "pack_included",
      packId: "pack_warehouse_stock"
    };
  }
  let changed = true;
  let guard = 0;
  while (changed && guard < ALL_FEATURE_KEYS.length + 2) {
    changed = false;
    guard += 1;
    for (const key of ALL_FEATURE_KEYS) {
      const def = FEATURE_DEFINITIONS[key];
      if (def.dependsOn.length === 0) continue;
      const current = resolved[key];
      if (current.state === "disabled" && current.reason === "disabled_by_admin") {
        continue;
      }
      let disabledParent;
      let lockedParent;
      for (const depKey of def.dependsOn) {
        const dep = resolved[depKey];
        if (dep.state === "disabled") {
          disabledParent = depKey;
          break;
        }
        if (dep.state === "locked" && !lockedParent) {
          lockedParent = dep;
        }
      }
      if (disabledParent) {
        if (current.state !== "disabled" || current.blockedByDependency !== disabledParent) {
          resolved[key] = {
            ...current,
            state: "disabled",
            reason: "dependency_disabled",
            blockedByDependency: disabledParent,
            requiredPackId: void 0
          };
          changed = true;
        }
      } else if (lockedParent && current.state === "enabled") {
        const reqPack = lockedParent.requiredPackId || (lockedParent.packId !== "base" ? lockedParent.packId : void 0);
        resolved[key] = {
          ...current,
          state: "locked",
          reason: "dependency_locked",
          blockedByDependency: lockedParent.key,
          requiredPackId: reqPack
        };
        changed = true;
      }
    }
  }
  return resolved;
}
var DEFAULT_RESOLVED_FEATURES = resolveTenantFeatures(
  DEFAULT_TENANT_FEATURE_CONFIG
);
function summarizeResolvedFeatures(resolved) {
  let enabled = 0;
  let disabled = 0;
  let locked = 0;
  for (const key of VISIBLE_FEATURE_KEYS) {
    const state = resolved[key]?.state;
    if (state === "enabled") enabled += 1;
    else if (state === "disabled") disabled += 1;
    else if (state === "locked") locked += 1;
  }
  return { total: VISIBLE_FEATURE_KEYS.length, enabled, disabled, locked };
}

// src/server/auth.ts
var CONFIGURED_JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.trim() || "";
if (process.env.NODE_ENV === "production" && CONFIGURED_JWT_SECRET.length < 32) {
  console.warn(
    "[Munshi Security] JWT_SECRET is missing or shorter than 32 characters in production. Using an ephemeral runtime secret; sessions will reset on restart until JWT_SECRET is configured."
  );
}
var RUNTIME_JWT_SECRET = CONFIGURED_JWT_SECRET || crypto.randomBytes(32).toString("hex");
var TOKEN_TTL = "12h";
var SCRYPT_KEY_LEN = 64;
var SCRYPT_COST = { N: 16384, r: 8, p: 1 };
var DUMMY_SALT = "00112233445566778899aabbccddeeff";
function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, SCRYPT_KEY_LEN, SCRYPT_COST, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt}$${derivedKey.toString("hex")}`);
    });
  });
}
function verifyPassword(password, storedHash) {
  return new Promise((resolve) => {
    if (!storedHash || !storedHash.startsWith("scrypt$")) {
      crypto.scrypt(password, DUMMY_SALT, SCRYPT_KEY_LEN, SCRYPT_COST, () => resolve(false));
      return;
    }
    const parts = storedHash.split("$");
    if (parts.length !== 3) {
      crypto.scrypt(password, DUMMY_SALT, SCRYPT_KEY_LEN, SCRYPT_COST, () => resolve(false));
      return;
    }
    const [, salt, expectedHex] = parts;
    const expectedBuf = Buffer.from(expectedHex, "hex");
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
function issueSessionToken(payload) {
  return jwt.sign(payload, RUNTIME_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: TOKEN_TTL
  });
}
function verifySessionToken(token) {
  const decoded = jwt.verify(token, RUNTIME_JWT_SECRET, { algorithms: ["HS256"] });
  if (!decoded || typeof decoded !== "object" || typeof decoded.sub !== "string") {
    throw new Error("Malformed session token.");
  }
  return decoded;
}
function makeInitials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MU";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
function makeId(prefix) {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}
var APP_TIMEZONE = (process.env.APP_TIMEZONE || "Asia/Karachi").trim() || "Asia/Karachi";
function extractZonedParts(date) {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: APP_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    });
    const parts = formatter.formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type)?.value || "00";
    return {
      year: get("year"),
      month: get("month"),
      day: get("day"),
      hour: get("hour") === "24" ? "00" : get("hour"),
      minute: get("minute"),
      second: get("second")
    };
  } catch {
    const pad = (n) => String(n).padStart(2, "0");
    return {
      year: String(date.getFullYear()),
      month: pad(date.getMonth() + 1),
      day: pad(date.getDate()),
      hour: pad(date.getHours()),
      minute: pad(date.getMinutes()),
      second: pad(date.getSeconds())
    };
  }
}
function formatServerTimestamp(date = /* @__PURE__ */ new Date(), withSeconds = false) {
  const p = extractZonedParts(date);
  return withSeconds ? `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}` : `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}
function formatServerDate(date = /* @__PURE__ */ new Date()) {
  const p = extractZonedParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}
function resolveBusinessTimestamp(requested, fallbackDate = /* @__PURE__ */ new Date()) {
  if (typeof requested === "string") {
    const trimmed = requested.trim();
    if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
      return trimmed.slice(0, 16);
    }
  }
  return formatServerTimestamp(fallbackDate);
}
function isBranchManagementAllowed() {
  return resolveAllowBranchManagement(process.env.ALLOW_BRANCH_MANAGEMENT);
}
function isStaffCreationAllowed() {
  return resolveAllowStaffCreation(process.env.ALLOW_STAFF_CREATION);
}
function getDefaultOwnerAdminConfig() {
  const firstAllowlisted = Array.from(getPlatformAdminEmails())[0];
  const email = (process.env.OWNER_ADMIN_EMAIL || firstAllowlisted || "afridi.communication@gmail.com").trim().toLowerCase();
  const password = (process.env.OWNER_ADMIN_PASSWORD || "Password@123!").trim();
  const name = (process.env.OWNER_ADMIN_NAME || "Afridi Communication").trim() || "Afridi Communication";
  return { email, password, name };
}
var OWNER_BOOTSTRAP_SETTING_KEY = "owner_admin_credentials_v1";
var _ownerAdminEnsuredEmail = null;
var _ownerAdminEnsurePromise = null;
async function ensureOwnerAdminAccount(options) {
  if (!isDatabaseConfigured()) return;
  const force = Boolean(options?.force);
  const { email: targetEmail, password: targetPassword, name: targetName } = getDefaultOwnerAdminConfig();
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
      await tx.execute(sql2`SELECT pg_advisory_xact_lock(77420912)`);
      if (!force) {
        const [marker] = await tx.select({ value: platformSettings.value }).from(platformSettings).where(eq(platformSettings.key, OWNER_BOOTSTRAP_SETTING_KEY)).limit(1);
        const syncedEmail = marker?.value && typeof marker.value === "object" && typeof marker.value.email === "string" ? marker.value.email.trim().toLowerCase() : "";
        if (syncedEmail === targetEmail) {
          const [existingAdmin] = await tx.select({ id: users.id, isPlatformAdmin: users.isPlatformAdmin }).from(users).where(sql2`lower(${users.email}) = ${targetEmail}`).limit(1);
          if (existingAdmin?.isPlatformAdmin) {
            return;
          }
        }
      }
      const passwordHash = await hashPassword(targetPassword);
      const now = /* @__PURE__ */ new Date();
      await tx.update(users).set({ isPlatformAdmin: false }).where(and(eq(users.isPlatformAdmin, true), sql2`lower(${users.email}) <> ${targetEmail}`));
      const [existingTarget] = await tx.select().from(users).where(sql2`lower(${users.email}) = ${targetEmail}`).limit(1);
      if (existingTarget) {
        await tx.update(users).set({
          name: existingTarget.name?.trim() || targetName,
          passwordHash,
          isPlatformAdmin: true
        }).where(eq(users.id, existingTarget.id));
      } else {
        const baseUsername = targetEmail.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 28) || "owner_admin";
        const [collision] = await tx.select({ id: users.id }).from(users).where(sql2`lower(${users.username}) = ${baseUsername.toLowerCase()}`).limit(1);
        const finalUsername = collision ? `${baseUsername}_${Math.random().toString(36).slice(2, 5)}` : baseUsername;
        await tx.insert(users).values({
          id: makeId("own"),
          email: targetEmail,
          passwordHash,
          name: targetName,
          username: finalUsername,
          phone: "",
          avatarInitials: makeInitials(targetName),
          isPlatformAdmin: true,
          createdAt: now,
          lastLoginAt: now
        });
      }
      await tx.insert(platformSettings).values({
        key: OWNER_BOOTSTRAP_SETTING_KEY,
        value: {
          email: targetEmail,
          syncedAt: now.toISOString()
        },
        updatedAt: now
      }).onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: {
            email: targetEmail,
            syncedAt: now.toISOString()
          },
          updatedAt: now
        }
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
function getPlatformAdminEmails() {
  return new Set(
    (process.env.PLATFORM_ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)
  );
}
function isPlatformAdminEmail(email) {
  if (!email) return false;
  const allowlist = getPlatformAdminEmails();
  return allowlist.has(email.trim().toLowerCase());
}
function hasValidPlatformAdminKey(req) {
  const configuredSecret = (process.env.PLATFORM_ADMIN_SECRET || "").trim();
  if (!configuredSecret) return false;
  const providedHeader = req.headers["x-platform-admin-key"];
  const provided = typeof providedHeader === "string" ? providedHeader.trim() : Array.isArray(providedHeader) ? (providedHeader[0] || "").trim() : "";
  if (!provided) return false;
  const expectedDigest = crypto.createHash("sha256").update(configuredSecret).digest();
  const providedDigest = crypto.createHash("sha256").update(provided).digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}
var MAX_LOGO_DATA_URL_LENGTH = 7e5;
function isValidSafeLogoUrl(raw) {
  if (raw === void 0 || raw === null) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_LOGO_DATA_URL_LENGTH) return false;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}
function isRequestPlatformAdmin(req) {
  if (hasValidPlatformAdminKey(req)) return true;
  if (req.authUser?.isPlatformAdmin) return true;
  if (req.authUser && isPlatformAdminEmail(req.authUser.email)) return true;
  return false;
}
async function requirePlatformAdmin(req, res, next) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error: "Neon PostgreSQL database is not configured yet. Set DATABASE_URL in server secrets.",
      code: "DB_UNCONFIGURED"
    });
  }
  if (hasValidPlatformAdminKey(req)) {
    req.platformAdminActor = {
      type: "secret_key",
      id: "platform-admin-key",
      name: "Platform Admin"
    };
    return next();
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(403).json({
      error: "Forbidden: Owner privileges are required to access this dashboard.",
      code: "PLATFORM_ADMIN_REQUIRED"
    });
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return res.status(403).json({
      error: "Forbidden: Owner privileges are required to access this dashboard.",
      code: "PLATFORM_ADMIN_REQUIRED"
    });
  }
  let claims;
  try {
    claims = verifySessionToken(token);
  } catch {
    return res.status(401).json({ error: "Unauthorized: Session expired or invalid token." });
  }
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const [userRow] = await db.select().from(users).where(eq(users.id, claims.sub)).limit(1);
    const isAdmin = Boolean(userRow && (userRow.isPlatformAdmin || isPlatformAdminEmail(userRow.email)));
    if (!userRow || !isAdmin) {
      return res.status(403).json({
        error: "Forbidden: Owner Dashboard privileges are required for this action.",
        code: "PLATFORM_ADMIN_REQUIRED"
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
      isPlatformAdmin: true
    };
    req.platformAdminActor = {
      type: "user",
      id: userRow.id,
      name: userRow.name,
      email: userRow.email
    };
    return next();
  } catch (err) {
    console.error("Platform admin DB auth check failed:", err);
    return res.status(503).json({ error: "Database temporarily unavailable. Please retry." });
  }
}
function requireDatabase(_req, res, next) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error: "Neon PostgreSQL database is not configured yet. Set DATABASE_URL in server secrets.",
      code: "DB_UNCONFIGURED"
    });
  }
  return next();
}
async function requireAuth(req, res, next) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      error: "Neon PostgreSQL database is not configured yet. Set DATABASE_URL in server secrets.",
      code: "DB_UNCONFIGURED"
    });
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized: Missing Bearer token." });
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return res.status(401).json({ error: "Unauthorized: Empty Bearer token." });
  }
  let claims;
  try {
    claims = verifySessionToken(token);
  } catch {
    return res.status(401).json({ error: "Unauthorized: Session expired or invalid token." });
  }
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const [userRow] = await db.select().from(users).where(eq(users.id, claims.sub)).limit(1);
    if (!userRow) {
      return res.status(401).json({ error: "Unauthorized: User account no longer exists." });
    }
    req.authUser = {
      id: userRow.id,
      email: userRow.email,
      name: userRow.name,
      username: userRow.username,
      avatarInitials: userRow.avatarInitials,
      avatarUrl: userRow.avatarUrl,
      phone: userRow.phone,
      isPlatformAdmin: Boolean(userRow.isPlatformAdmin) || isPlatformAdminEmail(userRow.email)
    };
    if (!req.headers["x-shop-id"] && claims.shopId) {
      req.headers["x-shop-id"] = claims.shopId;
    }
    return next();
  } catch (err) {
    console.error("Auth user lookup failed:", err);
    return res.status(503).json({ error: "Database temporarily unavailable. Please retry." });
  }
}
async function requireShopContext(req, res, next) {
  if (!req.authUser) {
    return res.status(401).json({ error: "Unauthorized." });
  }
  const requestedShopId = String(req.headers["x-shop-id"] || "").trim();
  if (!requestedShopId) {
    return res.status(400).json({ error: "Missing active shop workspace (X-Shop-Id header)." });
  }
  try {
    const db = getDb();
    const isAdmin = isRequestPlatformAdmin(req);
    const rows = await db.select({
      membershipId: shopMemberships.id,
      shopId: shopMemberships.shopId,
      shopName: shops.name,
      shopStatus: shops.status,
      featureConfig: shops.featureConfig,
      role: shopMemberships.role,
      status: shopMemberships.status,
      permissionOverrides: shopMemberships.permissionOverrides
    }).from(shopMemberships).innerJoin(shops, eq(shopMemberships.shopId, shops.id)).where(
      and(
        eq(shopMemberships.shopId, requestedShopId),
        eq(shopMemberships.userId, req.authUser.id)
      )
    ).limit(1);
    const membership = rows[0];
    if (!membership) {
      if (isAdmin) {
        const [targetShop] = await db.select({
          id: shops.id,
          name: shops.name,
          status: shops.status,
          featureConfig: shops.featureConfig
        }).from(shops).where(eq(shops.id, requestedShopId)).limit(1);
        if (!targetShop) {
          return res.status(404).json({ error: "Target shop workspace not found." });
        }
        const featureConfig2 = normalizeTenantFeatureConfig(targetShop.featureConfig);
        const resolvedFeatures2 = resolveTenantFeatures(featureConfig2);
        req.shopCtx = {
          membershipId: `superadmin-view-${targetShop.id}`,
          shopId: targetShop.id,
          shopName: targetShop.name,
          role: "owner",
          status: "active",
          permissionOverrides: {
            canReceivePayments: true,
            canAdjustInventory: true,
            canViewProfit: true,
            canOverrideCreditLimit: true,
            canDeleteOrReverse: true
          },
          featureConfig: featureConfig2,
          resolvedFeatures: resolvedFeatures2,
          isSuperAdminView: true
        };
        return next();
      }
      return res.status(403).json({ error: "Forbidden: You do not belong to this shop workspace." });
    }
    if (membership.status !== "active" && !isAdmin) {
      return res.status(403).json({ error: "Forbidden: Your staff account in this shop is inactive." });
    }
    if (membership.shopStatus !== "active" && !isAdmin) {
      return res.status(403).json({
        error: "This branch workspace is currently suspended. Contact the Owner for reactivation.",
        code: "SHOP_SUSPENDED"
      });
    }
    const featureConfig = normalizeTenantFeatureConfig(membership.featureConfig);
    const resolvedFeatures = resolveTenantFeatures(featureConfig);
    const resolvedRole = membership.role;
    const effectivePermissions = resolvedRole === "sales_worker" ? { ...HARDCODED_BRANCH_STAFF_PERMISSIONS } : membership.permissionOverrides || {};
    req.shopCtx = {
      membershipId: membership.membershipId,
      shopId: membership.shopId,
      shopName: membership.shopName,
      role: resolvedRole,
      status: membership.status,
      permissionOverrides: effectivePermissions,
      featureConfig,
      resolvedFeatures,
      isSuperAdminView: false
    };
    return next();
  } catch (err) {
    console.error("Shop context lookup failed:", err);
    return res.status(500).json({ error: "Unable to verify shop workspace access." });
  }
}
function buildFeatureRestrictedPayload(entry) {
  const def = FEATURE_DEFINITIONS[entry.key];
  const reqPack = entry.requiredPackId ? ADDON_PACKS[entry.requiredPackId] : void 0;
  const isLocked = entry.state === "locked";
  return {
    error: isLocked ? `${def.name} requires the "${reqPack?.name || "Add-On"}" pack on this shop's subscription.` : `${def.name} is currently disabled for this shop workspace.`,
    code: isLocked ? "FEATURE_UPGRADE_REQUIRED" : "FEATURE_DISABLED",
    featureKey: entry.key,
    featureName: def.name,
    state: entry.state,
    reason: entry.reason,
    requiredPackId: entry.requiredPackId,
    requiredPackName: reqPack?.name,
    blockedByDependency: entry.blockedByDependency
  };
}
function isShopFeatureEnabled(ctx, key) {
  return ctx.resolvedFeatures[key]?.state === "enabled";
}
function getFeatureRestriction(resolvedFeatures, key) {
  const entry = resolvedFeatures[key];
  if (!entry || entry.state === "enabled") return null;
  return {
    status: 403,
    body: buildFeatureRestrictedPayload(entry)
  };
}
function requireFeature(key) {
  return (req, res, next) => {
    const ctx = req.shopCtx;
    if (!ctx) {
      return res.status(400).json({ error: "Missing active shop workspace context." });
    }
    const restriction = getFeatureRestriction(ctx.resolvedFeatures, key);
    if (restriction) {
      return res.status(restriction.status).json(restriction.body);
    }
    return next();
  };
}
function requireAnyFeature(keys) {
  return (req, res, next) => {
    const ctx = req.shopCtx;
    if (!ctx) {
      return res.status(400).json({ error: "Missing active shop workspace context." });
    }
    let firstLocked;
    let firstDisabled;
    for (const key of keys) {
      const entry = ctx.resolvedFeatures[key];
      if (entry?.state === "enabled") {
        return next();
      }
      if (entry?.state === "locked" && !firstLocked) firstLocked = entry;
      if (entry?.state === "disabled" && !firstDisabled) firstDisabled = entry;
    }
    const chosen = firstLocked || firstDisabled;
    if (chosen) {
      return res.status(403).json(buildFeatureRestrictedPayload(chosen));
    }
    return next();
  };
}
function canViewFinancials(ctx) {
  return ctx.role === "owner" || ctx.role === "manager";
}
function canViewProfit(ctx) {
  if (ctx.role === "sales_worker") return false;
  if (ctx.role === "owner" || ctx.role === "manager") return true;
  return Boolean(ctx.permissionOverrides.canViewProfit);
}
function canReverseTransactions(ctx) {
  if (ctx.role === "owner") return true;
  if (ctx.role === "manager") return Boolean(ctx.permissionOverrides.canDeleteOrReverse ?? true);
  return false;
}
function canAdjustInventory(ctx) {
  if (ctx.role === "owner" || ctx.role === "manager") return true;
  return Boolean(ctx.permissionOverrides.canAdjustInventory);
}
function canReceivePayments(ctx) {
  if (ctx.role === "owner" || ctx.role === "manager") return true;
  return ctx.permissionOverrides.canReceivePayments !== false;
}
function canOverrideCreditLimit(ctx) {
  if (ctx.role === "owner" || ctx.role === "manager") return true;
  return Boolean(ctx.permissionOverrides.canOverrideCreditLimit);
}
function canManageDealers(ctx) {
  return ctx.role === "owner" || ctx.role === "manager";
}
function canDisburseLoans(ctx) {
  return ctx.role === "owner" || ctx.role === "manager";
}
function isPgUniqueViolation(err) {
  if (!err || typeof err !== "object") return false;
  const e = err;
  return e.code === "23505" || e.cause?.code === "23505";
}
function redactCost(item, ctx) {
  if (canViewProfit(ctx)) return item;
  return { ...item, purchaseCost: 0 };
}

// src/server/routes/authRoutes.ts
import { Router } from "express";
import { and as and3, desc, eq as eq3, ne, sql as sql4 } from "drizzle-orm";
import { z } from "zod";

// src/server/historyCleanup.ts
import { and as and2, eq as eq2, inArray, or, sql as sql3 } from "drizzle-orm";
function escapeLikePattern(token) {
  return `%${token.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}
async function purgeHistoryForTokens(tx, shopId, tokens) {
  const cleanTokens = Array.from(
    new Set(
      tokens.map((t) => (t || "").trim()).filter((t) => t.length >= 3)
    )
  ).slice(0, 50);
  if (cleanTokens.length === 0) return;
  await tx.delete(auditLogs).where(and2(eq2(auditLogs.shopId, shopId), inArray(auditLogs.entityId, cleanTokens)));
  const likePatterns = cleanTokens.map(escapeLikePattern);
  const auditConditions = likePatterns.map(
    (pat) => sql3`(coalesce(${auditLogs.summary}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${auditLogs.beforeState}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${auditLogs.afterState}, '') ILIKE ${pat} ESCAPE '\\')`
  );
  if (auditConditions.length > 0) {
    await tx.delete(auditLogs).where(and2(eq2(auditLogs.shopId, shopId), or(...auditConditions)));
  }
  const notifConditions = likePatterns.map(
    (pat) => sql3`(coalesce(${notifications.linkUrl}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${notifications.title}, '') ILIKE ${pat} ESCAPE '\\' OR coalesce(${notifications.message}, '') ILIKE ${pat} ESCAPE '\\')`
  );
  if (notifConditions.length > 0) {
    await tx.delete(notifications).where(and2(eq2(notifications.shopId, shopId), or(...notifConditions)));
  }
}

// src/server/routes/authRoutes.ts
var authRouter = Router();
var registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,32}$/, "Username must be 3 to 32 letters, numbers, dots, hyphens, or underscores.").optional(),
  phone: z.string().trim().max(40).optional().default(""),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  shopName: z.string().trim().min(2).max(120).optional(),
  shopCity: z.string().trim().max(80).optional().default("")
});
var passwordLoginSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
  password: z.string().min(1).max(128),
  preferredShopId: z.string().optional()
});
var changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, "New password must be at least 8 characters.").max(128)
});
var createShopSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  address: z.string().trim().max(240).optional().default(""),
  tagline: z.string().trim().max(160).optional()
});
var inviteEmployeeSchema = z.object({
  email: z.string().trim().email().max(160),
  name: z.string().trim().min(1).max(120).optional().default(""),
  username: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(40).optional().default(""),
  password: z.string().min(8, "Initial password must be at least 8 characters.").max(128).optional(),
  role: z.enum(["owner", "manager", "sales_worker"]),
  permissionOverrides: z.object({
    canReceivePayments: z.boolean().optional(),
    canAdjustInventory: z.boolean().optional(),
    canViewProfit: z.boolean().optional(),
    canOverrideCreditLimit: z.boolean().optional(),
    canDeleteOrReverse: z.boolean().optional()
  }).optional().default({})
});
var updateEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(["owner", "manager", "sales_worker"]).optional(),
  status: z.enum(["active", "inactive"]).optional(),
  password: z.string().min(8, "New password must be at least 8 characters.").max(128).optional(),
  permissionOverrides: z.object({
    canReceivePayments: z.boolean().optional(),
    canAdjustInventory: z.boolean().optional(),
    canViewProfit: z.boolean().optional(),
    canOverrideCreditLimit: z.boolean().optional(),
    canDeleteOrReverse: z.boolean().optional()
  }).optional()
});
async function loadUserWorkspaces(userId, email) {
  const db = getDb();
  const membershipRows = await db.select({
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
    featureConfig: shops.featureConfig
  }).from(shopMemberships).innerJoin(shops, eq3(shopMemberships.shopId, shops.id)).where(
    and3(
      eq3(shopMemberships.userId, userId),
      eq3(shopMemberships.status, "active"),
      eq3(shops.status, "active")
    )
  );
  const invitationRows = await db.select({
    id: shopInvitations.id,
    shopId: shopInvitations.shopId,
    shopName: shops.name,
    email: shopInvitations.email,
    name: shopInvitations.name,
    role: shopInvitations.role,
    status: shopInvitations.status,
    expiresAt: shopInvitations.expiresAt,
    createdAt: shopInvitations.createdAt
  }).from(shopInvitations).innerJoin(shops, eq3(shopInvitations.shopId, shops.id)).where(
    and3(
      sql4`lower(${shopInvitations.email}) = ${email.toLowerCase()}`,
      eq3(shopInvitations.status, "pending")
    )
  ).orderBy(desc(shopInvitations.createdAt));
  const featureConfigByShopId = /* @__PURE__ */ new Map();
  for (const m of membershipRows) {
    featureConfigByShopId.set(m.shopId, normalizeTenantFeatureConfig(m.featureConfig));
  }
  return {
    shops: membershipRows.map((m) => {
      const role = m.role;
      return {
        membershipId: m.membershipId,
        shopId: m.shopId,
        shopName: m.shopName,
        slug: m.slug,
        role,
        permissionOverrides: role === "sales_worker" ? { ...HARDCODED_BRANCH_STAFF_PERMISSIONS } : m.permissionOverrides || {},
        currency: m.currency
      };
    }),
    featureConfigByShopId,
    pendingInvitations: invitationRows.map((inv) => ({
      id: inv.id,
      shopId: inv.shopId,
      shopName: inv.shopName,
      email: inv.email,
      name: inv.name,
      role: inv.role,
      status: inv.status,
      expiresAt: inv.expiresAt.toISOString(),
      createdAt: inv.createdAt.toISOString()
    }))
  };
}
authRouter.get("/auth/config", (_req, res) => {
  res.json({
    authMode: "password",
    databaseConfigured: isDatabaseConfigured(),
    multiShopEnabled: isBranchManagementAllowed()
  });
});
authRouter.post("/auth/register", requireDatabase, async (req, res) => {
  if (process.env.ALLOW_PUBLIC_REGISTRATION !== "true") {
    return res.status(403).json({
      error: "Public self-registration is disabled for Afridi Communication. Please sign in with your assigned branch credentials.",
      code: "PUBLIC_REGISTRATION_DISABLED"
    });
  }
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Please check your registration details.";
    return res.status(400).json({ error: firstIssue });
  }
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const now = /* @__PURE__ */ new Date();
    const emailNorm = parsed.data.email.toLowerCase();
    const rawUsername = parsed.data.username || emailNorm.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 28) || `user_${Date.now().toString(36)}`;
    const usernameNorm = rawUsername.toLowerCase();
    const existingEmail = await db.select({ id: users.id }).from(users).where(sql4`lower(${users.email}) = ${emailNorm}`).limit(1);
    if (existingEmail.length > 0) {
      return res.status(409).json({ error: "An account with this email already exists. Please sign in instead." });
    }
    const existingUsername = await db.select({ id: users.id }).from(users).where(sql4`lower(${users.username}) = ${usernameNorm}`).limit(1);
    const finalUsername = existingUsername.length > 0 && !parsed.data.username ? `${usernameNorm.slice(0, 22)}_${Date.now().toString(36).slice(-4)}` : usernameNorm;
    if (existingUsername.length > 0 && parsed.data.username) {
      return res.status(409).json({ error: "This username is already taken. Please choose another." });
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const userId = makeId("usr");
    const cleanName = parsed.data.name.trim();
    const cleanPhone = parsed.data.phone.trim();
    let createdShopId;
    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        email: emailNorm,
        passwordHash,
        name: cleanName,
        username: finalUsername,
        phone: cleanPhone,
        avatarInitials: makeInitials(cleanName),
        lastLoginAt: now
      });
      if (parsed.data.shopName && parsed.data.shopName.trim().length >= 2) {
        const shopId = makeId("shop");
        createdShopId = shopId;
        const shopName = parsed.data.shopName.trim();
        const shopCity = parsed.data.shopCity.trim();
        const slugBase = shopName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
        const slug = `${slugBase || "munshi-shop"}-${shopId.slice(-5)}`;
        const today = formatServerDate(now);
        const nowTs = formatServerTimestamp(now, true);
        await tx.insert(shops).values({
          id: shopId,
          name: shopName,
          slug,
          tagline: "Mobile Phones & Accessories Wholesale",
          address: shopCity,
          phone: cleanPhone,
          email: emailNorm,
          currency: "PKR",
          featureConfig: createDefaultTenantFeatureConfig()
        });
        await tx.insert(shopMemberships).values({
          id: makeId("mem"),
          shopId,
          userId,
          role: "owner",
          status: "active",
          permissionOverrides: {
            canReceivePayments: true,
            canAdjustInventory: true,
            canViewProfit: true,
            canOverrideCreditLimit: true,
            canDeleteOrReverse: true
          }
        });
        await tx.insert(dealers).values({
          id: `dealer-walkin-${shopId.slice(-6)}`,
          shopId,
          isWalkIn: true,
          businessName: "Cash Customer",
          contactPerson: "Counter Customer",
          phone: "",
          whatsapp: "",
          address: shopCity || "Shop Counter",
          city: shopCity,
          notes: "Default cash counter account (no credit ledger)",
          creditLimit: 0,
          status: "active",
          createdAt: today
        });
        await tx.insert(shelves).values([
          {
            id: makeId("shf"),
            shopId,
            shelfNumber: "SH-01",
            name: "Main Display Counter",
            description: "Fast-moving accessories and counter display",
            warehouseId: "wh-main",
            status: "active"
          },
          {
            id: makeId("shf"),
            shopId,
            shelfNumber: "VLT-01",
            name: "Mobile Phone Vault",
            description: "Secured serialized IMEI phones and Dubai lots",
            warehouseId: "wh-main",
            status: "active"
          }
        ]);
        await tx.insert(categories).values([
          {
            id: makeId("cat"),
            shopId,
            name: "Mobile Phones",
            description: "Serialized IMEI smartphones (PTA, Non-PTA, JV)",
            status: "active"
          },
          {
            id: makeId("cat"),
            shopId,
            name: "Chargers & Cables",
            description: "Fast adapters, PD cables, and car chargers",
            status: "active"
          }
        ]);
        await tx.insert(brands).values([
          { id: makeId("brd"), shopId, name: "Apple", status: "active" },
          { id: makeId("brd"), shopId, name: "Samsung", status: "active" },
          { id: makeId("brd"), shopId, name: "Generic", status: "active" }
        ]);
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId,
          timestamp: nowTs,
          actorId: userId,
          actorName: cleanName,
          actorRole: "owner",
          actionVerb: "Created",
          entityType: "Settings",
          entityId: shopId,
          summary: `Registered account and created shop workspace "${shopName}"`
        });
      }
    });
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations
    } = await loadUserWorkspaces(userId, emailNorm);
    const activeShop = memberShops.find((s) => s.shopId === createdShopId) || memberShops[0] || null;
    const activeFeatureConfig = activeShop ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig() : createDefaultTenantFeatureConfig();
    const resolvedFeatures = resolveTenantFeatures(activeFeatureConfig);
    const token = issueSessionToken({
      sub: userId,
      email: emailNorm,
      name: cleanName,
      shopId: activeShop?.shopId
    });
    return res.status(201).json({
      token,
      user: {
        id: userId,
        name: cleanName,
        username: finalUsername,
        email: emailNorm,
        phone: cleanPhone,
        role: activeShop?.role || "owner",
        status: "active",
        joinedDate: formatServerDate(now),
        avatarInitials: makeInitials(cleanName),
        permissionOverrides: activeShop?.permissionOverrides || {}
      },
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures,
      isPlatformAdmin: isPlatformAdminEmail(emailNorm)
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: "An account with this email or username already exists." });
    }
    console.error("Account registration error:", err);
    return res.status(500).json({ error: "Unable to create account right now." });
  }
});
authRouter.post("/auth/login", requireDatabase, async (req, res) => {
  const parsed = passwordLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please enter your email/username and password." });
  }
  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const identifierNorm = parsed.data.identifier.toLowerCase();
    const rows = await db.select().from(users).where(sql4`lower(${users.email}) = ${identifierNorm} OR lower(${users.username}) = ${identifierNorm}`).limit(1);
    const userRecord = rows[0];
    const isValid = await verifyPassword(parsed.data.password, userRecord?.passwordHash);
    if (!userRecord || !isValid) {
      return res.status(401).json({ error: "Invalid email/username or password." });
    }
    const now = /* @__PURE__ */ new Date();
    await db.update(users).set({ lastLoginAt: now }).where(eq3(users.id, userRecord.id));
    const isAdminUser = Boolean(userRecord.isPlatformAdmin) || isPlatformAdminEmail(userRecord.email);
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations
    } = await loadUserWorkspaces(userRecord.id, userRecord.email);
    if (!isAdminUser && memberShops.length === 0 && pendingInvitations.length === 0) {
      const suspendedCheck = await db.select({ shopName: shops.name, shopStatus: shops.status }).from(shopMemberships).innerJoin(shops, eq3(shopMemberships.shopId, shops.id)).where(
        and3(
          eq3(shopMemberships.userId, userRecord.id),
          eq3(shopMemberships.status, "active"),
          eq3(shops.status, "suspended")
        )
      ).limit(1);
      if (suspendedCheck.length > 0) {
        return res.status(403).json({
          error: `Branch workspace "${suspendedCheck[0].shopName}" is currently suspended. Contact the Owner.`,
          code: "SHOP_SUSPENDED"
        });
      }
    }
    const activeShop = memberShops.find((s) => s.shopId === parsed.data.preferredShopId) || memberShops[0] || null;
    const activeFeatureConfig = activeShop ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig() : createDefaultTenantFeatureConfig();
    const resolvedFeatures = resolveTenantFeatures(activeFeatureConfig);
    const token = issueSessionToken({
      sub: userRecord.id,
      email: userRecord.email,
      name: userRecord.name,
      shopId: activeShop?.shopId
    });
    if (activeShop) {
      await db.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: activeShop.shopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: userRecord.id,
        actorName: userRecord.name,
        actorRole: activeShop.role,
        actionVerb: "Logged In",
        entityType: "Employee",
        entityId: userRecord.id,
        summary: `${userRecord.name} signed in (${activeShop.role})`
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
        role: activeShop?.role || "owner",
        status: "active",
        joinedDate: formatServerDate(userRecord.createdAt),
        avatarInitials: userRecord.avatarInitials,
        permissionOverrides: activeShop?.permissionOverrides || {}
      },
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures,
      isPlatformAdmin: isAdminUser
    });
  } catch (err) {
    console.error("Password login error:", err);
    return res.status(500).json({ error: "Unable to sign in right now." });
  }
});
authRouter.post("/auth/change-password", requireAuth, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Invalid password change request.";
    return res.status(400).json({ error: firstIssue });
  }
  try {
    await ensureRuntimeSchema();
    const authUser = req.authUser;
    const db = getDb();
    const [record] = await db.select().from(users).where(eq3(users.id, authUser.id)).limit(1);
    if (!record) {
      return res.status(404).json({ error: "Account not found." });
    }
    const ok = await verifyPassword(parsed.data.currentPassword, record.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
    const nextHash = await hashPassword(parsed.data.newPassword);
    await db.update(users).set({ passwordHash: nextHash }).where(eq3(users.id, authUser.id));
    return res.json({ success: true });
  } catch (err) {
    console.error("Failed to change password:", err);
    return res.status(500).json({ error: "Unable to update password." });
  }
});
authRouter.get("/auth/me", requireAuth, async (req, res) => {
  try {
    const authUser = req.authUser;
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations
    } = await loadUserWorkspaces(authUser.id, authUser.email);
    const requestedShopId = String(req.headers["x-shop-id"] || "").trim();
    const activeShop = memberShops.find((s) => s.shopId === requestedShopId) || memberShops[0] || null;
    const activeFeatureConfig = activeShop ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig() : createDefaultTenantFeatureConfig();
    const resolvedFeatures = resolveTenantFeatures(activeFeatureConfig);
    return res.json({
      user: {
        id: authUser.id,
        name: authUser.name,
        username: authUser.username,
        email: authUser.email,
        phone: authUser.phone,
        role: activeShop?.role || "owner",
        status: "active",
        joinedDate: formatServerDate(),
        avatarInitials: authUser.avatarInitials,
        permissionOverrides: activeShop?.permissionOverrides || {}
      },
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures,
      isPlatformAdmin: Boolean(authUser.isPlatformAdmin) || isPlatformAdminEmail(authUser.email)
    });
  } catch (err) {
    console.error("Failed to fetch /auth/me:", err);
    return res.status(500).json({ error: "Unable to load account profile." });
  }
});
authRouter.post("/shops", requireAuth, async (req, res) => {
  if (!isRequestPlatformAdmin(req) || !isBranchManagementAllowed()) {
    return res.status(403).json({
      error: "Branch creation is disabled in owner-config.json.",
      code: "BRANCH_CREATION_DISABLED"
    });
  }
  const parsed = createShopSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Please provide a valid shop name." });
  }
  try {
    const authUser = req.authUser;
    const db = getDb();
    const existingWorkspaces = await loadUserWorkspaces(authUser.id, authUser.email);
    if (existingWorkspaces.shops.length > 0) {
      const requestedShopId = String(req.headers["x-shop-id"] || "").trim();
      const sourceShop = existingWorkspaces.shops.find((s) => s.shopId === requestedShopId) || existingWorkspaces.shops[0];
      const sourceConfig = existingWorkspaces.featureConfigByShopId.get(sourceShop.shopId) || createDefaultTenantFeatureConfig();
      const restriction = getFeatureRestriction(
        resolveTenantFeatures(sourceConfig),
        "platform.multi_shop"
      );
      if (restriction) {
        return res.status(restriction.status).json(restriction.body);
      }
    }
    const shopId = makeId("shop");
    const slugBase = parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    const slug = `${slugBase || "munshi-shop"}-${shopId.slice(-5)}`;
    const today = formatServerDate();
    const nowTs = formatServerTimestamp(/* @__PURE__ */ new Date(), true);
    await db.transaction(async (tx) => {
      await tx.insert(shops).values({
        id: shopId,
        name: parsed.data.name,
        slug,
        tagline: parsed.data.tagline || "Mobile Phones & Accessories Wholesale",
        address: parsed.data.address || parsed.data.city || "",
        phone: parsed.data.phone || authUser.phone || "",
        email: authUser.email,
        currency: "PKR",
        featureConfig: createDefaultTenantFeatureConfig()
      });
      await tx.insert(shopMemberships).values({
        id: makeId("mem"),
        shopId,
        userId: authUser.id,
        role: "owner",
        status: "active",
        permissionOverrides: {
          canReceivePayments: true,
          canAdjustInventory: true,
          canViewProfit: true,
          canOverrideCreditLimit: true,
          canDeleteOrReverse: true
        }
      });
      await tx.insert(dealers).values({
        id: `dealer-walkin-${shopId.slice(-6)}`,
        shopId,
        isWalkIn: true,
        businessName: "Cash Customer",
        contactPerson: "Counter Customer",
        phone: "",
        whatsapp: "",
        address: parsed.data.city || "Shop Counter",
        city: parsed.data.city || "",
        notes: "Default cash counter account (no credit ledger)",
        creditLimit: 0,
        status: "active",
        createdAt: today
      });
      await tx.insert(shelves).values([
        {
          id: makeId("shf"),
          shopId,
          shelfNumber: "SH-01",
          name: "Main Display Counter",
          description: "Fast-moving accessories and counter display",
          warehouseId: "wh-main",
          status: "active"
        },
        {
          id: makeId("shf"),
          shopId,
          shelfNumber: "VLT-01",
          name: "Mobile Phone Vault",
          description: "Secured serialized IMEI phones and Dubai lots",
          warehouseId: "wh-main",
          status: "active"
        }
      ]);
      await tx.insert(categories).values([
        {
          id: makeId("cat"),
          shopId,
          name: "Mobile Phones",
          description: "Serialized IMEI smartphones (PTA, Non-PTA, JV)",
          status: "active"
        },
        {
          id: makeId("cat"),
          shopId,
          name: "Chargers & Cables",
          description: "Fast adapters, PD cables, and car chargers",
          status: "active"
        }
      ]);
      await tx.insert(brands).values([
        { id: makeId("brd"), shopId, name: "Apple", status: "active" },
        { id: makeId("brd"), shopId, name: "Samsung", status: "active" },
        { id: makeId("brd"), shopId, name: "Generic", status: "active" }
      ]);
      await tx.insert(auditLogs).values({
        id: makeId("aud"),
        shopId,
        timestamp: nowTs,
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: "owner",
        actionVerb: "Created",
        entityType: "Settings",
        entityId: shopId,
        summary: `Created shop workspace "${parsed.data.name}"`
      });
    });
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations
    } = await loadUserWorkspaces(authUser.id, authUser.email);
    const activeShop = memberShops.find((s) => s.shopId === shopId) || memberShops[0];
    const activeFeatureConfig = activeShop ? featureConfigByShopId.get(activeShop.shopId) || createDefaultTenantFeatureConfig() : createDefaultTenantFeatureConfig();
    const token = issueSessionToken({
      sub: authUser.id,
      email: authUser.email,
      name: authUser.name,
      shopId
    });
    return res.status(201).json({
      token,
      activeShop,
      shops: memberShops,
      pendingInvitations,
      featureConfig: activeFeatureConfig,
      resolvedFeatures: resolveTenantFeatures(activeFeatureConfig),
      isPlatformAdmin: Boolean(authUser.isPlatformAdmin) || isPlatformAdminEmail(authUser.email)
    });
  } catch (err) {
    console.error("Failed to create shop workspace:", err);
    return res.status(500).json({ error: "Unable to create shop workspace." });
  }
});
authRouter.post("/shops/:shopId/switch", requireAuth, async (req, res) => {
  try {
    const authUser = req.authUser;
    const targetShopId = String(req.params.shopId || "").trim();
    const currentShopId = String(req.headers["x-shop-id"] || "").trim();
    const {
      shops: memberShops,
      featureConfigByShopId,
      pendingInvitations
    } = await loadUserWorkspaces(authUser.id, authUser.email);
    const target = memberShops.find((s) => s.shopId === targetShopId);
    if (!target) {
      return res.status(403).json({ error: "You do not have access to this shop workspace." });
    }
    if (currentShopId && currentShopId !== targetShopId) {
      const currentConfig = featureConfigByShopId.get(currentShopId);
      if (currentConfig) {
        const restriction = getFeatureRestriction(
          resolveTenantFeatures(currentConfig),
          "platform.multi_shop"
        );
        if (restriction) {
          return res.status(restriction.status).json(restriction.body);
        }
      }
    }
    const targetFeatureConfig = featureConfigByShopId.get(target.shopId) || createDefaultTenantFeatureConfig();
    const token = issueSessionToken({
      sub: authUser.id,
      email: authUser.email,
      name: authUser.name,
      shopId: target.shopId
    });
    return res.json({
      token,
      activeShop: target,
      shops: memberShops,
      pendingInvitations,
      featureConfig: targetFeatureConfig,
      resolvedFeatures: resolveTenantFeatures(targetFeatureConfig),
      isPlatformAdmin: Boolean(authUser.isPlatformAdmin) || isPlatformAdminEmail(authUser.email)
    });
  } catch (err) {
    console.error("Failed to switch shop:", err);
    return res.status(500).json({ error: "Unable to switch shop workspace." });
  }
});
authRouter.post(
  "/shops/:shopId/accept-invite",
  requireAuth,
  async (req, res) => {
    try {
      const authUser = req.authUser;
      const targetShopId = String(req.params.shopId || "").trim();
      const db = getDb();
      const invites = await db.select().from(shopInvitations).where(
        and3(
          eq3(shopInvitations.shopId, targetShopId),
          sql4`lower(${shopInvitations.email}) = ${authUser.email.toLowerCase()}`,
          eq3(shopInvitations.status, "pending")
        )
      ).limit(1);
      const invite = invites[0];
      if (!invite) {
        return res.status(404).json({ error: "No pending invitation found for your email." });
      }
      if (invite.expiresAt.getTime() < Date.now()) {
        return res.status(410).json({ error: "This invitation has expired. Ask the owner to resend." });
      }
      await db.transaction(async (tx) => {
        await tx.insert(shopMemberships).values({
          id: makeId("mem"),
          shopId: invite.shopId,
          userId: authUser.id,
          role: invite.role,
          status: "active",
          permissionOverrides: invite.permissionOverrides || {}
        }).onConflictDoUpdate({
          target: [shopMemberships.shopId, shopMemberships.userId],
          set: {
            role: invite.role,
            status: "active",
            permissionOverrides: invite.permissionOverrides || {}
          }
        });
        await tx.update(shopInvitations).set({ status: "accepted" }).where(eq3(shopInvitations.id, invite.id));
        if (invite.phone && !authUser.phone) {
          await tx.update(users).set({ phone: invite.phone }).where(eq3(users.id, authUser.id));
        }
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: invite.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: invite.role,
          actionVerb: "Approved",
          entityType: "Employee",
          entityId: authUser.id,
          summary: `${authUser.name} (${authUser.email}) joined shop as ${invite.role}`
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
        shopId: targetShopId
      });
      return res.json({
        token,
        activeShop,
        shops: memberShops,
        pendingInvitations
      });
    } catch (err) {
      console.error("Failed to accept shop invite:", err);
      return res.status(500).json({ error: "Unable to accept shop invitation." });
    }
  }
);
authRouter.get(
  "/employees",
  requireAuth,
  requireShopContext,
  requireFeature("admin.staff_management"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: "Staff directory is restricted to Owner and Manager roles."
        });
      }
      const { shopId } = ctx;
      const db = getDb();
      const members = await db.select({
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
        permissionOverrides: shopMemberships.permissionOverrides
      }).from(shopMemberships).innerJoin(users, eq3(shopMemberships.userId, users.id)).where(eq3(shopMemberships.shopId, shopId));
      const invites = await db.select().from(shopInvitations).where(and3(eq3(shopInvitations.shopId, shopId), eq3(shopInvitations.status, "pending"))).orderBy(desc(shopInvitations.createdAt));
      return res.json({
        employees: members.map((m) => {
          const resolvedName = (m.displayName || "").trim() || m.name;
          const resolvedPhone = m.displayPhone !== null && m.displayPhone !== void 0 ? m.displayPhone : m.phone;
          return {
            id: m.membershipId,
            userId: m.userId,
            name: resolvedName,
            username: m.username,
            email: m.email,
            phone: resolvedPhone,
            role: m.role,
            status: m.status,
            joinedDate: formatServerDate(m.joinedAt),
            avatarInitials: m.displayName ? makeInitials(resolvedName) : m.avatarInitials,
            permissionOverrides: m.permissionOverrides || {}
          };
        }),
        invitations: invites.map((inv) => ({
          id: inv.id,
          shopId: inv.shopId,
          email: inv.email,
          name: inv.name,
          phone: inv.phone,
          role: inv.role,
          permissionOverrides: inv.permissionOverrides || {},
          status: inv.status,
          expiresAt: inv.expiresAt.toISOString(),
          createdAt: inv.createdAt.toISOString()
        }))
      });
    } catch (err) {
      console.error("Failed to list employees:", err);
      return res.status(500).json({ error: "Unable to load employees." });
    }
  }
);
authRouter.post(
  "/employees/invite",
  requireAuth,
  requireShopContext,
  requireFeature("admin.staff_management"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can add or invite staff members." });
    }
    if (!isStaffCreationAllowed()) {
      return res.status(403).json({
        error: "Staff creation is disabled in owner-config.json (branch staff accounts are already provisioned).",
        code: "STAFF_CREATION_DISABLED"
      });
    }
    const parsed = inviteEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Please enter a valid email and role.";
      return res.status(400).json({ error: firstIssue });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetEmail = parsed.data.email.toLowerCase();
      const [existingMembers, existingPendingInvites] = await Promise.all([
        db.select({ id: shopMemberships.id, userId: shopMemberships.userId }).from(shopMemberships).where(eq3(shopMemberships.shopId, ctx.shopId)),
        db.select({ id: shopInvitations.id, email: shopInvitations.email }).from(shopInvitations).where(and3(eq3(shopInvitations.shopId, ctx.shopId), eq3(shopInvitations.status, "pending")))
      ]);
      const [existingUser] = await db.select().from(users).where(sql4`lower(${users.email}) = ${targetEmail}`).limit(1);
      const isAlreadyMember = Boolean(
        existingUser && existingMembers.some((m) => m.userId === existingUser.id)
      );
      const isUpdatingSameInvite = existingPendingInvites.some(
        (inv) => inv.email.toLowerCase() === targetEmail
      );
      const occupiedSlots = existingMembers.length + existingPendingInvites.filter((inv) => inv.email.toLowerCase() !== targetEmail).length;
      if (!isAlreadyMember && occupiedSlots >= MAX_STAFF_PER_BRANCH && !isUpdatingSameInvite) {
        return res.status(403).json({
          error: `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Each branch allows only ${MAX_STAFF_PER_BRANCH} staff account.`,
          code: "MAX_STAFF_PER_BRANCH_REACHED"
        });
      }
      const hardcodedRole = HARDCODED_BRANCH_STAFF_ROLE;
      const hardcodedPerms = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };
      if (existingUser) {
        const membershipId = makeId("mem");
        await db.transaction(async (tx) => {
          await tx.insert(shopMemberships).values({
            id: membershipId,
            shopId: ctx.shopId,
            userId: existingUser.id,
            role: hardcodedRole,
            status: "active",
            displayName: parsed.data.name.trim() || null,
            displayPhone: parsed.data.phone.trim() || null,
            permissionOverrides: hardcodedPerms
          }).onConflictDoUpdate({
            target: [shopMemberships.shopId, shopMemberships.userId],
            set: {
              role: hardcodedRole,
              status: "active",
              permissionOverrides: hardcodedPerms
            }
          });
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "Employee",
            entityId: existingUser.id,
            summary: `Added ${existingUser.name} (${targetEmail}) as branch staff`
          });
        });
        return res.status(201).json({
          mode: "linked_directly",
          employee: {
            id: membershipId,
            name: parsed.data.name.trim() || existingUser.name,
            username: existingUser.username,
            email: existingUser.email,
            phone: parsed.data.phone.trim() || existingUser.phone,
            role: hardcodedRole,
            status: "active",
            joinedDate: formatServerDate(),
            avatarInitials: existingUser.avatarInitials,
            permissionOverrides: hardcodedPerms
          }
        });
      }
      if (parsed.data.password) {
        const newUserId = makeId("usr");
        const membershipId = makeId("mem");
        const staffName = parsed.data.name.trim() || targetEmail.split("@")[0];
        const baseUsername = (parsed.data.username?.trim() || targetEmail.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 26) || `staff_${Date.now().toString(36)}`).toLowerCase();
        const existingUname = await db.select({ id: users.id }).from(users).where(sql4`lower(${users.username}) = ${baseUsername}`).limit(1);
        const finalUsername = existingUname.length > 0 ? `${baseUsername.slice(0, 22)}_${Date.now().toString(36).slice(-4)}` : baseUsername;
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
            avatarInitials: initials
          });
          await tx.insert(shopMemberships).values({
            id: membershipId,
            shopId: ctx.shopId,
            userId: newUserId,
            role: hardcodedRole,
            status: "active",
            permissionOverrides: hardcodedPerms
          });
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "Employee",
            entityId: newUserId,
            summary: `Created branch staff account for ${staffName} (${targetEmail})`
          });
        });
        return res.status(201).json({
          mode: "linked_directly",
          employee: {
            id: membershipId,
            name: staffName,
            username: finalUsername,
            email: targetEmail,
            phone: parsed.data.phone.trim(),
            role: hardcodedRole,
            status: "active",
            joinedDate: formatServerDate(),
            avatarInitials: initials,
            permissionOverrides: hardcodedPerms
          }
        });
      }
      const invitationId = makeId("inv");
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1e3);
      await db.transaction(async (tx) => {
        await tx.update(shopInvitations).set({ status: "revoked" }).where(
          and3(
            eq3(shopInvitations.shopId, ctx.shopId),
            sql4`lower(${shopInvitations.email}) = ${targetEmail}`,
            eq3(shopInvitations.status, "pending")
          )
        );
        await tx.insert(shopInvitations).values({
          id: invitationId,
          shopId: ctx.shopId,
          email: targetEmail,
          name: parsed.data.name || targetEmail.split("@")[0],
          phone: parsed.data.phone,
          role: hardcodedRole,
          permissionOverrides: hardcodedPerms,
          invitedByUserId: authUser.id,
          status: "pending",
          expiresAt
        });
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Created",
          entityType: "Employee",
          entityId: invitationId,
          summary: `Invited ${targetEmail} as branch staff`
        });
      });
      return res.status(201).json({
        mode: "invited",
        invitation: {
          id: invitationId,
          shopId: ctx.shopId,
          email: targetEmail,
          name: parsed.data.name || targetEmail.split("@")[0],
          phone: parsed.data.phone,
          role: hardcodedRole,
          permissionOverrides: hardcodedPerms,
          status: "pending",
          expiresAt: expiresAt.toISOString(),
          createdAt: (/* @__PURE__ */ new Date()).toISOString()
        }
      });
    } catch (err) {
      console.error("Failed to invite employee:", err);
      return res.status(500).json({ error: "Unable to invite staff member." });
    }
  }
);
authRouter.patch(
  "/employees/:membershipId",
  requireAuth,
  requireShopContext,
  requireFeature("admin.staff_management"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can modify staff roles." });
    }
    const parsed = updateEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid employee update payload." });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const membershipId = String(req.params.membershipId || "").trim();
      const outcome = await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(shopMemberships).where(and3(eq3(shopMemberships.id, membershipId), eq3(shopMemberships.shopId, ctx.shopId))).for("update").limit(1);
        if (!existing) {
          return { status: 404, body: { error: "Staff member not found in this shop." } };
        }
        const nextRole = HARDCODED_BRANCH_STAFF_ROLE;
        const nextStatus = parsed.data.status ?? existing.status;
        if (existing.userId === authUser.id && nextStatus === "inactive") {
          return { status: 400, body: { error: "You cannot deactivate your own account." } };
        }
        if (parsed.data.password && existing.userId !== authUser.id) {
          const otherShopMemberships = await tx.select({ id: shopMemberships.id }).from(shopMemberships).where(
            and3(eq3(shopMemberships.userId, existing.userId), ne(shopMemberships.shopId, ctx.shopId))
          ).limit(1);
          if (otherShopMemberships.length > 0) {
            return {
              status: 403,
              body: {
                error: "Cannot reset password because this account belongs to multiple branches. Ask the user to change their password from Account Settings."
              }
            };
          }
        }
        const mergedPermissions = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };
        await tx.update(shopMemberships).set({
          role: nextRole,
          status: nextStatus,
          permissionOverrides: mergedPermissions,
          // Keep name/phone edits scoped to this shop membership so other shops are never mutated
          ...parsed.data.name !== void 0 ? { displayName: parsed.data.name.trim() || null } : {},
          ...parsed.data.phone !== void 0 ? { displayPhone: parsed.data.phone.trim() } : {}
        }).where(and3(eq3(shopMemberships.id, membershipId), eq3(shopMemberships.shopId, ctx.shopId)));
        if (parsed.data.password) {
          const nextHash = await hashPassword(parsed.data.password);
          await tx.update(users).set({ passwordHash: nextHash }).where(eq3(users.id, existing.userId));
        }
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Updated",
          entityType: "Employee",
          entityId: membershipId,
          summary: parsed.data.password ? `Updated staff membership and reset password (${nextRole}, ${nextStatus})` : `Updated staff membership (${nextRole}, ${nextStatus})`
        });
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Failed to update employee:", err);
      return res.status(500).json({ error: "Unable to update staff member." });
    }
  }
);
authRouter.delete(
  "/employees/:membershipId",
  requireAuth,
  requireShopContext,
  requireFeature("admin.staff_management"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can remove staff members." });
    }
    const membershipId = String(req.params.membershipId || "").trim();
    if (!membershipId) {
      return res.status(400).json({ error: "Invalid employee membership ID." });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(shopMemberships).where(and3(eq3(shopMemberships.id, membershipId), eq3(shopMemberships.shopId, ctx.shopId))).for("update").limit(1);
        if (!existing) {
          return { status: 404, body: { error: "Staff member not found in this shop." } };
        }
        if (existing.userId === authUser.id) {
          return { status: 400, body: { error: "You cannot delete your own owner account." } };
        }
        if (existing.role === "owner" && existing.status === "active") {
          const activeOwners = await tx.select({ id: shopMemberships.id }).from(shopMemberships).where(
            and3(
              eq3(shopMemberships.shopId, ctx.shopId),
              eq3(shopMemberships.role, "owner"),
              eq3(shopMemberships.status, "active")
            )
          ).for("update");
          if (activeOwners.length <= 1) {
            return {
              status: 400,
              body: { error: "Cannot remove the last active Shop Owner." }
            };
          }
        }
        const [userRow] = await tx.select({ email: users.email, name: users.name }).from(users).where(eq3(users.id, existing.userId)).limit(1);
        await tx.delete(shopMemberships).where(and3(eq3(shopMemberships.id, membershipId), eq3(shopMemberships.shopId, ctx.shopId)));
        if (userRow?.email) {
          await tx.delete(shopInvitations).where(
            and3(
              eq3(shopInvitations.shopId, ctx.shopId),
              sql4`lower(${shopInvitations.email}) = ${userRow.email.toLowerCase()}`
            )
          );
        }
        await purgeHistoryForTokens(tx, ctx.shopId, [
          membershipId,
          existing.userId,
          existing.displayName,
          userRow?.name,
          userRow?.email
        ]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Failed to delete employee:", err);
      return res.status(500).json({ error: "Unable to delete staff member." });
    }
  }
);
authRouter.delete(
  "/employees/invitations/:id",
  requireAuth,
  requireShopContext,
  requireFeature("admin.staff_management"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can revoke invitations." });
    }
    try {
      const db = getDb();
      const inviteId = String(req.params.id || "").trim();
      await db.update(shopInvitations).set({ status: "revoked" }).where(and3(eq3(shopInvitations.id, inviteId), eq3(shopInvitations.shopId, ctx.shopId)));
      return res.json({ success: true });
    } catch (err) {
      console.error("Failed to revoke invitation:", err);
      return res.status(500).json({ error: "Unable to revoke invitation." });
    }
  }
);

// src/server/routes/commerceRoutes.ts
import { Router as Router8 } from "express";

// src/server/routes/commerce/bootstrapRoutes.ts
import { Router as Router3 } from "express";
import { and as and5, desc as desc3, eq as eq5, gte as gte2, inArray as inArray3, or as or3 } from "drizzle-orm";

// src/server/routes/commerce/scalableReadRoutes.ts
import { Router as Router2 } from "express";
import { and as and4, desc as desc2, eq as eq4, gte, ilike, inArray as inArray2, lte, ne as ne2, or as or2, sql as sql5 } from "drizzle-orm";
function parsePaginationParams(query) {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(200, Math.floor(rawLimit)) : 50;
  return { page, limit, offset: (page - 1) * limit };
}
function parseHistoryWindowDays(raw) {
  if (raw === void 0 || raw === null || raw === "") return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.max(1, Math.min(3650, Math.floor(num)));
}
function escapeIlikePattern(raw) {
  return raw.replace(/[%_\\]/g, "\\$&");
}
var scalableReadRouter = Router2();
scalableReadRouter.get(
  "/sales/paginated",
  requireFeature("sales.history"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const { page, limit, offset } = parsePaginationParams(req.query);
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const status = typeof req.query.status === "string" ? req.query.status.trim() : "all";
      const paymentMethod = typeof req.query.paymentMethod === "string" ? req.query.paymentMethod.trim() : "all";
      const dealerId = typeof req.query.dealerId === "string" ? req.query.dealerId.trim() : "";
      const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
      const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";
      const filters = [eq4(sales.shopId, ctx.shopId)];
      if (status === "reversed") {
        filters.push(eq4(sales.isReversed, true));
      } else if (status && status !== "all") {
        filters.push(eq4(sales.isReversed, false));
        filters.push(eq4(sales.status, status));
      }
      if (paymentMethod && paymentMethod !== "all" && paymentMethod !== "ALL") {
        const methodCond = paymentMethod === "Split" ? eq4(sales.paymentMethod, "Split") : or2(
          eq4(sales.paymentMethod, paymentMethod),
          sql5`${sales.paymentBreakdown} @> ${JSON.stringify([{ paymentMethod }])}::jsonb`
        );
        if (methodCond) filters.push(methodCond);
      }
      if (dealerId) filters.push(eq4(sales.dealerId, dealerId));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(sales.createdAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(sales.createdAt, `${dateTo} 23:59:59`));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(sales.invoiceNumber, pattern),
          ilike(sales.dealerName, pattern),
          ilike(sales.customerName, pattern),
          ilike(sales.customerPhone, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRes, saleRows] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(sales).where(whereClause),
        db.select().from(sales).where(whereClause).orderBy(desc2(sales.createdAtTs)).limit(limit).offset(offset)
      ]);
      const total = Number(countRes[0]?.count || 0);
      const saleIds = saleRows.map((s) => s.id);
      const itemRows = saleIds.length > 0 ? await db.select().from(saleItems).where(and4(eq4(saleItems.shopId, ctx.shopId), inArray2(saleItems.saleId, saleIds))) : [];
      const itemsBySale = /* @__PURE__ */ new Map();
      for (const it of itemRows) {
        const list = itemsBySale.get(it.saleId) || [];
        list.push({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          shelfId: it.shelfId,
          shelfNumber: it.shelfNumber,
          quantity: it.quantity,
          unit: it.unit || void 0,
          unitCount: it.unitCount ?? void 0,
          unitPrice: Number(it.unitPrice),
          discount: Number(it.discount),
          lineTotal: Number(it.lineTotal),
          mobileUnitIds: it.mobileUnitIds ?? void 0,
          imeis: it.imeisSnapshot ?? void 0
        });
        itemsBySale.set(it.saleId, list);
      }
      const items = saleRows.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        dealerId: s.dealerId,
        dealerName: s.dealerName,
        customerPhone: s.customerPhone ?? void 0,
        items: itemsBySale.get(s.id) || [],
        subtotal: Number(s.subtotal),
        discount: Number(s.discount),
        total: Number(s.total),
        amountPaid: Number(s.amountPaid),
        outstandingAmount: Number(s.outstandingAmount),
        status: s.status,
        paymentMethod: s.paymentMethod,
        paymentBreakdown: s.paymentBreakdown ?? void 0,
        createdAt: s.createdAt,
        notes: s.notes ?? void 0,
        employeeId: s.employeeId,
        employeeName: s.employeeName,
        customerName: s.customerName || void 0,
        isReversed: s.isReversed,
        reversedAt: s.reversedAt ?? void 0,
        reversedBy: s.reversedBy ?? void 0,
        reversalReason: s.reversalReason ?? void 0,
        syncStatus: "synced"
      }));
      return res.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit))
      });
    } catch (err) {
      console.error("Failed to fetch paginated sales:", err);
      return res.status(500).json({ error: "Unable to load paginated sales." });
    }
  }
);
scalableReadRouter.get(
  "/mobile-units/paginated",
  requireFeature("mobiles.imei_inventory"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const { page, limit, offset } = parsePaginationParams(req.query);
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const status = typeof req.query.status === "string" ? req.query.status.trim() : "all";
      const brand = typeof req.query.brand === "string" ? req.query.brand.trim() : "";
      const lotNumber = typeof req.query.lotNumber === "string" ? req.query.lotNumber.trim() : "";
      const phoneType = typeof req.query.phoneType === "string" ? req.query.phoneType.trim() : "all";
      const sourceType = typeof req.query.sourceType === "string" ? req.query.sourceType.trim() : "all";
      const cplc = typeof req.query.cplc === "string" ? req.query.cplc.trim() : "all";
      const ptaStatus = typeof req.query.ptaStatus === "string" ? req.query.ptaStatus.trim() : "all";
      const model = typeof req.query.model === "string" ? req.query.model.trim() : "all";
      const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
      const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";
      const filters = [eq4(mobileUnits.shopId, ctx.shopId)];
      if (status && status !== "all") filters.push(eq4(mobileUnits.status, status));
      if (brand && brand !== "all") filters.push(ilike(mobileUnits.brandName, brand));
      if (lotNumber && lotNumber !== "all") filters.push(eq4(mobileUnits.lotNumber, lotNumber));
      if (phoneType && phoneType !== "all") filters.push(eq4(mobileUnits.phoneType, phoneType));
      if (sourceType === "customer_purchase") {
        filters.push(eq4(mobileUnits.sourceType, "customer_purchase"));
      } else if (sourceType === "wholesale_lot") {
        filters.push(ne2(mobileUnits.sourceType, "customer_purchase"));
      }
      if (cplc === "clear") filters.push(eq4(mobileUnits.isCplcClear, true));
      if (cplc === "pending") filters.push(eq4(mobileUnits.isCplcClear, false));
      if (ptaStatus && ptaStatus !== "all") filters.push(eq4(mobileUnits.ptaStatus, ptaStatus));
      if (model && model !== "all") filters.push(eq4(mobileUnits.modelName, model));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(mobileUnits.addedAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(mobileUnits.addedAt, `${dateTo} 23:59:59`));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(mobileUnits.imei, pattern),
          ilike(mobileUnits.modelName, pattern),
          ilike(mobileUnits.brandName, pattern),
          ilike(mobileUnits.lotNumber, pattern),
          ilike(mobileUnits.supplier, pattern),
          ilike(mobileUnits.soldToDealerName, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRes, rows] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(mobileUnits).where(whereClause),
        db.select().from(mobileUnits).where(whereClause).orderBy(desc2(mobileUnits.createdAt)).limit(limit).offset(offset)
      ]);
      const total = Number(countRes[0]?.count || 0);
      const items = rows.map(
        (m) => redactCost(
          {
            id: m.id,
            imei: m.imei,
            productId: m.productId,
            modelName: m.modelName,
            brandName: m.brandName ?? void 0,
            phoneType: m.phoneType ?? void 0,
            ram: m.ram ?? void 0,
            storage: m.storage,
            color: m.color,
            batteryHealth: m.batteryHealth ?? null,
            ptaStatus: m.ptaStatus,
            lotNumber: m.lotNumber,
            supplier: m.supplier ?? void 0,
            supplierPhone: m.supplierPhone ?? void 0,
            supplierDealerId: m.supplierDealerId ?? void 0,
            supplierPurchaseId: m.supplierPurchaseId ?? void 0,
            sourceType: m.sourceType ?? void 0,
            sellerName: m.sellerName ?? void 0,
            sellerPhone: m.sellerPhone ?? void 0,
            sellerCnic: m.sellerCnic ?? void 0,
            isCplcClear: m.isCplcClear ?? true,
            cplcStatus: m.cplcStatus ?? void 0,
            shelfId: m.shelfId,
            shelfNumber: m.shelfNumber,
            purchaseCost: Number(m.purchaseCost),
            sellingPrice: Number(m.sellingPrice),
            status: m.status,
            addedAt: m.addedAt,
            addedBy: m.addedBy,
            soldSaleId: m.soldSaleId ?? void 0,
            soldInvoiceNumber: m.soldInvoiceNumber ?? void 0,
            soldToDealerId: m.soldToDealerId ?? void 0,
            soldToDealerName: m.soldToDealerName ?? void 0,
            soldAt: m.soldAt ?? void 0,
            soldPrice: m.soldPrice !== null ? Number(m.soldPrice) : void 0,
            notes: m.notes ?? void 0
          },
          ctx
        )
      );
      return res.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit))
      });
    } catch (err) {
      console.error("Failed to fetch paginated mobile units:", err);
      return res.status(500).json({ error: "Unable to load paginated mobile units." });
    }
  }
);
scalableReadRouter.get(
  "/reports/summary",
  requireAnyFeature(["reports.sales_summary", "dashboard.overview"]),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: "Forbidden: Financial reports are restricted to Owner and Managers."
        });
      }
      const db = getDb();
      const canSeeCost = canViewProfit(ctx);
      const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
      const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";
      const saleFilters = [eq4(sales.shopId, ctx.shopId), ne2(sales.isReversed, true)];
      const expenseFilters = [eq4(expenses.shopId, ctx.shopId), ne2(expenses.isReversed, true)];
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        saleFilters.push(gte(sales.createdAt, dateFrom));
        expenseFilters.push(gte(expenses.expenseDate, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        saleFilters.push(lte(sales.createdAt, `${dateTo} 23:59:59`));
        expenseFilters.push(lte(expenses.expenseDate, dateTo));
      }
      const [salesAgg, mobileAgg, expensesAgg, payablesAgg, supplierPayAgg] = await Promise.all([
        db.select({
          billsCount: sql5`count(*)::int`,
          grossSales: sql5`coalesce(sum(${sales.subtotal}), 0)::bigint`,
          discounts: sql5`coalesce(sum(${sales.discount}), 0)::bigint`,
          netSales: sql5`coalesce(sum(${sales.total}), 0)::bigint`,
          totalPaid: sql5`coalesce(sum(${sales.amountPaid}), 0)::bigint`,
          outstandingReceivables: sql5`coalesce(sum(${sales.outstandingAmount}), 0)::bigint`
        }).from(sales).where(and4(...saleFilters)),
        db.select({
          availableCount: sql5`count(*) filter (where ${mobileUnits.status} = 'available')::int`,
          soldCount: sql5`count(*) filter (where ${mobileUnits.status} = 'sold')::int`,
          availableCostValue: sql5`coalesce(sum(${mobileUnits.purchaseCost}) filter (where ${mobileUnits.status} = 'available'), 0)::bigint`,
          availableSellingValue: sql5`coalesce(sum(${mobileUnits.sellingPrice}) filter (where ${mobileUnits.status} = 'available'), 0)::bigint`
        }).from(mobileUnits).where(eq4(mobileUnits.shopId, ctx.shopId)),
        db.select({
          totalExpenses: sql5`coalesce(sum(${expenses.amount}), 0)::bigint`,
          expenseCount: sql5`count(*)::int`
        }).from(expenses).where(and4(...expenseFilters)),
        db.select({
          activePurchasesCount: sql5`count(*)::int`,
          totalTaken: sql5`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`
        }).from(supplierPurchases).where(
          and4(eq4(supplierPurchases.shopId, ctx.shopId), ne2(supplierPurchases.isReversed, true))
        ),
        db.select({
          totalPaidToShop: sql5`coalesce(sum(${supplierPayments.amount}), 0)::bigint`
        }).from(supplierPayments).where(
          and4(eq4(supplierPayments.shopId, ctx.shopId), ne2(supplierPayments.isReversed, true))
        )
      ]);
      const sRow = salesAgg[0];
      const mRow = mobileAgg[0];
      const eRow = expensesAgg[0];
      const pRow = payablesAgg[0];
      const spRow = supplierPayAgg[0];
      const totalTaken = Number(pRow?.totalTaken || 0);
      const totalPaidToShop = Number(spRow?.totalPaidToShop || 0);
      return res.json({
        salesSummary: {
          billsCount: Number(sRow?.billsCount || 0),
          grossSales: Number(sRow?.grossSales || 0),
          discounts: Number(sRow?.discounts || 0),
          netSales: Number(sRow?.netSales || 0),
          totalPaid: Number(sRow?.totalPaid || 0),
          outstandingReceivables: Number(sRow?.outstandingReceivables || 0)
        },
        mobilesSummary: {
          availableCount: Number(mRow?.availableCount || 0),
          soldCount: Number(mRow?.soldCount || 0),
          availableCostValue: canSeeCost ? Number(mRow?.availableCostValue || 0) : 0,
          availableSellingValue: Number(mRow?.availableSellingValue || 0)
        },
        expensesSummary: {
          expenseCount: Number(eRow?.expenseCount || 0),
          totalExpenses: Number(eRow?.totalExpenses || 0)
        },
        payablesSummary: {
          activePurchasesCount: Number(pRow?.activePurchasesCount || 0),
          totalTaken,
          totalOwed: Math.max(0, totalTaken - totalPaidToShop)
        }
      });
    } catch (err) {
      console.error("Failed to compute SQL reports summary:", err);
      return res.status(500).json({ error: "Unable to compute reports summary." });
    }
  }
);
scalableReadRouter.get(
  "/dashboard/summary",
  requireFeature("dashboard.overview"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const canSeeCost = canViewProfit(ctx);
      const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
      const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";
      const today = typeof req.query.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.today.trim()) ? req.query.today.trim() : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      const salesWhere = [eq4(sales.shopId, ctx.shopId), ne2(sales.isReversed, true)];
      const paymentsWhere = [eq4(payments.shopId, ctx.shopId), ne2(payments.isReversed, true)];
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        salesWhere.push(gte(sales.createdAt, dateFrom));
        paymentsWhere.push(gte(payments.receivedAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        salesWhere.push(lte(sales.createdAt, `${dateTo} 23:59:59`));
        paymentsWhere.push(lte(payments.receivedAt, `${dateTo} 23:59:59`));
      }
      const [
        salesAgg,
        paymentsAgg,
        salesByDealerRows,
        loansByDealerRows,
        paymentsByDealerRows,
        payablesTakenByDealerRows,
        payablesPaidByDealerRows,
        mobilesAgg,
        accStockRows,
        recentSaleRows,
        todayRegRows
      ] = await Promise.all([
        db.select({
          salesCount: sql5`count(*)::int`,
          salesTotal: sql5`coalesce(sum(${sales.total}), 0)::bigint`
        }).from(sales).where(and4(...salesWhere)),
        db.select({
          cashCollected: sql5`coalesce(sum(${payments.amount}), 0)::bigint`
        }).from(payments).where(and4(...paymentsWhere)),
        db.select({
          dealerId: sales.dealerId,
          totalSales: sql5`coalesce(sum(${sales.total}), 0)::bigint`
        }).from(sales).where(and4(eq4(sales.shopId, ctx.shopId), ne2(sales.isReversed, true))).groupBy(sales.dealerId),
        db.select({
          dealerId: dealerLoans.dealerId,
          totalLoans: sql5`coalesce(sum(${dealerLoans.amount}), 0)::bigint`
        }).from(dealerLoans).where(and4(eq4(dealerLoans.shopId, ctx.shopId), ne2(dealerLoans.isReversed, true))).groupBy(dealerLoans.dealerId),
        db.select({
          dealerId: payments.dealerId,
          totalPaid: sql5`coalesce(sum(${payments.amount}), 0)::bigint`
        }).from(payments).where(and4(eq4(payments.shopId, ctx.shopId), ne2(payments.isReversed, true))).groupBy(payments.dealerId),
        db.select({
          dealerId: supplierPurchases.dealerId,
          taken: sql5`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`
        }).from(supplierPurchases).where(and4(eq4(supplierPurchases.shopId, ctx.shopId), ne2(supplierPurchases.isReversed, true))).groupBy(supplierPurchases.dealerId),
        db.select({
          dealerId: supplierPayments.dealerId,
          paid: sql5`coalesce(sum(${supplierPayments.amount}), 0)::bigint`
        }).from(supplierPayments).where(and4(eq4(supplierPayments.shopId, ctx.shopId), ne2(supplierPayments.isReversed, true))).groupBy(supplierPayments.dealerId),
        db.select({
          availableCount: sql5`count(*)::int`,
          availableCostValue: sql5`coalesce(sum(${mobileUnits.purchaseCost}), 0)::bigint`,
          availableSellingValue: sql5`coalesce(sum(${mobileUnits.sellingPrice}), 0)::bigint`
        }).from(mobileUnits).where(and4(eq4(mobileUnits.shopId, ctx.shopId), eq4(mobileUnits.status, "available"))),
        db.select({
          id: products.id,
          name: products.name,
          sku: products.sku,
          minStockLevel: products.minStockLevel,
          purchaseCost: products.purchaseCost,
          sellingPrice: products.sellingPrice,
          totalQty: sql5`coalesce(sum(${inventoryLocations.quantity}), 0)::int`
        }).from(products).leftJoin(
          inventoryLocations,
          and4(
            eq4(inventoryLocations.productId, products.id),
            eq4(inventoryLocations.shopId, ctx.shopId)
          )
        ).where(and4(eq4(products.shopId, ctx.shopId), ne2(products.trackingType, "serialized"))).groupBy(products.id),
        db.select().from(sales).where(and4(...salesWhere)).orderBy(desc2(sales.createdAtTs)).limit(5),
        db.select().from(dailyRegisters).where(and4(eq4(dailyRegisters.shopId, ctx.shopId), eq4(dailyRegisters.businessDate, today))).limit(1)
      ]);
      let accTotalPieces = 0;
      let accCostValue = 0;
      let accSellingValue = 0;
      const lowStockItems = [];
      for (const row of accStockRows) {
        const qty = Number(row.totalQty || 0);
        accTotalPieces += qty;
        accCostValue += qty * Number(row.purchaseCost || 0);
        accSellingValue += qty * Number(row.sellingPrice || 0);
        if (qty <= Number(row.minStockLevel || 0)) {
          lowStockItems.push({
            id: row.id,
            name: row.name,
            sku: row.sku,
            stock: qty,
            minStockLevel: Number(row.minStockLevel || 0)
          });
        }
      }
      const recentSaleIds = recentSaleRows.map((r) => r.id);
      const recentItemRows = recentSaleIds.length > 0 ? await db.select().from(saleItems).where(and4(eq4(saleItems.shopId, ctx.shopId), inArray2(saleItems.saleId, recentSaleIds))) : [];
      const itemsBySale = /* @__PURE__ */ new Map();
      for (const it of recentItemRows) {
        const list = itemsBySale.get(it.saleId) || [];
        list.push({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          shelfId: it.shelfId,
          shelfNumber: it.shelfNumber,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discount: it.discount,
          lineTotal: it.lineTotal,
          unit: it.unit || void 0,
          unitCount: it.unitCount ?? void 0,
          mobileUnitIds: it.mobileUnitIds ?? void 0,
          imeis: it.imeisSnapshot ?? void 0
        });
        itemsBySale.set(it.saleId, list);
      }
      const recentSales = recentSaleRows.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        dealerId: s.dealerId,
        dealerName: s.dealerName,
        customerName: s.customerName ?? void 0,
        customerPhone: s.customerPhone ?? void 0,
        employeeId: s.employeeId,
        employeeName: s.employeeName,
        createdAt: s.createdAt,
        subtotal: s.subtotal,
        discount: s.discount,
        total: s.total,
        amountPaid: s.amountPaid,
        outstandingAmount: s.outstandingAmount,
        paymentMethod: s.paymentMethod,
        paymentBreakdown: s.paymentBreakdown ?? void 0,
        status: s.status,
        notes: s.notes,
        isReversed: s.isReversed,
        items: itemsBySale.get(s.id) || []
      }));
      const receivableDealerIds = /* @__PURE__ */ new Set();
      const salesByDealer = /* @__PURE__ */ new Map();
      for (const r of salesByDealerRows) {
        receivableDealerIds.add(r.dealerId);
        salesByDealer.set(r.dealerId, Number(r.totalSales || 0));
      }
      const loansByDealer = /* @__PURE__ */ new Map();
      for (const r of loansByDealerRows) {
        receivableDealerIds.add(r.dealerId);
        loansByDealer.set(r.dealerId, Number(r.totalLoans || 0));
      }
      const paidByDealer = /* @__PURE__ */ new Map();
      for (const r of paymentsByDealerRows) {
        receivableDealerIds.add(r.dealerId);
        paidByDealer.set(r.dealerId, Number(r.totalPaid || 0));
      }
      let totalReceivables = 0;
      for (const dealerId of receivableDealerIds) {
        const net = (salesByDealer.get(dealerId) || 0) + (loansByDealer.get(dealerId) || 0) - (paidByDealer.get(dealerId) || 0);
        if (net > 0) totalReceivables += net;
      }
      const payableDealerIds = /* @__PURE__ */ new Set();
      const takenByDealer = /* @__PURE__ */ new Map();
      for (const r of payablesTakenByDealerRows) {
        payableDealerIds.add(r.dealerId);
        takenByDealer.set(r.dealerId, Number(r.taken || 0));
      }
      const paidToShopByDealer = /* @__PURE__ */ new Map();
      for (const r of payablesPaidByDealerRows) {
        payableDealerIds.add(r.dealerId);
        paidToShopByDealer.set(r.dealerId, Number(r.paid || 0));
      }
      let totalPayables = 0;
      for (const dealerId of payableDealerIds) {
        const net = (takenByDealer.get(dealerId) || 0) - (paidToShopByDealer.get(dealerId) || 0);
        if (net > 0) totalPayables += net;
      }
      const canSeeFinancials = canViewFinancials(ctx);
      return res.json({
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        today,
        kpis: {
          salesTotal: canSeeFinancials ? Number(salesAgg[0]?.salesTotal || 0) : 0,
          salesCount: Number(salesAgg[0]?.salesCount || 0),
          cashCollected: canSeeFinancials ? Number(paymentsAgg[0]?.cashCollected || 0) : 0,
          totalReceivables: canSeeFinancials ? totalReceivables : 0,
          totalPayables: canSeeFinancials ? totalPayables : 0,
          lowStockCount: lowStockItems.length
        },
        stockValuation: {
          mobilesCount: Number(mobilesAgg[0]?.availableCount || 0),
          mobilesCostValue: canSeeCost ? Number(mobilesAgg[0]?.availableCostValue || 0) : 0,
          mobilesSellingValue: canSeeFinancials ? Number(mobilesAgg[0]?.availableSellingValue || 0) : 0,
          accessoriesSkuCount: accStockRows.length,
          accessoriesPieces: accTotalPieces,
          accessoriesCostValue: canSeeCost ? accCostValue : 0,
          accessoriesSellingValue: canSeeFinancials ? accSellingValue : 0
        },
        recentSales,
        lowStockItems: lowStockItems.slice(0, 6),
        todayRegister: todayRegRows[0] || null
      });
    } catch (err) {
      console.error("Failed to load dashboard summary:", err);
      return res.status(500).json({ error: "Unable to load dashboard summary." });
    }
  }
);
scalableReadRouter.get(
  "/payments/paginated",
  requireFeature("payments.receipts"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20
      });
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const method = typeof req.query.method === "string" ? req.query.method.trim() : "all";
      const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
      const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";
      const includeReversed = req.query.includeReversed === "true";
      const filters = [eq4(payments.shopId, ctx.shopId)];
      if (!includeReversed) filters.push(ne2(payments.isReversed, true));
      if (method && method !== "all") filters.push(eq4(payments.paymentMethod, method));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(payments.receivedAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(payments.receivedAt, `${dateTo} 23:59:59`));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(payments.paymentNumber, pattern),
          ilike(payments.dealerName, pattern),
          ilike(payments.referenceNumber, pattern),
          ilike(payments.notes, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRows, pageRows] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(payments).where(whereClause),
        db.select().from(payments).where(whereClause).orderBy(desc2(payments.createdAtTs)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const paymentIds = pageRows.map((p) => p.id);
      const allocRows = paymentIds.length > 0 ? await db.select().from(paymentAllocations).where(
        and4(
          eq4(paymentAllocations.shopId, ctx.shopId),
          inArray2(paymentAllocations.paymentId, paymentIds)
        )
      ) : [];
      const allocByPay = /* @__PURE__ */ new Map();
      for (const a of allocRows) {
        const list = allocByPay.get(a.paymentId) || [];
        list.push({ saleId: a.saleId, invoiceNumber: a.invoiceNumber, amount: Number(a.amount || 0) });
        allocByPay.set(a.paymentId, list);
      }
      const items = pageRows.map((p) => ({
        ...p,
        amount: Number(p.amount || 0),
        allocations: allocByPay.get(p.id) || []
      }));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error("Failed to load paginated payments:", err);
      return res.status(500).json({ error: "Unable to load payments." });
    }
  }
);
scalableReadRouter.get(
  "/expenses/paginated",
  requireFeature("expenses.management"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20
      });
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const category = typeof req.query.category === "string" ? req.query.category.trim() : "all";
      const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom.trim() : "";
      const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo.trim() : "";
      const includeReversed = req.query.includeReversed === "true";
      const filters = [eq4(expenses.shopId, ctx.shopId)];
      if (!includeReversed) filters.push(ne2(expenses.isReversed, true));
      if (category && category !== "all") filters.push(eq4(expenses.category, category));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(expenses.expenseDate, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(expenses.expenseDate, dateTo));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(expenses.title, pattern),
          ilike(expenses.expenseNumber, pattern),
          ilike(expenses.notes, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRows, pageRows] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(expenses).where(whereClause),
        db.select().from(expenses).where(whereClause).orderBy(desc2(expenses.createdAtTs)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const items = pageRows.map((e) => ({ ...e, amount: Number(e.amount || 0) }));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error("Failed to load paginated expenses:", err);
      return res.status(500).json({ error: "Unable to load expenses." });
    }
  }
);
scalableReadRouter.get(
  "/audit-logs/paginated",
  requireFeature("admin.audit_log"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: "Forbidden: Audit logs are restricted to Owner and Managers."
        });
      }
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20
      });
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const entityType = typeof req.query.entityType === "string" ? req.query.entityType.trim() : "all";
      const filters = [eq4(auditLogs.shopId, ctx.shopId)];
      if (entityType && entityType !== "all") filters.push(eq4(auditLogs.entityType, entityType));
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(auditLogs.summary, pattern),
          ilike(auditLogs.actorName, pattern),
          ilike(auditLogs.actionVerb, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRows, items] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(auditLogs).where(whereClause),
        db.select().from(auditLogs).where(whereClause).orderBy(desc2(auditLogs.createdAtTs)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error("Failed to load paginated audit logs:", err);
      return res.status(500).json({ error: "Unable to load audit logs." });
    }
  }
);
scalableReadRouter.get(
  "/stock/movements/paginated",
  requireFeature("inventory.stock_movements"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20
      });
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const filters = [eq4(stockMovements.shopId, ctx.shopId)];
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(stockMovements.productName, pattern),
          ilike(stockMovements.sku, pattern),
          ilike(stockMovements.notes, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRows, items] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(stockMovements).where(whereClause),
        db.select().from(stockMovements).where(whereClause).orderBy(desc2(stockMovements.createdAtTs)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error("Failed to load paginated stock movements:", err);
      return res.status(500).json({ error: "Unable to load stock movements." });
    }
  }
);
scalableReadRouter.get(
  "/stock/adjustments/paginated",
  requireFeature("inventory.stock_adjustments"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({ error: "Unauthorized: Stock adjustments are restricted to Owner and Manager roles." });
      }
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20
      });
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const filters = [eq4(stockAdjustments.shopId, ctx.shopId)];
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or2(
          ilike(stockAdjustments.productName, pattern),
          ilike(stockAdjustments.sku, pattern),
          ilike(stockAdjustments.reason, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and4(...filters);
      const [countRows, items] = await Promise.all([
        db.select({ count: sql5`count(*)::int` }).from(stockAdjustments).where(whereClause),
        db.select().from(stockAdjustments).where(whereClause).orderBy(desc2(stockAdjustments.createdAtTs)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error("Failed to load paginated stock adjustments:", err);
      return res.status(500).json({ error: "Unable to load stock adjustments." });
    }
  }
);

// src/server/routes/commerce/bootstrapRoutes.ts
function chunkIds(ids, size = 500) {
  const chunks = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}
var bootstrapRouter = Router3();
bootstrapRouter.get("/bootstrap", async (req, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx;
    const db = getDb();
    const requestedDays = parseHistoryWindowDays(req.query.historyDays);
    const historyDays = Math.min(90, requestedDays ?? 1);
    const cutoffTs = new Date(Date.now() - historyDays * 24 * 60 * 60 * 1e3);
    const showFinancials = canViewFinancials(ctx);
    const mobilesEnabled = isShopFeatureEnabled(ctx, "mobiles.imei_inventory");
    const dailyRegisterEnabled = isShopFeatureEnabled(ctx, "sales.history") || isShopFeatureEnabled(ctx, "dashboard.overview");
    const expensesEnabled = isShopFeatureEnabled(ctx, "expenses.management");
    const supplierPayablesEnabled = isShopFeatureEnabled(ctx, "dealers.credit_ledger") || isShopFeatureEnabled(ctx, "dealers.directory");
    const dealerLoansEnabled = isShopFeatureEnabled(ctx, "dealers.cash_loans") || isShopFeatureEnabled(ctx, "dealers.credit_ledger");
    const ownerCapitalEnabled = isShopFeatureEnabled(ctx, "cash.owner_drawings");
    const [
      shopRowList,
      dealerRows,
      categoryRows,
      brandRows,
      shelfRows,
      productRows,
      invLocRows,
      mobileRows,
      saleRows,
      paymentRows,
      loanRows,
      supplierPurchaseRows,
      supplierPaymentRows,
      movementRows,
      adjustmentRows,
      auditRows,
      notifRows,
      memberRows,
      inviteRows,
      dailyRegisterRows,
      expenseRows,
      ownerCapitalRows
    ] = await Promise.all([
      db.select().from(shops).where(eq5(shops.id, ctx.shopId)).limit(1),
      db.select().from(dealers).where(eq5(dealers.shopId, ctx.shopId)),
      db.select().from(categories).where(eq5(categories.shopId, ctx.shopId)),
      db.select().from(brands).where(eq5(brands.shopId, ctx.shopId)),
      db.select().from(shelves).where(eq5(shelves.shopId, ctx.shopId)),
      db.select().from(products).where(eq5(products.shopId, ctx.shopId)),
      db.select().from(inventoryLocations).where(eq5(inventoryLocations.shopId, ctx.shopId)),
      mobilesEnabled ? db.select().from(mobileUnits).where(
        and5(
          eq5(mobileUnits.shopId, ctx.shopId),
          or3(eq5(mobileUnits.status, "available"), gte2(mobileUnits.createdAt, cutoffTs))
        )
      ).orderBy(desc3(mobileUnits.createdAt)).limit(1500) : Promise.resolve([]),
      db.select().from(sales).where(and5(eq5(sales.shopId, ctx.shopId), gte2(sales.createdAtTs, cutoffTs))).orderBy(desc3(sales.createdAtTs)).limit(500),
      db.select().from(payments).where(and5(eq5(payments.shopId, ctx.shopId), gte2(payments.createdAtTs, cutoffTs))).orderBy(desc3(payments.createdAtTs)).limit(500),
      dealerLoansEnabled ? db.select().from(dealerLoans).where(and5(eq5(dealerLoans.shopId, ctx.shopId), gte2(dealerLoans.createdAtTs, cutoffTs))).orderBy(desc3(dealerLoans.createdAtTs)).limit(300) : Promise.resolve([]),
      supplierPayablesEnabled && showFinancials ? db.select().from(supplierPurchases).where(
        and5(
          eq5(supplierPurchases.shopId, ctx.shopId),
          gte2(supplierPurchases.createdAtTs, cutoffTs)
        )
      ).orderBy(desc3(supplierPurchases.createdAtTs)).limit(300) : Promise.resolve([]),
      supplierPayablesEnabled && showFinancials ? db.select().from(supplierPayments).where(
        and5(
          eq5(supplierPayments.shopId, ctx.shopId),
          gte2(supplierPayments.createdAtTs, cutoffTs)
        )
      ).orderBy(desc3(supplierPayments.createdAtTs)).limit(300) : Promise.resolve([]),
      db.select().from(stockMovements).where(and5(eq5(stockMovements.shopId, ctx.shopId), gte2(stockMovements.createdAtTs, cutoffTs))).orderBy(desc3(stockMovements.createdAtTs)).limit(300),
      showFinancials ? db.select().from(stockAdjustments).where(
        and5(
          eq5(stockAdjustments.shopId, ctx.shopId),
          gte2(stockAdjustments.createdAtTs, cutoffTs)
        )
      ).orderBy(desc3(stockAdjustments.createdAtTs)).limit(300) : Promise.resolve([]),
      showFinancials ? db.select().from(auditLogs).where(eq5(auditLogs.shopId, ctx.shopId)).orderBy(desc3(auditLogs.createdAtTs)).limit(20) : Promise.resolve([]),
      db.select().from(notifications).where(eq5(notifications.shopId, ctx.shopId)).orderBy(desc3(notifications.createdAtTs)).limit(20),
      db.select({
        id: shopMemberships.id,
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
        permissionOverrides: shopMemberships.permissionOverrides
      }).from(shopMemberships).innerJoin(users, eq5(shopMemberships.userId, users.id)).where(eq5(shopMemberships.shopId, ctx.shopId)),
      showFinancials ? db.select().from(shopInvitations).where(and5(eq5(shopInvitations.shopId, ctx.shopId), eq5(shopInvitations.status, "pending"))) : Promise.resolve([]),
      dailyRegisterEnabled ? db.select().from(dailyRegisters).where(eq5(dailyRegisters.shopId, ctx.shopId)).orderBy(desc3(dailyRegisters.businessDate)).limit(30) : Promise.resolve([]),
      expensesEnabled ? db.select().from(expenses).where(and5(eq5(expenses.shopId, ctx.shopId), gte2(expenses.createdAtTs, cutoffTs))).orderBy(desc3(expenses.createdAtTs)).limit(300) : Promise.resolve([]),
      ownerCapitalEnabled && showFinancials ? db.select().from(ownerCapitalEntries).where(
        and5(
          eq5(ownerCapitalEntries.shopId, ctx.shopId),
          gte2(ownerCapitalEntries.createdAtTs, cutoffTs)
        )
      ).orderBy(desc3(ownerCapitalEntries.createdAtTs)).limit(300) : Promise.resolve([])
    ]);
    const [saleItemRows, allocationRows, supplierAllocationRows] = await Promise.all([
      saleRows.length > 0 ? Promise.all(
        chunkIds(saleRows.map((s) => s.id)).map(
          (chunk) => db.select().from(saleItems).where(and5(eq5(saleItems.shopId, ctx.shopId), inArray3(saleItems.saleId, chunk)))
        )
      ).then((parts) => parts.flat()) : Promise.resolve([]),
      paymentRows.length > 0 ? Promise.all(
        chunkIds(paymentRows.map((p) => p.id)).map(
          (chunk) => db.select().from(paymentAllocations).where(
            and5(
              eq5(paymentAllocations.shopId, ctx.shopId),
              inArray3(paymentAllocations.paymentId, chunk)
            )
          )
        )
      ).then((parts) => parts.flat()) : Promise.resolve([]),
      supplierPaymentRows.length > 0 ? Promise.all(
        chunkIds(supplierPaymentRows.map((p) => p.id)).map(
          (chunk) => db.select().from(supplierPaymentAllocations).where(
            and5(
              eq5(supplierPaymentAllocations.shopId, ctx.shopId),
              inArray3(supplierPaymentAllocations.supplierPaymentId, chunk)
            )
          )
        )
      ).then((parts) => parts.flat()) : Promise.resolve([])
    ]);
    const shopRow = shopRowList[0];
    if (!shopRow) {
      return res.status(404).json({ error: "Shop workspace not found." });
    }
    const itemsBySale = /* @__PURE__ */ new Map();
    for (const it of saleItemRows) {
      const list = itemsBySale.get(it.saleId) || [];
      list.push({
        id: it.id,
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        shelfId: it.shelfId,
        shelfNumber: it.shelfNumber,
        quantity: it.quantity,
        unit: it.unit || void 0,
        unitCount: it.unitCount ?? void 0,
        unitPrice: Number(it.unitPrice),
        discount: Number(it.discount),
        lineTotal: Number(it.lineTotal),
        mobileUnitIds: it.mobileUnitIds ?? void 0,
        imeis: it.imeisSnapshot ?? void 0
      });
      itemsBySale.set(it.saleId, list);
    }
    const allocsByPayment = /* @__PURE__ */ new Map();
    for (const al of allocationRows) {
      const list = allocsByPayment.get(al.paymentId) || [];
      list.push({
        saleId: al.saleId,
        invoiceNumber: al.invoiceNumber,
        amount: Number(al.amount)
      });
      allocsByPayment.set(al.paymentId, list);
    }
    const allocsBySupplierPayment = /* @__PURE__ */ new Map();
    for (const al of supplierAllocationRows) {
      const list = allocsBySupplierPayment.get(al.supplierPaymentId) || [];
      list.push({
        purchaseId: al.purchaseId,
        purchaseNumber: al.purchaseNumber,
        amount: Number(al.amount)
      });
      allocsBySupplierPayment.set(al.supplierPaymentId, list);
    }
    const dealersEnabled = isShopFeatureEnabled(ctx, "dealers.directory");
    const productsEnabled = isShopFeatureEnabled(ctx, "inventory.products_catalog");
    const movementsEnabled = isShopFeatureEnabled(ctx, "inventory.stock_movements");
    const adjustmentsEnabled = isShopFeatureEnabled(ctx, "inventory.stock_adjustments");
    const loansEnabled = isShopFeatureEnabled(ctx, "dealers.cash_loans") || isShopFeatureEnabled(ctx, "dealers.credit_ledger");
    const auditEnabled = isShopFeatureEnabled(ctx, "admin.audit_log");
    const notificationsEnabled = isShopFeatureEnabled(ctx, "admin.notifications");
    const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, "cash.owner_drawings");
    const salesReadable = isShopFeatureEnabled(ctx, "sales.history") || isShopFeatureEnabled(ctx, "dashboard.overview") || isShopFeatureEnabled(ctx, "reports.sales_summary") || isShopFeatureEnabled(ctx, "dealers.credit_ledger");
    const paymentsReadable = isShopFeatureEnabled(ctx, "payments.receipts") || isShopFeatureEnabled(ctx, "dashboard.overview") || isShopFeatureEnabled(ctx, "reports.sales_summary") || isShopFeatureEnabled(ctx, "dealers.credit_ledger");
    return res.json({
      shopId: ctx.shopId,
      featureConfig: ctx.featureConfig,
      resolvedFeatures: ctx.resolvedFeatures,
      isPlatformAdmin: isRequestPlatformAdmin(req),
      businessSettings: {
        businessName: shopRow.name,
        logoUrl: shopRow.logoUrl || void 0,
        address: shopRow.address,
        phone: shopRow.phone,
        email: shopRow.email,
        currency: shopRow.currency,
        invoiceFooterText: shopRow.invoiceFooterText,
        termsConditions: shopRow.termsConditions,
        tagline: shopRow.tagline || void 0,
        ntn: shopRow.ntn || void 0,
        taxNumber: shopRow.taxNumber || void 0
      },
      creditPolicy: shopRow.creditPolicy,
      dealers: dealerRows.filter((d) => dealersEnabled || d.isWalkIn).map((d) => ({
        id: d.id,
        businessName: d.businessName,
        accountType: d.accountType || "customer",
        contactPerson: d.contactPerson,
        phone: d.phone,
        whatsapp: d.whatsapp,
        address: d.address,
        city: d.city,
        notes: d.notes,
        creditLimit: Number(d.creditLimit),
        status: d.status,
        createdAt: d.createdAt,
        isWalkIn: d.isWalkIn
      })),
      categories: categoryRows.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        status: c.status
      })),
      brands: brandRows.map((b) => ({
        id: b.id,
        name: b.name,
        status: b.status
      })),
      shelves: shelfRows.map((s) => ({
        id: s.id,
        shelfNumber: s.shelfNumber,
        name: s.name,
        description: s.description,
        warehouseId: s.warehouseId,
        status: s.status
      })),
      products: productRows.filter((p) => p.trackingType === "serialized" ? mobilesEnabled : productsEnabled).map(
        (p) => redactCost(
          {
            id: p.id,
            sku: p.sku,
            barcode: p.barcode,
            name: p.name,
            brandId: p.brandId || "",
            brandName: p.brandName,
            categoryId: p.categoryId || "",
            categoryName: p.categoryName,
            description: p.description,
            purchaseCost: Number(p.purchaseCost),
            sellingPrice: Number(p.sellingPrice),
            dozenPrice: p.dozenPrice !== null ? Number(p.dozenPrice) : void 0,
            cartonPrice: p.cartonPrice !== null ? Number(p.cartonPrice) : void 0,
            minStockLevel: p.minStockLevel,
            unit: p.unit,
            cartonPackSize: p.cartonPackSize ?? void 0,
            trackingType: p.trackingType,
            status: p.status,
            createdAt: formatServerDate(p.createdAt),
            updatedAt: formatServerDate(p.updatedAt)
          },
          ctx
        )
      ),
      inventoryLocations: invLocRows.map((l) => ({
        id: l.id,
        productId: l.productId,
        shelfId: l.shelfId,
        shelfNumber: l.shelfNumber,
        quantity: l.quantity
      })),
      mobileUnits: mobilesEnabled ? mobileRows.map(
        (u) => redactCost(
          {
            id: u.id,
            imei: u.imei,
            productId: u.productId,
            modelName: u.modelName,
            brandName: u.brandName,
            phoneType: u.phoneType || "iphone",
            ram: u.ram,
            storage: u.storage,
            color: u.color,
            batteryHealth: u.batteryHealth ?? null,
            ptaStatus: u.ptaStatus,
            lotNumber: u.lotNumber,
            supplier: u.supplier || void 0,
            supplierPhone: u.supplierPhone || void 0,
            supplierDealerId: u.supplierDealerId || void 0,
            supplierPurchaseId: u.supplierPurchaseId || void 0,
            shelfId: u.shelfId,
            shelfNumber: u.shelfNumber,
            purchaseCost: Number(u.purchaseCost),
            sellingPrice: Number(u.sellingPrice),
            status: u.status,
            addedAt: u.addedAt,
            addedBy: u.addedBy,
            soldSaleId: u.soldSaleId || void 0,
            soldInvoiceNumber: u.soldInvoiceNumber || void 0,
            soldToDealerId: u.soldToDealerId || void 0,
            soldToDealerName: u.soldToDealerName || void 0,
            soldAt: u.soldAt || void 0,
            soldPrice: u.soldPrice !== null ? Number(u.soldPrice) : void 0,
            notes: u.notes || void 0,
            idempotencyKey: u.idempotencyKey || void 0,
            sourceType: u.sourceType || "wholesale_lot",
            sellerName: u.sellerName || void 0,
            sellerPhone: u.sellerPhone || void 0,
            sellerCnic: u.sellerCnic || void 0,
            isCplcClear: u.isCplcClear ?? false,
            cplcStatus: u.cplcStatus || "not_applicable"
          },
          ctx
        )
      ) : [],
      sales: salesReadable ? saleRows.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        dealerId: s.dealerId,
        dealerName: s.dealerName,
        customerName: s.customerName || void 0,
        customerPhone: s.customerPhone || void 0,
        employeeId: s.employeeId,
        employeeName: s.employeeName,
        createdAt: s.createdAt,
        items: itemsBySale.get(s.id) || [],
        subtotal: Number(s.subtotal),
        discount: Number(s.discount),
        total: Number(s.total),
        amountPaid: Number(s.amountPaid),
        outstandingAmount: Number(s.outstandingAmount),
        paymentMethod: s.paymentMethod,
        paymentBreakdown: s.paymentBreakdown ?? void 0,
        status: s.status,
        notes: s.notes || void 0,
        idempotencyKey: s.idempotencyKey || void 0,
        syncStatus: "synced",
        isReversed: s.isReversed,
        reversedAt: s.reversedAt || void 0,
        reversedBy: s.reversedBy || void 0,
        reversalReason: s.reversalReason || void 0
      })) : [],
      payments: paymentsReadable ? paymentRows.map((p) => ({
        id: p.id,
        paymentNumber: p.paymentNumber,
        dealerId: p.dealerId,
        dealerName: p.dealerName,
        amount: Number(p.amount),
        paymentMethod: p.paymentMethod,
        paymentBreakdown: p.paymentBreakdown ?? void 0,
        referenceNumber: p.referenceNumber,
        receivedById: p.receivedById,
        receivedByName: p.receivedByName,
        receivedAt: p.receivedAt,
        notes: p.notes,
        allocations: allocsByPayment.get(p.id) || [],
        idempotencyKey: p.idempotencyKey || void 0,
        syncStatus: "synced",
        isReversed: p.isReversed,
        reversedAt: p.reversedAt || void 0,
        reversedBy: p.reversedBy || void 0,
        reversalReason: p.reversalReason || void 0
      })) : [],
      dealerLoans: loansEnabled ? loanRows.map((l) => ({
        id: l.id,
        loanNumber: l.loanNumber,
        dealerId: l.dealerId,
        dealerName: l.dealerName,
        amount: Number(l.amount),
        paymentMethod: l.paymentMethod,
        referenceNumber: l.referenceNumber,
        dueDate: l.dueDate || void 0,
        notes: l.notes,
        givenById: l.givenById,
        givenByName: l.givenByName,
        givenAt: l.givenAt,
        idempotencyKey: l.idempotencyKey,
        syncStatus: "synced",
        isReversed: l.isReversed,
        reversedAt: l.reversedAt || void 0,
        reversedBy: l.reversedBy || void 0,
        reversalReason: l.reversalReason || void 0
      })) : [],
      supplierPurchases: dealersEnabled && canViewFinancials(ctx) ? supplierPurchaseRows.map((p) => ({
        id: p.id,
        purchaseNumber: p.purchaseNumber,
        dealerId: p.dealerId,
        dealerName: p.dealerName,
        totalAmount: Number(p.totalAmount),
        amountPaid: Number(p.amountPaid),
        balanceOwed: Number(p.balanceOwed),
        status: p.status,
        paymentMethod: p.paymentMethod,
        paymentBreakdown: p.paymentBreakdown ?? void 0,
        cashSource: p.cashSource || "drawer",
        referenceNumber: p.referenceNumber || "",
        lotNumber: p.lotNumber || void 0,
        itemsSummary: p.itemsSummary || void 0,
        notes: p.notes || "",
        recordedById: p.recordedById,
        recordedByName: p.recordedByName,
        purchasedAt: p.purchasedAt,
        idempotencyKey: p.idempotencyKey || void 0,
        syncStatus: "synced",
        isReversed: p.isReversed,
        reversedAt: p.reversedAt || void 0,
        reversedBy: p.reversedBy || void 0,
        reversalReason: p.reversalReason || void 0
      })) : [],
      supplierPayments: dealersEnabled && canViewFinancials(ctx) ? supplierPaymentRows.map((p) => ({
        id: p.id,
        paymentNumber: p.paymentNumber,
        dealerId: p.dealerId,
        dealerName: p.dealerName,
        amount: Number(p.amount),
        paymentMethod: p.paymentMethod,
        paymentBreakdown: p.paymentBreakdown ?? void 0,
        cashSource: p.cashSource || "drawer",
        referenceNumber: p.referenceNumber || "",
        paidById: p.paidById,
        paidByName: p.paidByName,
        paidAt: p.paidAt,
        notes: p.notes || "",
        purchaseId: p.purchaseId || void 0,
        allocations: allocsBySupplierPayment.get(p.id) || [],
        idempotencyKey: p.idempotencyKey || void 0,
        syncStatus: "synced",
        isReversed: p.isReversed,
        reversedAt: p.reversedAt || void 0,
        reversedBy: p.reversedBy || void 0,
        reversalReason: p.reversalReason || void 0
      })) : [],
      stockMovements: movementsEnabled ? movementRows.map((m) => ({
        id: m.id,
        productId: m.productId,
        productName: m.productName,
        sku: m.sku,
        fromShelfId: m.fromShelfId,
        fromShelfNumber: m.fromShelfNumber,
        toShelfId: m.toShelfId,
        toShelfNumber: m.toShelfNumber,
        quantity: m.quantity,
        performedById: m.performedById,
        performedByName: m.performedByName,
        createdAt: m.createdAt,
        notes: m.notes || void 0
      })) : [],
      stockAdjustments: adjustmentsEnabled && canViewFinancials(ctx) ? adjustmentRows.map((a) => ({
        id: a.id,
        productId: a.productId,
        productName: a.productName,
        sku: a.sku,
        shelfId: a.shelfId,
        shelfNumber: a.shelfNumber,
        previousQuantity: a.previousQuantity,
        newQuantity: a.newQuantity,
        difference: a.difference,
        reason: a.reason,
        performedById: a.performedById,
        performedByName: a.performedByName,
        createdAt: a.createdAt,
        approvalStatus: a.approvalStatus,
        approvedBy: a.approvedBy || void 0,
        notes: a.notes || void 0
      })) : [],
      auditLogs: auditEnabled && canViewFinancials(ctx) ? auditRows.map((a) => ({
        id: a.id,
        timestamp: a.timestamp,
        actorId: a.actorId,
        actorName: a.actorName,
        actorRole: a.actorRole,
        actionVerb: a.actionVerb,
        entityType: a.entityType,
        entityId: a.entityId,
        summary: a.summary,
        beforeState: a.beforeState || void 0,
        afterState: a.afterState || void 0
      })) : [],
      notifications: notificationsEnabled ? notifRows.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        linkUrl: n.linkUrl,
        timestamp: n.timestamp,
        read: n.read,
        severity: n.severity
      })) : [],
      users: memberRows.filter((m) => canViewFinancials(ctx) || m.userId === req.authUser?.id).map((m) => {
        const resolvedName = (m.displayName || "").trim() || m.name;
        const resolvedPhone = m.displayPhone !== null && m.displayPhone !== void 0 ? m.displayPhone : m.phone;
        return {
          id: m.id,
          userId: m.userId,
          name: resolvedName,
          username: m.username,
          email: m.email,
          phone: resolvedPhone,
          role: m.role,
          status: m.status,
          joinedDate: formatServerDate(m.joinedAt),
          avatarInitials: m.displayName ? makeInitials(resolvedName) : m.avatarInitials,
          permissionOverrides: m.permissionOverrides || {}
        };
      }),
      invitations: isShopFeatureEnabled(ctx, "admin.staff_management") && canViewFinancials(ctx) ? inviteRows.map((inv) => ({
        id: inv.id,
        shopId: inv.shopId,
        email: inv.email,
        name: inv.name,
        phone: inv.phone,
        role: inv.role,
        status: inv.status,
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString()
      })) : [],
      dailyRegisters: dailyRegisterRows.map((r) => ({
        id: r.id,
        businessDate: r.businessDate,
        status: r.status,
        openingCash: Number(r.openingCash),
        openedById: r.openedById,
        openedByName: r.openedByName,
        openedAt: r.openedAt,
        openingNotes: r.openingNotes,
        cashSalesTotal: Number(r.cashSalesTotal),
        cashPaymentsReceived: Number(r.cashPaymentsReceived),
        cashLoansGiven: Number(r.cashLoansGiven),
        cashSupplierPayments: Number(r.cashSupplierPayments ?? 0),
        cashExpenses: expensesEnabled ? Number(r.cashExpenses) : 0,
        ownerCashAdded: ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerCashAdded ?? 0) : 0,
        ownerDrawingsCash: ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerDrawingsCash ?? 0) : 0,
        expectedClosingCash: Number(r.expectedClosingCash),
        actualClosingCash: r.actualClosingCash !== null && r.actualClosingCash !== void 0 ? Number(r.actualClosingCash) : null,
        variance: r.variance !== null && r.variance !== void 0 ? Number(r.variance) : null,
        closedById: r.closedById || null,
        closedByName: r.closedByName || null,
        closedAt: r.closedAt || null,
        closingNotes: r.closingNotes
      })),
      expenses: expensesEnabled ? expenseRows.map((e) => ({
        id: e.id,
        expenseNumber: e.expenseNumber,
        category: e.category,
        title: e.title,
        amount: Number(e.amount),
        paymentMethod: e.paymentMethod,
        expenseDate: e.expenseDate,
        recordedAt: e.recordedAt,
        recordedById: e.recordedById,
        recordedByName: e.recordedByName,
        referenceNumber: e.referenceNumber || "",
        notes: e.notes || "",
        idempotencyKey: e.idempotencyKey,
        syncStatus: "synced",
        isReversed: e.isReversed,
        reversedAt: e.reversedAt || void 0,
        reversedBy: e.reversedBy || void 0,
        reversalReason: e.reversalReason || void 0
      })) : [],
      ownerCapitalEntries: ownerDrawingsEnabled && canViewFinancials(ctx) ? ownerCapitalRows.map((o) => ({
        id: o.id,
        entryNumber: o.entryNumber,
        entryType: o.entryType,
        amount: Number(o.amount),
        paymentMethod: o.paymentMethod,
        entryDate: o.entryDate,
        recordedAt: o.recordedAt,
        recordedById: o.recordedById,
        recordedByName: o.recordedByName,
        notes: o.notes || "",
        idempotencyKey: o.idempotencyKey,
        syncStatus: "synced",
        isReversed: o.isReversed,
        reversedAt: o.reversedAt || void 0,
        reversedBy: o.reversedBy || void 0,
        reversalReason: o.reversalReason || void 0
      })) : [],
      canViewProfit: canViewProfit(ctx),
      ...historyDays !== null ? { bootstrapMeta: { historyDays, truncated: true } } : {}
    });
  } catch (err) {
    console.error("Bootstrap snapshot failed:", err);
    return res.status(500).json({ error: "Unable to load shop workspace data." });
  }
});
bootstrapRouter.get("/pos/catalog-pack", async (req, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx;
    const db = getDb();
    const [
      categoryRows,
      brandRows,
      shelfRows,
      productRows,
      invRows,
      availableUnitRows,
      dealerRows
    ] = await Promise.all([
      db.select().from(categories).where(eq5(categories.shopId, ctx.shopId)),
      db.select().from(brands).where(eq5(brands.shopId, ctx.shopId)),
      db.select().from(shelves).where(eq5(shelves.shopId, ctx.shopId)),
      db.select().from(products).where(eq5(products.shopId, ctx.shopId)),
      db.select().from(inventoryLocations).where(eq5(inventoryLocations.shopId, ctx.shopId)),
      db.select().from(mobileUnits).where(and5(eq5(mobileUnits.shopId, ctx.shopId), eq5(mobileUnits.status, "available"))),
      db.select().from(dealers).where(eq5(dealers.shopId, ctx.shopId))
    ]);
    return res.json({
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      categories: categoryRows,
      brands: brandRows,
      shelves: shelfRows,
      products: productRows.map((p) => redactCost(p, ctx)),
      inventoryLocations: invRows,
      mobileUnits: availableUnitRows.map((u) => redactCost(u, ctx)),
      dealers: dealerRows.map((d) => ({
        ...d,
        creditLimit: Number(d.creditLimit || 0)
      }))
    });
  } catch (err) {
    console.error("Failed to build POS catalog pack:", err);
    return res.status(500).json({ error: "Unable to load POS catalog pack." });
  }
});

// src/server/routes/commerce/salesPaymentsRoutes.ts
import { Router as Router4 } from "express";
import { and as and8, asc, desc as desc4, eq as eq8, gt, gte as gte3, inArray as inArray5, sql as sql8 } from "drizzle-orm";

// src/server/idempotency.ts
import crypto2 from "node:crypto";
import { and as and6, eq as eq6, sql as sql6 } from "drizzle-orm";
function extractIdempotencyKey(req) {
  const headerKey = req.headers["idempotency-key"];
  if (typeof headerKey === "string" && headerKey.trim().length > 0) {
    return headerKey.trim().slice(0, 128);
  }
  const bodyKey = req.body && typeof req.body === "object" && typeof req.body.idempotencyKey === "string" ? req.body.idempotencyKey.trim() : "";
  return bodyKey ? bodyKey.slice(0, 128) : null;
}
function stableSerialize(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(",")}]`;
  }
  const entries = Object.entries(value).filter(([, v]) => v !== void 0).sort(([a], [b]) => a.localeCompare(b));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableSerialize(v)}`).join(",")}}`;
}
function hashIdempotencyPayload(payload) {
  return crypto2.createHash("sha256").update(stableSerialize(payload ?? {})).digest("hex");
}
async function executeIdempotent(params) {
  const db = getDb();
  const { shopId, idempotencyKey, endpoint, requestBody, run } = params;
  const reqHash = hashIdempotencyPayload(requestBody);
  return db.transaction(async (tx) => {
    if (idempotencyKey) {
      const lockScope = `idem:${shopId}:${idempotencyKey}`;
      await tx.execute(sql6`SELECT pg_advisory_xact_lock(hashtext(${lockScope}))`);
      const existing = await tx.select().from(idempotencyKeys).where(and6(eq6(idempotencyKeys.shopId, shopId), eq6(idempotencyKeys.key, idempotencyKey))).limit(1);
      if (existing[0]) {
        if (existing[0].endpoint !== endpoint || existing[0].requestHash !== reqHash) {
          return {
            status: 409,
            body: {
              error: "Idempotency key was already used for a different request payload.",
              code: "IDEMPOTENCY_CONFLICT"
            },
            replayed: false
          };
        }
        return {
          status: existing[0].responseStatus,
          body: { ...existing[0].responseBody, _idempotentReplay: true },
          replayed: true
        };
      }
    }
    const result = await run(tx);
    const status = result.status ?? 200;
    if (idempotencyKey && status >= 200 && status < 300) {
      await tx.insert(idempotencyKeys).values({
        shopId,
        key: idempotencyKey,
        endpoint,
        requestHash: reqHash,
        responseStatus: status,
        responseBody: result.body
      }).onConflictDoNothing();
    }
    return { status, body: result.body, replayed: false };
  });
}

// src/lib/finance/money.ts
function roundPKR(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}
function computeWeightedAverageCost(params) {
  const cleanExistingQty = Math.max(0, Math.floor(Number(params.existingQuantity) || 0));
  const cleanAddedQty = Math.max(0, Math.floor(Number(params.addedQuantity) || 0));
  const cleanOldCost = Math.max(0, roundPKR(Number(params.existingUnitCost) || 0));
  const cleanNewCost = Math.max(0, roundPKR(Number(params.newUnitCost) || 0));
  if (cleanAddedQty <= 0) return cleanOldCost;
  if (cleanExistingQty <= 0) return cleanNewCost;
  const totalUnits = cleanExistingQty + cleanAddedQty;
  return roundPKR((cleanExistingQty * cleanOldCost + cleanAddedQty * cleanNewCost) / totalUnits);
}

// src/constants/payments.ts
var SINGLE_TENDER_MODES = [
  "Cash",
  "Bank Transfer",
  "Easypaisa",
  "JazzCash",
  "Cheque"
];

// src/lib/finance/paymentMethods.ts
var SINGLE_TENDER_SET = new Set(SINGLE_TENDER_MODES);
function normalizePaymentBreakdown(parts) {
  if (!Array.isArray(parts) || parts.length === 0) return [];
  const cleaned = [];
  for (const part of parts) {
    if (!part || !SINGLE_TENDER_SET.has(part.paymentMethod)) continue;
    const amt = Math.max(0, roundPKR(Number(part.amount || 0)));
    if (amt <= 0) continue;
    const ref = typeof part.referenceNumber === "string" ? part.referenceNumber.trim() : "";
    cleaned.push({
      paymentMethod: part.paymentMethod,
      amount: amt,
      ...ref ? { referenceNumber: ref } : {}
    });
  }
  return cleaned;
}
function sumPaymentBreakdown(parts) {
  return normalizePaymentBreakdown(parts).reduce((sum, p) => sum + p.amount, 0);
}
function getCashPortionFromPayment(paymentMethod, amount, paymentBreakdown) {
  const parts = normalizePaymentBreakdown(paymentBreakdown);
  if (parts.length > 0) {
    return roundPKR(
      parts.filter((p) => p.paymentMethod === "Cash").reduce((sum, p) => sum + roundPKR(p.amount), 0)
    );
  }
  if (paymentMethod === "Cash") return Math.max(0, roundPKR(amount));
  return 0;
}
function adjustPaymentBreakdownToAppliedAmount(parts, appliedTotal) {
  const cleanApplied = Math.max(0, roundPKR(appliedTotal));
  if (cleanApplied <= 0) return [];
  const normalized = normalizePaymentBreakdown(parts).map((p) => ({ ...p }));
  let excess = Math.max(0, normalized.reduce((s, p) => s + p.amount, 0) - cleanApplied);
  if (excess <= 0) return normalized;
  for (let i = 0; i < normalized.length && excess > 0; i++) {
    if (normalized[i].paymentMethod !== "Cash") continue;
    const deduct = Math.min(normalized[i].amount, excess);
    normalized[i].amount -= deduct;
    excess -= deduct;
  }
  for (let i = normalized.length - 1; i >= 0 && excess > 0; i--) {
    const deduct = Math.min(normalized[i].amount, excess);
    normalized[i].amount -= deduct;
    excess -= deduct;
  }
  return normalized.filter((p) => p.amount > 0);
}
function resolveEffectivePaymentSelection(selectedMethod, parts, fallbackRef) {
  const clean = normalizePaymentBreakdown(parts);
  const cleanFallbackRef = fallbackRef?.trim() || "";
  if (clean.length >= 2) {
    const joinedRefs = clean.map((p) => p.referenceNumber).filter((r) => Boolean(r && r.trim())).join(", ");
    return {
      paymentMethod: "Split",
      paymentBreakdown: clean,
      referenceNumber: joinedRefs || cleanFallbackRef
    };
  }
  if (clean.length === 1) {
    return {
      paymentMethod: clean[0].paymentMethod,
      paymentBreakdown: void 0,
      referenceNumber: clean[0].referenceNumber || cleanFallbackRef
    };
  }
  return {
    paymentMethod: selectedMethod,
    paymentBreakdown: void 0,
    referenceNumber: cleanFallbackRef
  };
}
function formatPaymentBreakdownDetail(paymentMethod, paymentBreakdown) {
  const clean = normalizePaymentBreakdown(paymentBreakdown);
  if (clean.length >= 2) {
    return clean.map(
      (p) => `${p.paymentMethod}: Rs. ${roundPKR(p.amount).toLocaleString()}${p.referenceNumber ? ` (Ref: ${p.referenceNumber})` : ""}`
    ).join(" + ");
  }
  if (clean.length === 1) {
    return `${clean[0].paymentMethod}: Rs. ${roundPKR(clean[0].amount).toLocaleString()}${clean[0].referenceNumber ? ` (Ref: ${clean[0].referenceNumber})` : ""}`;
  }
  return paymentMethod;
}
function formatPaymentMethodWithFallbackRef(paymentMethod, paymentBreakdown, referenceNumber) {
  const hasSplit = (paymentBreakdown?.length || 0) >= 2;
  const partHasRef = Boolean(paymentBreakdown?.some((b) => Boolean(b.referenceNumber)));
  const fallbackRef = referenceNumber && !(hasSplit && partHasRef) ? ` (Ref: ${referenceNumber})` : "";
  return hasSplit ? `${formatPaymentBreakdownDetail(paymentMethod, paymentBreakdown)}${fallbackRef}` : `${paymentMethod}${referenceNumber ? ` (Ref: ${referenceNumber})` : ""}`;
}

// src/lib/finance/ledgers.ts
function finalizeLedgerRows(rows, dealerId, idPrefix, deltaFn) {
  rows.sort(
    (a, b) => a.rawTimestamp - b.rawTimestamp || a.sortOrder - b.sortOrder || a.referenceNumber.localeCompare(b.referenceNumber)
  );
  let running = 0;
  return rows.map((row, idx) => {
    running = roundPKR(running + deltaFn(row));
    return {
      id: `${idPrefix}-${dealerId}-${row.referenceId}-${idx}`,
      dealerId,
      date: row.date,
      type: row.type,
      referenceId: row.referenceId,
      referenceNumber: row.referenceNumber,
      description: row.description,
      debit: row.debit,
      credit: row.credit,
      runningBalance: running,
      performedBy: row.performedBy,
      isReversed: row.isReversed
    };
  });
}
function computeDealerTotalSales(sales2, dealerId) {
  return roundPKR(
    sales2.filter((s) => s.dealerId === dealerId && !s.isReversed).reduce((sum, s) => sum + roundPKR(s.total || 0), 0)
  );
}
function computeDealerTotalLoans(loans, dealerId) {
  return roundPKR(
    loans.filter((l) => l.dealerId === dealerId && !l.isReversed).reduce((sum, l) => sum + roundPKR(l.amount || 0), 0)
  );
}
function computeDealerTotalPaid(payments2, dealerId) {
  return roundPKR(
    payments2.filter((p) => p.dealerId === dealerId && !p.isReversed).reduce((sum, p) => sum + roundPKR(p.amount || 0), 0)
  );
}
function computeDealerRawNetBalance(sales2, loans, payments2, dealerId) {
  const totalSales = computeDealerTotalSales(sales2, dealerId);
  const totalLoans = computeDealerTotalLoans(loans, dealerId);
  const totalPaid = computeDealerTotalPaid(payments2, dealerId);
  return roundPKR(totalSales + totalLoans - totalPaid);
}
function computeDealerBalance(sales2, loans, payments2, dealerId) {
  return Math.max(0, computeDealerRawNetBalance(sales2, loans, payments2, dealerId));
}
function computeDealerTotalTakenFromShop(purchases, dealerId) {
  return roundPKR(
    purchases.filter((p) => p.dealerId === dealerId && !p.isReversed).reduce((sum, p) => sum + roundPKR(p.totalAmount || 0), 0)
  );
}
function computeDealerTotalPaidToShop(supplierPayments2, dealerId) {
  return roundPKR(
    supplierPayments2.filter((p) => p.dealerId === dealerId && !p.isReversed).reduce((sum, p) => sum + roundPKR(p.amount || 0), 0)
  );
}
function computeDealerRawPayableBalance(purchases, supplierPayments2, dealerId) {
  const totalTaken = computeDealerTotalTakenFromShop(purchases, dealerId);
  const totalPaid = computeDealerTotalPaidToShop(supplierPayments2, dealerId);
  return roundPKR(totalTaken - totalPaid);
}
function computeDealerPayableBalance(purchases, supplierPayments2, dealerId) {
  return Math.max(0, computeDealerRawPayableBalance(purchases, supplierPayments2, dealerId));
}
function computeSupplierPayableLedger(purchases, supplierPayments2, dealerId) {
  const rows = [];
  purchases.filter((p) => p.dealerId === dealerId).forEach((p) => {
    const ts = new Date(p.purchasedAt).getTime() || 0;
    const summary = [
      p.itemsSummary?.trim(),
      p.lotNumber ? `Lot ${p.lotNumber}` : "",
      p.notes?.trim()
    ].filter(Boolean).join(" \xB7 ");
    rows.push({
      date: p.purchasedAt,
      rawTimestamp: ts,
      sortOrder: 1,
      type: "supplier_purchase",
      referenceId: p.id,
      referenceNumber: p.purchaseNumber,
      description: summary ? `Stock Taken \u2014 ${summary}` : "Stock Taken / Purchase Bill",
      debit: 0,
      credit: roundPKR(p.totalAmount),
      performedBy: p.recordedByName,
      isReversed: p.isReversed
    });
    if (p.isReversed) {
      const revTs = new Date(p.reversedAt || p.purchasedAt).getTime() || ts;
      rows.push({
        date: p.reversedAt || p.purchasedAt,
        rawTimestamp: Math.max(ts + 1e3, revTs),
        sortOrder: 4,
        type: "reversal",
        referenceId: p.id,
        referenceNumber: `${p.purchaseNumber}-REV`,
        description: `Reversal of ${p.purchaseNumber}: ${p.reversalReason || "Cancelled"}`,
        debit: roundPKR(p.totalAmount),
        credit: 0,
        performedBy: p.reversedBy || "Owner"
      });
    }
  });
  supplierPayments2.filter((p) => p.dealerId === dealerId).forEach((p) => {
    const ts = new Date(p.paidAt).getTime() || 0;
    const noteText = p.notes ? ` \u2014 ${p.notes}` : "";
    const methodLabel = formatPaymentMethodWithFallbackRef(
      p.paymentMethod,
      p.paymentBreakdown,
      p.referenceNumber
    );
    rows.push({
      date: p.paidAt,
      rawTimestamp: ts,
      sortOrder: 2,
      type: "supplier_payment",
      referenceId: p.id,
      referenceNumber: p.paymentNumber,
      description: `Paid to Shop via ${methodLabel}${noteText}`,
      debit: roundPKR(p.amount),
      credit: 0,
      performedBy: p.paidByName,
      isReversed: p.isReversed
    });
    if (p.isReversed) {
      const revTs = new Date(p.reversedAt || p.paidAt).getTime() || ts;
      rows.push({
        date: p.reversedAt || p.paidAt,
        rawTimestamp: Math.max(ts + 1e3, revTs),
        sortOrder: 4,
        type: "reversal",
        referenceId: p.id,
        referenceNumber: `${p.paymentNumber}-REV`,
        description: `Supplier Payment Reversal (${p.paymentNumber}): ${p.reversalReason || "Cancelled"}`,
        debit: 0,
        credit: roundPKR(p.amount),
        performedBy: p.reversedBy || "Owner"
      });
    }
  });
  return finalizeLedgerRows(rows, dealerId, "payable-ledger", (r) => r.credit - r.debit);
}
function computeDealerLedger(sales2, loans, payments2, dealerId) {
  const rows = [];
  sales2.filter((s) => s.dealerId === dealerId).forEach((s) => {
    const ts = new Date(s.createdAt).getTime() || 0;
    const imeiCount = s.items.reduce((sum, i) => sum + (i.imeis?.length || 0), 0);
    const baseLabel = imeiCount > 0 ? `Sale Invoice (${s.items.length} line${s.items.length > 1 ? "s" : ""}, ${imeiCount} IMEI unit${imeiCount > 1 ? "s" : ""})` : `Sale Invoice (${s.items.length} item${s.items.length > 1 ? "s" : ""})`;
    const customerDetails = [s.customerName?.trim(), s.customerPhone?.trim()].filter(Boolean).join(" \xB7 ");
    const itemLabel = customerDetails ? `${baseLabel} \xB7 ${customerDetails}` : baseLabel;
    rows.push({
      date: s.createdAt,
      rawTimestamp: ts,
      sortOrder: 1,
      type: "sale",
      referenceId: s.id,
      referenceNumber: s.invoiceNumber,
      description: (s.paymentBreakdown?.length || 0) >= 2 ? `${itemLabel} [Split: ${formatPaymentBreakdownDetail(s.paymentMethod, s.paymentBreakdown)}]` : itemLabel,
      debit: roundPKR(s.total),
      credit: 0,
      performedBy: s.employeeName,
      isReversed: s.isReversed
    });
    if (s.isReversed) {
      const revTs = new Date(s.reversedAt || s.createdAt).getTime() || ts;
      rows.push({
        date: s.reversedAt || s.createdAt,
        rawTimestamp: Math.max(ts + 1e3, revTs),
        sortOrder: 4,
        type: "reversal",
        referenceId: s.id,
        referenceNumber: `${s.invoiceNumber}-REV`,
        description: `Reversal of ${s.invoiceNumber}: ${s.reversalReason || "Cancelled"}`,
        debit: 0,
        credit: roundPKR(s.total),
        performedBy: s.reversedBy || "Owner"
      });
    }
  });
  loans.filter((l) => l.dealerId === dealerId).forEach((l) => {
    const ts = new Date(l.givenAt).getTime() || 0;
    const noteSuffix = l.notes ? ` \u2014 ${l.notes}` : "";
    const dueSuffix = l.dueDate ? ` (Due: ${l.dueDate})` : "";
    rows.push({
      date: l.givenAt,
      rawTimestamp: ts,
      sortOrder: 2,
      type: "loan",
      referenceId: l.id,
      referenceNumber: l.loanNumber,
      description: `Cash Loan Given via ${l.paymentMethod}${dueSuffix}${noteSuffix}`,
      debit: roundPKR(l.amount),
      credit: 0,
      performedBy: l.givenByName,
      isReversed: l.isReversed
    });
    if (l.isReversed) {
      const revTs = new Date(l.reversedAt || l.givenAt).getTime() || ts;
      rows.push({
        date: l.reversedAt || l.givenAt,
        rawTimestamp: Math.max(ts + 1e3, revTs),
        sortOrder: 4,
        type: "reversal",
        referenceId: l.id,
        referenceNumber: `${l.loanNumber}-REV`,
        description: `Loan Reversal (${l.loanNumber}): ${l.reversalReason || "Cancelled"}`,
        debit: 0,
        credit: roundPKR(l.amount),
        performedBy: l.reversedBy || "Owner"
      });
    }
  });
  payments2.filter((p) => p.dealerId === dealerId).forEach((p) => {
    const ts = new Date(p.receivedAt).getTime() || 0;
    const methodLabel = formatPaymentMethodWithFallbackRef(
      p.paymentMethod,
      p.paymentBreakdown,
      p.referenceNumber
    );
    rows.push({
      date: p.receivedAt,
      rawTimestamp: ts,
      sortOrder: 3,
      type: "payment",
      referenceId: p.id,
      referenceNumber: p.paymentNumber,
      description: `Payment via ${methodLabel}`,
      debit: 0,
      credit: roundPKR(p.amount),
      performedBy: p.receivedByName,
      isReversed: p.isReversed
    });
    if (p.isReversed) {
      const revTs = new Date(p.reversedAt || p.receivedAt).getTime() || ts;
      rows.push({
        date: p.reversedAt || p.receivedAt,
        rawTimestamp: Math.max(ts + 1e3, revTs),
        sortOrder: 4,
        type: "reversal",
        referenceId: p.id,
        referenceNumber: `${p.paymentNumber}-REV`,
        description: `Payment Reversal (${p.paymentNumber}): ${p.reversalReason || "Cancelled"}`,
        debit: roundPKR(p.amount),
        credit: 0,
        performedBy: p.reversedBy || "Owner"
      });
    }
  });
  return finalizeLedgerRows(rows, dealerId, "ledger", (r) => r.debit - r.credit);
}

// src/lib/finance/cashRegister.ts
function computeDayCashBreakdown(params) {
  const { businessDate, payments: payments2, dealerLoans: dealerLoans2, supplierPayments: supplierPayments2 = [] } = params;
  let cashSalesTotal = 0;
  let cashPaymentsReceived = 0;
  let digitalAndBankTotal = 0;
  const methodBreakdown = {
    bankTransfer: 0,
    jazzCash: 0,
    easyPaisa: 0,
    cheque: 0
  };
  const addDigitalMethodAmount = (methodName, partAmount) => {
    digitalAndBankTotal += partAmount;
    const m = (methodName || "").toLowerCase();
    if (m === "bank transfer") methodBreakdown.bankTransfer += partAmount;
    else if (m === "jazzcash") methodBreakdown.jazzCash += partAmount;
    else if (m === "easypaisa") methodBreakdown.easyPaisa += partAmount;
    else if (m === "cheque") methodBreakdown.cheque += partAmount;
  };
  for (const p of payments2) {
    if (p.isReversed || !p.receivedAt || !p.receivedAt.startsWith(businessDate)) continue;
    const signedAmt = roundPKR(Number(p.amount || 0));
    if (signedAmt < 0) {
      if (p.paymentMethod === "Cash") {
        cashPaymentsReceived += signedAmt;
      } else {
        addDigitalMethodAmount(p.paymentMethod, signedAmt);
      }
      continue;
    }
    const amt = Math.max(0, signedAmt);
    const isInvoiceDeposit = (p.referenceNumber || "").startsWith("INV-DEPOSIT-");
    const parts = normalizePaymentBreakdown(p.paymentBreakdown);
    if (parts.length > 0) {
      for (const part of parts) {
        const partAmt = Math.max(0, roundPKR(part.amount));
        if (partAmt <= 0) continue;
        if (part.paymentMethod === "Cash") {
          if (isInvoiceDeposit) cashSalesTotal += partAmt;
          else cashPaymentsReceived += partAmt;
        } else {
          addDigitalMethodAmount(part.paymentMethod, partAmt);
        }
      }
      continue;
    }
    if (p.paymentMethod === "Cash") {
      if (isInvoiceDeposit) cashSalesTotal += amt;
      else cashPaymentsReceived += amt;
    } else {
      addDigitalMethodAmount(p.paymentMethod, amt);
    }
  }
  let cashLoansGiven = 0;
  for (const l of dealerLoans2) {
    if (l.isReversed || !l.givenAt || !l.givenAt.startsWith(businessDate)) continue;
    if (l.paymentMethod === "Cash") {
      cashLoansGiven += Math.max(0, roundPKR(Number(l.amount || 0)));
    }
  }
  let cashSupplierPayments = 0;
  let externalCashSupplierPayments = 0;
  let digitalSupplierPayments = 0;
  for (const sp of supplierPayments2) {
    if (sp.isReversed || !sp.paidAt || !sp.paidAt.startsWith(businessDate)) continue;
    const amt = Math.max(0, roundPKR(Number(sp.amount || 0)));
    const parts = normalizePaymentBreakdown(sp.paymentBreakdown);
    if (parts.length > 0) {
      for (const part of parts) {
        const partAmt = Math.max(0, roundPKR(part.amount));
        if (partAmt <= 0) continue;
        if (part.paymentMethod === "Cash") {
          if (sp.cashSource === "external") externalCashSupplierPayments += partAmt;
          else cashSupplierPayments += partAmt;
        } else {
          digitalSupplierPayments += partAmt;
        }
      }
      continue;
    }
    if (sp.paymentMethod === "Cash") {
      if (sp.cashSource === "external") externalCashSupplierPayments += amt;
      else cashSupplierPayments += amt;
    } else {
      digitalSupplierPayments += amt;
    }
  }
  return {
    cashSalesTotal,
    cashPaymentsReceived,
    digitalAndBankTotal,
    methodBreakdown,
    cashLoansGiven,
    cashSupplierPayments,
    externalCashSupplierPayments,
    digitalSupplierPayments,
    totalCashInflow: cashSalesTotal + cashPaymentsReceived,
    totalCashOutflowExcludingExpenses: cashLoansGiven + cashSupplierPayments
  };
}
function computeExpectedClosingCash(params) {
  return roundPKR(
    Number(params.openingCash || 0) + Number(params.cashSalesTotal || 0) + Number(params.cashPaymentsReceived || 0) + Number(params.ownerCashAdded || 0) - Number(params.cashLoansGiven || 0) - Number(params.cashSupplierPayments || 0) - Number(params.cashExpenses || 0) - Number(params.ownerDrawingsCash || 0)
  );
}

// src/lib/dateUtils.ts
var formatLocalTimestamp = (d = /* @__PURE__ */ new Date(), includeSeconds = false) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  if (includeSeconds) {
    const seconds = String(d.getSeconds()).padStart(2, "0");
    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  }
  return `${year}-${month}-${day} ${hours}:${minutes}`;
};

// src/lib/finance/integrity.ts
function verifyFinancialIntegrity(params) {
  const {
    dealers: dealers2,
    sales: sales2,
    loans,
    payments: payments2,
    products: products2,
    inventoryLocations: inventoryLocations2,
    mobileUnits: mobileUnits2,
    supplierPurchases: supplierPurchases2 = [],
    supplierPayments: supplierPayments2 = [],
    expenses: expenses2 = [],
    ownerCapitalEntries: ownerCapitalEntries2 = []
  } = params;
  const issues = [];
  for (const dealer of dealers2) {
    const ledger = computeDealerLedger(sales2, loans, payments2, dealer.id);
    const derivedRaw = computeDealerRawNetBalance(sales2, loans, payments2, dealer.id);
    const ledgerFinal = ledger.length > 0 ? ledger[ledger.length - 1].runningBalance : 0;
    if (ledgerFinal !== derivedRaw) {
      issues.push({
        code: "LEDGER_BALANCE_MISMATCH",
        severity: "error",
        entityId: dealer.id,
        message: `${dealer.businessName}: Ledger closing balance (Rs. ${ledgerFinal.toLocaleString()}) differs from derived net (Rs. ${derivedRaw.toLocaleString()}).`
      });
    }
    const payableLedger = computeSupplierPayableLedger(supplierPurchases2, supplierPayments2, dealer.id);
    const derivedPayable = computeDealerRawPayableBalance(supplierPurchases2, supplierPayments2, dealer.id);
    const payableFinal = payableLedger.length > 0 ? payableLedger[payableLedger.length - 1].runningBalance : 0;
    if (payableFinal !== derivedPayable) {
      issues.push({
        code: "PAYABLE_LEDGER_MISMATCH",
        severity: "error",
        entityId: dealer.id,
        message: `${dealer.businessName}: Payable ledger closing balance (Rs. ${payableFinal.toLocaleString()}) differs from derived payable (Rs. ${derivedPayable.toLocaleString()}).`
      });
    }
  }
  for (const purchase of supplierPurchases2) {
    if (purchase.isReversed) continue;
    const expectedOwed = Math.max(0, roundPKR(purchase.totalAmount) - roundPKR(purchase.amountPaid));
    if (roundPKR(purchase.balanceOwed) !== expectedOwed) {
      issues.push({
        code: "PURCHASE_BALANCE_DRIFT",
        severity: "warning",
        entityId: purchase.purchaseNumber,
        message: `Purchase ${purchase.purchaseNumber}: Expected balance owed Rs. ${expectedOwed.toLocaleString()}, stored Rs. ${purchase.balanceOwed.toLocaleString()}.`
      });
    }
  }
  for (const sale of sales2) {
    if (sale.isReversed) continue;
    const expectedTotal = Math.max(0, roundPKR(sale.subtotal) - roundPKR(sale.discount));
    if (roundPKR(sale.total) !== expectedTotal) {
      issues.push({
        code: "INVOICE_TOTAL_DRIFT",
        severity: "error",
        entityId: sale.invoiceNumber,
        message: `Invoice ${sale.invoiceNumber}: Subtotal - Discount (Rs. ${expectedTotal.toLocaleString()}) != Total (Rs. ${sale.total.toLocaleString()}).`
      });
    }
    const expectedOutstanding = Math.max(0, roundPKR(sale.total) - roundPKR(sale.amountPaid));
    if (roundPKR(sale.outstandingAmount) !== expectedOutstanding) {
      issues.push({
        code: "INVOICE_OUTSTANDING_DRIFT",
        severity: "warning",
        entityId: sale.invoiceNumber,
        message: `Invoice ${sale.invoiceNumber}: Expected outstanding Rs. ${expectedOutstanding.toLocaleString()}, stored Rs. ${sale.outstandingAmount.toLocaleString()}.`
      });
    }
  }
  const seenImeis = /* @__PURE__ */ new Set();
  for (const unit of mobileUnits2) {
    const digits = unit.imei.replace(/\D/g, "");
    const normalized = digits.length > 0 ? digits : unit.imei.trim();
    if (seenImeis.has(normalized)) {
      issues.push({
        code: "DUPLICATE_IMEI",
        severity: "error",
        entityId: unit.imei,
        message: `Duplicate IMEI detected in mobile inventory: ${unit.imei} (${unit.modelName}).`
      });
    }
    seenImeis.add(normalized);
  }
  for (const prod of products2.filter((p) => p.trackingType === "serialized")) {
    const availableUnits = mobileUnits2.filter((u) => u.productId === prod.id && u.status === "available").length;
    const shelfTotal = inventoryLocations2.filter((l) => l.productId === prod.id).reduce((sum, l) => sum + (l.quantity || 0), 0);
    if (availableUnits !== shelfTotal) {
      issues.push({
        code: "SERIALIZED_STOCK_PARITY",
        severity: "error",
        entityId: prod.id,
        message: `${prod.name}: Available IMEI count (${availableUnits}) differs from shelf total (${shelfTotal}).`
      });
    }
  }
  for (const exp of expenses2) {
    if (!Number.isFinite(exp.amount) || exp.amount <= 0) {
      issues.push({
        code: "INVALID_EXPENSE_AMOUNT",
        severity: "error",
        entityId: exp.expenseNumber || exp.id,
        message: `Expense ${exp.expenseNumber || exp.id}: Invalid amount (${exp.amount}).`
      });
    }
  }
  for (const entry of ownerCapitalEntries2) {
    if (!Number.isFinite(entry.amount) || entry.amount <= 0) {
      issues.push({
        code: "INVALID_OWNER_CAPITAL_AMOUNT",
        severity: "error",
        entityId: entry.entryNumber || entry.id,
        message: `Owner entry ${entry.entryNumber || entry.id}: Invalid amount (${entry.amount}).`
      });
    }
  }
  return {
    checkedAt: formatLocalTimestamp(/* @__PURE__ */ new Date(), true),
    isHealthy: issues.filter((i) => i.severity === "error").length === 0,
    dealersChecked: dealers2.length,
    salesChecked: sales2.length,
    loansChecked: loans.length,
    paymentsChecked: payments2.length,
    mobileUnitsChecked: mobileUnits2.length,
    issues
  };
}

// src/lib/finance/mobilePurchaseLink.ts
function parseSummaryUnitCount(itemsSummary) {
  if (!itemsSummary) return null;
  const match = itemsSummary.match(/^\s*(\d+)\s*x\s+(.+)$/i);
  if (!match) return null;
  const count = Number(match[1]);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : null;
}
function findLinkedSupplierPurchaseForMobileUnit(unit, purchases) {
  const activePurchases = purchases.filter((p) => !p.isReversed);
  const explicitId = unit.supplierPurchaseId?.trim();
  if (explicitId) {
    const exactById = activePurchases.find((p) => p.id === explicitId);
    if (exactById) return exactById;
  }
  const dealerId = unit.supplierDealerId?.trim();
  if (!dealerId) return null;
  const dealerPurchases = activePurchases.filter((p) => p.dealerId === dealerId);
  if (dealerPurchases.length === 0) return null;
  const cleanImei = unit.imei?.trim();
  if (cleanImei) {
    const exactByImei = dealerPurchases.find((p) => (p.itemsSummary || "").includes(cleanImei));
    if (exactByImei) return exactByImei;
  }
  const unitTime = (unit.addedAt || "").trim().slice(0, 16);
  const unitLot = (unit.lotNumber || "").trim();
  const unitModel = (unit.modelName || "").trim().toLowerCase();
  if (!unitTime || !unitModel) return null;
  const legacyCandidates = dealerPurchases.filter((p) => {
    const pTime = (p.purchasedAt || "").trim().slice(0, 16);
    if (!pTime || pTime !== unitTime) return false;
    const pLot = (p.lotNumber || "").trim();
    if (unitLot && pLot && pLot !== unitLot) return false;
    const summaryLower = (p.itemsSummary || "").trim().toLowerCase();
    return Boolean(summaryLower && summaryLower.includes(unitModel));
  });
  if (legacyCandidates.length === 0) return null;
  if (legacyCandidates.length === 1) return legacyCandidates[0];
  const cleanCost = Math.max(0, roundPKR(unit.purchaseCost));
  const exactCostMatch = legacyCandidates.find((p) => roundPKR(p.totalAmount) === cleanCost);
  if (exactCostMatch) return exactCostMatch;
  const singlePrefixMatch = legacyCandidates.find(
    (p) => parseSummaryUnitCount(p.itemsSummary) === 1
  );
  return singlePrefixMatch || legacyCandidates[0];
}
function countOtherMobileUnitsForPurchase(unit, purchase, allUnits) {
  const unitTime = (purchase.purchasedAt || "").trim().slice(0, 16);
  const purLot = (purchase.lotNumber || "").trim();
  const purSummaryLower = (purchase.itemsSummary || "").trim().toLowerCase();
  const unitModel = (unit.modelName || "").trim().toLowerCase();
  const unitHasExplicitLink = Boolean(
    unit.supplierPurchaseId && unit.supplierPurchaseId === purchase.id
  );
  const unitImeiInSummary = Boolean(
    unit.imei?.trim() && (purchase.itemsSummary || "").includes(unit.imei.trim())
  );
  let count = 0;
  for (const other of allUnits) {
    if (other.id === unit.id) continue;
    if (other.supplierPurchaseId === purchase.id) {
      count += 1;
      continue;
    }
    if (unitHasExplicitLink || unitImeiInSummary || other.supplierPurchaseId) {
      continue;
    }
    if (other.supplierDealerId !== purchase.dealerId) continue;
    const otherTime = (other.addedAt || "").trim().slice(0, 16);
    if (!unitTime || otherTime !== unitTime) continue;
    const otherLot = (other.lotNumber || "").trim();
    if (purLot && otherLot && otherLot !== purLot) continue;
    const otherModel = (other.modelName || "").trim().toLowerCase();
    if (otherModel && otherModel === unitModel && purSummaryLower.includes(otherModel)) {
      count += 1;
    }
  }
  return count;
}
function planMobileUnitPurchaseReconciliation(params) {
  const { unit, purchase, otherLinkedUnitsCount } = params;
  const summaryCount = parseSummaryUnitCount(purchase.itemsSummary);
  const isLastUnit = otherLinkedUnitsCount === 0 && (summaryCount === null || summaryCount <= 1);
  const deductAmount = Math.max(0, roundPKR(unit.purchaseCost));
  const nextTotal = Math.max(0, roundPKR(purchase.totalAmount - deductAmount));
  if (isLastUnit || nextTotal <= 0) {
    return { mode: "delete_purchase" };
  }
  const summaryMatch = purchase.itemsSummary?.match(/^\s*(\d+)\s*x\s+(.+)$/i);
  const nextSummary = summaryMatch && summaryCount && summaryCount > 1 ? `${summaryCount - 1}x ${summaryMatch[2].trim()}` : purchase.itemsSummary || void 0;
  const currentPaid = Math.max(0, roundPKR(purchase.amountPaid));
  const excessPaid = Math.max(0, roundPKR(currentPaid - nextTotal));
  const nextAmountPaid = Math.min(nextTotal, currentPaid);
  const nextBalanceOwed = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
  const nextStatus = nextBalanceOwed === 0 ? "paid" : nextAmountPaid > 0 ? "partial" : "unpaid";
  return {
    mode: "reduce_purchase",
    deductAmount,
    nextTotal,
    nextAmountPaid,
    nextBalanceOwed,
    nextStatus,
    excessPaid,
    nextSummary
  };
}

// src/lib/hardening.ts
var MAX_SAFE_PKR = 999999999;
var URDU_ARABIC_DIGIT_MAP = {
  "\u06F0": "0",
  "\u06F1": "1",
  "\u06F2": "2",
  "\u06F3": "3",
  "\u06F4": "4",
  "\u06F5": "5",
  "\u06F6": "6",
  "\u06F7": "7",
  "\u06F8": "8",
  "\u06F9": "9",
  "\u0660": "0",
  "\u0661": "1",
  "\u0662": "2",
  "\u0663": "3",
  "\u0664": "4",
  "\u0665": "5",
  "\u0666": "6",
  "\u0667": "7",
  "\u0668": "8",
  "\u0669": "9"
};
function normalizeDigits(input) {
  if (!input) return "";
  return input.replace(/[۰-۹٠-٩]/g, (ch) => URDU_ARABIC_DIGIT_MAP[ch] ?? ch);
}
function sanitizeMoneyInput(raw, max = MAX_SAFE_PKR) {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.min(max, Math.round(raw));
  }
  const normalized = normalizeDigits(String(raw || "")).trim();
  if (!normalized) return 0;
  const cleaned = normalized.replace(/[\s,]/g, "");
  if (/[eE]/.test(cleaned)) return 0;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(max, Math.round(parsed));
}
function clampDiscount(discount, subtotal) {
  const safeSub = Number.isFinite(subtotal) && subtotal > 0 ? Math.round(subtotal) : 0;
  const safeDisc = sanitizeMoneyInput(discount, safeSub);
  return Math.min(safeSub, Math.max(0, safeDisc));
}
function normalizePhoneKey(raw) {
  if (!raw) return "";
  const digits = normalizeDigits(String(raw)).replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00923") && digits.length === 14) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith("923") && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("3") && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}
function normalizeSkuKey(raw) {
  if (!raw) return "";
  return normalizeDigits(String(raw)).trim().replace(/\s+/g, " ").toLowerCase();
}
function normalizeBarcodeKey(raw) {
  if (!raw) return "";
  return normalizeDigits(String(raw)).trim().toLowerCase();
}
function normalizeImeiDigits(raw) {
  if (!raw) return "";
  return normalizeDigits(String(raw)).replace(/\D/g, "");
}
function isValidImeiDigits(cleanImei) {
  return /^\d{14,16}$/.test(cleanImei);
}
function computeAuthoritativeSaleTotals(items, invoiceDiscountRaw, cashTenderedRaw) {
  const lines = items.map((item) => {
    const isSerialized = Array.isArray(item.mobileUnitIds) && item.mobileUnitIds.length > 0;
    const stockQuantity = isSerialized ? item.mobileUnitIds.length : Math.max(1, Math.round(Number(item.quantity) || 1));
    const billingCount = isSerialized ? item.mobileUnitIds.length : Math.max(1, Math.round(Number(item.unitCount ?? item.quantity) || 1));
    const unitPrice = sanitizeMoneyInput(item.unitPrice);
    const lineGross = Math.min(MAX_SAFE_PKR * 10, Math.round(unitPrice * billingCount));
    const discount2 = clampDiscount(item.discount ?? 0, lineGross);
    const lineTotal = Math.max(0, lineGross - discount2);
    return {
      billingCount,
      stockQuantity,
      unitPrice,
      lineGross,
      discount: discount2,
      lineTotal
    };
  });
  const subtotal = Math.round(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const discount = clampDiscount(invoiceDiscountRaw, subtotal);
  const total = Math.max(0, subtotal - discount);
  const cashTendered = sanitizeMoneyInput(cashTenderedRaw, MAX_SAFE_PKR * 10);
  const amountPaid = Math.min(total, cashTendered);
  const changeDue = Math.max(0, cashTendered - total);
  const outstandingAmount = Math.max(0, total - amountPaid);
  const status = outstandingAmount === 0 ? "paid" : amountPaid > 0 ? "partial" : "outstanding";
  return {
    lines,
    subtotal,
    discount,
    total,
    cashTendered,
    amountPaid,
    changeDue,
    outstandingAmount,
    status
  };
}

// src/server/routes/commerce/shared.ts
import { and as and7, eq as eq7, inArray as inArray4, sql as sql7 } from "drizzle-orm";
import { z as z2 } from "zod";
var saleItemInputSchema = z2.object({
  id: z2.string().optional(),
  productId: z2.string().min(1),
  productName: z2.string().min(1),
  sku: z2.string().default(""),
  shelfId: z2.string().min(1),
  shelfNumber: z2.string().default(""),
  quantity: z2.number().int().positive(),
  unit: z2.enum(["piece", "dozen", "carton"]).optional(),
  unitCount: z2.number().int().positive().optional(),
  unitPrice: z2.number().nonnegative(),
  discount: z2.number().nonnegative().default(0),
  lineTotal: z2.number().nonnegative(),
  mobileUnitIds: z2.array(z2.string()).optional(),
  imeis: z2.array(z2.any()).optional()
});
var paymentBreakdownPartSchema = z2.object({
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque"]),
  amount: z2.number().nonnegative(),
  referenceNumber: z2.string().max(120).optional()
});
var createSaleSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  invoiceNumber: z2.string().trim().min(3).max(60).optional(),
  dealerId: z2.string().min(1),
  dealerName: z2.string().optional(),
  customerName: z2.string().trim().max(120).optional(),
  customerPhone: z2.string().trim().max(40).optional(),
  items: z2.array(saleItemInputSchema).min(1),
  subtotal: z2.number().nonnegative(),
  discount: z2.number().nonnegative().default(0),
  total: z2.number().nonnegative(),
  amountPaid: z2.number().nonnegative().default(0),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque", "Split", "Credit"]),
  paymentBreakdown: z2.array(paymentBreakdownPartSchema).optional(),
  notes: z2.string().max(500).optional(),
  createdAt: z2.string().max(40).optional(),
  upfrontPaymentId: z2.string().trim().min(3).max(80).optional(),
  upfrontPaymentNumber: z2.string().trim().min(3).max(60).optional(),
  upfrontPayment: z2.object({
    id: z2.string().trim().min(3).max(80).optional(),
    paymentNumber: z2.string().trim().min(3).max(60).optional()
  }).passthrough().nullable().optional(),
  idempotencyKey: z2.string().optional()
});
var createPaymentSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  paymentNumber: z2.string().trim().min(3).max(60).optional(),
  dealerId: z2.string().min(1),
  amount: z2.number().positive(),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque", "Split", "Other"]),
  paymentBreakdown: z2.array(paymentBreakdownPartSchema).optional(),
  referenceNumber: z2.string().max(120).optional().default(""),
  notes: z2.string().max(500).optional().default(""),
  receivedAt: z2.string().max(40).optional(),
  allocations: z2.array(
    z2.object({
      saleId: z2.string().min(1),
      invoiceNumber: z2.string().min(1),
      amount: z2.number().positive()
    })
  ).optional().default([]),
  idempotencyKey: z2.string().optional()
});
var createLoanSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  loanNumber: z2.string().trim().min(3).max(60).optional(),
  dealerId: z2.string().min(1),
  amount: z2.number().positive(),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque"]),
  referenceNumber: z2.string().max(120).optional().default(""),
  dueDate: z2.string().max(32).optional(),
  notes: z2.string().max(500).optional().default(""),
  givenAt: z2.string().max(40).optional(),
  idempotencyKey: z2.string().optional()
});
var createSupplierPurchaseSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  purchaseNumber: z2.string().trim().min(3).max(60).optional(),
  dealerId: z2.string().min(1),
  totalAmount: z2.number().positive(),
  initialPaid: z2.number().nonnegative().optional().default(0),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque", "Split", "Credit"]).optional().default("Credit"),
  paymentBreakdown: z2.array(paymentBreakdownPartSchema).optional(),
  cashSource: z2.enum(["drawer", "external"]).optional().default("drawer"),
  referenceNumber: z2.string().max(120).optional().default(""),
  lotNumber: z2.string().max(80).optional(),
  itemsSummary: z2.string().max(300).optional(),
  notes: z2.string().max(500).optional().default(""),
  purchasedAt: z2.string().max(40).optional(),
  upfrontPaymentId: z2.string().trim().min(3).max(80).optional(),
  upfrontPaymentNumber: z2.string().trim().min(3).max(60).optional(),
  upfrontPayment: z2.object({
    id: z2.string().trim().min(3).max(80).optional(),
    paymentNumber: z2.string().trim().min(3).max(60).optional()
  }).passthrough().nullable().optional(),
  idempotencyKey: z2.string().optional()
});
var createSupplierPaymentSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  paymentNumber: z2.string().trim().min(3).max(60).optional(),
  dealerId: z2.string().min(1),
  amount: z2.number().positive(),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque", "Split", "Other"]),
  paymentBreakdown: z2.array(paymentBreakdownPartSchema).optional(),
  cashSource: z2.enum(["drawer", "external"]).optional().default("drawer"),
  referenceNumber: z2.string().max(120).optional().default(""),
  notes: z2.string().max(500).optional().default(""),
  paidAt: z2.string().max(40).optional(),
  allocations: z2.array(
    z2.object({
      purchaseId: z2.string().min(1),
      purchaseNumber: z2.string().min(1),
      amount: z2.number().positive()
    })
  ).optional().default([]),
  idempotencyKey: z2.string().optional()
});
var reversalSchema = z2.object({
  targetType: z2.enum([
    "sale",
    "payment",
    "loan",
    "supplier_purchase",
    "supplier_payment",
    "expense",
    "owner_capital"
  ]),
  saleId: z2.string().optional(),
  paymentId: z2.string().optional(),
  loanId: z2.string().optional(),
  purchaseId: z2.string().optional(),
  supplierPaymentId: z2.string().optional(),
  expenseId: z2.string().optional(),
  ownerEntryId: z2.string().optional(),
  entryId: z2.string().optional(),
  reason: z2.string().trim().min(5).max(300)
});
var createExpenseSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  expenseNumber: z2.string().trim().min(3).max(60).optional(),
  category: z2.enum([
    "Utility Bills",
    "Wi-Fi & Internet",
    "Food & Tea",
    "Shop Rent",
    "Salaries & Wages",
    "Courier & Rider",
    "Repair & Maintenance",
    "Other"
  ]),
  title: z2.string().trim().min(1).max(200),
  amount: z2.number().positive(),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque"]).default("Cash"),
  expenseDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  referenceNumber: z2.string().max(120).nullable().optional().default(""),
  notes: z2.string().max(500).nullable().optional().default(""),
  idempotencyKey: z2.string().optional()
});
var createOwnerCapitalSchema = z2.object({
  id: z2.string().trim().min(3).max(80).optional(),
  entryNumber: z2.string().trim().min(3).max(60).optional(),
  entryType: z2.enum(["withdrawal", "deposit"]),
  amount: z2.number().positive(),
  paymentMethod: z2.enum(["Cash", "Bank Transfer", "Easypaisa", "JazzCash", "Cheque"]).default("Cash"),
  entryDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z2.string().max(500).nullable().optional().default(""),
  idempotencyKey: z2.string().optional()
});
var mobileBatchSchema = z2.object({
  units: z2.array(
    z2.object({
      id: z2.string().trim().min(3).max(80).optional(),
      imei: z2.string().min(14).max(20),
      modelName: z2.string().trim().min(1).max(160),
      brandName: z2.string().trim().max(80).optional().default(""),
      phoneType: z2.enum(["iphone", "android", "keypad"]).optional().default("iphone"),
      productId: z2.string().optional(),
      ram: z2.string().trim().max(40).optional().default(""),
      storage: z2.string().trim().max(40).optional().default(""),
      color: z2.string().trim().max(60).optional().default(""),
      batteryHealth: z2.number().int().min(1).max(100).nullable().optional(),
      ptaStatus: z2.enum(["PTA Approved", "Non-PTA", "JV / Locked"]).default("Non-PTA"),
      lotNumber: z2.string().trim().min(1).max(80),
      supplier: z2.string().trim().max(120).optional(),
      supplierPhone: z2.string().trim().max(40).optional(),
      supplierDealerId: z2.string().trim().max(80).optional(),
      supplierPurchaseId: z2.string().trim().max(80).optional(),
      shelfId: z2.string().min(1),
      purchaseCost: z2.number().nonnegative().default(0),
      sellingPrice: z2.number().nonnegative().default(0),
      notes: z2.string().max(400).optional(),
      sourceType: z2.enum(["wholesale_lot", "customer_purchase"]).default("wholesale_lot"),
      sellerName: z2.string().trim().max(120).optional(),
      sellerPhone: z2.string().trim().max(40).optional(),
      sellerCnic: z2.string().trim().max(30).optional(),
      isCplcClear: z2.boolean().default(false),
      cplcStatus: z2.enum(["clear", "pending", "blocked", "not_applicable"]).default("not_applicable")
    })
  ).min(1),
  newProducts: z2.array(
    z2.object({
      id: z2.string().trim().min(3).max(80).optional(),
      name: z2.string().trim().min(1).max(160),
      sku: z2.string().trim().min(1).max(80).optional()
    })
  ).optional()
});
var updateMobileUnitSchema = z2.object({
  imei: z2.string().min(14).max(20).optional(),
  modelName: z2.string().trim().min(1).max(160).optional(),
  brandName: z2.string().trim().max(80).optional(),
  phoneType: z2.enum(["iphone", "android", "keypad"]).optional(),
  ram: z2.string().trim().max(40).optional(),
  storage: z2.string().trim().max(40).optional(),
  color: z2.string().trim().max(60).optional(),
  batteryHealth: z2.number().int().min(1).max(100).nullable().optional(),
  ptaStatus: z2.enum(["PTA Approved", "Non-PTA", "JV / Locked"]).optional(),
  lotNumber: z2.string().trim().max(80).optional(),
  supplier: z2.string().trim().max(120).nullable().optional(),
  supplierPhone: z2.string().trim().max(40).nullable().optional(),
  supplierDealerId: z2.string().trim().max(80).nullable().optional(),
  supplierPurchaseId: z2.string().trim().max(80).nullable().optional(),
  shelfId: z2.string().optional(),
  purchaseCost: z2.number().nonnegative().optional(),
  sellingPrice: z2.number().nonnegative().optional(),
  status: z2.enum(["available", "sold", "returned"]).optional(),
  notes: z2.string().max(400).nullable().optional(),
  sourceType: z2.enum(["wholesale_lot", "customer_purchase"]).optional(),
  sellerName: z2.string().trim().max(120).nullable().optional(),
  sellerPhone: z2.string().trim().max(40).nullable().optional(),
  sellerCnic: z2.string().trim().max(30).nullable().optional(),
  isCplcClear: z2.boolean().optional(),
  cplcStatus: z2.enum(["clear", "pending", "blocked", "not_applicable"]).optional()
});
function unwrapPayload(body, nestedKey) {
  const raw = body && typeof body === "object" ? body : {};
  const inner = raw.data && typeof raw.data === "object" ? raw.data : raw;
  if (nestedKey && inner[nestedKey] && typeof inner[nestedKey] === "object") {
    return inner[nestedKey];
  }
  return inner;
}
async function computeDealerBalanceTx(tx, shopId, dealerId) {
  const [salesAgg] = await tx.select({ total: sql7`coalesce(sum(${sales.total}), 0)` }).from(sales).where(and7(eq7(sales.shopId, shopId), eq7(sales.dealerId, dealerId), eq7(sales.isReversed, false)));
  const [loansAgg] = await tx.select({ total: sql7`coalesce(sum(${dealerLoans.amount}), 0)` }).from(dealerLoans).where(
    and7(
      eq7(dealerLoans.shopId, shopId),
      eq7(dealerLoans.dealerId, dealerId),
      eq7(dealerLoans.isReversed, false)
    )
  );
  const [payAgg] = await tx.select({ total: sql7`coalesce(sum(${payments.amount}), 0)` }).from(payments).where(
    and7(
      eq7(payments.shopId, shopId),
      eq7(payments.dealerId, dealerId),
      eq7(payments.isReversed, false)
    )
  );
  const net = roundPKR(
    Number(salesAgg?.total || 0) + Number(loansAgg?.total || 0) - Number(payAgg?.total || 0)
  );
  return Math.max(0, net);
}
async function ensureDefaultShelfTx(tx, shopId, preferredShelfNumber = "SH-01", preferredName = "Main Counter") {
  const existing = await tx.select().from(shelves).where(eq7(shelves.shopId, shopId));
  const preferred = existing.find((s) => s.shelfNumber === preferredShelfNumber) || existing[0];
  if (preferred) return preferred;
  const newId = makeId("shf");
  await tx.insert(shelves).values({
    id: newId,
    shopId,
    shelfNumber: preferredShelfNumber,
    name: preferredName,
    description: "Default storage location",
    warehouseId: "wh-main",
    status: "active"
  }).onConflictDoNothing();
  const [resolved] = await tx.select().from(shelves).where(eq7(shelves.shopId, shopId)).limit(1);
  if (!resolved) {
    throw new Error("Unable to provision default storage shelf.");
  }
  return resolved;
}
async function restoreInventoryIncrementTx(tx, shopId, entries) {
  const aggregated = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    if (!entry.productId || !entry.shelfId || entry.quantity <= 0) continue;
    const key = `${entry.productId}::${entry.shelfId}`;
    const existing = aggregated.get(key);
    if (existing) {
      existing.quantity += entry.quantity;
    } else {
      aggregated.set(key, { ...entry });
    }
  }
  if (aggregated.size === 0) return;
  const now = /* @__PURE__ */ new Date();
  for (const entry of aggregated.values()) {
    const [loc] = await tx.select().from(inventoryLocations).where(
      and7(
        eq7(inventoryLocations.shopId, shopId),
        eq7(inventoryLocations.productId, entry.productId),
        eq7(inventoryLocations.shelfId, entry.shelfId)
      )
    ).for("update").limit(1);
    if (loc) {
      await tx.update(inventoryLocations).set({ quantity: loc.quantity + entry.quantity, updatedAt: now }).where(eq7(inventoryLocations.id, loc.id));
    } else {
      const [prodExists] = await tx.select({ id: products.id }).from(products).where(and7(eq7(products.id, entry.productId), eq7(products.shopId, shopId))).limit(1);
      const [shelfExists] = await tx.select({ id: shelves.id, shelfNumber: shelves.shelfNumber }).from(shelves).where(and7(eq7(shelves.id, entry.shelfId), eq7(shelves.shopId, shopId))).limit(1);
      if (prodExists) {
        const targetShelf = shelfExists || await ensureDefaultShelfTx(tx, shopId);
        const [fallbackLoc] = shelfExists ? [void 0] : await tx.select().from(inventoryLocations).where(
          and7(
            eq7(inventoryLocations.shopId, shopId),
            eq7(inventoryLocations.productId, entry.productId),
            eq7(inventoryLocations.shelfId, targetShelf.id)
          )
        ).for("update").limit(1);
        if (fallbackLoc) {
          await tx.update(inventoryLocations).set({ quantity: fallbackLoc.quantity + entry.quantity, updatedAt: now }).where(eq7(inventoryLocations.id, fallbackLoc.id));
        } else {
          await tx.insert(inventoryLocations).values({
            id: makeId("inv"),
            shopId,
            productId: entry.productId,
            shelfId: targetShelf.id,
            shelfNumber: targetShelf.shelfNumber,
            quantity: entry.quantity
          });
        }
      }
    }
  }
}
async function restoreSoldStockForSaleItemsTx(tx, shopId, items) {
  const incrementEntries = [];
  const unitIdsToRestore = /* @__PURE__ */ new Set();
  for (const item of items) {
    const unitIds = Array.isArray(item.mobileUnitIds) ? item.mobileUnitIds.filter(Boolean) : [];
    if (unitIds.length > 0) {
      unitIds.forEach((uid) => unitIdsToRestore.add(uid));
    } else {
      incrementEntries.push({
        productId: item.productId,
        shelfId: item.shelfId,
        shelfNumber: item.shelfNumber,
        quantity: item.quantity
      });
    }
  }
  if (unitIdsToRestore.size > 0) {
    const lockedUnits = await tx.select({
      id: mobileUnits.id,
      productId: mobileUnits.productId,
      shelfId: mobileUnits.shelfId,
      shelfNumber: mobileUnits.shelfNumber,
      status: mobileUnits.status
    }).from(mobileUnits).where(and7(eq7(mobileUnits.shopId, shopId), inArray4(mobileUnits.id, Array.from(unitIdsToRestore)))).for("update");
    for (const u of lockedUnits) {
      if (u.status === "sold") {
        incrementEntries.push({
          productId: u.productId,
          shelfId: u.shelfId,
          shelfNumber: u.shelfNumber,
          quantity: 1
        });
      }
    }
    await tx.update(mobileUnits).set({
      status: "available",
      soldSaleId: null,
      soldInvoiceNumber: null,
      soldToDealerId: null,
      soldToDealerName: null,
      soldAt: null,
      soldPrice: null
    }).where(and7(eq7(mobileUnits.shopId, shopId), inArray4(mobileUnits.id, Array.from(unitIdsToRestore))));
  }
  await restoreInventoryIncrementTx(tx, shopId, incrementEntries);
}
function reconcileTruncatedPaymentFields(paymentMethod, paymentBreakdown, referenceNumber, nextAmount) {
  if (!paymentBreakdown) return {};
  const adjustedParts = adjustPaymentBreakdownToAppliedAmount(paymentBreakdown, nextAmount);
  if (adjustedParts.length === 0) return {};
  const resolved = resolveEffectivePaymentSelection(
    paymentMethod,
    adjustedParts,
    referenceNumber || ""
  );
  return {
    paymentMethod: resolved.paymentMethod,
    paymentBreakdown: resolved.paymentBreakdown ?? null
  };
}
async function deleteSaleCascadeInTx(tx, shopId, saleRow) {
  const historyTokens = [saleRow.id, saleRow.invoiceNumber];
  const deletedPaymentIds = [];
  const items = await tx.select().from(saleItems).where(and7(eq7(saleItems.shopId, shopId), eq7(saleItems.saleId, saleRow.id)));
  if (!saleRow.isReversed) {
    await restoreSoldStockForSaleItemsTx(tx, shopId, items);
  }
  const linkedAllocs = await tx.select().from(paymentAllocations).where(and7(eq7(paymentAllocations.shopId, shopId), eq7(paymentAllocations.saleId, saleRow.id)));
  const affectedPaymentIds = Array.from(new Set(linkedAllocs.map((a) => a.paymentId)));
  if (linkedAllocs.length > 0) {
    await tx.delete(paymentAllocations).where(and7(eq7(paymentAllocations.shopId, shopId), eq7(paymentAllocations.saleId, saleRow.id)));
  }
  for (const payId of affectedPaymentIds) {
    const remainingAllocs = await tx.select().from(paymentAllocations).where(and7(eq7(paymentAllocations.shopId, shopId), eq7(paymentAllocations.paymentId, payId)));
    const [payRow] = await tx.select().from(payments).where(and7(eq7(payments.id, payId), eq7(payments.shopId, shopId))).for("update").limit(1);
    if (!payRow) continue;
    if (remainingAllocs.length === 0) {
      await tx.delete(payments).where(and7(eq7(payments.id, payId), eq7(payments.shopId, shopId)));
      deletedPaymentIds.push(payId);
      historyTokens.push(payRow.id, payRow.paymentNumber);
    } else {
      const removedSum = linkedAllocs.filter((a) => a.paymentId === payId).reduce((s, a) => s + a.amount, 0);
      const nextPayAmount = Math.max(0, roundPKR(payRow.amount - removedSum));
      if (nextPayAmount <= 0) {
        await tx.delete(paymentAllocations).where(and7(eq7(paymentAllocations.paymentId, payId), eq7(paymentAllocations.shopId, shopId)));
        await tx.delete(payments).where(and7(eq7(payments.id, payId), eq7(payments.shopId, shopId)));
        deletedPaymentIds.push(payId);
        historyTokens.push(payRow.id, payRow.paymentNumber);
      } else {
        const reconciled = reconcileTruncatedPaymentFields(
          payRow.paymentMethod,
          payRow.paymentBreakdown,
          payRow.referenceNumber,
          nextPayAmount
        );
        await tx.update(payments).set({
          amount: nextPayAmount,
          ...reconciled
        }).where(and7(eq7(payments.id, payId), eq7(payments.shopId, shopId)));
      }
    }
  }
  await tx.delete(saleItems).where(and7(eq7(saleItems.shopId, shopId), eq7(saleItems.saleId, saleRow.id)));
  await tx.delete(sales).where(and7(eq7(sales.id, saleRow.id), eq7(sales.shopId, shopId)));
  return { deletedPaymentIds, historyTokens };
}
async function computeDayCashFiguresTx(tx, shopId, businessDate) {
  const datePrefix = `${businessDate}%`;
  const [payRows, loanRows, supPayRows, expRows, ownerRows] = await Promise.all([
    tx.select({
      amount: payments.amount,
      paymentMethod: payments.paymentMethod,
      paymentBreakdown: payments.paymentBreakdown,
      referenceNumber: payments.referenceNumber,
      receivedAt: payments.receivedAt,
      isReversed: payments.isReversed
    }).from(payments).where(
      and7(
        eq7(payments.shopId, shopId),
        eq7(payments.isReversed, false),
        sql7`${payments.receivedAt} LIKE ${datePrefix}`
      )
    ),
    tx.select({
      amount: dealerLoans.amount,
      paymentMethod: dealerLoans.paymentMethod,
      givenAt: dealerLoans.givenAt,
      isReversed: dealerLoans.isReversed
    }).from(dealerLoans).where(
      and7(
        eq7(dealerLoans.shopId, shopId),
        eq7(dealerLoans.isReversed, false),
        sql7`${dealerLoans.givenAt} LIKE ${datePrefix}`
      )
    ),
    tx.select({
      amount: supplierPayments.amount,
      paymentMethod: supplierPayments.paymentMethod,
      paymentBreakdown: supplierPayments.paymentBreakdown,
      cashSource: supplierPayments.cashSource,
      paidAt: supplierPayments.paidAt,
      isReversed: supplierPayments.isReversed
    }).from(supplierPayments).where(
      and7(
        eq7(supplierPayments.shopId, shopId),
        eq7(supplierPayments.isReversed, false),
        sql7`${supplierPayments.paidAt} LIKE ${datePrefix}`
      )
    ),
    tx.select({
      amount: expenses.amount,
      paymentMethod: expenses.paymentMethod,
      expenseDate: expenses.expenseDate
    }).from(expenses).where(
      and7(
        eq7(expenses.shopId, shopId),
        eq7(expenses.isReversed, false),
        eq7(expenses.expenseDate, businessDate)
      )
    ),
    tx.select({
      amount: ownerCapitalEntries.amount,
      paymentMethod: ownerCapitalEntries.paymentMethod,
      entryType: ownerCapitalEntries.entryType,
      entryDate: ownerCapitalEntries.entryDate
    }).from(ownerCapitalEntries).where(
      and7(
        eq7(ownerCapitalEntries.shopId, shopId),
        eq7(ownerCapitalEntries.isReversed, false),
        eq7(ownerCapitalEntries.entryDate, businessDate)
      )
    )
  ]);
  const breakdown = computeDayCashBreakdown({
    businessDate,
    payments: payRows.map((p) => ({
      amount: Number(p.amount || 0),
      paymentMethod: p.paymentMethod,
      paymentBreakdown: p.paymentBreakdown ?? void 0,
      referenceNumber: p.referenceNumber,
      receivedAt: p.receivedAt,
      isReversed: p.isReversed
    })),
    dealerLoans: loanRows.map((l) => ({
      amount: Number(l.amount || 0),
      paymentMethod: l.paymentMethod,
      givenAt: l.givenAt,
      isReversed: l.isReversed
    })),
    supplierPayments: supPayRows.map((sp) => ({
      amount: Number(sp.amount || 0),
      paymentMethod: sp.paymentMethod,
      paymentBreakdown: sp.paymentBreakdown ?? void 0,
      cashSource: sp.cashSource,
      paidAt: sp.paidAt,
      isReversed: sp.isReversed
    }))
  });
  let standaloneCashExpenses = 0;
  for (const e of expRows) {
    if (e.expenseDate !== businessDate) continue;
    if (e.paymentMethod === "Cash") {
      standaloneCashExpenses += Number(e.amount || 0);
    }
  }
  let ownerCashAdded = 0;
  let ownerDrawingsCash = 0;
  for (const o of ownerRows) {
    if (o.entryDate !== businessDate) continue;
    if (o.paymentMethod !== "Cash") continue;
    if (o.entryType === "deposit") ownerCashAdded += Number(o.amount || 0);
    else if (o.entryType === "withdrawal") ownerDrawingsCash += Number(o.amount || 0);
  }
  return {
    cashSalesTotal: breakdown.cashSalesTotal,
    cashPaymentsReceived: breakdown.cashPaymentsReceived,
    cashLoansGiven: breakdown.cashLoansGiven,
    cashSupplierPayments: breakdown.cashSupplierPayments,
    standaloneCashExpenses,
    ownerCashAdded,
    ownerDrawingsCash
  };
}
async function resolveUniqueDocumentNumber(params) {
  let seq = Math.max(0, Math.floor(params.baseSeq)) + 1;
  const escapedPrefix = params.prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const seqRegex = new RegExp(`^${escapedPrefix}-(\\d+)$`);
  const trimmed = typeof params.candidateNumber === "string" ? params.candidateNumber.trim() : "";
  if (trimmed) {
    const existing = await params.tx.select({ val: params.numberCol }).from(params.table).where(and7(eq7(params.shopIdCol, params.shopId), eq7(params.numberCol, trimmed))).limit(1);
    if (existing.length === 0) {
      const match = trimmed.match(seqRegex);
      const parsedSuffix = match ? Number(match[1]) : 0;
      return {
        docNumber: trimmed,
        nextSeq: Math.max(seq, Number.isFinite(parsedSuffix) ? parsedSuffix : 0)
      };
    }
  }
  for (let attempt = 0; attempt < 1e3; attempt += 1) {
    const candidate = `${params.prefix}-${seq}`;
    const existing = await params.tx.select({ val: params.numberCol }).from(params.table).where(and7(eq7(params.shopIdCol, params.shopId), eq7(params.numberCol, candidate))).limit(1);
    if (existing.length === 0) {
      return { docNumber: candidate, nextSeq: seq };
    }
    seq += 1;
  }
  return {
    docNumber: `${params.prefix}-${seq}-${Date.now().toString(36).slice(-4)}`,
    nextSeq: seq
  };
}

// src/server/routes/commerce/salesPaymentsRoutes.ts
var salesPaymentsRouter = Router4();
salesPaymentsRouter.get(
  "/sales",
  requireFeature("sales.history"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const saleRows = await db.select().from(sales).where(eq8(sales.shopId, ctx.shopId)).orderBy(desc4(sales.createdAtTs)).limit(500);
      const saleIds = saleRows.map((s) => s.id);
      const itemRows = saleIds.length > 0 ? await db.select().from(saleItems).where(and8(eq8(saleItems.shopId, ctx.shopId), inArray5(saleItems.saleId, saleIds))) : [];
      const bySale = /* @__PURE__ */ new Map();
      for (const it of itemRows) {
        const list = bySale.get(it.saleId) || [];
        list.push(it);
        bySale.set(it.saleId, list);
      }
      return res.json({
        sales: saleRows.map((s) => ({
          ...s,
          customerName: s.customerName || void 0,
          customerPhone: s.customerPhone || void 0,
          paymentBreakdown: s.paymentBreakdown ?? void 0,
          subtotal: Number(s.subtotal),
          discount: Number(s.discount),
          total: Number(s.total),
          amountPaid: Number(s.amountPaid),
          outstandingAmount: Number(s.outstandingAmount),
          items: (bySale.get(s.id) || []).map((it) => ({
            ...it,
            unitPrice: Number(it.unitPrice),
            discount: Number(it.discount),
            lineTotal: Number(it.lineTotal),
            imeis: it.imeisSnapshot ?? void 0
          }))
        }))
      });
    } catch (err) {
      console.error("Failed to list sales:", err);
      return res.status(500).json({ error: "Unable to load sales." });
    }
  }
);
salesPaymentsRouter.post(
  "/sales",
  requireFeature("pos.checkout"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    const idempotencyKey = extractIdempotencyKey(req);
    const rawEnvelope = req.body && typeof req.body === "object" ? req.body.data && typeof req.body.data === "object" ? req.body.data : req.body : {};
    const unwrapped = unwrapPayload(req.body, "sale");
    const rawPayload = rawEnvelope.upfrontPayment && !unwrapped.upfrontPayment ? { ...unwrapped, upfrontPayment: rawEnvelope.upfrontPayment } : unwrapped;
    const parsed = createSaleSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid sale payload.",
        details: parsed.error.issues[0]?.message
      });
    }
    try {
      await ensureRuntimeSchema();
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/sales",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const [shopRow] = await tx.select().from(shops).where(eq8(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) throw new Error("Shop workspace not found.");
          const [dealerRow] = await tx.select().from(dealers).where(and8(eq8(dealers.id, input.dealerId), eq8(dealers.shopId, ctx.shopId))).limit(1);
          if (!dealerRow) {
            return { status: 400, body: { error: "Selected dealer does not exist in this shop." } };
          }
          if (!dealerRow.isWalkIn) {
            const dealerGuard = getFeatureRestriction(ctx.resolvedFeatures, "dealers.directory");
            if (dealerGuard) return dealerGuard;
          } else if (input.customerName?.trim() || input.customerPhone?.trim()) {
            const walkinGuard = getFeatureRestriction(
              ctx.resolvedFeatures,
              "pos.walkin_customer_capture"
            );
            if (walkinGuard) return walkinGuard;
          }
          if (input.discount > 0 || input.items.some((item) => item.discount > 0)) {
            const discountGuard = getFeatureRestriction(ctx.resolvedFeatures, "pos.invoice_discounts");
            if (discountGuard) return discountGuard;
          }
          if (input.items.some((item) => item.unit === "dozen" || item.unit === "carton")) {
            const pkgGuard = getFeatureRestriction(
              ctx.resolvedFeatures,
              "inventory.wholesale_packaging"
            );
            if (pkgGuard) return pkgGuard;
          }
          const rawBreakdownParts = normalizePaymentBreakdown(input.paymentBreakdown);
          const tenderedAmount = rawBreakdownParts.length > 0 ? Math.max(Number(input.amountPaid || 0), sumPaymentBreakdown(rawBreakdownParts)) : input.amountPaid;
          const authoritative = computeAuthoritativeSaleTotals(
            input.items.map((item) => ({
              quantity: item.quantity,
              unitCount: item.unitCount,
              unitPrice: item.unitPrice,
              discount: item.discount,
              mobileUnitIds: item.mobileUnitIds
            })),
            input.discount,
            tenderedAmount
          );
          const recomputedSubtotal = authoritative.subtotal;
          const cleanDiscount = authoritative.discount;
          const cleanTotal = authoritative.total;
          const cleanAmountPaid = authoritative.amountPaid;
          const changeDue = authoritative.changeDue;
          const cleanOutstanding = authoritative.outstandingAmount;
          if (cleanAmountPaid > 0 && (input.paymentMethod === "Split" || rawBreakdownParts.length > 0)) {
            if (rawBreakdownParts.length === 0) {
              return {
                status: 400,
                body: { error: "Split payment requires at least one non-zero payment mode entry." }
              };
            }
            if (sumPaymentBreakdown(rawBreakdownParts) < cleanAmountPaid) {
              return {
                status: 400,
                body: { error: "Split payment breakdown total cannot be less than amount paid." }
              };
            }
          }
          const adjustedBreakdown = cleanAmountPaid > 0 && rawBreakdownParts.length > 0 ? adjustPaymentBreakdownToAppliedAmount(rawBreakdownParts, cleanAmountPaid) : [];
          const resolvedSaleTender = cleanAmountPaid > 0 ? resolveEffectivePaymentSelection(input.paymentMethod, adjustedBreakdown) : {
            paymentMethod: input.paymentMethod === "Split" ? "Credit" : input.paymentMethod,
            paymentBreakdown: void 0,
            referenceNumber: ""
          };
          const effectiveSalePaymentMethod = resolvedSaleTender.paymentMethod;
          const effectiveSaleBreakdown = resolvedSaleTender.paymentBreakdown;
          if (cleanOutstanding > 0 || effectiveSalePaymentMethod === "Credit") {
            const creditGuard = getFeatureRestriction(ctx.resolvedFeatures, "dealers.credit_ledger");
            if (creditGuard) return creditGuard;
          }
          const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId)));
          const shopProductRows = await tx.select().from(products).where(and8(eq8(products.shopId, ctx.shopId), inArray5(products.id, uniqueProductIds)));
          const productById = new Map(shopProductRows.map((p) => [p.id, p]));
          const requestedUnitIds = /* @__PURE__ */ new Set();
          const lockedMobileMap = /* @__PURE__ */ new Map();
          for (const item of input.items) {
            const prod = productById.get(item.productId);
            if (!prod) {
              return { status: 400, body: { error: `Product ${item.productName} does not exist in this shop.` } };
            }
            const unitIds = item.mobileUnitIds || [];
            if (prod.trackingType === "serialized") {
              const mobileGuard = getFeatureRestriction(
                ctx.resolvedFeatures,
                "mobiles.imei_inventory"
              );
              if (mobileGuard) return mobileGuard;
            } else {
              const catalogGuard = getFeatureRestriction(
                ctx.resolvedFeatures,
                "inventory.products_catalog"
              );
              if (catalogGuard) return catalogGuard;
            }
            if (prod.trackingType === "serialized") {
              if (unitIds.length === 0) {
                return {
                  status: 400,
                  body: { error: `Serialized phone "${prod.name}" requires exact IMEI unit selection.` }
                };
              }
              if (item.quantity !== unitIds.length) {
                return {
                  status: 400,
                  body: {
                    error: `Quantity mismatch for "${prod.name}": quantity (${item.quantity}) must match selected IMEI count (${unitIds.length}).`
                  }
                };
              }
            } else if (unitIds.length > 0) {
              return {
                status: 400,
                body: { error: `Quantity-tracked accessory "${prod.name}" cannot attach serialized IMEI IDs.` }
              };
            }
            for (const uid of unitIds) {
              if (requestedUnitIds.has(uid)) {
                return { status: 400, body: { error: "Duplicate serialized IMEI in cart." } };
              }
              requestedUnitIds.add(uid);
            }
          }
          if (requestedUnitIds.size > 0) {
            const lockedUnits = await tx.select().from(mobileUnits).where(
              and8(
                eq8(mobileUnits.shopId, ctx.shopId),
                inArray5(mobileUnits.id, Array.from(requestedUnitIds))
              )
            ).for("update");
            for (const u of lockedUnits) lockedMobileMap.set(u.id, u);
            for (const item of input.items) {
              for (const uid of item.mobileUnitIds || []) {
                const unit = lockedMobileMap.get(uid);
                if (!unit) {
                  return { status: 400, body: { error: `Serialized phone unit ${uid} was not found.` } };
                }
                if (unit.productId !== item.productId) {
                  return {
                    status: 400,
                    body: { error: `IMEI ${unit.imei} does not belong to product "${item.productName}".` }
                  };
                }
                if (unit.status !== "available") {
                  return {
                    status: 409,
                    body: {
                      error: `IMEI ${unit.imei} (${unit.modelName}) is already ${unit.status.toUpperCase()}.`
                    }
                  };
                }
              }
            }
          }
          const shelfDeductions = /* @__PURE__ */ new Map();
          for (let idx = 0; idx < input.items.length; idx++) {
            const item = input.items[idx];
            const authLine = authoritative.lines[idx];
            if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
              for (const uid of item.mobileUnitIds) {
                const unit = lockedMobileMap.get(uid);
                const k = `${unit.productId}::${unit.shelfId}`;
                const prev = shelfDeductions.get(k);
                if (prev) prev.qty += 1;
                else {
                  shelfDeductions.set(k, {
                    productId: unit.productId,
                    shelfId: unit.shelfId,
                    productName: item.productName,
                    shelfNumber: unit.shelfNumber,
                    qty: 1,
                    isSerialized: true
                  });
                }
              }
            } else {
              const k = `${item.productId}::${item.shelfId}`;
              const prev = shelfDeductions.get(k);
              if (prev) prev.qty += authLine.stockQuantity;
              else {
                shelfDeductions.set(k, {
                  productId: item.productId,
                  shelfId: item.shelfId,
                  productName: item.productName,
                  shelfNumber: item.shelfNumber,
                  qty: authLine.stockQuantity,
                  isSerialized: false
                });
              }
            }
          }
          const allowNeg = Boolean(shopRow.creditPolicy?.allowNegativeInventory);
          const sortedShelfDeductions = Array.from(shelfDeductions.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([, val]) => val);
          for (const ded of sortedShelfDeductions) {
            const [loc] = await tx.select().from(inventoryLocations).where(
              and8(
                eq8(inventoryLocations.shopId, ctx.shopId),
                eq8(inventoryLocations.productId, ded.productId),
                eq8(inventoryLocations.shelfId, ded.shelfId)
              )
            ).for("update").limit(1);
            if (!ded.isSerialized && !allowNeg) {
              const available = loc ? loc.quantity : 0;
              if (available < ded.qty) {
                return {
                  status: 400,
                  body: {
                    error: `Insufficient stock for ${ded.productName} on ${ded.shelfNumber}. Available: ${available}, Requested: ${ded.qty}.`
                  }
                };
              }
            }
          }
          const limit = Number(dealerRow.creditLimit || 0);
          let currentBalance = 0;
          let projectedBalance = cleanOutstanding;
          if (!dealerRow.isWalkIn && cleanOutstanding > 0 && limit > 0) {
            currentBalance = await computeDealerBalanceTx(tx, ctx.shopId, dealerRow.id);
            projectedBalance = currentBalance + cleanOutstanding;
            if (projectedBalance > limit) {
              if (shopRow.creditPolicy?.creditExceededBehavior === "block" && !canOverrideCreditLimit(ctx)) {
                return {
                  status: 403,
                  body: {
                    error: `Credit limit exceeded (Rs. ${projectedBalance.toLocaleString()} / Rs. ${limit.toLocaleString()}). Manager or Owner approval required.`
                  }
                };
              }
            }
          }
          const nextInvoiceSeq = shopRow.invoiceSeq + 1;
          const nextPaymentSeq = cleanAmountPaid > 0 ? shopRow.paymentSeq + 1 : shopRow.paymentSeq;
          await tx.update(shops).set({ invoiceSeq: nextInvoiceSeq, paymentSeq: nextPaymentSeq, updatedAt: /* @__PURE__ */ new Date() }).where(eq8(shops.id, ctx.shopId));
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = resolveBusinessTimestamp(input.createdAt, now);
          const timestampFull = formatServerTimestamp(now, true);
          let saleId = makeId("sal");
          if (input.id) {
            const existingSaleId = await tx.select({ id: sales.id }).from(sales).where(eq8(sales.id, input.id)).limit(1);
            if (existingSaleId.length === 0) saleId = input.id;
          }
          const invoiceNumber = `INV-${nextInvoiceSeq}`;
          const saleStatus = cleanAmountPaid >= cleanTotal ? "paid" : cleanAmountPaid > 0 ? "partial" : "outstanding";
          const cleanCustomerName = input.customerName?.trim() || null;
          const cleanCustomerPhone = input.customerPhone?.trim() || null;
          const buyerDisplay = cleanCustomerName ? cleanCustomerPhone ? `${cleanCustomerName} (${cleanCustomerPhone})` : cleanCustomerName : cleanCustomerPhone ? `${dealerRow.businessName} (${cleanCustomerPhone})` : dealerRow.businessName;
          await tx.insert(sales).values({
            id: saleId,
            shopId: ctx.shopId,
            invoiceNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            customerName: cleanCustomerName,
            customerPhone: cleanCustomerPhone,
            employeeId: authUser.id,
            employeeName: authUser.name,
            createdAt: timestamp2,
            subtotal: recomputedSubtotal,
            discount: cleanDiscount,
            total: cleanTotal,
            amountPaid: cleanAmountPaid,
            outstandingAmount: cleanOutstanding,
            paymentMethod: effectiveSalePaymentMethod,
            paymentBreakdown: effectiveSaleBreakdown ?? null,
            status: saleStatus,
            notes: input.notes || null,
            idempotencyKey: idempotencyKey || makeId("idem"),
            isReversed: false
          });
          const insertedItems = [];
          const saleItemRowsToInsert = [];
          const mobileUnitUpdates = [];
          for (let idx = 0; idx < input.items.length; idx++) {
            const item = input.items[idx];
            const authLine = authoritative.lines[idx];
            const itemId = makeId("sli");
            const imeiSnapshots = item.mobileUnitIds && item.mobileUnitIds.length > 0 ? item.mobileUnitIds.map((uid) => lockedMobileMap.get(uid)).filter((u) => Boolean(u)).map((u) => ({
              unitId: u.id,
              imei: u.imei,
              phoneType: u.phoneType || "iphone",
              brandName: u.brandName,
              ram: u.ram,
              storage: u.storage,
              color: u.color,
              batteryHealth: u.batteryHealth,
              ptaStatus: u.ptaStatus,
              lotNumber: u.lotNumber
            })) : void 0;
            saleItemRowsToInsert.push({
              id: itemId,
              shopId: ctx.shopId,
              saleId,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              shelfId: item.shelfId,
              shelfNumber: item.shelfNumber,
              quantity: authLine.stockQuantity,
              unit: item.unit || null,
              unitCount: authLine.billingCount,
              unitPrice: authLine.unitPrice,
              discount: authLine.discount,
              lineTotal: authLine.lineTotal,
              mobileUnitIds: item.mobileUnitIds || null,
              imeisSnapshot: imeiSnapshots || null
            });
            insertedItems.push({
              id: itemId,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              shelfId: item.shelfId,
              shelfNumber: item.shelfNumber,
              quantity: authLine.stockQuantity,
              unit: item.unit,
              unitCount: authLine.billingCount,
              unitPrice: authLine.unitPrice,
              discount: authLine.discount,
              lineTotal: authLine.lineTotal,
              mobileUnitIds: item.mobileUnitIds,
              imeis: imeiSnapshots
            });
            if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
              const perUnitPrice = roundPKR(authLine.lineTotal / Math.max(1, item.mobileUnitIds.length));
              mobileUnitUpdates.push({ unitIds: item.mobileUnitIds, perUnitPrice });
            }
          }
          if (saleItemRowsToInsert.length > 0) {
            await tx.insert(saleItems).values(saleItemRowsToInsert);
          }
          for (const upd of mobileUnitUpdates) {
            await tx.update(mobileUnits).set({
              status: "sold",
              soldSaleId: saleId,
              soldInvoiceNumber: invoiceNumber,
              soldToDealerId: dealerRow.id,
              soldToDealerName: buyerDisplay,
              soldAt: timestamp2,
              soldPrice: upd.perUnitPrice
            }).where(
              and8(
                eq8(mobileUnits.shopId, ctx.shopId),
                inArray5(mobileUnits.id, upd.unitIds)
              )
            );
          }
          for (const ded of sortedShelfDeductions) {
            await tx.update(inventoryLocations).set({
              quantity: sql8`greatest(0, ${inventoryLocations.quantity} - ${ded.qty})`,
              updatedAt: now
            }).where(
              and8(
                eq8(inventoryLocations.shopId, ctx.shopId),
                eq8(inventoryLocations.productId, ded.productId),
                eq8(inventoryLocations.shelfId, ded.shelfId)
              )
            );
          }
          for (const prod of productById.values()) {
            const [remAgg] = await tx.select({ total: sql8`coalesce(sum(${inventoryLocations.quantity}), 0)` }).from(inventoryLocations).where(
              and8(
                eq8(inventoryLocations.shopId, ctx.shopId),
                eq8(inventoryLocations.productId, prod.id)
              )
            );
            const remaining = Number(remAgg?.total || 0);
            if (remaining <= prod.minStockLevel) {
              await tx.insert(notifications).values({
                id: makeId("ntf"),
                shopId: ctx.shopId,
                type: "low_stock",
                title: "Low Stock Alert",
                message: `${prod.name} is low on stock (${remaining} remaining, Min: ${prod.minStockLevel})`,
                linkUrl: prod.trackingType === "serialized" ? "/inventory/mobiles" : "/products",
                timestamp: timestamp2,
                read: false,
                severity: "warning"
              });
            }
          }
          let upfrontPayment = null;
          if (cleanAmountPaid > 0) {
            const candidatePayId = input.upfrontPayment?.id || input.upfrontPaymentId;
            let paymentId = makeId("pay");
            if (candidatePayId) {
              const dupPay = await tx.select({ id: payments.id }).from(payments).where(eq8(payments.id, candidatePayId)).limit(1);
              if (dupPay.length === 0) paymentId = candidatePayId;
            }
            const paymentNumber = `PAY-${nextPaymentSeq}`;
            const method = effectiveSalePaymentMethod === "Credit" ? "Cash" : effectiveSalePaymentMethod;
            await tx.insert(payments).values({
              id: paymentId,
              shopId: ctx.shopId,
              paymentNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanAmountPaid,
              paymentMethod: method,
              paymentBreakdown: effectiveSaleBreakdown ?? null,
              referenceNumber: `INV-DEPOSIT-${invoiceNumber}`,
              receivedById: authUser.id,
              receivedByName: authUser.name,
              receivedAt: timestamp2,
              notes: `Upfront payment for ${invoiceNumber}`,
              idempotencyKey: `${idempotencyKey || saleId}_pay`,
              isReversed: false
            });
            await tx.insert(paymentAllocations).values({
              id: makeId("pal"),
              shopId: ctx.shopId,
              paymentId,
              saleId,
              invoiceNumber,
              amount: cleanAmountPaid
            });
            upfrontPayment = {
              id: paymentId,
              paymentNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanAmountPaid,
              paymentMethod: method,
              paymentBreakdown: effectiveSaleBreakdown,
              referenceNumber: `INV-DEPOSIT-${invoiceNumber}`,
              receivedAt: timestamp2
            };
          }
          if (limit > 0 && projectedBalance > limit) {
            await tx.insert(notifications).values({
              id: makeId("ntf"),
              shopId: ctx.shopId,
              type: "credit_limit",
              title: "Credit Limit Alert",
              message: `${dealerRow.businessName} exceeded credit limit (Rs. ${projectedBalance.toLocaleString()} / Rs. ${limit.toLocaleString()})`,
              linkUrl: `/dealers/${dealerRow.id}`,
              timestamp: timestamp2,
              read: false,
              severity: "danger"
            });
          }
          const imeiNote = requestedUnitIds.size > 0 ? ` [${requestedUnitIds.size} IMEI unit(s) sold]` : "";
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "Sale",
            entityId: invoiceNumber,
            summary: `Created Sale #${invoiceNumber} for ${buyerDisplay}, Total: Rs. ${cleanTotal.toLocaleString()}, Paid: Rs. ${cleanAmountPaid.toLocaleString()}${imeiNote}`,
            beforeState: `Outstanding: Rs. ${currentBalance.toLocaleString()}`,
            afterState: `New Outstanding: Rs. ${projectedBalance.toLocaleString()}`
          });
          return {
            status: 201,
            body: {
              sale: {
                id: saleId,
                invoiceNumber,
                dealerId: dealerRow.id,
                dealerName: dealerRow.businessName,
                customerName: cleanCustomerName || void 0,
                customerPhone: cleanCustomerPhone || void 0,
                employeeId: authUser.id,
                employeeName: authUser.name,
                createdAt: timestamp2,
                items: insertedItems,
                subtotal: recomputedSubtotal,
                discount: cleanDiscount,
                total: cleanTotal,
                amountPaid: cleanAmountPaid,
                outstandingAmount: cleanOutstanding,
                paymentMethod: effectiveSalePaymentMethod,
                paymentBreakdown: effectiveSaleBreakdown,
                status: saleStatus,
                notes: input.notes,
                syncStatus: "synced"
              },
              changeDue,
              upfrontPayment
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to create sale:", err);
      return res.status(500).json({ error: "Unable to save sale invoice." });
    }
  }
);
salesPaymentsRouter.get(
  "/payments",
  requireFeature("payments.receipts"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const rows = await db.select().from(payments).where(eq8(payments.shopId, ctx.shopId)).orderBy(desc4(payments.createdAtTs)).limit(500);
      return res.json({
        payments: rows.map((p) => ({
          ...p,
          amount: Number(p.amount),
          paymentBreakdown: p.paymentBreakdown ?? void 0
        }))
      });
    } catch (err) {
      console.error("Failed to list payments:", err);
      return res.status(500).json({ error: "Unable to load payments." });
    }
  }
);
salesPaymentsRouter.post(
  "/payments",
  requireFeature("payments.receipts"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canReceivePayments(ctx)) {
      return res.status(403).json({ error: "Permission denied: Cannot record dealer payments." });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, "payment");
    const parsed = createPaymentSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid payment payload." });
    }
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/payments",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          if (cleanAmount <= 0) {
            return { status: 400, body: { error: "Payment amount must be greater than zero." } };
          }
          const rawPayBreakdown = normalizePaymentBreakdown(input.paymentBreakdown);
          if (input.paymentMethod === "Split" || rawPayBreakdown.length > 0) {
            if (rawPayBreakdown.length === 0) {
              return {
                status: 400,
                body: { error: "Split payment requires at least one payment mode amount." }
              };
            }
            if (sumPaymentBreakdown(rawPayBreakdown) !== cleanAmount) {
              return {
                status: 400,
                body: {
                  error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawPayBreakdown).toLocaleString()}) must equal payment amount (Rs. ${cleanAmount.toLocaleString()}).`
                }
              };
            }
          }
          const resolvedPay = resolveEffectivePaymentSelection(
            input.paymentMethod,
            rawPayBreakdown,
            input.referenceNumber
          );
          const [shopRow] = await tx.select().from(shops).where(eq8(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) throw new Error("Shop workspace not found.");
          const [dealerRow] = await tx.select().from(dealers).where(and8(eq8(dealers.id, input.dealerId), eq8(dealers.shopId, ctx.shopId))).limit(1);
          if (!dealerRow) {
            return { status: 400, body: { error: "Selected dealer does not exist." } };
          }
          const seenSaleIds = /* @__PURE__ */ new Set();
          let allocatedSum = 0;
          const lockedAllocSales = [];
          for (const alloc of input.allocations) {
            const allocAmt = roundPKR(alloc.amount);
            if (allocAmt <= 0) {
              return { status: 400, body: { error: "Each invoice allocation must be greater than zero." } };
            }
            if (seenSaleIds.has(alloc.saleId)) {
              return { status: 400, body: { error: `Duplicate allocation for invoice ${alloc.invoiceNumber}.` } };
            }
            seenSaleIds.add(alloc.saleId);
            allocatedSum += allocAmt;
            const [saleRow] = await tx.select().from(sales).where(and8(eq8(sales.id, alloc.saleId), eq8(sales.shopId, ctx.shopId))).for("update").limit(1);
            if (!saleRow) {
              return { status: 404, body: { error: `Allocated invoice ${alloc.invoiceNumber} was not found.` } };
            }
            if (saleRow.dealerId !== dealerRow.id) {
              return {
                status: 400,
                body: { error: `Invoice ${saleRow.invoiceNumber} does not belong to ${dealerRow.businessName}.` }
              };
            }
            if (saleRow.isReversed) {
              return {
                status: 409,
                body: { error: `Cannot allocate payment to reversed invoice ${saleRow.invoiceNumber}.` }
              };
            }
            if (allocAmt > Number(saleRow.outstandingAmount)) {
              return {
                status: 400,
                body: {
                  error: `Allocation for ${saleRow.invoiceNumber} (Rs. ${allocAmt.toLocaleString()}) exceeds its remaining balance (Rs. ${Number(saleRow.outstandingAmount).toLocaleString()}).`
                }
              };
            }
            lockedAllocSales.push({ saleRow, allocAmt });
          }
          if (allocatedSum > cleanAmount) {
            return {
              status: 400,
              body: {
                error: `Total invoice allocations (Rs. ${allocatedSum.toLocaleString()}) exceed payment amount (Rs. ${cleanAmount.toLocaleString()}).`
              }
            };
          }
          const nextPaymentSeq = shopRow.paymentSeq + 1;
          await tx.update(shops).set({ paymentSeq: nextPaymentSeq, updatedAt: /* @__PURE__ */ new Date() }).where(eq8(shops.id, ctx.shopId));
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = resolveBusinessTimestamp(input.receivedAt, now);
          let paymentId = makeId("pay");
          if (input.id) {
            const existingPayId = await tx.select({ id: payments.id }).from(payments).where(eq8(payments.id, input.id)).limit(1);
            if (existingPayId.length === 0) paymentId = input.id;
          }
          const paymentNumber = `PAY-${nextPaymentSeq}`;
          await tx.insert(payments).values({
            id: paymentId,
            shopId: ctx.shopId,
            paymentNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanAmount,
            paymentMethod: resolvedPay.paymentMethod,
            paymentBreakdown: resolvedPay.paymentBreakdown ?? null,
            referenceNumber: resolvedPay.referenceNumber,
            receivedById: authUser.id,
            receivedByName: authUser.name,
            receivedAt: timestamp2,
            notes: input.notes,
            idempotencyKey: idempotencyKey || makeId("idem"),
            isReversed: false
          });
          for (const { saleRow, allocAmt } of lockedAllocSales) {
            await tx.insert(paymentAllocations).values({
              id: makeId("pal"),
              shopId: ctx.shopId,
              paymentId,
              saleId: saleRow.id,
              invoiceNumber: saleRow.invoiceNumber,
              amount: allocAmt
            });
            const newPaid = Math.min(Number(saleRow.total), Number(saleRow.amountPaid) + allocAmt);
            const newOut = Math.max(0, Number(saleRow.total) - newPaid);
            const nextStatus = newOut === 0 ? "paid" : newPaid > 0 ? "partial" : "outstanding";
            await tx.update(sales).set({ amountPaid: newPaid, outstandingAmount: newOut, status: nextStatus }).where(eq8(sales.id, saleRow.id));
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "Payment",
            entityId: paymentNumber,
            summary: `Recorded Payment #${paymentNumber} of Rs. ${cleanAmount.toLocaleString()} from ${dealerRow.businessName} via ${formatPaymentBreakdownDetail(resolvedPay.paymentMethod, resolvedPay.paymentBreakdown)}`
          });
          return {
            status: 201,
            body: {
              payment: {
                id: paymentId,
                paymentNumber,
                dealerId: dealerRow.id,
                dealerName: dealerRow.businessName,
                amount: cleanAmount,
                paymentMethod: resolvedPay.paymentMethod,
                paymentBreakdown: resolvedPay.paymentBreakdown,
                referenceNumber: resolvedPay.referenceNumber,
                receivedById: authUser.id,
                receivedByName: authUser.name,
                receivedAt: timestamp2,
                notes: input.notes,
                allocations: input.allocations,
                syncStatus: "synced"
              }
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to record payment:", err);
      return res.status(500).json({ error: "Unable to record payment." });
    }
  }
);
salesPaymentsRouter.get(
  "/loans",
  requireFeature("dealers.cash_loans"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const rows = await db.select().from(dealerLoans).where(eq8(dealerLoans.shopId, ctx.shopId)).orderBy(desc4(dealerLoans.createdAtTs)).limit(500);
      return res.json({
        loans: rows.map((l) => ({ ...l, amount: Number(l.amount) }))
      });
    } catch (err) {
      console.error("Failed to list loans:", err);
      return res.status(500).json({ error: "Unable to load dealer cash loans." });
    }
  }
);
salesPaymentsRouter.post(
  "/loans",
  requireFeature("dealers.cash_loans"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canDisburseLoans(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Disbursing dealer cash loans requires Manager or Owner privileges." });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, "loan");
    const parsed = createLoanSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid cash loan payload." });
    }
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/loans",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          const [shopRow] = await tx.select().from(shops).where(eq8(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) throw new Error("Shop workspace not found.");
          const [dealerRow] = await tx.select().from(dealers).where(and8(eq8(dealers.id, input.dealerId), eq8(dealers.shopId, ctx.shopId))).limit(1);
          if (!dealerRow || dealerRow.isWalkIn) {
            return { status: 400, body: { error: "Cash loans can only be given to registered dealers." } };
          }
          const balanceBefore = await computeDealerBalanceTx(tx, ctx.shopId, dealerRow.id);
          const balanceAfter = balanceBefore + cleanAmount;
          const limit = Number(dealerRow.creditLimit || 0);
          if (limit > 0 && balanceAfter > limit && shopRow.creditPolicy?.creditExceededBehavior === "block" && !canOverrideCreditLimit(ctx)) {
            return {
              status: 403,
              body: {
                error: `Cash loan would exceed credit limit (Rs. ${balanceAfter.toLocaleString()} / Rs. ${limit.toLocaleString()}).`
              }
            };
          }
          const nextLoanSeq = shopRow.loanSeq + 1;
          await tx.update(shops).set({ loanSeq: nextLoanSeq, updatedAt: /* @__PURE__ */ new Date() }).where(eq8(shops.id, ctx.shopId));
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = resolveBusinessTimestamp(input.givenAt, now);
          let loanId = makeId("ln");
          if (input.id) {
            const existingLoanId = await tx.select({ id: dealerLoans.id }).from(dealerLoans).where(eq8(dealerLoans.id, input.id)).limit(1);
            if (existingLoanId.length === 0) loanId = input.id;
          }
          const loanNumber = `LN-${nextLoanSeq}`;
          const loanKey = idempotencyKey || makeId("idem");
          await tx.insert(dealerLoans).values({
            id: loanId,
            shopId: ctx.shopId,
            loanNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanAmount,
            paymentMethod: input.paymentMethod,
            referenceNumber: input.referenceNumber,
            dueDate: input.dueDate || null,
            notes: input.notes,
            givenById: authUser.id,
            givenByName: authUser.name,
            givenAt: timestamp2,
            idempotencyKey: loanKey,
            isReversed: false
          });
          if (limit > 0 && balanceAfter > limit) {
            await tx.insert(notifications).values({
              id: makeId("ntf"),
              shopId: ctx.shopId,
              type: "credit_limit",
              title: "Credit Limit Alert",
              message: `${dealerRow.businessName} balance reached Rs. ${balanceAfter.toLocaleString()} after Loan ${loanNumber} (Limit: Rs. ${limit.toLocaleString()})`,
              linkUrl: `/dealers/${dealerRow.id}`,
              timestamp: timestamp2,
              read: false,
              severity: "danger"
            });
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "Loan",
            entityId: loanNumber,
            summary: `Disbursed Cash Loan #${loanNumber} of Rs. ${cleanAmount.toLocaleString()} to ${dealerRow.businessName} via ${input.paymentMethod}`,
            beforeState: `Balance: Rs. ${balanceBefore.toLocaleString()}`,
            afterState: `New Balance: Rs. ${balanceAfter.toLocaleString()}`
          });
          return {
            status: 201,
            body: {
              loan: {
                id: loanId,
                loanNumber,
                dealerId: dealerRow.id,
                dealerName: dealerRow.businessName,
                amount: cleanAmount,
                paymentMethod: input.paymentMethod,
                referenceNumber: input.referenceNumber,
                dueDate: input.dueDate,
                notes: input.notes,
                givenById: authUser.id,
                givenByName: authUser.name,
                givenAt: timestamp2,
                idempotencyKey: loanKey,
                syncStatus: "synced"
              }
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to disburse dealer loan:", err);
      return res.status(500).json({ error: "Unable to record dealer cash loan." });
    }
  }
);
salesPaymentsRouter.post(
  "/supplier-purchases",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Recording wholesale supplier purchases requires Owner or Manager privileges." });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, "supplierPurchase");
    const parsed = createSupplierPurchaseSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid supplier purchase payload." });
    }
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/supplier-purchases",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanTotal = roundPKR(input.totalAmount);
          const cleanInitialPaid = Math.min(cleanTotal, Math.max(0, roundPKR(input.initialPaid || 0)));
          const cleanOwed = Math.max(0, cleanTotal - cleanInitialPaid);
          if (cleanTotal <= 0) {
            return { status: 400, body: { error: "Purchase amount must be greater than zero." } };
          }
          const rawSupPurBreakdown = normalizePaymentBreakdown(input.paymentBreakdown);
          if (cleanInitialPaid > 0 && (input.paymentMethod === "Split" || rawSupPurBreakdown.length > 0)) {
            if (rawSupPurBreakdown.length === 0) {
              return {
                status: 400,
                body: { error: "Split payment requires at least one payment mode amount." }
              };
            }
            if (sumPaymentBreakdown(rawSupPurBreakdown) !== cleanInitialPaid) {
              return {
                status: 400,
                body: {
                  error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawSupPurBreakdown).toLocaleString()}) must equal initial paid amount (Rs. ${cleanInitialPaid.toLocaleString()}).`
                }
              };
            }
          }
          const resolvedSupPur = cleanInitialPaid > 0 ? resolveEffectivePaymentSelection(
            input.paymentMethod,
            rawSupPurBreakdown,
            input.referenceNumber
          ) : {
            paymentMethod: input.paymentMethod === "Split" ? "Credit" : input.paymentMethod,
            paymentBreakdown: void 0,
            referenceNumber: input.referenceNumber || ""
          };
          const [shopRow] = await tx.select().from(shops).where(eq8(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) return { status: 404, body: { error: "Shop not found." } };
          const [dealerRow] = await tx.select().from(dealers).where(and8(eq8(dealers.id, input.dealerId), eq8(dealers.shopId, ctx.shopId))).for("update").limit(1);
          if (!dealerRow) return { status: 404, body: { error: "Supplier/shop account not found." } };
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = resolveBusinessTimestamp(input.purchasedAt, now);
          const timestampFull = formatServerTimestamp(now, true);
          const { docNumber: purchaseNumber, nextSeq: nextPurchaseSeq } = await resolveUniqueDocumentNumber({
            tx,
            table: supplierPurchases,
            shopIdCol: supplierPurchases.shopId,
            numberCol: supplierPurchases.purchaseNumber,
            shopId: ctx.shopId,
            prefix: "PUR",
            baseSeq: Number(shopRow.purchaseSeq || 3e3),
            candidateNumber: input.purchaseNumber
          });
          let spayNumber = "";
          let nextSupplierPaySeq = Number(shopRow.supplierPaymentSeq || 6e3);
          if (cleanInitialPaid > 0) {
            const resolvedSpayNum = await resolveUniqueDocumentNumber({
              tx,
              table: supplierPayments,
              shopIdCol: supplierPayments.shopId,
              numberCol: supplierPayments.paymentNumber,
              shopId: ctx.shopId,
              prefix: "SPAY",
              baseSeq: nextSupplierPaySeq,
              candidateNumber: input.upfrontPayment?.paymentNumber || input.upfrontPaymentNumber
            });
            spayNumber = resolvedSpayNum.docNumber;
            nextSupplierPaySeq = resolvedSpayNum.nextSeq;
          }
          let purchaseId = makeId("spur");
          if (input.id) {
            const dup = await tx.select({ id: supplierPurchases.id }).from(supplierPurchases).where(eq8(supplierPurchases.id, input.id)).limit(1);
            if (dup.length === 0) purchaseId = input.id;
          }
          const status = cleanOwed === 0 ? "paid" : cleanInitialPaid > 0 ? "partial" : "unpaid";
          const effectiveCashSource = input.cashSource === "external" ? "external" : "drawer";
          await tx.update(shops).set({
            purchaseSeq: nextPurchaseSeq,
            supplierPaymentSeq: nextSupplierPaySeq,
            updatedAt: now
          }).where(eq8(shops.id, ctx.shopId));
          if (dealerRow.accountType === "customer") {
            await tx.update(dealers).set({ accountType: "both", updatedAt: now }).where(eq8(dealers.id, dealerRow.id));
          }
          await tx.insert(supplierPurchases).values({
            id: purchaseId,
            shopId: ctx.shopId,
            purchaseNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            totalAmount: cleanTotal,
            amountPaid: cleanInitialPaid,
            balanceOwed: cleanOwed,
            status,
            paymentMethod: resolvedSupPur.paymentMethod,
            paymentBreakdown: resolvedSupPur.paymentBreakdown ?? null,
            cashSource: effectiveCashSource,
            referenceNumber: resolvedSupPur.referenceNumber,
            lotNumber: input.lotNumber || null,
            itemsSummary: input.itemsSummary || null,
            notes: input.notes || "",
            recordedById: authUser.id,
            recordedByName: authUser.name,
            purchasedAt: timestamp2,
            idempotencyKey: idempotencyKey || purchaseId,
            isReversed: false
          });
          let createdPayment;
          if (cleanInitialPaid > 0) {
            const candidateSpayId = input.upfrontPayment?.id || input.upfrontPaymentId;
            let spayId = makeId("spay");
            if (candidateSpayId) {
              const dupSpay = await tx.select({ id: supplierPayments.id }).from(supplierPayments).where(eq8(supplierPayments.id, candidateSpayId)).limit(1);
              if (dupSpay.length === 0) spayId = candidateSpayId;
            }
            const method = resolvedSupPur.paymentMethod === "Credit" ? "Cash" : resolvedSupPur.paymentMethod;
            await tx.insert(supplierPayments).values({
              id: spayId,
              shopId: ctx.shopId,
              paymentNumber: spayNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanInitialPaid,
              paymentMethod: method,
              paymentBreakdown: resolvedSupPur.paymentBreakdown ?? null,
              cashSource: effectiveCashSource,
              referenceNumber: resolvedSupPur.referenceNumber || `PUR-PAID-${purchaseNumber}`,
              paidById: authUser.id,
              paidByName: authUser.name,
              paidAt: timestamp2,
              notes: `Initial payment for ${purchaseNumber}${input.notes ? ` \xB7 ${input.notes}` : ""}`,
              purchaseId,
              idempotencyKey: `${idempotencyKey || purchaseId}_upfront`,
              isReversed: false
            });
            await tx.insert(supplierPaymentAllocations).values({
              id: makeId("spal"),
              shopId: ctx.shopId,
              supplierPaymentId: spayId,
              purchaseId,
              purchaseNumber,
              amount: cleanInitialPaid
            });
            createdPayment = {
              id: spayId,
              paymentNumber: spayNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanInitialPaid,
              paymentMethod: method,
              paymentBreakdown: resolvedSupPur.paymentBreakdown,
              cashSource: effectiveCashSource,
              referenceNumber: resolvedSupPur.referenceNumber || `PUR-PAID-${purchaseNumber}`,
              paidById: authUser.id,
              paidByName: authUser.name,
              paidAt: timestamp2,
              notes: `Initial payment for ${purchaseNumber}`,
              purchaseId,
              allocations: [{ purchaseId, purchaseNumber, amount: cleanInitialPaid }]
            };
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "SupplierPurchase",
            entityId: purchaseNumber,
            summary: `Recorded stock taken ${purchaseNumber} from ${dealerRow.businessName} (Total: Rs. ${cleanTotal.toLocaleString()}, Paid: Rs. ${cleanInitialPaid.toLocaleString()}, Owed: Rs. ${cleanOwed.toLocaleString()})`
          });
          return {
            status: 201,
            body: {
              supplierPurchase: {
                id: purchaseId,
                purchaseNumber,
                dealerId: dealerRow.id,
                dealerName: dealerRow.businessName,
                totalAmount: cleanTotal,
                amountPaid: cleanInitialPaid,
                balanceOwed: cleanOwed,
                status,
                paymentMethod: resolvedSupPur.paymentMethod,
                paymentBreakdown: resolvedSupPur.paymentBreakdown,
                cashSource: effectiveCashSource,
                referenceNumber: resolvedSupPur.referenceNumber,
                lotNumber: input.lotNumber || void 0,
                itemsSummary: input.itemsSummary || void 0,
                notes: input.notes || "",
                recordedById: authUser.id,
                recordedByName: authUser.name,
                purchasedAt: timestamp2,
                syncStatus: "synced"
              },
              ...createdPayment ? { supplierPayment: createdPayment } : {}
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to record supplier purchase:", err);
      return res.status(500).json({ error: "Unable to record supplier purchase." });
    }
  }
);
salesPaymentsRouter.post(
  "/supplier-payments",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Paying wholesale supplier balances requires Owner or Manager privileges." });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, "supplierPayment");
    const parsed = createSupplierPaymentSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid supplier payment payload." });
    }
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/supplier-payments",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          if (cleanAmount <= 0) {
            return { status: 400, body: { error: "Payment amount must be greater than zero." } };
          }
          const rawSupPayBreakdown = normalizePaymentBreakdown(input.paymentBreakdown);
          if (input.paymentMethod === "Split" || rawSupPayBreakdown.length > 0) {
            if (rawSupPayBreakdown.length === 0) {
              return {
                status: 400,
                body: { error: "Split payment requires at least one payment mode amount." }
              };
            }
            if (sumPaymentBreakdown(rawSupPayBreakdown) !== cleanAmount) {
              return {
                status: 400,
                body: {
                  error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawSupPayBreakdown).toLocaleString()}) must equal payment amount (Rs. ${cleanAmount.toLocaleString()}).`
                }
              };
            }
          }
          const resolvedSupPay = resolveEffectivePaymentSelection(
            input.paymentMethod,
            rawSupPayBreakdown,
            input.referenceNumber
          );
          const [shopRow] = await tx.select().from(shops).where(eq8(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) return { status: 404, body: { error: "Shop not found." } };
          const [dealerRow] = await tx.select().from(dealers).where(and8(eq8(dealers.id, input.dealerId), eq8(dealers.shopId, ctx.shopId))).for("update").limit(1);
          if (!dealerRow) return { status: 404, body: { error: "Supplier/shop account not found." } };
          const explicitAllocIds = input.allocations && input.allocations.length > 0 ? Array.from(new Set(input.allocations.map((a) => a.purchaseId))) : [];
          const openPurchases = await tx.select().from(supplierPurchases).where(
            explicitAllocIds.length > 0 ? and8(
              eq8(supplierPurchases.shopId, ctx.shopId),
              eq8(supplierPurchases.dealerId, dealerRow.id),
              eq8(supplierPurchases.isReversed, false),
              inArray5(supplierPurchases.id, explicitAllocIds)
            ) : and8(
              eq8(supplierPurchases.shopId, ctx.shopId),
              eq8(supplierPurchases.dealerId, dealerRow.id),
              eq8(supplierPurchases.isReversed, false),
              gt(supplierPurchases.balanceOwed, 0)
            )
          ).for("update");
          const allocList = [];
          if (input.allocations && input.allocations.length > 0) {
            let totalAllocated = 0;
            for (const alloc of input.allocations) {
              const found = openPurchases.find((p) => p.id === alloc.purchaseId);
              if (!found) {
                return { status: 404, body: { error: `Purchase ${alloc.purchaseNumber} not found.` } };
              }
              const amt = roundPKR(alloc.amount);
              totalAllocated += amt;
              allocList.push({ purchaseRow: found, amount: amt });
            }
            if (totalAllocated > cleanAmount) {
              return {
                status: 400,
                body: { error: "Allocated amounts exceed payment amount." }
              };
            }
          } else {
            let remaining = cleanAmount;
            const sortedOpen = [...openPurchases].filter((p) => Number(p.balanceOwed) > 0).sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt));
            for (const p of sortedOpen) {
              if (remaining <= 0) break;
              const owed = Number(p.balanceOwed);
              const applied = Math.min(remaining, owed);
              if (applied > 0) {
                allocList.push({ purchaseRow: p, amount: applied });
                remaining -= applied;
              }
            }
          }
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = resolveBusinessTimestamp(input.paidAt, now);
          const timestampFull = formatServerTimestamp(now, true);
          const effectiveCashSource = input.cashSource === "external" ? "external" : "drawer";
          let paymentId = makeId("spay");
          if (input.id) {
            const dup = await tx.select({ id: supplierPayments.id }).from(supplierPayments).where(eq8(supplierPayments.id, input.id)).limit(1);
            if (dup.length === 0) paymentId = input.id;
          }
          const { docNumber: paymentNumber, nextSeq } = await resolveUniqueDocumentNumber({
            tx,
            table: supplierPayments,
            shopIdCol: supplierPayments.shopId,
            numberCol: supplierPayments.paymentNumber,
            shopId: ctx.shopId,
            prefix: "SPAY",
            baseSeq: Number(shopRow.supplierPaymentSeq || 6e3),
            candidateNumber: input.paymentNumber
          });
          await tx.update(shops).set({ supplierPaymentSeq: nextSeq, updatedAt: now }).where(eq8(shops.id, ctx.shopId));
          if (dealerRow.accountType === "customer") {
            await tx.update(dealers).set({ accountType: "both", updatedAt: now }).where(eq8(dealers.id, dealerRow.id));
          }
          await tx.insert(supplierPayments).values({
            id: paymentId,
            shopId: ctx.shopId,
            paymentNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanAmount,
            paymentMethod: resolvedSupPay.paymentMethod,
            paymentBreakdown: resolvedSupPay.paymentBreakdown ?? null,
            cashSource: effectiveCashSource,
            referenceNumber: resolvedSupPay.referenceNumber,
            paidById: authUser.id,
            paidByName: authUser.name,
            paidAt: timestamp2,
            notes: input.notes || "",
            idempotencyKey: idempotencyKey || paymentId,
            isReversed: false
          });
          const responseAllocations = [];
          for (const item of allocList) {
            const newPaid = Math.min(
              Number(item.purchaseRow.totalAmount),
              Number(item.purchaseRow.amountPaid) + item.amount
            );
            const newOwed = Math.max(0, Number(item.purchaseRow.totalAmount) - newPaid);
            const nextStatus = newOwed === 0 ? "paid" : newPaid > 0 ? "partial" : "unpaid";
            await tx.update(supplierPurchases).set({ amountPaid: newPaid, balanceOwed: newOwed, status: nextStatus }).where(eq8(supplierPurchases.id, item.purchaseRow.id));
            await tx.insert(supplierPaymentAllocations).values({
              id: makeId("spal"),
              shopId: ctx.shopId,
              supplierPaymentId: paymentId,
              purchaseId: item.purchaseRow.id,
              purchaseNumber: item.purchaseRow.purchaseNumber,
              amount: item.amount
            });
            responseAllocations.push({
              purchaseId: item.purchaseRow.id,
              purchaseNumber: item.purchaseRow.purchaseNumber,
              amount: item.amount
            });
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "SupplierPayment",
            entityId: paymentNumber,
            summary: `Paid Rs. ${cleanAmount.toLocaleString()} (${paymentNumber}) to ${dealerRow.businessName} via ${formatPaymentBreakdownDetail(resolvedSupPay.paymentMethod, resolvedSupPay.paymentBreakdown)}${getCashPortionFromPayment(resolvedSupPay.paymentMethod, cleanAmount, resolvedSupPay.paymentBreakdown) > 0 ? ` (${effectiveCashSource === "external" ? "Safe/Bank" : "Counter Drawer"})` : ""}`
          });
          return {
            status: 201,
            body: {
              supplierPayment: {
                id: paymentId,
                paymentNumber,
                dealerId: dealerRow.id,
                dealerName: dealerRow.businessName,
                amount: cleanAmount,
                paymentMethod: resolvedSupPay.paymentMethod,
                paymentBreakdown: resolvedSupPay.paymentBreakdown,
                cashSource: effectiveCashSource,
                referenceNumber: resolvedSupPay.referenceNumber,
                paidById: authUser.id,
                paidByName: authUser.name,
                paidAt: timestamp2,
                notes: input.notes || "",
                allocations: responseAllocations,
                syncStatus: "synced"
              }
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to record supplier payment:", err);
      return res.status(500).json({ error: "Unable to record supplier payment." });
    }
  }
);
var EDITABLE_PAYMENT_METHODS = [
  "Cash",
  "Bank Transfer",
  "Easypaisa",
  "JazzCash",
  "Cheque"
];
var isEditablePaymentMethod = (val) => typeof val === "string" && EDITABLE_PAYMENT_METHODS.includes(val);
async function applyRegisterCashDeltaInTx(tx, shopId, txDate, cashDelta, bucket) {
  if (!txDate || cashDelta === 0) return [];
  const regs = await tx.select().from(dailyRegisters).where(and8(eq8(dailyRegisters.shopId, shopId), gte3(dailyRegisters.businessDate, txDate))).orderBy(asc(dailyRegisters.businessDate)).for("update");
  const updated = [];
  for (const reg of regs) {
    if (reg.businessDate === txDate) {
      const nextCashSales = bucket === "sale" ? Math.max(0, Number(reg.cashSalesTotal || 0) + cashDelta) : Number(reg.cashSalesTotal || 0);
      const nextCashPayments = bucket === "payment" ? Math.max(0, Number(reg.cashPaymentsReceived || 0) + cashDelta) : Number(reg.cashPaymentsReceived || 0);
      const nextExpected = Math.max(0, Number(reg.expectedClosingCash || 0) + cashDelta);
      const nextActual = reg.status === "closed" && reg.actualClosingCash !== null ? Math.max(0, Number(reg.actualClosingCash) + cashDelta) : reg.actualClosingCash;
      await tx.update(dailyRegisters).set({
        cashSalesTotal: nextCashSales,
        cashPaymentsReceived: nextCashPayments,
        expectedClosingCash: nextExpected,
        actualClosingCash: nextActual
      }).where(and8(eq8(dailyRegisters.id, reg.id), eq8(dailyRegisters.shopId, shopId)));
      updated.push({
        id: reg.id,
        businessDate: reg.businessDate,
        openingCash: Number(reg.openingCash || 0),
        cashSalesTotal: nextCashSales,
        cashPaymentsReceived: nextCashPayments,
        expectedClosingCash: nextExpected,
        actualClosingCash: nextActual === null ? null : Number(nextActual)
      });
    } else {
      const nextOpening = Math.max(0, Number(reg.openingCash || 0) + cashDelta);
      const nextExpected = Math.max(0, Number(reg.expectedClosingCash || 0) + cashDelta);
      const nextActual = reg.status === "closed" && reg.actualClosingCash !== null ? Math.max(0, Number(reg.actualClosingCash) + cashDelta) : reg.actualClosingCash;
      await tx.update(dailyRegisters).set({
        openingCash: nextOpening,
        expectedClosingCash: nextExpected,
        actualClosingCash: nextActual
      }).where(and8(eq8(dailyRegisters.id, reg.id), eq8(dailyRegisters.shopId, shopId)));
      updated.push({
        id: reg.id,
        businessDate: reg.businessDate,
        openingCash: nextOpening,
        cashSalesTotal: Number(reg.cashSalesTotal || 0),
        cashPaymentsReceived: Number(reg.cashPaymentsReceived || 0),
        expectedClosingCash: nextExpected,
        actualClosingCash: nextActual === null ? null : Number(nextActual)
      });
    }
  }
  return updated;
}
salesPaymentsRouter.patch("/payments/:id/payment-method", async (req, res) => {
  const ctx = req.shopCtx;
  const authUser = req.authUser;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: "Only Owner or authorized Manager can change payment mode." });
  }
  const paymentId = String(req.params.id || "").trim();
  const newMethod = req.body?.paymentMethod;
  const referenceNumber = typeof req.body?.referenceNumber === "string" ? req.body.referenceNumber.trim() : void 0;
  if (!paymentId || !isEditablePaymentMethod(newMethod)) {
    return res.status(400).json({ error: "Invalid payment mode selected." });
  }
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const timestampFull = formatServerTimestamp(/* @__PURE__ */ new Date(), true);
    const outcome = await db.transaction(async (tx) => {
      const [payRow] = await tx.select().from(payments).where(and8(eq8(payments.id, paymentId), eq8(payments.shopId, ctx.shopId))).for("update");
      if (!payRow) return { status: 404, body: { error: "Payment not found." } };
      if (payRow.isReversed) {
        return {
          status: 400,
          body: { error: "Cannot change payment mode of a reversed receipt." }
        };
      }
      const amount = Number(payRow.amount || 0);
      const oldMethod = payRow.paymentMethod;
      const oldCash = getCashPortionFromPayment(oldMethod, amount, payRow.paymentBreakdown || void 0);
      const newCash = newMethod === "Cash" ? amount : 0;
      const cashDelta = roundPKR(newCash - oldCash);
      const nextRef = referenceNumber !== void 0 ? referenceNumber : payRow.referenceNumber || "";
      const nextBreakdown = [
        { paymentMethod: newMethod, amount, ...nextRef ? { referenceNumber: nextRef } : {} }
      ];
      await tx.update(payments).set({
        paymentMethod: newMethod,
        paymentBreakdown: nextBreakdown,
        referenceNumber: nextRef
      }).where(and8(eq8(payments.id, payRow.id), eq8(payments.shopId, ctx.shopId)));
      const allocs = await tx.select().from(paymentAllocations).where(and8(eq8(paymentAllocations.paymentId, payRow.id), eq8(paymentAllocations.shopId, ctx.shopId)));
      const payDate = String(payRow.receivedAt || "").slice(0, 10);
      const updatedSaleIds = [];
      let isUpfrontPosPayment = false;
      for (const al of allocs) {
        const [saleRow] = await tx.select().from(sales).where(and8(eq8(sales.id, al.saleId), eq8(sales.shopId, ctx.shopId))).for("update");
        if (!saleRow || saleRow.isReversed) continue;
        const saleDate = String(saleRow.createdAt || "").slice(0, 10);
        if (saleDate === payDate && Number(saleRow.amountPaid || 0) === amount) {
          isUpfrontPosPayment = true;
          await tx.update(sales).set({
            paymentMethod: newMethod,
            paymentBreakdown: nextBreakdown
          }).where(and8(eq8(sales.id, saleRow.id), eq8(sales.shopId, ctx.shopId)));
          updatedSaleIds.push(saleRow.id);
        }
      }
      const updatedRegisters = await applyRegisterCashDeltaInTx(
        tx,
        ctx.shopId,
        payDate,
        cashDelta,
        isUpfrontPosPayment ? "sale" : "payment"
      );
      await tx.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: ctx.shopId,
        timestamp: timestampFull,
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: "Updated",
        entityType: "Payment",
        entityId: payRow.paymentNumber,
        summary: `Changed payment mode for ${payRow.paymentNumber} (${payRow.dealerName}) from ${oldMethod} to ${newMethod} (Rs. ${amount.toLocaleString()})`
      });
      return {
        status: 200,
        body: {
          success: true,
          payment: {
            id: payRow.id,
            paymentMethod: newMethod,
            paymentBreakdown: nextBreakdown,
            referenceNumber: nextRef
          },
          updatedSaleIds,
          updatedRegisters,
          cashDelta
        }
      };
    });
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error("Failed to update payment method:", err);
    return res.status(500).json({ error: "Unable to update payment mode." });
  }
});
salesPaymentsRouter.patch("/sales/:id/payment-method", async (req, res) => {
  const ctx = req.shopCtx;
  const authUser = req.authUser;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: "Only Owner or authorized Manager can change payment mode." });
  }
  const saleId = String(req.params.id || "").trim();
  const newMethod = req.body?.paymentMethod;
  const referenceNumber = typeof req.body?.referenceNumber === "string" ? req.body.referenceNumber.trim() : void 0;
  if (!saleId || !isEditablePaymentMethod(newMethod)) {
    return res.status(400).json({ error: "Invalid payment mode selected." });
  }
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const timestampFull = formatServerTimestamp(/* @__PURE__ */ new Date(), true);
    const outcome = await db.transaction(async (tx) => {
      const [saleRow] = await tx.select().from(sales).where(and8(eq8(sales.id, saleId), eq8(sales.shopId, ctx.shopId))).for("update");
      if (!saleRow) return { status: 404, body: { error: "Sale not found." } };
      if (saleRow.isReversed) {
        return {
          status: 400,
          body: { error: "Cannot change payment mode of a cancelled bill." }
        };
      }
      const paidAmount = Number(saleRow.amountPaid || 0);
      if (paidAmount <= 0) {
        return {
          status: 400,
          body: { error: "Unpaid credit bill has no collected payment to switch." }
        };
      }
      const oldMethod = saleRow.paymentMethod;
      const oldCash = getCashPortionFromPayment(
        oldMethod,
        paidAmount,
        saleRow.paymentBreakdown || void 0
      );
      const newCash = newMethod === "Cash" ? paidAmount : 0;
      const cashDelta = roundPKR(newCash - oldCash);
      const nextBreakdown = [
        {
          paymentMethod: newMethod,
          amount: paidAmount,
          ...referenceNumber ? { referenceNumber } : {}
        }
      ];
      await tx.update(sales).set({
        paymentMethod: newMethod,
        paymentBreakdown: nextBreakdown
      }).where(and8(eq8(sales.id, saleRow.id), eq8(sales.shopId, ctx.shopId)));
      const saleDate = String(saleRow.createdAt || "").slice(0, 10);
      const allocs = await tx.select().from(paymentAllocations).where(and8(eq8(paymentAllocations.saleId, saleRow.id), eq8(paymentAllocations.shopId, ctx.shopId)));
      const updatedPaymentIds = [];
      for (const al of allocs) {
        const [payRow] = await tx.select().from(payments).where(and8(eq8(payments.id, al.paymentId), eq8(payments.shopId, ctx.shopId))).for("update");
        if (!payRow || payRow.isReversed) continue;
        const payDate = String(payRow.receivedAt || "").slice(0, 10);
        if (payDate === saleDate && Number(payRow.amount || 0) === paidAmount) {
          await tx.update(payments).set({
            paymentMethod: newMethod,
            paymentBreakdown: nextBreakdown,
            ...referenceNumber !== void 0 ? { referenceNumber } : {}
          }).where(and8(eq8(payments.id, payRow.id), eq8(payments.shopId, ctx.shopId)));
          updatedPaymentIds.push(payRow.id);
        }
      }
      const updatedRegisters = await applyRegisterCashDeltaInTx(
        tx,
        ctx.shopId,
        saleDate,
        cashDelta,
        "sale"
      );
      await tx.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: ctx.shopId,
        timestamp: timestampFull,
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: "Updated",
        entityType: "Sale",
        entityId: saleRow.invoiceNumber,
        summary: `Changed payment mode for ${saleRow.invoiceNumber} (${saleRow.dealerName}) from ${oldMethod} to ${newMethod} (Rs. ${paidAmount.toLocaleString()})`
      });
      return {
        status: 200,
        body: {
          success: true,
          sale: {
            id: saleRow.id,
            paymentMethod: newMethod,
            paymentBreakdown: nextBreakdown
          },
          updatedPaymentIds,
          updatedRegisters,
          cashDelta
        }
      };
    });
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error("Failed to update sale payment method:", err);
    return res.status(500).json({ error: "Unable to update bill payment mode." });
  }
});
salesPaymentsRouter.patch(
  "/sales/:id/return-items",
  requireFeature("sales.reversals"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Only Owner or authorized Manager can process item returns." });
    }
    const saleId = String(req.params.id || "").trim();
    const rawReturns = Array.isArray(req.body?.returns) ? req.body.returns : [];
    const reason = typeof req.body?.reason === "string" && req.body.reason.trim() ? req.body.reason.trim() : "Partial item return";
    const refundMethod = isEditablePaymentMethod(req.body?.refundMethod) ? req.body.refundMethod : "Cash";
    const refundReference = typeof req.body?.refundReference === "string" ? req.body.refundReference.trim() : "";
    const returnMap = /* @__PURE__ */ new Map();
    for (const r of rawReturns) {
      const itemId = typeof r?.saleItemId === "string" ? r.saleItemId.trim() : "";
      const qty = Math.floor(Number(r?.returnQuantity) || 0);
      if (itemId && qty > 0) {
        returnMap.set(itemId, (returnMap.get(itemId) || 0) + qty);
      }
    }
    if (!saleId || returnMap.size === 0) {
      return res.status(400).json({ error: "Select at least one item quantity to return." });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const now = /* @__PURE__ */ new Date();
      const timestamp2 = formatServerTimestamp(now, false);
      const timestampFull = formatServerTimestamp(now, true);
      const outcome = await db.transaction(async (tx) => {
        const [saleRow] = await tx.select().from(sales).where(and8(eq8(sales.id, saleId), eq8(sales.shopId, ctx.shopId))).for("update").limit(1);
        if (!saleRow) return { status: 404, body: { error: "Bill not found." } };
        if (saleRow.isReversed) {
          return {
            status: 400,
            body: { error: "Cannot return items from a cancelled bill." }
          };
        }
        const itemRows = await tx.select().from(saleItems).where(and8(eq8(saleItems.saleId, saleRow.id), eq8(saleItems.shopId, ctx.shopId))).for("update");
        if (itemRows.length === 0) {
          return { status: 400, body: { error: "This bill has no items." } };
        }
        let totalUnitsReturned = 0;
        let totalUnitsRemaining = 0;
        for (const item of itemRows) {
          const reqQty = returnMap.get(item.id) || 0;
          if (reqQty > item.quantity) {
            return {
              status: 400,
              body: {
                error: `Return quantity (${reqQty}) exceeds sold quantity (${item.quantity}) for ${item.productName}.`
              }
            };
          }
          totalUnitsReturned += reqQty;
          totalUnitsRemaining += item.quantity - reqQty;
        }
        if (totalUnitsReturned === 0) {
          return { status: 400, body: { error: "No matching items selected for return." } };
        }
        if (totalUnitsRemaining === 0) {
          return {
            status: 400,
            body: { error: "Returning all items requires Cancel Bill (Full Reversal)." }
          };
        }
        const [fallbackShelf] = await tx.select().from(shelves).where(eq8(shelves.shopId, ctx.shopId)).limit(1);
        const returnedSummaryParts = [];
        const updatedItemsResponse = [];
        const restoredMobileUnitIds = [];
        let newSubtotal = 0;
        for (const item of itemRows) {
          const retQty = returnMap.get(item.id) || 0;
          if (retQty === 0) {
            newSubtotal += Number(item.lineTotal || 0);
            updatedItemsResponse.push({
              id: item.id,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              shelfId: item.shelfId,
              shelfNumber: item.shelfNumber,
              quantity: item.quantity,
              unit: item.unit || "piece",
              unitCount: item.unitCount ?? item.quantity,
              unitPrice: Number(item.unitPrice || 0),
              discount: Number(item.discount || 0),
              lineTotal: Number(item.lineTotal || 0),
              mobileUnitIds: item.mobileUnitIds ?? void 0,
              imeis: item.imeisSnapshot ?? void 0
            });
            continue;
          }
          returnedSummaryParts.push(`${retQty}x ${item.productName}`);
          const remQty = item.quantity - retQty;
          const [shelfExists] = item.shelfId ? await tx.select().from(shelves).where(and8(eq8(shelves.id, item.shelfId), eq8(shelves.shopId, ctx.shopId))).limit(1) : [];
          const restoreShelfId = shelfExists?.id || fallbackShelf?.id || "";
          const restoreShelfNumber = shelfExists?.shelfNumber || fallbackShelf?.shelfNumber || item.shelfNumber;
          if (restoreShelfId) {
            const [loc] = await tx.select().from(inventoryLocations).where(
              and8(
                eq8(inventoryLocations.shopId, ctx.shopId),
                eq8(inventoryLocations.productId, item.productId),
                eq8(inventoryLocations.shelfId, restoreShelfId)
              )
            ).for("update").limit(1);
            if (loc) {
              await tx.update(inventoryLocations).set({ quantity: loc.quantity + retQty, updatedAt: now }).where(eq8(inventoryLocations.id, loc.id));
            } else {
              await tx.insert(inventoryLocations).values({
                id: makeId("inv"),
                shopId: ctx.shopId,
                productId: item.productId,
                shelfId: restoreShelfId,
                shelfNumber: restoreShelfNumber,
                quantity: retQty
              });
            }
          }
          const itemMobileIds = Array.isArray(item.mobileUnitIds) ? item.mobileUnitIds : [];
          const itemImeis = Array.isArray(item.imeisSnapshot) ? item.imeisSnapshot : [];
          const returnedUnitIds = itemMobileIds.slice(remQty);
          const remainingUnitIds = itemMobileIds.slice(0, remQty);
          const remainingImeis = itemImeis.slice(0, remQty);
          if (returnedUnitIds.length > 0) {
            await tx.update(mobileUnits).set({
              status: "available",
              soldAt: null,
              soldPrice: null,
              soldToDealerId: null,
              soldToDealerName: null,
              soldInvoiceNumber: null
            }).where(and8(eq8(mobileUnits.shopId, ctx.shopId), inArray5(mobileUnits.id, returnedUnitIds)));
            restoredMobileUnitIds.push(...returnedUnitIds);
          }
          if (remQty === 0) {
            await tx.delete(saleItems).where(and8(eq8(saleItems.id, item.id), eq8(saleItems.shopId, ctx.shopId)));
          } else {
            const oldLineTotal = Number(item.lineTotal || 0);
            const oldDiscount2 = Number(item.discount || 0);
            const ratio = remQty / item.quantity;
            const nextLineTotal = roundPKR(oldLineTotal * ratio);
            const nextItemDiscount = roundPKR(oldDiscount2 * ratio);
            const nextUnitCount = item.unitCount && item.quantity > 0 ? Math.max(1, Math.round(item.unitCount * ratio)) : remQty;
            await tx.update(saleItems).set({
              quantity: remQty,
              unitCount: nextUnitCount,
              discount: nextItemDiscount,
              lineTotal: nextLineTotal,
              mobileUnitIds: remainingUnitIds.length > 0 ? remainingUnitIds : null,
              imeisSnapshot: remainingImeis.length > 0 ? remainingImeis : null
            }).where(and8(eq8(saleItems.id, item.id), eq8(saleItems.shopId, ctx.shopId)));
            newSubtotal += nextLineTotal;
            updatedItemsResponse.push({
              id: item.id,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              shelfId: item.shelfId,
              shelfNumber: item.shelfNumber,
              quantity: remQty,
              unit: item.unit || "piece",
              unitCount: nextUnitCount,
              unitPrice: Number(item.unitPrice || 0),
              discount: nextItemDiscount,
              lineTotal: nextLineTotal,
              mobileUnitIds: remainingUnitIds.length > 0 ? remainingUnitIds : void 0,
              imeis: remainingImeis.length > 0 ? remainingImeis : void 0
            });
          }
        }
        const oldTotal = Number(saleRow.total || 0);
        const oldDiscount = Number(saleRow.discount || 0);
        const oldAmountPaid = Number(saleRow.amountPaid || 0);
        const nextDiscount = Math.min(oldDiscount, newSubtotal);
        const nextTotal = Math.max(0, roundPKR(newSubtotal - nextDiscount));
        const returnCredit = Math.max(0, roundPKR(oldTotal - nextTotal));
        const refundAmount = Math.max(0, roundPKR(oldAmountPaid - nextTotal));
        const nextAmountPaid = Math.min(oldAmountPaid, nextTotal);
        const nextOutstanding = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
        const nextStatus = nextOutstanding === 0 ? "paid" : nextAmountPaid > 0 ? "partial" : "outstanding";
        const nextSaleBreakdown = refundAmount > 0 && saleRow.paymentBreakdown ? adjustPaymentBreakdownToAppliedAmount(
          saleRow.paymentBreakdown,
          nextAmountPaid
        ) : saleRow.paymentBreakdown;
        const returnNote = `[Return: ${returnedSummaryParts.join(", ")} (-Rs. ${returnCredit.toLocaleString()}) \xB7 ${reason}]`;
        const nextNotes = saleRow.notes ? `${saleRow.notes} | ${returnNote}` : returnNote;
        await tx.update(sales).set({
          subtotal: newSubtotal,
          discount: nextDiscount,
          total: nextTotal,
          amountPaid: nextAmountPaid,
          outstandingAmount: nextOutstanding,
          status: nextStatus,
          paymentBreakdown: nextSaleBreakdown ?? null,
          notes: nextNotes
        }).where(and8(eq8(sales.id, saleRow.id), eq8(sales.shopId, ctx.shopId)));
        let refundPaymentRecord = null;
        if (refundAmount > 0) {
          const refundPayId = makeId("pay");
          const refundNumber = `REF-${String(Date.now()).slice(-6)}`;
          const refText = refundReference || `REFUND-${saleRow.invoiceNumber}`;
          const refundNotes = `Refund for return on ${saleRow.invoiceNumber}: ${returnedSummaryParts.join(", ")} (${reason})`;
          await tx.insert(payments).values({
            id: refundPayId,
            shopId: ctx.shopId,
            paymentNumber: refundNumber,
            dealerId: saleRow.dealerId,
            dealerName: saleRow.dealerName,
            amount: -refundAmount,
            paymentMethod: refundMethod,
            paymentBreakdown: null,
            referenceNumber: refText,
            receivedById: authUser.id,
            receivedByName: authUser.name,
            receivedAt: timestamp2,
            notes: refundNotes,
            idempotencyKey: refundPayId,
            isReversed: false
          });
          refundPaymentRecord = {
            id: refundPayId,
            paymentNumber: refundNumber,
            dealerId: saleRow.dealerId,
            dealerName: saleRow.dealerName,
            amount: -refundAmount,
            paymentMethod: refundMethod,
            referenceNumber: refText,
            receivedById: authUser.id,
            receivedByName: authUser.name,
            receivedAt: timestamp2,
            notes: refundNotes,
            allocations: [],
            syncStatus: "synced"
          };
        }
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Updated",
          entityType: "Sale",
          entityId: saleRow.invoiceNumber,
          summary: `Returned ${returnedSummaryParts.join(", ")} from ${saleRow.invoiceNumber} (${saleRow.dealerName}). Bill: Rs. ${oldTotal.toLocaleString()} -> Rs. ${nextTotal.toLocaleString()}${refundAmount > 0 ? ` (Refund: Rs. ${refundAmount.toLocaleString()} via ${refundMethod})` : ""}. Reason: ${reason}`
        });
        return {
          status: 200,
          body: {
            success: true,
            sale: {
              id: saleRow.id,
              subtotal: newSubtotal,
              discount: nextDiscount,
              total: nextTotal,
              amountPaid: nextAmountPaid,
              outstandingAmount: nextOutstanding,
              status: nextStatus,
              paymentBreakdown: nextSaleBreakdown ?? void 0,
              notes: nextNotes,
              items: updatedItemsResponse
            },
            returnCredit,
            refundAmount,
            refundPayment: refundPaymentRecord,
            restoredMobileUnitIds
          }
        };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Failed to process partial sale return:", err);
      return res.status(500).json({ error: "Unable to process item return." });
    }
  }
);

// src/server/routes/commerce/mobileUnitsRoutes.ts
import { Router as Router5 } from "express";
import { and as and9, desc as desc5, eq as eq9, inArray as inArray6 } from "drizzle-orm";
var mobileUnitsRouter = Router5();
mobileUnitsRouter.get(
  "/mobile-units",
  requireFeature("mobiles.imei_inventory"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const rows = await db.select().from(mobileUnits).where(eq9(mobileUnits.shopId, ctx.shopId)).orderBy(desc5(mobileUnits.createdAt)).limit(1e3);
      return res.json({
        mobileUnits: rows.map(
          (u) => redactCost(
            {
              ...u,
              supplierPurchaseId: u.supplierPurchaseId || void 0,
              purchaseCost: Number(u.purchaseCost),
              sellingPrice: Number(u.sellingPrice),
              soldPrice: u.soldPrice !== null ? Number(u.soldPrice) : void 0
            },
            ctx
          )
        )
      });
    } catch (err) {
      console.error("Failed to list mobile units:", err);
      return res.status(500).json({ error: "Unable to load serialized mobile phones." });
    }
  }
);
mobileUnitsRouter.post(
  "/mobile-units/batch",
  requireFeature("mobiles.lot_qr_intake"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body);
    const parsed = mobileBatchSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid mobile lot intake payload." });
    }
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/mobile-units/batch",
        requestBody: parsed.data,
        run: async (tx) => {
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = formatServerTimestamp(now);
          const candidateImeis = Array.from(
            new Set(
              parsed.data.units.flatMap((entry) => [entry.imei.trim(), normalizeImeiDigits(entry.imei)]).filter(Boolean)
            )
          );
          const existingUnits = candidateImeis.length > 0 ? await tx.select({ imei: mobileUnits.imei }).from(mobileUnits).where(
            and9(
              eq9(mobileUnits.shopId, ctx.shopId),
              inArray6(mobileUnits.imei, candidateImeis)
            )
          ) : [];
          const existingImeiSet = new Set(existingUnits.map((u) => normalizeImeiDigits(u.imei)));
          const invalidImeis = [];
          const duplicateImeis = [];
          const batchSeen = /* @__PURE__ */ new Set();
          const normalizedEntries = parsed.data.units.map((entry) => {
            const cleanImei = normalizeImeiDigits(entry.imei);
            if (!isValidImeiDigits(cleanImei)) {
              invalidImeis.push(entry.imei);
            } else if (existingImeiSet.has(cleanImei) || batchSeen.has(cleanImei)) {
              duplicateImeis.push(cleanImei);
            } else {
              batchSeen.add(cleanImei);
            }
            return { entry, cleanImei };
          });
          if (invalidImeis.length > 0) {
            return {
              status: 400,
              body: {
                error: `Invalid IMEI format detected (${invalidImeis.slice(0, 5).join(", ")}). Every IMEI must be 14-16 digits.`,
                invalidImeis
              }
            };
          }
          if (duplicateImeis.length > 0) {
            return {
              status: 409,
              body: {
                error: `Duplicate IMEI blocked: ${duplicateImeis.slice(0, 5).join(", ")} already exist in stock or are repeated in this batch.`,
                duplicateImeis
              }
            };
          }
          const racksEnabled = isShopFeatureEnabled(ctx, "inventory.racks_shelves");
          let shopShelves = await tx.select().from(shelves).where(eq9(shelves.shopId, ctx.shopId));
          let defaultShelf = shopShelves.find((s) => s.shelfNumber === "VLT-01") || shopShelves[0];
          if (!defaultShelf && !racksEnabled) {
            defaultShelf = await ensureDefaultShelfTx(tx, ctx.shopId, "VLT-01", "Main Counter");
            shopShelves = [defaultShelf];
          }
          if (!defaultShelf) {
            return { status: 400, body: { error: "Please create at least one shelf before adding phones." } };
          }
          const shopCategories = await tx.select().from(categories).where(eq9(categories.shopId, ctx.shopId));
          const mobileCat = shopCategories.find((c) => c.name.toLowerCase().includes("mobile")) || shopCategories[0];
          const shopProducts = await tx.select().from(products).where(eq9(products.shopId, ctx.shopId));
          const shopBrands = await tx.select().from(brands).where(eq9(brands.shopId, ctx.shopId));
          const existingSkuKeys = new Set(shopProducts.map((p) => normalizeSkuKey(p.sku)));
          const createdUnits = [];
          const unitsToInsert = [];
          const shelfIncrements = /* @__PURE__ */ new Map();
          const candidateUnitIds = normalizedEntries.map(({ entry }) => entry.id).filter((id) => Boolean(id));
          const existingUnitIds = /* @__PURE__ */ new Set();
          if (candidateUnitIds.length > 0) {
            const dupRows = await tx.select({ id: mobileUnits.id }).from(mobileUnits).where(inArray6(mobileUnits.id, candidateUnitIds));
            for (const r of dupRows) existingUnitIds.add(r.id);
          }
          for (const { entry, cleanImei } of normalizedEntries) {
            const shelf = shopShelves.find((s) => s.id === entry.shelfId) || defaultShelf;
            const cleanBrandName = (entry.brandName || "").trim();
            let matchedBrand = cleanBrandName ? shopBrands.find((b) => b.name.trim().toLowerCase() === cleanBrandName.toLowerCase()) : void 0;
            if (cleanBrandName && !matchedBrand) {
              const newBrandId = makeId("brd");
              const [insertedBrand] = await tx.insert(brands).values({
                id: newBrandId,
                shopId: ctx.shopId,
                name: cleanBrandName,
                status: "active"
              }).returning();
              if (insertedBrand) {
                matchedBrand = insertedBrand;
                shopBrands.push(insertedBrand);
              }
            }
            let prod = entry.productId && shopProducts.find((p) => p.id === entry.productId) || shopProducts.find(
              (p) => p.trackingType === "serialized" && p.name.toLowerCase() === entry.modelName.toLowerCase()
            );
            if (!prod) {
              let newProdId = makeId("prd");
              if (entry.productId) {
                const prodIdCollision = await tx.select({ id: products.id }).from(products).where(eq9(products.id, entry.productId)).limit(1);
                if (prodIdCollision.length === 0) newProdId = entry.productId;
              }
              const basePrefix = `MOB-${entry.modelName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 6) || "PHONE"}`;
              let newSku = `${basePrefix}-${makeId("").replace(/^-/, "").slice(0, 4).toUpperCase()}`;
              while (existingSkuKeys.has(normalizeSkuKey(newSku))) {
                newSku = `${basePrefix}-${makeId("").replace(/^-/, "").slice(0, 6).toUpperCase()}`;
              }
              existingSkuKeys.add(normalizeSkuKey(newSku));
              const insertedProd = await tx.insert(products).values({
                id: newProdId,
                shopId: ctx.shopId,
                sku: newSku,
                barcode: "",
                name: entry.modelName,
                brandId: matchedBrand?.id || null,
                brandName: cleanBrandName,
                categoryId: mobileCat?.id || null,
                categoryName: mobileCat?.name || "Mobile Phones",
                description: `Serialized ${entry.modelName}`,
                purchaseCost: roundPKR(entry.purchaseCost),
                sellingPrice: roundPKR(entry.sellingPrice),
                minStockLevel: 2,
                unit: "Unit",
                trackingType: "serialized",
                status: "active"
              }).returning();
              prod = insertedProd[0];
              shopProducts.push(prod);
            } else if (prod.trackingType === "serialized") {
              const nextCost = roundPKR(entry.purchaseCost);
              const nextSell = roundPKR(entry.sellingPrice);
              if (nextCost > 0 && nextCost !== Number(prod.purchaseCost || 0) || nextSell > 0 && nextSell !== Number(prod.sellingPrice || 0)) {
                const updatedCost = nextCost > 0 ? nextCost : Number(prod.purchaseCost || 0);
                const updatedSell = nextSell > 0 ? nextSell : Number(prod.sellingPrice || 0);
                await tx.update(products).set({
                  purchaseCost: updatedCost,
                  sellingPrice: updatedSell,
                  updatedAt: /* @__PURE__ */ new Date()
                }).where(and9(eq9(products.id, prod.id), eq9(products.shopId, ctx.shopId)));
                prod.purchaseCost = updatedCost;
                prod.sellingPrice = updatedSell;
              }
            }
            let unitId = makeId("mobu");
            if (entry.id && !existingUnitIds.has(entry.id)) {
              unitId = entry.id;
              existingUnitIds.add(unitId);
            }
            unitsToInsert.push({
              id: unitId,
              shopId: ctx.shopId,
              imei: cleanImei,
              productId: prod.id,
              modelName: entry.modelName,
              brandName: cleanBrandName,
              phoneType: entry.phoneType || "iphone",
              ram: (entry.ram || "").trim(),
              storage: (entry.storage || "").trim(),
              color: (entry.color || "").trim(),
              batteryHealth: entry.batteryHealth === void 0 || entry.batteryHealth === null ? null : entry.batteryHealth,
              ptaStatus: entry.ptaStatus,
              lotNumber: entry.lotNumber,
              supplier: entry.supplier?.trim() || null,
              supplierPhone: entry.supplierPhone?.trim() || null,
              supplierDealerId: entry.supplierDealerId?.trim() || null,
              supplierPurchaseId: entry.supplierPurchaseId?.trim() || null,
              shelfId: shelf.id,
              shelfNumber: shelf.shelfNumber,
              purchaseCost: roundPKR(entry.purchaseCost),
              sellingPrice: roundPKR(entry.sellingPrice),
              status: "available",
              addedAt: timestamp2,
              addedBy: authUser.name,
              notes: entry.notes || null,
              idempotencyKey: `${idempotencyKey || unitId}_${cleanImei}`,
              sourceType: entry.sourceType || "wholesale_lot",
              sellerName: entry.sellerName || null,
              sellerPhone: entry.sellerPhone || null,
              sellerCnic: entry.sellerCnic || null,
              isCplcClear: entry.isCplcClear ?? false,
              cplcStatus: entry.cplcStatus || (entry.isCplcClear ? "clear" : "not_applicable")
            });
            createdUnits.push({
              id: unitId,
              imei: cleanImei,
              productId: prod.id,
              modelName: entry.modelName,
              shelfNumber: shelf.shelfNumber
            });
            const incKey = `${prod.id}::${shelf.id}`;
            const prev = shelfIncrements.get(incKey);
            if (prev) prev.qty += 1;
            else {
              shelfIncrements.set(incKey, {
                productId: prod.id,
                shelfId: shelf.id,
                shelfNumber: shelf.shelfNumber,
                qty: 1
              });
            }
          }
          if (unitsToInsert.length > 0) {
            await tx.insert(mobileUnits).values(unitsToInsert);
          }
          const sortedIncrements = Array.from(shelfIncrements.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([, val]) => val);
          for (const inc of sortedIncrements) {
            const [loc] = await tx.select().from(inventoryLocations).where(
              and9(
                eq9(inventoryLocations.shopId, ctx.shopId),
                eq9(inventoryLocations.productId, inc.productId),
                eq9(inventoryLocations.shelfId, inc.shelfId)
              )
            ).for("update").limit(1);
            if (loc) {
              await tx.update(inventoryLocations).set({ quantity: loc.quantity + inc.qty, updatedAt: now }).where(eq9(inventoryLocations.id, loc.id));
            } else {
              await tx.insert(inventoryLocations).values({
                id: makeId("inv"),
                shopId: ctx.shopId,
                productId: inc.productId,
                shelfId: inc.shelfId,
                shelfNumber: inc.shelfNumber,
                quantity: inc.qty
              });
            }
          }
          const lotLabel = parsed.data.units[0]?.lotNumber || "LOT";
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "MobileUnit",
            entityId: lotLabel,
            summary: `Registered ${createdUnits.length} IMEI phone(s) under Lot ${lotLabel}`
          });
          return {
            status: 201,
            body: {
              addedCount: createdUnits.length,
              duplicateImeis: [],
              units: createdUnits
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "Duplicate IMEI detected in this shop." });
      }
      console.error("Failed to batch-register mobile units:", err);
      return res.status(500).json({ error: "Unable to register phone lot." });
    }
  }
);
mobileUnitsRouter.patch(
  "/mobile-units/:id",
  requireFeature("mobiles.imei_inventory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = updateMobileUnitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid mobile unit update payload." });
    }
    try {
      const db = getDb();
      const unitId = String(req.params.id || "").trim();
      const patch = parsed.data;
      const txResult = await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(mobileUnits).where(and9(eq9(mobileUnits.id, unitId), eq9(mobileUnits.shopId, ctx.shopId))).for("update").limit(1);
        if (!existing) return { status: 404, body: { error: "Mobile unit not found." } };
        if (patch.status === "sold" && existing.status !== "sold") {
          return {
            status: 400,
            body: { error: "Serialized phones can only be marked sold through POS invoicing." }
          };
        }
        if (existing.status === "sold" && patch.status && patch.status !== "sold") {
          return {
            status: 400,
            body: { error: "Sold phones must be returned to stock by reversing their invoice." }
          };
        }
        let nextImei = existing.imei;
        if (patch.imei && patch.imei !== existing.imei) {
          const clean = normalizeImeiDigits(patch.imei);
          if (!isValidImeiDigits(clean)) {
            return { status: 400, body: { error: "IMEI must be 14-16 digits." } };
          }
          const dup = await tx.select({ id: mobileUnits.id }).from(mobileUnits).where(and9(eq9(mobileUnits.shopId, ctx.shopId), eq9(mobileUnits.imei, clean))).limit(1);
          if (dup[0] && dup[0].id !== unitId) {
            return { status: 409, body: { error: `IMEI ${clean} already belongs to another unit.` } };
          }
          nextImei = clean;
        }
        let nextShelfId = existing.shelfId;
        let nextShelfNumber = existing.shelfNumber;
        if (patch.shelfId && patch.shelfId !== existing.shelfId) {
          const [sh] = await tx.select().from(shelves).where(and9(eq9(shelves.id, patch.shelfId), eq9(shelves.shopId, ctx.shopId))).limit(1);
          if (!sh) {
            return { status: 404, body: { error: "Target shelf not found in this shop." } };
          }
          nextShelfId = sh.id;
          nextShelfNumber = sh.shelfNumber;
        }
        const nextStatus = patch.status ?? existing.status;
        const nextPurchaseCost = canViewProfit(ctx) && patch.purchaseCost !== void 0 ? roundPKR(patch.purchaseCost) : Number(existing.purchaseCost || 0);
        const costDelta = roundPKR(nextPurchaseCost - Number(existing.purchaseCost || 0));
        const now = /* @__PURE__ */ new Date();
        await tx.update(mobileUnits).set({
          imei: nextImei,
          modelName: patch.modelName ?? existing.modelName,
          brandName: patch.brandName !== void 0 ? patch.brandName : existing.brandName,
          phoneType: patch.phoneType ?? existing.phoneType,
          ram: patch.ram !== void 0 ? patch.ram : existing.ram,
          storage: patch.storage !== void 0 ? patch.storage : existing.storage,
          color: patch.color !== void 0 ? patch.color : existing.color,
          batteryHealth: patch.batteryHealth !== void 0 ? patch.batteryHealth : existing.batteryHealth,
          ptaStatus: patch.ptaStatus ?? existing.ptaStatus,
          lotNumber: patch.lotNumber ?? existing.lotNumber,
          supplier: patch.supplier !== void 0 ? patch.supplier : existing.supplier,
          supplierPhone: patch.supplierPhone !== void 0 ? patch.supplierPhone : existing.supplierPhone,
          supplierDealerId: patch.supplierDealerId !== void 0 ? patch.supplierDealerId : existing.supplierDealerId,
          supplierPurchaseId: patch.supplierPurchaseId !== void 0 ? patch.supplierPurchaseId : existing.supplierPurchaseId,
          shelfId: nextShelfId,
          shelfNumber: nextShelfNumber,
          purchaseCost: nextPurchaseCost,
          sellingPrice: patch.sellingPrice !== void 0 ? roundPKR(patch.sellingPrice) : existing.sellingPrice,
          status: nextStatus,
          notes: patch.notes !== void 0 ? patch.notes : existing.notes,
          sourceType: patch.sourceType ?? existing.sourceType,
          sellerName: patch.sellerName !== void 0 ? patch.sellerName : existing.sellerName,
          sellerPhone: patch.sellerPhone !== void 0 ? patch.sellerPhone : existing.sellerPhone,
          sellerCnic: patch.sellerCnic !== void 0 ? patch.sellerCnic : existing.sellerCnic,
          isCplcClear: patch.isCplcClear !== void 0 ? patch.isCplcClear : existing.isCplcClear,
          cplcStatus: patch.cplcStatus ?? existing.cplcStatus
        }).where(eq9(mobileUnits.id, unitId));
        const wasAvailable = existing.status === "available";
        const isAvailable = nextStatus === "available";
        const adjustShelfCount = async (shelfId, shelfNum, delta) => {
          if (delta === 0) return;
          const [loc] = await tx.select().from(inventoryLocations).where(
            and9(
              eq9(inventoryLocations.shopId, ctx.shopId),
              eq9(inventoryLocations.productId, existing.productId),
              eq9(inventoryLocations.shelfId, shelfId)
            )
          ).for("update").limit(1);
          if (loc) {
            await tx.update(inventoryLocations).set({ quantity: Math.max(0, loc.quantity + delta), updatedAt: now }).where(eq9(inventoryLocations.id, loc.id));
          } else if (delta > 0) {
            await tx.insert(inventoryLocations).values({
              id: makeId("inv"),
              shopId: ctx.shopId,
              productId: existing.productId,
              shelfId,
              shelfNumber: shelfNum,
              quantity: delta
            });
          }
        };
        if (wasAvailable && !isAvailable) {
          await adjustShelfCount(existing.shelfId, existing.shelfNumber, -1);
        } else if (!wasAvailable && isAvailable) {
          await adjustShelfCount(nextShelfId, nextShelfNumber, 1);
        } else if (wasAvailable && isAvailable && existing.shelfId !== nextShelfId) {
          await adjustShelfCount(existing.shelfId, existing.shelfNumber, -1);
          await adjustShelfCount(nextShelfId, nextShelfNumber, 1);
        }
        const nextSellingPrice = patch.sellingPrice !== void 0 ? roundPKR(patch.sellingPrice) : Number(existing.sellingPrice || 0);
        if (patch.purchaseCost !== void 0 && nextPurchaseCost > 0 || patch.sellingPrice !== void 0 && nextSellingPrice > 0) {
          await tx.update(products).set({
            ...patch.purchaseCost !== void 0 && nextPurchaseCost > 0 ? { purchaseCost: nextPurchaseCost } : {},
            ...patch.sellingPrice !== void 0 && nextSellingPrice > 0 ? { sellingPrice: nextSellingPrice } : {},
            updatedAt: now
          }).where(
            and9(
              eq9(products.id, existing.productId),
              eq9(products.shopId, ctx.shopId),
              eq9(products.trackingType, "serialized")
            )
          );
        }
        if (costDelta !== 0) {
          let linkedPur;
          if (existing.supplierPurchaseId) {
            const [byId] = await tx.select().from(supplierPurchases).where(
              and9(
                eq9(supplierPurchases.id, existing.supplierPurchaseId),
                eq9(supplierPurchases.shopId, ctx.shopId),
                eq9(supplierPurchases.isReversed, false)
              )
            ).for("update").limit(1);
            linkedPur = byId;
          } else if (existing.supplierDealerId && existing.lotNumber) {
            const [byLot] = await tx.select().from(supplierPurchases).where(
              and9(
                eq9(supplierPurchases.shopId, ctx.shopId),
                eq9(supplierPurchases.dealerId, existing.supplierDealerId),
                eq9(supplierPurchases.lotNumber, existing.lotNumber),
                eq9(supplierPurchases.isReversed, false)
              )
            ).orderBy(desc5(supplierPurchases.createdAtTs)).for("update").limit(1);
            linkedPur = byLot;
          }
          if (linkedPur) {
            const nextTotal = Math.max(0, roundPKR(Number(linkedPur.totalAmount || 0) + costDelta));
            const paid = Number(linkedPur.amountPaid || 0);
            const nextOwed = Math.max(0, roundPKR(nextTotal - paid));
            const nextPurStatus = nextOwed === 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
            await tx.update(supplierPurchases).set({
              totalAmount: nextTotal,
              balanceOwed: nextOwed,
              status: nextPurStatus
            }).where(and9(eq9(supplierPurchases.id, linkedPur.id), eq9(supplierPurchases.shopId, ctx.shopId)));
          }
        }
        return { status: 200, body: { success: true } };
      });
      return res.status(txResult.status).json(txResult.body);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "IMEI already belongs to another unit in this shop." });
      }
      console.error("Failed to update mobile unit:", err);
      return res.status(500).json({ error: "Unable to update mobile unit." });
    }
  }
);

// src/server/routes/commerce/reversalAndDeleteRoutes.ts
import { Router as Router6 } from "express";
import { and as and10, eq as eq10, or as or4 } from "drizzle-orm";
var reversalAndDeleteRouter = Router6();
reversalAndDeleteRouter.post("/reversals", async (req, res) => {
  const ctx = req.shopCtx;
  const authUser = req.authUser;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: "Unauthorized: Reversing transactions requires Owner or permitted Manager role." });
  }
  const idempotencyKey = extractIdempotencyKey(req);
  const rawPayload = unwrapPayload(req.body);
  const parsed = reversalSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return res.status(400).json({ error: "Valid reversal target and reason (min 5 chars) required." });
  }
  const reversalFeatureKey = parsed.data.targetType === "sale" ? "sales.reversals" : parsed.data.targetType === "payment" ? "payments.receipts" : parsed.data.targetType === "supplier_purchase" || parsed.data.targetType === "supplier_payment" ? "dealers.directory" : parsed.data.targetType === "expense" ? "expenses.management" : parsed.data.targetType === "owner_capital" ? "cash.owner_drawings" : "dealers.cash_loans";
  const reversalGuard = getFeatureRestriction(ctx.resolvedFeatures, reversalFeatureKey);
  if (reversalGuard) {
    return res.status(reversalGuard.status).json(reversalGuard.body);
  }
  try {
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: "/api/v1/reversals",
      requestBody: parsed.data,
      run: async (tx) => {
        const {
          targetType,
          saleId,
          paymentId,
          loanId,
          purchaseId,
          supplierPaymentId,
          expenseId,
          ownerEntryId,
          entryId,
          reason
        } = parsed.data;
        const now = /* @__PURE__ */ new Date();
        const timestamp2 = formatServerTimestamp(now);
        const timestampFull = formatServerTimestamp(now, true);
        if (targetType === "sale") {
          if (!saleId) return { status: 400, body: { error: "Missing saleId for reversal." } };
          const [saleRow] = await tx.select().from(sales).where(and10(eq10(sales.id, saleId), eq10(sales.shopId, ctx.shopId))).for("update").limit(1);
          if (!saleRow) return { status: 404, body: { error: "Sale not found." } };
          if (saleRow.isReversed) return { status: 409, body: { error: "Sale is already reversed." } };
          await tx.update(sales).set({
            isReversed: true,
            reversedAt: timestamp2,
            reversedBy: authUser.name,
            reversalReason: reason
          }).where(eq10(sales.id, saleRow.id));
          const linkedAllocs = await tx.select().from(paymentAllocations).where(and10(eq10(paymentAllocations.shopId, ctx.shopId), eq10(paymentAllocations.saleId, saleRow.id)));
          for (const alloc of linkedAllocs) {
            const [payRow] = await tx.select().from(payments).where(and10(eq10(payments.id, alloc.paymentId), eq10(payments.shopId, ctx.shopId))).for("update").limit(1);
            const allForPay = await tx.select().from(paymentAllocations).where(
              and10(
                eq10(paymentAllocations.shopId, ctx.shopId),
                eq10(paymentAllocations.paymentId, alloc.paymentId)
              )
            );
            const coversOnlyThisSale = allForPay.length <= 1 && payRow && Number(payRow.amount) <= Number(alloc.amount) + 0.01;
            if (coversOnlyThisSale) {
              await tx.update(payments).set({
                isReversed: true,
                reversedAt: timestamp2,
                reversedBy: authUser.name,
                reversalReason: `Auto-reversed with voided Invoice #${saleRow.invoiceNumber}`
              }).where(
                and10(
                  eq10(payments.id, alloc.paymentId),
                  eq10(payments.shopId, ctx.shopId),
                  eq10(payments.isReversed, false)
                )
              );
            } else {
              await tx.delete(paymentAllocations).where(
                and10(
                  eq10(paymentAllocations.id, alloc.id),
                  eq10(paymentAllocations.shopId, ctx.shopId)
                )
              );
            }
          }
          const items = await tx.select().from(saleItems).where(and10(eq10(saleItems.shopId, ctx.shopId), eq10(saleItems.saleId, saleRow.id)));
          await restoreSoldStockForSaleItemsTx(tx, ctx.shopId, items);
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Reversed",
            entityType: "Sale",
            entityId: saleRow.invoiceNumber,
            summary: `Reversed Sale #${saleRow.invoiceNumber} (Total: Rs. ${Number(saleRow.total).toLocaleString()}). Reason: ${reason}`
          });
          return { status: 200, body: { success: true, targetType: "sale", id: saleRow.id } };
        }
        if (targetType === "payment") {
          if (!paymentId) return { status: 400, body: { error: "Missing paymentId for reversal." } };
          const [payRow] = await tx.select().from(payments).where(and10(eq10(payments.id, paymentId), eq10(payments.shopId, ctx.shopId))).for("update").limit(1);
          if (!payRow) return { status: 404, body: { error: "Payment not found." } };
          if (payRow.isReversed) return { status: 409, body: { error: "Payment is already reversed." } };
          await tx.update(payments).set({
            isReversed: true,
            reversedAt: timestamp2,
            reversedBy: authUser.name,
            reversalReason: reason
          }).where(eq10(payments.id, payRow.id));
          const allocs = await tx.select().from(paymentAllocations).where(
            and10(
              eq10(paymentAllocations.shopId, ctx.shopId),
              eq10(paymentAllocations.paymentId, payRow.id)
            )
          );
          for (const alloc of allocs) {
            const [sRow] = await tx.select().from(sales).where(and10(eq10(sales.id, alloc.saleId), eq10(sales.shopId, ctx.shopId))).for("update").limit(1);
            if (sRow && !sRow.isReversed) {
              const newPaid = Math.max(0, Number(sRow.amountPaid) - Number(alloc.amount));
              const newOut = Math.max(0, Number(sRow.total) - newPaid);
              const nextStatus = newOut === 0 ? "paid" : newPaid > 0 ? "partial" : "outstanding";
              await tx.update(sales).set({ amountPaid: newPaid, outstandingAmount: newOut, status: nextStatus }).where(eq10(sales.id, sRow.id));
            }
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Reversed",
            entityType: "Payment",
            entityId: payRow.paymentNumber,
            summary: `Reversed Payment #${payRow.paymentNumber} of Rs. ${Number(payRow.amount).toLocaleString()} from ${payRow.dealerName}. Reason: ${reason}`
          });
          return { status: 200, body: { success: true, targetType: "payment", id: payRow.id } };
        }
        if (targetType === "supplier_purchase") {
          if (!purchaseId) return { status: 400, body: { error: "Missing purchaseId for reversal." } };
          const [purRow] = await tx.select().from(supplierPurchases).where(and10(eq10(supplierPurchases.id, purchaseId), eq10(supplierPurchases.shopId, ctx.shopId))).for("update").limit(1);
          if (!purRow) return { status: 404, body: { error: "Supplier purchase not found." } };
          if (purRow.isReversed) return { status: 409, body: { error: "Purchase is already reversed." } };
          await tx.update(supplierPurchases).set({
            isReversed: true,
            reversedAt: timestamp2,
            reversedBy: authUser.name,
            reversalReason: reason
          }).where(eq10(supplierPurchases.id, purRow.id));
          const linkedAllocs = await tx.select().from(supplierPaymentAllocations).where(
            and10(
              eq10(supplierPaymentAllocations.shopId, ctx.shopId),
              eq10(supplierPaymentAllocations.purchaseId, purRow.id)
            )
          );
          for (const alloc of linkedAllocs) {
            const allForPay = await tx.select().from(supplierPaymentAllocations).where(
              and10(
                eq10(supplierPaymentAllocations.shopId, ctx.shopId),
                eq10(supplierPaymentAllocations.supplierPaymentId, alloc.supplierPaymentId)
              )
            );
            if (allForPay.length <= 1) {
              await tx.update(supplierPayments).set({
                isReversed: true,
                reversedAt: timestamp2,
                reversedBy: authUser.name,
                reversalReason: `Auto-reversed with voided Purchase #${purRow.purchaseNumber}`
              }).where(
                and10(eq10(supplierPayments.id, alloc.supplierPaymentId), eq10(supplierPayments.isReversed, false))
              );
            } else {
              await tx.delete(supplierPaymentAllocations).where(eq10(supplierPaymentAllocations.id, alloc.id));
            }
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Reversed",
            entityType: "SupplierPurchase",
            entityId: purRow.purchaseNumber,
            summary: `Reversed Stock Taken #${purRow.purchaseNumber} from ${purRow.dealerName}. Reason: ${reason}`
          });
          return { status: 200, body: { success: true, targetType: "supplier_purchase", id: purRow.id } };
        }
        if (targetType === "supplier_payment") {
          if (!supplierPaymentId) {
            return { status: 400, body: { error: "Missing supplierPaymentId for reversal." } };
          }
          const [spRow] = await tx.select().from(supplierPayments).where(
            and10(
              eq10(supplierPayments.id, supplierPaymentId),
              eq10(supplierPayments.shopId, ctx.shopId)
            )
          ).for("update").limit(1);
          if (!spRow) return { status: 404, body: { error: "Supplier payment not found." } };
          if (spRow.isReversed) return { status: 409, body: { error: "Supplier payment is already reversed." } };
          await tx.update(supplierPayments).set({
            isReversed: true,
            reversedAt: timestamp2,
            reversedBy: authUser.name,
            reversalReason: reason
          }).where(eq10(supplierPayments.id, spRow.id));
          const allocs = await tx.select().from(supplierPaymentAllocations).where(
            and10(
              eq10(supplierPaymentAllocations.shopId, ctx.shopId),
              eq10(supplierPaymentAllocations.supplierPaymentId, spRow.id)
            )
          );
          for (const alloc of allocs) {
            const [pur] = await tx.select().from(supplierPurchases).where(eq10(supplierPurchases.id, alloc.purchaseId)).for("update").limit(1);
            if (pur && !pur.isReversed) {
              const newPaid = Math.max(0, Number(pur.amountPaid) - Number(alloc.amount));
              const newOwed = Math.max(0, Number(pur.totalAmount) - newPaid);
              const nextStatus = newOwed === 0 ? "paid" : newPaid > 0 ? "partial" : "unpaid";
              await tx.update(supplierPurchases).set({ amountPaid: newPaid, balanceOwed: newOwed, status: nextStatus }).where(eq10(supplierPurchases.id, pur.id));
            }
          }
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Reversed",
            entityType: "SupplierPayment",
            entityId: spRow.paymentNumber,
            summary: `Reversed Supplier Payment #${spRow.paymentNumber} of Rs. ${Number(spRow.amount).toLocaleString()} to ${spRow.dealerName}. Reason: ${reason}`
          });
          return { status: 200, body: { success: true, targetType: "supplier_payment", id: spRow.id } };
        }
        if (targetType === "expense") {
          if (!expenseId) return { status: 400, body: { error: "Missing expenseId for reversal." } };
          const [expRow] = await tx.select().from(expenses).where(and10(eq10(expenses.id, expenseId), eq10(expenses.shopId, ctx.shopId))).for("update").limit(1);
          if (!expRow) return { status: 404, body: { error: "Expense not found." } };
          if (expRow.isReversed) return { status: 409, body: { error: "Expense is already reversed." } };
          await tx.update(expenses).set({
            isReversed: true,
            reversedAt: timestamp2,
            reversedBy: authUser.name,
            reversalReason: reason
          }).where(eq10(expenses.id, expRow.id));
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Reversed",
            entityType: "Expense",
            entityId: expRow.expenseNumber,
            summary: `Reversed Expense #${expRow.expenseNumber} (${expRow.title}) of Rs. ${Number(expRow.amount).toLocaleString()}. Reason: ${reason}`
          });
          return { status: 200, body: { success: true, targetType: "expense", id: expRow.id } };
        }
        if (targetType === "owner_capital") {
          const targetOwnerId = ownerEntryId || entryId;
          if (!targetOwnerId) {
            return { status: 400, body: { error: "Missing ownerEntryId for reversal." } };
          }
          const [entryRow] = await tx.select().from(ownerCapitalEntries).where(and10(eq10(ownerCapitalEntries.id, targetOwnerId), eq10(ownerCapitalEntries.shopId, ctx.shopId))).for("update").limit(1);
          if (!entryRow) return { status: 404, body: { error: "Owner capital entry not found." } };
          if (entryRow.isReversed) {
            return { status: 409, body: { error: "Owner entry is already reversed." } };
          }
          await tx.update(ownerCapitalEntries).set({
            isReversed: true,
            reversedAt: timestamp2,
            reversedBy: authUser.name,
            reversalReason: reason
          }).where(eq10(ownerCapitalEntries.id, entryRow.id));
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Reversed",
            entityType: "OwnerCapital",
            entityId: entryRow.entryNumber,
            summary: `Reversed Owner ${entryRow.entryType === "withdrawal" ? "Drawing" : "Deposit"} #${entryRow.entryNumber} of Rs. ${Number(entryRow.amount).toLocaleString()}. Reason: ${reason}`
          });
          return { status: 200, body: { success: true, targetType: "owner_capital", id: entryRow.id } };
        }
        if (!loanId) return { status: 400, body: { error: "Missing loanId for reversal." } };
        const [loanRow] = await tx.select().from(dealerLoans).where(and10(eq10(dealerLoans.id, loanId), eq10(dealerLoans.shopId, ctx.shopId))).for("update").limit(1);
        if (!loanRow) return { status: 404, body: { error: "Cash loan not found." } };
        if (loanRow.isReversed) return { status: 409, body: { error: "Loan is already reversed." } };
        await tx.update(dealerLoans).set({
          isReversed: true,
          reversedAt: timestamp2,
          reversedBy: authUser.name,
          reversalReason: reason
        }).where(eq10(dealerLoans.id, loanRow.id));
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Reversed",
          entityType: "Loan",
          entityId: loanRow.loanNumber,
          summary: `Reversed Cash Loan #${loanRow.loanNumber} of Rs. ${Number(loanRow.amount).toLocaleString()} for ${loanRow.dealerName}. Reason: ${reason}`
        });
        return { status: 200, body: { success: true, targetType: "loan", id: loanRow.id } };
      }
    });
    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error("Failed to process reversal:", err);
    return res.status(500).json({ error: "Unable to reverse transaction." });
  }
});
reversalAndDeleteRouter.delete(
  "/sales/:id",
  requireFeature("sales.reversals"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const saleId = String(req.params.id || "").trim();
    if (!saleId) return res.status(400).json({ error: "Invalid sale ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [saleRow] = await tx.select().from(sales).where(and10(eq10(sales.id, saleId), eq10(sales.shopId, ctx.shopId))).for("update").limit(1);
        if (!saleRow) {
          return { status: 404, body: { error: "Invoice not found." } };
        }
        const { deletedPaymentIds, historyTokens } = await deleteSaleCascadeInTx(tx, ctx.shopId, saleRow);
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true, deletedPaymentIds } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete sale failed:", err);
      return res.status(500).json({ error: "Unable to delete invoice." });
    }
  }
);
reversalAndDeleteRouter.delete(
  "/payments/:id",
  requireFeature("payments.receipts"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const paymentId = String(req.params.id || "").trim();
    if (!paymentId) return res.status(400).json({ error: "Invalid payment ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [payRow] = await tx.select().from(payments).where(and10(eq10(payments.id, paymentId), eq10(payments.shopId, ctx.shopId))).for("update").limit(1);
        if (!payRow) {
          return { status: 404, body: { error: "Payment not found." } };
        }
        const allocs = await tx.select().from(paymentAllocations).where(and10(eq10(paymentAllocations.shopId, ctx.shopId), eq10(paymentAllocations.paymentId, paymentId)));
        if (!payRow.isReversed) {
          for (const alloc of allocs) {
            const [saleRow] = await tx.select().from(sales).where(and10(eq10(sales.id, alloc.saleId), eq10(sales.shopId, ctx.shopId))).for("update").limit(1);
            if (saleRow && !saleRow.isReversed) {
              const nextPaid = Math.max(0, saleRow.amountPaid - alloc.amount);
              const nextOutstanding = Math.max(0, saleRow.total - nextPaid);
              const nextStatus = nextOutstanding <= 0 ? "paid" : nextPaid > 0 ? "partial" : "outstanding";
              await tx.update(sales).set({
                amountPaid: nextPaid,
                outstandingAmount: nextOutstanding,
                status: nextStatus
              }).where(eq10(sales.id, saleRow.id));
            }
          }
        }
        await tx.delete(paymentAllocations).where(and10(eq10(paymentAllocations.shopId, ctx.shopId), eq10(paymentAllocations.paymentId, paymentId)));
        await tx.delete(payments).where(and10(eq10(payments.id, paymentId), eq10(payments.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [payRow.id, payRow.paymentNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete payment failed:", err);
      return res.status(500).json({ error: "Unable to delete payment." });
    }
  }
);
reversalAndDeleteRouter.delete(
  "/dealer-loans/:id",
  requireFeature("dealers.cash_loans"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const loanId = String(req.params.id || "").trim();
    if (!loanId) return res.status(400).json({ error: "Invalid loan ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [loanRow] = await tx.select().from(dealerLoans).where(and10(eq10(dealerLoans.id, loanId), eq10(dealerLoans.shopId, ctx.shopId))).limit(1);
        if (!loanRow) {
          return { status: 404, body: { error: "Loan not found." } };
        }
        await tx.delete(dealerLoans).where(and10(eq10(dealerLoans.id, loanId), eq10(dealerLoans.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [loanRow.id, loanRow.loanNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete dealer loan failed:", err);
      return res.status(500).json({ error: "Unable to delete dealer loan." });
    }
  }
);
reversalAndDeleteRouter.delete(
  "/dealers/:id",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const dealerId = String(req.params.id || "").trim();
    if (!dealerId) return res.status(400).json({ error: "Invalid dealer ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [dealerRow] = await tx.select().from(dealers).where(and10(eq10(dealers.id, dealerId), eq10(dealers.shopId, ctx.shopId))).limit(1);
        if (!dealerRow) {
          return { status: 404, body: { error: "Dealer not found." } };
        }
        if (dealerRow.isWalkIn) {
          return { status: 400, body: { error: "Default Cash Customer cannot be deleted." } };
        }
        const historyTokens = [dealerRow.id, dealerRow.businessName];
        const dealerSales = await tx.select().from(sales).where(and10(eq10(sales.shopId, ctx.shopId), eq10(sales.dealerId, dealerId)));
        for (const s of dealerSales) {
          const resSale = await deleteSaleCascadeInTx(tx, ctx.shopId, s);
          historyTokens.push(...resSale.historyTokens);
        }
        const remainingPayments = await tx.select().from(payments).where(and10(eq10(payments.shopId, ctx.shopId), eq10(payments.dealerId, dealerId)));
        for (const p of remainingPayments) {
          historyTokens.push(p.id, p.paymentNumber);
          await tx.delete(paymentAllocations).where(and10(eq10(paymentAllocations.shopId, ctx.shopId), eq10(paymentAllocations.paymentId, p.id)));
        }
        if (remainingPayments.length > 0) {
          await tx.delete(payments).where(and10(eq10(payments.shopId, ctx.shopId), eq10(payments.dealerId, dealerId)));
        }
        const loans = await tx.select().from(dealerLoans).where(and10(eq10(dealerLoans.shopId, ctx.shopId), eq10(dealerLoans.dealerId, dealerId)));
        for (const l of loans) {
          historyTokens.push(l.id, l.loanNumber);
        }
        if (loans.length > 0) {
          await tx.delete(dealerLoans).where(and10(eq10(dealerLoans.shopId, ctx.shopId), eq10(dealerLoans.dealerId, dealerId)));
        }
        const supPurchases = await tx.select().from(supplierPurchases).where(and10(eq10(supplierPurchases.shopId, ctx.shopId), eq10(supplierPurchases.dealerId, dealerId)));
        for (const sp of supPurchases) {
          historyTokens.push(sp.id, sp.purchaseNumber);
        }
        const supPayments = await tx.select().from(supplierPayments).where(and10(eq10(supplierPayments.shopId, ctx.shopId), eq10(supplierPayments.dealerId, dealerId)));
        for (const spay of supPayments) {
          historyTokens.push(spay.id, spay.paymentNumber);
          await tx.delete(supplierPaymentAllocations).where(
            and10(
              eq10(supplierPaymentAllocations.shopId, ctx.shopId),
              eq10(supplierPaymentAllocations.supplierPaymentId, spay.id)
            )
          );
        }
        if (supPayments.length > 0) {
          await tx.delete(supplierPayments).where(and10(eq10(supplierPayments.shopId, ctx.shopId), eq10(supplierPayments.dealerId, dealerId)));
        }
        if (supPurchases.length > 0) {
          await tx.delete(supplierPurchases).where(and10(eq10(supplierPurchases.shopId, ctx.shopId), eq10(supplierPurchases.dealerId, dealerId)));
        }
        await tx.update(mobileUnits).set({ supplierDealerId: null, supplierPurchaseId: null }).where(and10(eq10(mobileUnits.shopId, ctx.shopId), eq10(mobileUnits.supplierDealerId, dealerId)));
        const orphanSoldUnits = await tx.select({
          id: mobileUnits.id,
          productId: mobileUnits.productId,
          shelfId: mobileUnits.shelfId,
          shelfNumber: mobileUnits.shelfNumber
        }).from(mobileUnits).where(
          and10(
            eq10(mobileUnits.shopId, ctx.shopId),
            eq10(mobileUnits.soldToDealerId, dealerId),
            eq10(mobileUnits.status, "sold")
          )
        ).for("update");
        if (orphanSoldUnits.length > 0) {
          await restoreInventoryIncrementTx(
            tx,
            ctx.shopId,
            orphanSoldUnits.map((u) => ({
              productId: u.productId,
              shelfId: u.shelfId,
              shelfNumber: u.shelfNumber,
              quantity: 1
            }))
          );
        }
        await tx.update(mobileUnits).set({
          status: "available",
          soldSaleId: null,
          soldInvoiceNumber: null,
          soldToDealerId: null,
          soldToDealerName: null,
          soldAt: null,
          soldPrice: null
        }).where(and10(eq10(mobileUnits.shopId, ctx.shopId), eq10(mobileUnits.soldToDealerId, dealerId)));
        await tx.delete(dealers).where(and10(eq10(dealers.id, dealerId), eq10(dealers.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete dealer failed:", err);
      return res.status(500).json({ error: "Unable to delete dealer." });
    }
  }
);
async function deleteSupplierPurchaseCascadeInTx(tx, shopId, pur) {
  const historyTokens = [pur.id, pur.purchaseNumber];
  const allocs = await tx.select().from(supplierPaymentAllocations).where(
    and10(
      eq10(supplierPaymentAllocations.shopId, shopId),
      eq10(supplierPaymentAllocations.purchaseId, pur.id)
    )
  );
  const affectedSpayIds = new Set(allocs.map((a) => a.supplierPaymentId));
  const directUpfrontPayments = await tx.select({ id: supplierPayments.id }).from(supplierPayments).where(and10(eq10(supplierPayments.shopId, shopId), eq10(supplierPayments.purchaseId, pur.id)));
  for (const dp of directUpfrontPayments) {
    affectedSpayIds.add(dp.id);
  }
  if (allocs.length > 0) {
    await tx.delete(supplierPaymentAllocations).where(
      and10(
        eq10(supplierPaymentAllocations.shopId, shopId),
        eq10(supplierPaymentAllocations.purchaseId, pur.id)
      )
    );
  }
  for (const spId of affectedSpayIds) {
    const remainingAllocs = await tx.select().from(supplierPaymentAllocations).where(
      and10(
        eq10(supplierPaymentAllocations.shopId, shopId),
        eq10(supplierPaymentAllocations.supplierPaymentId, spId)
      )
    );
    const [sp] = await tx.select().from(supplierPayments).where(and10(eq10(supplierPayments.id, spId), eq10(supplierPayments.shopId, shopId))).for("update").limit(1);
    if (!sp) continue;
    const removedSum = allocs.filter((a) => a.supplierPaymentId === spId).reduce((s, a) => s + Number(a.amount || 0), 0);
    if (remainingAllocs.length === 0 && (sp.purchaseId === pur.id || Number(sp.amount) <= removedSum + 0.01)) {
      historyTokens.push(sp.id, sp.paymentNumber);
      await tx.delete(supplierPayments).where(and10(eq10(supplierPayments.shopId, shopId), eq10(supplierPayments.id, spId)));
    } else if (removedSum > 0) {
      const nextAmount = Math.max(0, roundPKR(Number(sp.amount) - removedSum));
      if (nextAmount <= 0) {
        await tx.delete(supplierPaymentAllocations).where(
          and10(
            eq10(supplierPaymentAllocations.shopId, shopId),
            eq10(supplierPaymentAllocations.supplierPaymentId, spId)
          )
        );
        historyTokens.push(sp.id, sp.paymentNumber);
        await tx.delete(supplierPayments).where(and10(eq10(supplierPayments.shopId, shopId), eq10(supplierPayments.id, spId)));
      } else {
        const reconciled = reconcileTruncatedPaymentFields(
          sp.paymentMethod,
          sp.paymentBreakdown,
          sp.referenceNumber,
          nextAmount
        );
        await tx.update(supplierPayments).set({
          amount: nextAmount,
          ...reconciled
        }).where(and10(eq10(supplierPayments.id, spId), eq10(supplierPayments.shopId, shopId)));
      }
    }
  }
  await tx.delete(supplierPurchases).where(and10(eq10(supplierPurchases.id, pur.id), eq10(supplierPurchases.shopId, shopId)));
  return { historyTokens };
}
async function trimExcessPaymentsForPurchaseInTx(tx, shopId, purchaseId, excessAmount) {
  let remainingExcess = Math.max(0, roundPKR(excessAmount));
  const historyTokens = [];
  if (remainingExcess <= 0) return { historyTokens };
  const allocs = await tx.select().from(supplierPaymentAllocations).where(
    and10(
      eq10(supplierPaymentAllocations.shopId, shopId),
      eq10(supplierPaymentAllocations.purchaseId, purchaseId)
    )
  );
  for (const alloc of allocs) {
    if (remainingExcess <= 0) break;
    const allocAmount = Math.max(0, roundPKR(Number(alloc.amount || 0)));
    if (allocAmount <= 0) continue;
    const deduct = Math.min(remainingExcess, allocAmount);
    remainingExcess = Math.max(0, roundPKR(remainingExcess - deduct));
    const [sp] = await tx.select().from(supplierPayments).where(and10(eq10(supplierPayments.id, alloc.supplierPaymentId), eq10(supplierPayments.shopId, shopId))).for("update").limit(1);
    if (deduct >= allocAmount) {
      await tx.delete(supplierPaymentAllocations).where(
        and10(
          eq10(supplierPaymentAllocations.id, alloc.id),
          eq10(supplierPaymentAllocations.shopId, shopId)
        )
      );
    } else {
      await tx.update(supplierPaymentAllocations).set({ amount: roundPKR(allocAmount - deduct) }).where(
        and10(
          eq10(supplierPaymentAllocations.id, alloc.id),
          eq10(supplierPaymentAllocations.shopId, shopId)
        )
      );
    }
    if (!sp) continue;
    const nextPaymentAmount = Math.max(0, roundPKR(Number(sp.amount) - deduct));
    const remainingForSp = await tx.select().from(supplierPaymentAllocations).where(
      and10(
        eq10(supplierPaymentAllocations.shopId, shopId),
        eq10(supplierPaymentAllocations.supplierPaymentId, sp.id)
      )
    );
    if (nextPaymentAmount <= 0 || remainingForSp.length === 0 && sp.purchaseId === purchaseId) {
      if (remainingForSp.length > 0) {
        await tx.delete(supplierPaymentAllocations).where(
          and10(
            eq10(supplierPaymentAllocations.shopId, shopId),
            eq10(supplierPaymentAllocations.supplierPaymentId, sp.id)
          )
        );
      }
      historyTokens.push(sp.id, sp.paymentNumber);
      await tx.delete(supplierPayments).where(and10(eq10(supplierPayments.id, sp.id), eq10(supplierPayments.shopId, shopId)));
    } else {
      const reconciled = reconcileTruncatedPaymentFields(
        sp.paymentMethod,
        sp.paymentBreakdown,
        sp.referenceNumber,
        nextPaymentAmount
      );
      await tx.update(supplierPayments).set({
        amount: nextPaymentAmount,
        ...reconciled
      }).where(and10(eq10(supplierPayments.id, sp.id), eq10(supplierPayments.shopId, shopId)));
    }
  }
  return { historyTokens };
}
reversalAndDeleteRouter.delete(
  "/supplier-purchases/:id",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const purchaseId = String(req.params.id || "").trim();
    if (!purchaseId) return res.status(400).json({ error: "Invalid purchase ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [pur] = await tx.select().from(supplierPurchases).where(and10(eq10(supplierPurchases.id, purchaseId), eq10(supplierPurchases.shopId, ctx.shopId))).for("update").limit(1);
        if (!pur) return { status: 404, body: { error: "Supplier purchase not found." } };
        const { historyTokens } = await deleteSupplierPurchaseCascadeInTx(tx, ctx.shopId, pur);
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete supplier purchase failed:", err);
      return res.status(500).json({ error: "Unable to delete supplier purchase." });
    }
  }
);
reversalAndDeleteRouter.delete(
  "/supplier-payments/:id",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const paymentId = String(req.params.id || "").trim();
    if (!paymentId) return res.status(400).json({ error: "Invalid supplier payment ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [sp] = await tx.select().from(supplierPayments).where(and10(eq10(supplierPayments.id, paymentId), eq10(supplierPayments.shopId, ctx.shopId))).limit(1);
        if (!sp) return { status: 404, body: { error: "Supplier payment not found." } };
        const allocs = await tx.select().from(supplierPaymentAllocations).where(
          and10(
            eq10(supplierPaymentAllocations.shopId, ctx.shopId),
            eq10(supplierPaymentAllocations.supplierPaymentId, sp.id)
          )
        );
        for (const al of allocs) {
          const [pur] = await tx.select().from(supplierPurchases).where(eq10(supplierPurchases.id, al.purchaseId)).for("update").limit(1);
          if (pur && !pur.isReversed) {
            const newPaid = Math.max(0, Number(pur.amountPaid) - Number(al.amount));
            const newOwed = Math.max(0, Number(pur.totalAmount) - newPaid);
            const nextStatus = newOwed === 0 ? "paid" : newPaid > 0 ? "partial" : "unpaid";
            await tx.update(supplierPurchases).set({ amountPaid: newPaid, balanceOwed: newOwed, status: nextStatus }).where(eq10(supplierPurchases.id, pur.id));
          }
        }
        await tx.delete(supplierPaymentAllocations).where(
          and10(
            eq10(supplierPaymentAllocations.shopId, ctx.shopId),
            eq10(supplierPaymentAllocations.supplierPaymentId, sp.id)
          )
        );
        await tx.delete(supplierPayments).where(and10(eq10(supplierPayments.id, sp.id), eq10(supplierPayments.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [sp.id, sp.paymentNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete supplier payment failed:", err);
      return res.status(500).json({ error: "Unable to delete supplier payment." });
    }
  }
);
reversalAndDeleteRouter.delete(
  "/mobile-units/:id",
  requireFeature("mobiles.imei_inventory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const unitId = String(req.params.id || "").trim();
    if (!unitId) return res.status(400).json({ error: "Invalid mobile unit ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [unitRow] = await tx.select().from(mobileUnits).where(and10(eq10(mobileUnits.id, unitId), eq10(mobileUnits.shopId, ctx.shopId))).for("update").limit(1);
        if (!unitRow) {
          return { status: 404, body: { error: "Mobile unit not found." } };
        }
        if (unitRow.status === "sold") {
          return {
            status: 409,
            body: {
              error: `IMEI ${unitRow.imei} is marked SOLD${unitRow.soldInvoiceNumber ? ` on ${unitRow.soldInvoiceNumber}` : ""}. Reverse or delete the linked invoice before deleting this unit.`
            }
          };
        }
        if (unitRow.status === "available") {
          const [loc] = await tx.select().from(inventoryLocations).where(
            and10(
              eq10(inventoryLocations.shopId, ctx.shopId),
              eq10(inventoryLocations.productId, unitRow.productId),
              eq10(inventoryLocations.shelfId, unitRow.shelfId)
            )
          ).for("update").limit(1);
          if (loc) {
            await tx.update(inventoryLocations).set({ quantity: Math.max(0, loc.quantity - 1), updatedAt: /* @__PURE__ */ new Date() }).where(eq10(inventoryLocations.id, loc.id));
          }
        }
        const historyTokens = [unitRow.id, unitRow.imei];
        if (unitRow.supplierPurchaseId || unitRow.supplierDealerId) {
          const purchaseConditions = [];
          if (unitRow.supplierPurchaseId) {
            purchaseConditions.push(eq10(supplierPurchases.id, unitRow.supplierPurchaseId));
          }
          if (unitRow.supplierDealerId) {
            purchaseConditions.push(eq10(supplierPurchases.dealerId, unitRow.supplierDealerId));
          }
          const candidatePurchases = await tx.select().from(supplierPurchases).where(
            and10(
              eq10(supplierPurchases.shopId, ctx.shopId),
              purchaseConditions.length > 1 ? or4(...purchaseConditions) : purchaseConditions[0]
            )
          );
          const linkedPur = findLinkedSupplierPurchaseForMobileUnit(
            {
              id: unitRow.id,
              imei: unitRow.imei,
              modelName: unitRow.modelName,
              lotNumber: unitRow.lotNumber,
              supplierDealerId: unitRow.supplierDealerId,
              supplierPurchaseId: unitRow.supplierPurchaseId,
              purchaseCost: Number(unitRow.purchaseCost),
              addedAt: unitRow.addedAt
            },
            candidatePurchases.map((p) => ({
              ...p,
              totalAmount: Number(p.totalAmount),
              amountPaid: Number(p.amountPaid),
              balanceOwed: Number(p.balanceOwed)
            }))
          );
          if (linkedPur) {
            const [lockedPur] = await tx.select().from(supplierPurchases).where(
              and10(eq10(supplierPurchases.id, linkedPur.id), eq10(supplierPurchases.shopId, ctx.shopId))
            ).for("update").limit(1);
            if (lockedPur && !lockedPur.isReversed) {
              const relatedUnits = await tx.select({
                id: mobileUnits.id,
                imei: mobileUnits.imei,
                modelName: mobileUnits.modelName,
                lotNumber: mobileUnits.lotNumber,
                supplierDealerId: mobileUnits.supplierDealerId,
                supplierPurchaseId: mobileUnits.supplierPurchaseId,
                purchaseCost: mobileUnits.purchaseCost,
                addedAt: mobileUnits.addedAt
              }).from(mobileUnits).where(
                and10(
                  eq10(mobileUnits.shopId, ctx.shopId),
                  or4(
                    eq10(mobileUnits.supplierPurchaseId, lockedPur.id),
                    eq10(mobileUnits.supplierDealerId, lockedPur.dealerId)
                  )
                )
              );
              const otherLinkedUnitsCount = countOtherMobileUnitsForPurchase(
                {
                  id: unitRow.id,
                  imei: unitRow.imei,
                  modelName: unitRow.modelName,
                  lotNumber: unitRow.lotNumber,
                  supplierDealerId: unitRow.supplierDealerId,
                  supplierPurchaseId: unitRow.supplierPurchaseId,
                  purchaseCost: Number(unitRow.purchaseCost),
                  addedAt: unitRow.addedAt
                },
                {
                  id: lockedPur.id,
                  purchaseNumber: lockedPur.purchaseNumber,
                  dealerId: lockedPur.dealerId,
                  totalAmount: Number(lockedPur.totalAmount),
                  amountPaid: Number(lockedPur.amountPaid),
                  balanceOwed: Number(lockedPur.balanceOwed),
                  status: lockedPur.status,
                  lotNumber: lockedPur.lotNumber,
                  itemsSummary: lockedPur.itemsSummary,
                  purchasedAt: lockedPur.purchasedAt,
                  isReversed: lockedPur.isReversed
                },
                relatedUnits.map((u) => ({
                  ...u,
                  purchaseCost: Number(u.purchaseCost)
                }))
              );
              const plan = planMobileUnitPurchaseReconciliation({
                unit: {
                  id: unitRow.id,
                  imei: unitRow.imei,
                  modelName: unitRow.modelName,
                  lotNumber: unitRow.lotNumber,
                  supplierDealerId: unitRow.supplierDealerId,
                  supplierPurchaseId: unitRow.supplierPurchaseId,
                  purchaseCost: Number(unitRow.purchaseCost),
                  addedAt: unitRow.addedAt
                },
                purchase: {
                  id: lockedPur.id,
                  purchaseNumber: lockedPur.purchaseNumber,
                  dealerId: lockedPur.dealerId,
                  totalAmount: Number(lockedPur.totalAmount),
                  amountPaid: Number(lockedPur.amountPaid),
                  balanceOwed: Number(lockedPur.balanceOwed),
                  status: lockedPur.status,
                  lotNumber: lockedPur.lotNumber,
                  itemsSummary: lockedPur.itemsSummary,
                  purchasedAt: lockedPur.purchasedAt,
                  isReversed: lockedPur.isReversed
                },
                otherLinkedUnitsCount
              });
              if (plan.mode === "delete_purchase") {
                const cascade = await deleteSupplierPurchaseCascadeInTx(tx, ctx.shopId, lockedPur);
                historyTokens.push(...cascade.historyTokens);
              } else {
                await tx.update(supplierPurchases).set({
                  totalAmount: plan.nextTotal,
                  amountPaid: plan.nextAmountPaid,
                  balanceOwed: plan.nextBalanceOwed,
                  status: plan.nextStatus,
                  itemsSummary: plan.nextSummary ?? lockedPur.itemsSummary
                }).where(
                  and10(eq10(supplierPurchases.id, lockedPur.id), eq10(supplierPurchases.shopId, ctx.shopId))
                );
                if (plan.excessPaid > 0) {
                  const trimmed = await trimExcessPaymentsForPurchaseInTx(
                    tx,
                    ctx.shopId,
                    lockedPur.id,
                    plan.excessPaid
                  );
                  historyTokens.push(...trimmed.historyTokens);
                }
              }
            }
          }
        }
        await tx.delete(mobileUnits).where(and10(eq10(mobileUnits.id, unitId), eq10(mobileUnits.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete mobile unit failed:", err);
      return res.status(500).json({ error: "Unable to delete mobile unit." });
    }
  }
);

// src/server/routes/commerce/dailyRegisterAndFinanceRoutes.ts
import { Router as Router7 } from "express";
import { and as and11, desc as desc6, eq as eq11 } from "drizzle-orm";
import { z as z3 } from "zod";
var dailyRegisterAndFinanceRouter = Router7();
dailyRegisterAndFinanceRouter.get("/daily-registers", async (req, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx;
    const db = getDb();
    const expensesEnabled = isShopFeatureEnabled(ctx, "expenses.management");
    const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, "cash.owner_drawings");
    const rows = await db.select().from(dailyRegisters).where(eq11(dailyRegisters.shopId, ctx.shopId)).orderBy(desc6(dailyRegisters.businessDate)).limit(90);
    return res.json({
      dailyRegisters: rows.map((r) => ({
        ...r,
        openingCash: Number(r.openingCash),
        cashSalesTotal: Number(r.cashSalesTotal),
        cashPaymentsReceived: Number(r.cashPaymentsReceived),
        cashLoansGiven: Number(r.cashLoansGiven),
        cashSupplierPayments: Number(r.cashSupplierPayments ?? 0),
        cashExpenses: expensesEnabled ? Number(r.cashExpenses) : 0,
        ownerCashAdded: ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerCashAdded ?? 0) : 0,
        ownerDrawingsCash: ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerDrawingsCash ?? 0) : 0,
        expectedClosingCash: Number(r.expectedClosingCash),
        actualClosingCash: r.actualClosingCash !== null && r.actualClosingCash !== void 0 ? Number(r.actualClosingCash) : null,
        variance: r.variance !== null && r.variance !== void 0 ? Number(r.variance) : null
      }))
    });
  } catch (err) {
    console.error("Failed to list daily registers:", err);
    return res.status(500).json({ error: "Unable to load daily registers." });
  }
});
dailyRegisterAndFinanceRouter.post("/daily-registers", async (req, res) => {
  const ctx = req.shopCtx;
  const authUser = req.authUser;
  const raw = unwrapPayload(req.body);
  const schema = z3.object({
    id: z3.string().min(3).max(64).optional(),
    businessDate: z3.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    openingCash: z3.number().nonnegative(),
    openingNotes: z3.string().max(400).optional().default("")
  });
  const parsed = schema.safeParse({
    id: raw.id,
    businessDate: raw.businessDate || formatServerDate(/* @__PURE__ */ new Date()),
    openingCash: Number(raw.openingCash ?? 0),
    openingNotes: raw.openingNotes || ""
  });
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid daily opening payload." });
  }
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const d = parsed.data;
    const now = /* @__PURE__ */ new Date();
    const openedAt = formatServerTimestamp(now);
    const registerId = d.id || makeId("reg");
    const outcome = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(dailyRegisters).where(and11(eq11(dailyRegisters.shopId, ctx.shopId), eq11(dailyRegisters.businessDate, d.businessDate))).limit(1);
      if (existing) {
        if (existing.status === "open") {
          return { status: 409, body: { error: `Register for ${d.businessDate} is already open.` } };
        }
        return {
          status: 409,
          body: { error: `Register for ${d.businessDate} is already closed. Reopen it to edit.` }
        };
      }
      const [created] = await tx.insert(dailyRegisters).values({
        id: registerId,
        shopId: ctx.shopId,
        businessDate: d.businessDate,
        status: "open",
        openingCash: roundPKR(d.openingCash),
        openedById: authUser.id,
        openedByName: authUser.name,
        openedAt,
        openingNotes: d.openingNotes,
        cashSalesTotal: 0,
        cashPaymentsReceived: 0,
        cashLoansGiven: 0,
        cashSupplierPayments: 0,
        cashExpenses: 0,
        ownerCashAdded: 0,
        ownerDrawingsCash: 0,
        expectedClosingCash: roundPKR(d.openingCash),
        actualClosingCash: null,
        variance: null,
        closedById: null,
        closedByName: null,
        closedAt: null,
        closingNotes: ""
      }).returning();
      await tx.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: ctx.shopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: "Created",
        entityType: "DailyRegister",
        entityId: created.id,
        summary: `Opened daily register (${d.businessDate}) with Rs. ${roundPKR(d.openingCash).toLocaleString()}`
      });
      return { status: 201, body: { register: created } };
    });
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: "Register for this date already exists." });
    }
    console.error("Open daily register failed:", err);
    return res.status(500).json({ error: "Unable to open daily register." });
  }
});
dailyRegisterAndFinanceRouter.patch("/daily-registers/:id", async (req, res) => {
  const ctx = req.shopCtx;
  const authUser = req.authUser;
  const id = String(req.params.id || "").trim();
  if (!id) return res.status(400).json({ error: "Invalid register ID." });
  const body = unwrapPayload(req.body);
  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const now = /* @__PURE__ */ new Date();
    const outcome = await db.transaction(async (tx) => {
      const [reg] = await tx.select().from(dailyRegisters).where(and11(eq11(dailyRegisters.id, id), eq11(dailyRegisters.shopId, ctx.shopId))).for("update").limit(1);
      if (!reg) {
        return { status: 404, body: { error: "Daily register not found." } };
      }
      if (body.action === "reopen") {
        if (!canReverseTransactions(ctx)) {
          return { status: 403, body: { error: "Only Owner or Manager can reopen a closed register." } };
        }
        if (reg.status === "open") {
          return { status: 409, body: { error: "Daily register is already open." } };
        }
        const [updated2] = await tx.update(dailyRegisters).set({
          status: "open",
          closedById: null,
          closedByName: null,
          closedAt: null,
          actualClosingCash: null,
          variance: null
        }).where(eq11(dailyRegisters.id, reg.id)).returning();
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(now, true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Updated",
          entityType: "DailyRegister",
          entityId: reg.id,
          summary: `Reopened daily register (${reg.businessDate})`
        });
        return { status: 200, body: { register: updated2 } };
      }
      if (body.action === "close") {
        if (reg.status !== "open") {
          return { status: 409, body: { error: "Daily register is already closed." } };
        }
        const expensesEnabled2 = isShopFeatureEnabled(ctx, "expenses.management");
        const ownerDrawingsEnabled2 = isShopFeatureEnabled(ctx, "cash.owner_drawings");
        const extraCashExpenses = expensesEnabled2 ? Math.max(0, roundPKR(Number(body.cashExpenses ?? 0))) : 0;
        const actualCounted = Math.max(0, roundPKR(Number(body.actualClosingCash ?? 0)));
        const closingNotes = String(body.closingNotes || "").trim().slice(0, 500);
        const figures = await computeDayCashFiguresTx(tx, ctx.shopId, reg.businessDate);
        const standaloneCashExp = expensesEnabled2 ? figures.standaloneCashExpenses : 0;
        const ownerAdded2 = ownerDrawingsEnabled2 ? figures.ownerCashAdded : 0;
        const ownerDrawn2 = ownerDrawingsEnabled2 ? figures.ownerDrawingsCash : 0;
        const expected = computeExpectedClosingCash({
          openingCash: Number(reg.openingCash),
          cashSalesTotal: figures.cashSalesTotal,
          cashPaymentsReceived: figures.cashPaymentsReceived,
          ownerCashAdded: ownerAdded2,
          cashLoansGiven: figures.cashLoansGiven,
          cashSupplierPayments: figures.cashSupplierPayments,
          cashExpenses: standaloneCashExp + extraCashExpenses,
          ownerDrawingsCash: ownerDrawn2
        });
        const variance = actualCounted - expected;
        const [updated2] = await tx.update(dailyRegisters).set({
          status: "closed",
          cashSalesTotal: figures.cashSalesTotal,
          cashPaymentsReceived: figures.cashPaymentsReceived,
          cashLoansGiven: figures.cashLoansGiven,
          cashSupplierPayments: figures.cashSupplierPayments,
          cashExpenses: extraCashExpenses,
          ownerCashAdded: ownerAdded2,
          ownerDrawingsCash: ownerDrawn2,
          expectedClosingCash: expected,
          actualClosingCash: actualCounted,
          variance,
          closedById: authUser.id,
          closedByName: authUser.name,
          closedAt: formatServerTimestamp(now),
          closingNotes
        }).where(eq11(dailyRegisters.id, reg.id)).returning();
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(now, true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Updated",
          entityType: "DailyRegister",
          entityId: reg.id,
          summary: `Closed daily register (${reg.businessDate}) \xB7 Expected Rs. ${expected.toLocaleString()}, Counted Rs. ${actualCounted.toLocaleString()} (Variance ${variance >= 0 ? "+" : ""}Rs. ${variance.toLocaleString()})`
        });
        return { status: 200, body: { register: updated2 } };
      }
      if (reg.status !== "open") {
        return {
          status: 409,
          body: { error: "Closed daily register cannot be edited. Reopen the shift first." }
        };
      }
      const expensesEnabled = isShopFeatureEnabled(ctx, "expenses.management");
      const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, "cash.owner_drawings");
      const nextOpening = body.openingCash !== void 0 ? Math.max(0, roundPKR(Number(body.openingCash))) : Number(reg.openingCash);
      const nextNotes = body.openingNotes !== void 0 ? String(body.openingNotes).slice(0, 400) : reg.openingNotes;
      const liveFigures = await computeDayCashFiguresTx(tx, ctx.shopId, reg.businessDate);
      const ownerAdded = ownerDrawingsEnabled ? liveFigures.ownerCashAdded : 0;
      const ownerDrawn = ownerDrawingsEnabled ? liveFigures.ownerDrawingsCash : 0;
      const nextExpected = computeExpectedClosingCash({
        openingCash: nextOpening,
        cashSalesTotal: liveFigures.cashSalesTotal,
        cashPaymentsReceived: liveFigures.cashPaymentsReceived,
        ownerCashAdded: ownerAdded,
        cashLoansGiven: liveFigures.cashLoansGiven,
        cashSupplierPayments: liveFigures.cashSupplierPayments,
        cashExpenses: expensesEnabled ? liveFigures.standaloneCashExpenses + Number(reg.cashExpenses ?? 0) : 0,
        ownerDrawingsCash: ownerDrawn
      });
      const [updated] = await tx.update(dailyRegisters).set({
        openingCash: nextOpening,
        openingNotes: nextNotes,
        cashSalesTotal: liveFigures.cashSalesTotal,
        cashPaymentsReceived: liveFigures.cashPaymentsReceived,
        cashLoansGiven: liveFigures.cashLoansGiven,
        cashSupplierPayments: liveFigures.cashSupplierPayments,
        ownerCashAdded: ownerAdded,
        ownerDrawingsCash: ownerDrawn,
        expectedClosingCash: nextExpected
      }).where(eq11(dailyRegisters.id, reg.id)).returning();
      await tx.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: ctx.shopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: "Updated",
        entityType: "DailyRegister",
        entityId: reg.id,
        summary: `Updated opening cash (${reg.businessDate}) to Rs. ${nextOpening.toLocaleString()}`
      });
      return { status: 200, body: { register: updated } };
    });
    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error("Update daily register failed:", err);
    return res.status(500).json({ error: "Unable to update daily register." });
  }
});
dailyRegisterAndFinanceRouter.delete("/daily-registers/:id", async (req, res) => {
  const ctx = req.shopCtx;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
  }
  const id = String(req.params.id || "").trim();
  if (!id) return res.status(400).json({ error: "Invalid register ID." });
  try {
    const db = getDb();
    await db.transaction(async (tx) => {
      const [reg] = await tx.select().from(dailyRegisters).where(and11(eq11(dailyRegisters.id, id), eq11(dailyRegisters.shopId, ctx.shopId))).limit(1);
      if (reg) {
        await tx.delete(dailyRegisters).where(and11(eq11(dailyRegisters.id, id), eq11(dailyRegisters.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [reg.id, reg.businessDate]);
      }
    });
    return res.json({ success: true });
  } catch (err) {
    console.error("Delete daily register failed:", err);
    return res.status(500).json({ error: "Unable to delete daily register." });
  }
});
dailyRegisterAndFinanceRouter.get(
  "/expenses",
  requireFeature("expenses.management"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      const db = getDb();
      const rows = await db.select().from(expenses).where(eq11(expenses.shopId, ctx.shopId)).orderBy(desc6(expenses.createdAtTs));
      return res.json({
        expenses: rows.map((e) => ({
          id: e.id,
          expenseNumber: e.expenseNumber,
          category: e.category,
          title: e.title,
          amount: Number(e.amount),
          paymentMethod: e.paymentMethod,
          expenseDate: e.expenseDate,
          recordedAt: e.recordedAt,
          recordedById: e.recordedById,
          recordedByName: e.recordedByName,
          referenceNumber: e.referenceNumber || "",
          notes: e.notes || "",
          idempotencyKey: e.idempotencyKey,
          syncStatus: "synced",
          isReversed: e.isReversed,
          reversedAt: e.reversedAt || void 0,
          reversedBy: e.reversedBy || void 0,
          reversalReason: e.reversalReason || void 0
        }))
      });
    } catch (err) {
      console.error("Failed to list expenses:", err);
      return res.status(500).json({ error: "Unable to fetch expenses." });
    }
  }
);
dailyRegisterAndFinanceRouter.post(
  "/expenses",
  requireFeature("expenses.management"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, "expense");
    const parsed = createExpenseSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid expense payload." });
    }
    try {
      await ensureRuntimeSchema();
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/expenses",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          if (cleanAmount <= 0) {
            return { status: 400, body: { error: "Expense amount must be greater than zero." } };
          }
          const [shopRow] = await tx.select().from(shops).where(eq11(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) return { status: 404, body: { error: "Shop not found." } };
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = formatServerTimestamp(now);
          const timestampFull = formatServerTimestamp(now, true);
          const expenseDate = input.expenseDate || formatServerDate(now);
          const { docNumber: expenseNumber, nextSeq } = await resolveUniqueDocumentNumber({
            tx,
            table: expenses,
            shopIdCol: expenses.shopId,
            numberCol: expenses.expenseNumber,
            shopId: ctx.shopId,
            prefix: "EXP",
            baseSeq: Number(shopRow.expenseSeq || 7e3),
            candidateNumber: input.expenseNumber
          });
          await tx.update(shops).set({ expenseSeq: nextSeq, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(shops.id, ctx.shopId));
          let expenseId = makeId("exp");
          if (input.id) {
            const dup = await tx.select({ id: expenses.id }).from(expenses).where(eq11(expenses.id, input.id)).limit(1);
            if (dup.length === 0) expenseId = input.id;
          }
          const [created] = await tx.insert(expenses).values({
            id: expenseId,
            shopId: ctx.shopId,
            expenseNumber,
            category: input.category,
            title: input.title.trim(),
            amount: cleanAmount,
            paymentMethod: input.paymentMethod,
            expenseDate,
            recordedAt: timestamp2,
            recordedById: authUser.id,
            recordedByName: authUser.name,
            referenceNumber: input.referenceNumber || "",
            notes: input.notes || "",
            idempotencyKey: idempotencyKey || expenseId,
            isReversed: false
          }).returning();
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "Expense",
            entityId: expenseNumber,
            summary: `Recorded Expense #${expenseNumber} [${input.category}] "${input.title.trim()}" \xB7 Rs. ${cleanAmount.toLocaleString()} via ${input.paymentMethod}`
          });
          return {
            status: 201,
            body: {
              expense: {
                id: created.id,
                expenseNumber: created.expenseNumber,
                category: created.category,
                title: created.title,
                amount: Number(created.amount),
                paymentMethod: created.paymentMethod,
                expenseDate: created.expenseDate,
                recordedAt: created.recordedAt,
                recordedById: created.recordedById,
                recordedByName: created.recordedByName,
                referenceNumber: created.referenceNumber || "",
                notes: created.notes || "",
                idempotencyKey: created.idempotencyKey,
                syncStatus: "synced",
                isReversed: created.isReversed
              }
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Create expense failed:", err);
      return res.status(500).json({ error: "Unable to record expense." });
    }
  }
);
dailyRegisterAndFinanceRouter.delete(
  "/expenses/:id",
  requireFeature("expenses.management"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid expense ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [row] = await tx.select().from(expenses).where(and11(eq11(expenses.id, id), eq11(expenses.shopId, ctx.shopId))).limit(1);
        if (!row) return { status: 404, body: { error: "Expense not found." } };
        await tx.delete(expenses).where(and11(eq11(expenses.id, id), eq11(expenses.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [row.id, row.expenseNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete expense failed:", err);
      return res.status(500).json({ error: "Unable to delete expense." });
    }
  }
);
dailyRegisterAndFinanceRouter.get(
  "/owner-capital",
  requireFeature("cash.owner_drawings"),
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: "Forbidden: Owner capital records are restricted to Owner and Managers."
        });
      }
      const db = getDb();
      const rows = await db.select().from(ownerCapitalEntries).where(eq11(ownerCapitalEntries.shopId, ctx.shopId)).orderBy(desc6(ownerCapitalEntries.createdAtTs));
      return res.json({
        ownerCapitalEntries: rows.map((o) => ({
          id: o.id,
          entryNumber: o.entryNumber,
          entryType: o.entryType,
          amount: Number(o.amount),
          paymentMethod: o.paymentMethod,
          entryDate: o.entryDate,
          recordedAt: o.recordedAt,
          recordedById: o.recordedById,
          recordedByName: o.recordedByName,
          notes: o.notes || "",
          idempotencyKey: o.idempotencyKey,
          syncStatus: "synced",
          isReversed: o.isReversed,
          reversedAt: o.reversedAt || void 0,
          reversedBy: o.reversedBy || void 0,
          reversalReason: o.reversalReason || void 0
        }))
      });
    } catch (err) {
      console.error("Failed to list owner capital entries:", err);
      return res.status(500).json({ error: "Unable to fetch owner capital entries." });
    }
  }
);
dailyRegisterAndFinanceRouter.post(
  "/owner-capital",
  requireFeature("cash.owner_drawings"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner" && !canReverseTransactions(ctx)) {
      return res.status(403).json({
        error: "Unauthorized: Owner or permitted Manager required for Profit Drawings / Capital Deposits."
      });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, "ownerCapitalEntry");
    const parsed = createOwnerCapitalSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid owner capital entry payload." });
    }
    try {
      await ensureRuntimeSchema();
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/owner-capital",
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          if (cleanAmount <= 0) {
            return { status: 400, body: { error: "Amount must be greater than zero." } };
          }
          const [shopRow] = await tx.select().from(shops).where(eq11(shops.id, ctx.shopId)).for("update").limit(1);
          if (!shopRow) return { status: 404, body: { error: "Shop not found." } };
          const now = /* @__PURE__ */ new Date();
          const timestamp2 = formatServerTimestamp(now);
          const timestampFull = formatServerTimestamp(now, true);
          const entryDate = input.entryDate || formatServerDate(now);
          const { docNumber: entryNumber, nextSeq } = await resolveUniqueDocumentNumber({
            tx,
            table: ownerCapitalEntries,
            shopIdCol: ownerCapitalEntries.shopId,
            numberCol: ownerCapitalEntries.entryNumber,
            shopId: ctx.shopId,
            prefix: "OWN",
            baseSeq: Number(shopRow.ownerEntrySeq || 8e3),
            candidateNumber: input.entryNumber
          });
          await tx.update(shops).set({ ownerEntrySeq: nextSeq, updatedAt: /* @__PURE__ */ new Date() }).where(eq11(shops.id, ctx.shopId));
          let entryId = makeId("own");
          if (input.id) {
            const dup = await tx.select({ id: ownerCapitalEntries.id }).from(ownerCapitalEntries).where(eq11(ownerCapitalEntries.id, input.id)).limit(1);
            if (dup.length === 0) entryId = input.id;
          }
          const [created] = await tx.insert(ownerCapitalEntries).values({
            id: entryId,
            shopId: ctx.shopId,
            entryNumber,
            entryType: input.entryType,
            amount: cleanAmount,
            paymentMethod: input.paymentMethod,
            entryDate,
            recordedAt: timestamp2,
            recordedById: authUser.id,
            recordedByName: authUser.name,
            notes: input.notes || "",
            idempotencyKey: idempotencyKey || entryId,
            isReversed: false
          }).returning();
          const verbLabel = input.entryType === "withdrawal" ? "Profit Withdrawal (Drawing)" : "Capital Deposit / Return";
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Created",
            entityType: "OwnerCapital",
            entityId: entryNumber,
            summary: `${verbLabel} #${entryNumber} \xB7 Rs. ${cleanAmount.toLocaleString()} via ${input.paymentMethod}${input.notes ? ` (${input.notes})` : ""}`
          });
          return {
            status: 201,
            body: {
              ownerCapitalEntry: {
                id: created.id,
                entryNumber: created.entryNumber,
                entryType: created.entryType,
                amount: Number(created.amount),
                paymentMethod: created.paymentMethod,
                entryDate: created.entryDate,
                recordedAt: created.recordedAt,
                recordedById: created.recordedById,
                recordedByName: created.recordedByName,
                notes: created.notes || "",
                idempotencyKey: created.idempotencyKey,
                syncStatus: "synced",
                isReversed: created.isReversed
              }
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Create owner capital entry failed:", err);
      return res.status(500).json({ error: "Unable to record owner capital entry." });
    }
  }
);
dailyRegisterAndFinanceRouter.delete(
  "/owner-capital/:id",
  requireFeature("cash.owner_drawings"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid entry ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [row] = await tx.select().from(ownerCapitalEntries).where(and11(eq11(ownerCapitalEntries.id, id), eq11(ownerCapitalEntries.shopId, ctx.shopId))).limit(1);
        if (!row) return { status: 404, body: { error: "Owner capital entry not found." } };
        await tx.delete(ownerCapitalEntries).where(and11(eq11(ownerCapitalEntries.id, id), eq11(ownerCapitalEntries.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [row.id, row.entryNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete owner capital entry failed:", err);
      return res.status(500).json({ error: "Unable to delete owner capital entry." });
    }
  }
);

// src/server/routes/commerceRoutes.ts
var commerceRouter = Router8();
commerceRouter.use(requireAuth, requireShopContext);
commerceRouter.use(bootstrapRouter);
commerceRouter.use(scalableReadRouter);
commerceRouter.use(salesPaymentsRouter);
commerceRouter.use(mobileUnitsRouter);
commerceRouter.use(reversalAndDeleteRouter);
commerceRouter.use(dailyRegisterAndFinanceRouter);

// src/server/routes/featureRoutes.ts
import { Router as Router9 } from "express";
import { eq as eq12 } from "drizzle-orm";
import { z as z4 } from "zod";
var featureRouter = Router9();
var validPackSet = new Set(ALL_ADDON_PACK_IDS);
var validFeatureSet = new Set(ALL_FEATURE_KEYS);
var updateFeaturesSchema = z4.object({
  enabledPacks: z4.array(z4.string()).refine((arr) => arr.every((id) => validPackSet.has(id)), {
    message: "One or more add-on pack IDs are invalid."
  }).optional(),
  overrides: z4.record(z4.string(), z4.union([z4.boolean(), z4.null()])).refine((rec) => Object.keys(rec).every((k) => validFeatureSet.has(k)), {
    message: "One or more feature flag keys are invalid."
  }).optional(),
  resetToDefaults: z4.boolean().optional()
});
featureRouter.get(
  "/features",
  requireAuth,
  requireShopContext,
  async (req, res) => {
    const ctx = req.shopCtx;
    return res.json({
      shopId: ctx.shopId,
      shopName: ctx.shopName,
      config: ctx.featureConfig,
      resolved: ctx.resolvedFeatures,
      summary: summarizeResolvedFeatures(ctx.resolvedFeatures),
      packs: ADDON_PACKS,
      definitions: FEATURE_DEFINITIONS,
      isPlatformAdmin: isRequestPlatformAdmin(req)
    });
  }
);
featureRouter.patch(
  "/platform/shops/:shopId/features",
  requirePlatformAdmin,
  async (req, res) => {
    const parsed = updateFeaturesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid feature configuration payload."
      });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetShopId = String(req.params.shopId || "").trim();
      if (!targetShopId) {
        return res.status(400).json({ error: "Missing target shopId." });
      }
      const [existingShop] = await db.select({
        id: shops.id,
        name: shops.name,
        featureConfig: shops.featureConfig
      }).from(shops).where(eq12(shops.id, targetShopId)).limit(1);
      if (!existingShop) {
        return res.status(404).json({ error: "Target shop workspace not found." });
      }
      const prevConfig = normalizeTenantFeatureConfig(existingShop.featureConfig);
      let nextConfig;
      if (parsed.data.resetToDefaults) {
        nextConfig = normalizeTenantFeatureConfig(null);
      } else {
        const nextEnabledPacks = parsed.data.enabledPacks !== void 0 ? Array.from(new Set(parsed.data.enabledPacks)) : [...prevConfig.enabledPacks];
        const nextOverrides = { ...prevConfig.overrides };
        if (parsed.data.overrides !== void 0) {
          for (const [k, v] of Object.entries(parsed.data.overrides)) {
            const key = k;
            if (v === null) {
              delete nextOverrides[key];
            } else {
              nextOverrides[key] = v;
            }
          }
        }
        nextConfig = {
          plan: "base",
          enabledPacks: nextEnabledPacks,
          overrides: nextOverrides
        };
      }
      const resolved = resolveTenantFeatures(nextConfig);
      const summary = summarizeResolvedFeatures(resolved);
      const actor = req.platformAdminActor || {
        type: "secret_key",
        id: "platform-admin",
        name: "Platform Admin"
      };
      await db.transaction(async (tx) => {
        await tx.update(shops).set({
          featureConfig: nextConfig,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq12(shops.id, targetShopId));
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: targetShopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: actor.id,
          actorName: actor.name,
          actorRole: "owner",
          actionVerb: "Updated",
          entityType: "Settings",
          entityId: targetShopId,
          summary: `Platform Admin updated shop modules (${nextConfig.enabledPacks.length} packs active, ${Object.keys(nextConfig.overrides).length} overrides)`,
          beforeState: JSON.stringify(prevConfig),
          afterState: JSON.stringify(nextConfig)
        });
      });
      return res.json({
        shopId: existingShop.id,
        shopName: existingShop.name,
        config: nextConfig,
        resolved,
        summary
      });
    } catch (err) {
      console.error("Failed to update shop feature flags:", err);
      return res.status(500).json({ error: "Unable to update shop feature configuration." });
    }
  }
);

// src/server/routes/platformAdminRoutes.ts
import { Router as Router10 } from "express";
import { and as and12, desc as desc7, eq as eq13, gte as gte4, lt, ne as ne3, sql as sql9 } from "drizzle-orm";
import { z as z5 } from "zod";
var platformAdminRouter = Router10();
function requireBranchManagementEnabled(_req, res, next) {
  if (!isBranchManagementAllowed()) {
    return res.status(403).json({
      error: 'Branch management (Create / Edit / Suspend / Delete) is currently disabled. Set "allowBranchManagement": true in owner-config.json to re-enable.',
      code: "BRANCH_MANAGEMENT_DISABLED"
    });
  }
  return next();
}
var validPackSet2 = new Set(ALL_ADDON_PACK_IDS);
var validFeatureSet2 = new Set(ALL_FEATURE_KEYS);
var DEFAULT_CREDIT_POLICY = {
  defaultCreditLimit: 1e5,
  creditExceededBehavior: "manager_approval",
  allowNegativeInventory: false,
  largeOutstandingThreshold: 25e4,
  allowExceedWithApproval: true,
  requireManagerOverrideReason: true,
  maxOverLimitPercentage: 25
};
var claimSuperAdminSchema = z5.object({
  name: z5.string().trim().min(2, "Name must be at least 2 characters.").max(120),
  email: z5.string().trim().email("Please enter a valid email address.").max(160),
  password: z5.string().min(8, "Password must be at least 8 characters.").max(128),
  phone: z5.string().trim().max(40).optional().default("")
});
var superAdminLoginSchema = z5.object({
  identifier: z5.string().trim().min(2, "Enter your Super Admin email or username.").max(160),
  password: z5.string().min(1, "Enter your password.").max(128)
});
var creditPolicyPatchSchema = z5.object({
  defaultCreditLimit: z5.number().int().min(0).max(5e8).optional(),
  creditExceededBehavior: z5.enum(["block", "manager_approval", "owner_approval"]).optional(),
  allowNegativeInventory: z5.boolean().optional(),
  largeOutstandingThreshold: z5.number().int().min(0).max(5e8).optional(),
  allowExceedWithApproval: z5.boolean().optional(),
  requireManagerOverrideReason: z5.boolean().optional(),
  maxOverLimitPercentage: z5.number().min(0).max(200).optional()
}).optional();
var featurePatchSchema = z5.object({
  enabledPacks: z5.array(z5.string()).refine((arr) => arr.every((id) => validPackSet2.has(id)), {
    message: "One or more add-on pack IDs are invalid."
  }).optional(),
  overrides: z5.record(z5.string(), z5.union([z5.boolean(), z5.null()])).refine((rec) => Object.keys(rec).every((k) => validFeatureSet2.has(k)), {
    message: "One or more feature flag keys are invalid."
  }).optional(),
  resetToDefaults: z5.boolean().optional()
}).optional();
var logoUrlSchema = z5.string().nullable().optional().refine((val) => isValidSafeLogoUrl(val), {
  message: "Logo must be a valid HTTPS URL or PNG/JPEG/WEBP image under 500KB."
});
var ownerProvisionSchema = z5.discriminatedUnion("mode", [
  z5.object({
    mode: z5.literal("create"),
    name: z5.string().trim().min(2, "Owner name must be at least 2 characters.").max(120),
    email: z5.string().trim().email("Please enter a valid owner email.").max(160),
    phone: z5.string().trim().max(40).optional().default(""),
    password: z5.string().min(8, "Owner password must be at least 8 characters.").max(128)
  }),
  z5.object({
    mode: z5.literal("link"),
    email: z5.string().trim().email("Please enter a valid existing user email.").max(160)
  }),
  z5.object({
    mode: z5.literal("none")
  })
]);
var createPlatformShopSchema = z5.object({
  name: z5.string().trim().min(2, "Shop name must be at least 2 characters.").max(120),
  tagline: z5.string().trim().max(160).optional(),
  logoUrl: logoUrlSchema,
  address: z5.string().trim().max(240).optional().default(""),
  phone: z5.string().trim().max(40).optional().default(""),
  email: z5.string().trim().max(160).optional().default(""),
  currency: z5.enum(["PKR", "USD", "AED", "SAR", "GBP"]).optional().default("PKR"),
  ntn: z5.string().trim().max(80).nullable().optional(),
  taxNumber: z5.string().trim().max(80).nullable().optional(),
  invoiceFooterText: z5.string().trim().max(240).optional(),
  termsConditions: z5.string().trim().max(500).optional(),
  status: z5.enum(["active", "suspended"]).optional().default("active"),
  creditPolicy: creditPolicyPatchSchema,
  featureConfig: featurePatchSchema,
  owner: ownerProvisionSchema.optional().default({ mode: "none" })
});
var updatePlatformShopSchema = z5.object({
  name: z5.string().trim().min(2, "Shop name must be at least 2 characters.").max(120).optional(),
  tagline: z5.string().trim().max(160).nullable().optional(),
  logoUrl: logoUrlSchema,
  address: z5.string().trim().max(240).optional(),
  phone: z5.string().trim().max(40).optional(),
  email: z5.string().trim().max(160).optional(),
  currency: z5.enum(["PKR", "USD", "AED", "SAR", "GBP"]).optional(),
  ntn: z5.string().trim().max(80).nullable().optional(),
  taxNumber: z5.string().trim().max(80).nullable().optional(),
  invoiceFooterText: z5.string().trim().max(240).optional(),
  termsConditions: z5.string().trim().max(500).optional(),
  status: z5.enum(["active", "suspended"]).optional(),
  creditPolicy: creditPolicyPatchSchema,
  featureConfig: featurePatchSchema
});
var addShopOwnerSchema = z5.discriminatedUnion("mode", [
  z5.object({
    mode: z5.literal("create"),
    name: z5.string().trim().min(2, "Owner name must be at least 2 characters.").max(120),
    email: z5.string().trim().email("Please enter a valid owner email.").max(160),
    phone: z5.string().trim().max(40).optional().default(""),
    password: z5.string().min(8, "Password must be at least 8 characters.").max(128),
    role: z5.enum(["owner", "manager", "sales_worker"]).optional().default("owner")
  }),
  z5.object({
    mode: z5.literal("link"),
    email: z5.string().trim().email("Please enter a valid user email.").max(160),
    role: z5.enum(["owner", "manager", "sales_worker"]).optional().default("owner")
  })
]);
var updateShopMemberSchema = z5.object({
  name: z5.string().trim().min(2, "Staff name must be at least 2 characters.").max(120).optional(),
  phone: z5.string().trim().max(40).optional(),
  password: z5.string().min(8, "New password must be at least 8 characters.").max(128).optional(),
  role: z5.enum(["owner", "manager", "sales_worker"]).optional(),
  status: z5.enum(["active", "inactive"]).optional()
});
var APP_TZ_OFFSET_MS = 5 * 60 * 60 * 1e3;
function getPktDateParts(d = /* @__PURE__ */ new Date()) {
  const pkt = new Date(d.getTime() + APP_TZ_OFFSET_MS);
  return {
    year: pkt.getUTCFullYear(),
    month: pkt.getUTCMonth(),
    day: pkt.getUTCDate()
  };
}
function pktMidnightToUtc(year, month, day = 1) {
  return new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - APP_TZ_OFFSET_MS);
}
function parsePeriodBounds(rawPeriod) {
  const periodStr = String(rawPeriod || "this_month").trim().toLowerCase();
  const { year, month, day } = getPktDateParts(/* @__PURE__ */ new Date());
  switch (periodStr) {
    case "today": {
      const start = pktMidnightToUtc(year, month, day);
      return { period: "today", start, end: null, label: "Today" };
    }
    case "last_month": {
      const start = pktMidnightToUtc(year, month - 1, 1);
      const end = pktMidnightToUtc(year, month, 1);
      return { period: "last_month", start, end, label: "Last Month" };
    }
    case "last_3_months": {
      const start = pktMidnightToUtc(year, month - 2, 1);
      return { period: "last_3_months", start, end: null, label: "Last 3 Months" };
    }
    case "last_6_months": {
      const start = pktMidnightToUtc(year, month - 5, 1);
      return { period: "last_6_months", start, end: null, label: "Last 6 Months" };
    }
    case "all_time":
      return { period: "all_time", start: null, end: null, label: "All Time" };
    case "this_month":
    default: {
      const start = pktMidnightToUtc(year, month, 1);
      return { period: "this_month", start, end: null, label: "This Month" };
    }
  }
}
function buildMonthBuckets(count = 6) {
  const { year, month } = getPktDateParts(/* @__PURE__ */ new Date());
  const buckets = [];
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = count - 1; i >= 0; i -= 1) {
    const utcMonthDate = new Date(Date.UTC(year, month - i, 1));
    const y = utcMonthDate.getUTCFullYear();
    const m = utcMonthDate.getUTCMonth();
    const start = pktMidnightToUtc(y, m, 1);
    const key = `${y}-${String(m + 1).padStart(2, "0")}`;
    const label = `${monthNames[m]} ${y}`;
    buckets.push({ key, label, start });
  }
  return buckets;
}
function makeShopSlug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "shop";
  return `${base}-${Date.now().toString(36).slice(-4)}`;
}
function buildNextFeatureConfig(prevConfig, patch) {
  if (!patch) return prevConfig;
  if (patch.resetToDefaults) return createDefaultTenantFeatureConfig();
  const nextEnabledPacks = patch.enabledPacks !== void 0 ? Array.from(new Set(patch.enabledPacks)) : [...prevConfig.enabledPacks];
  const nextOverrides = { ...prevConfig.overrides };
  if (patch.overrides !== void 0) {
    for (const [k, v] of Object.entries(patch.overrides)) {
      const key = k;
      if (v === null) {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = v;
      }
    }
  }
  return normalizeTenantFeatureConfig({
    planId: "base",
    enabledPacks: nextEnabledPacks,
    overrides: nextOverrides,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  });
}
var replaceFailBucket = /* @__PURE__ */ new Map();
var REPLACE_MAX_FAILURES = 5;
var REPLACE_WINDOW_MS = 15 * 60 * 1e3;
function checkReplaceRateLimit(ipKey) {
  const now = Date.now();
  const entry = replaceFailBucket.get(ipKey);
  if (!entry || now >= entry.resetAt) {
    return { allowed: true };
  }
  if (entry.count >= REPLACE_MAX_FAILURES) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1e3)) };
  }
  return { allowed: true };
}
function recordReplaceFailure(ipKey) {
  const now = Date.now();
  const entry = replaceFailBucket.get(ipKey);
  if (!entry || now >= entry.resetAt) {
    replaceFailBucket.set(ipKey, { count: 1, resetAt: now + REPLACE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}
platformAdminRouter.get("/platform/auth/status", async (_req, res) => {
  const dbConfigured = isDatabaseConfigured();
  const recoveryKeyConfigured = Boolean((process.env.PLATFORM_ADMIN_SECRET || "").trim());
  const envAdminsConfigured = getPlatformAdminEmails().size > 0 || recoveryKeyConfigured;
  if (!dbConfigured) {
    return res.json({
      databaseConfigured: false,
      hasSuperAdmin: false,
      canClaimInitialAdmin: false,
      envAdminsConfigured,
      recoveryKeyConfigured
    });
  }
  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const [countRow] = await db.select({ count: sql9`count(*)::int` }).from(users).where(eq13(users.isPlatformAdmin, true));
    const hasDbSuperAdmin = Number(countRow?.count || 0) > 0;
    return res.json({
      databaseConfigured: true,
      hasSuperAdmin: hasDbSuperAdmin || envAdminsConfigured,
      canClaimInitialAdmin: !hasDbSuperAdmin,
      envAdminsConfigured,
      recoveryKeyConfigured
    });
  } catch (err) {
    console.error("Failed to check Owner status:", err);
    return res.status(500).json({ error: "Unable to check Owner setup status." });
  }
});
platformAdminRouter.post("/platform/auth/claim", requireDatabase, async (req, res) => {
  const parsed = claimSuperAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid Super Admin setup details."
    });
  }
  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const now = /* @__PURE__ */ new Date();
    const emailNorm = parsed.data.email.toLowerCase();
    const cleanName = parsed.data.name.trim();
    const cleanPhone = parsed.data.phone.trim();
    const passwordHash = await hashPassword(parsed.data.password);
    const claimedUser = await db.transaction(async (tx) => {
      await tx.execute(sql9`SELECT pg_advisory_xact_lock(77420911)`);
      const [existingAdmins] = await tx.select({ count: sql9`count(*)::int` }).from(users).where(eq13(users.isPlatformAdmin, true));
      if (Number(existingAdmins?.count || 0) > 0) {
        return { conflict: "ALREADY_CLAIMED" };
      }
      const [existingByEmail] = await tx.select().from(users).where(sql9`lower(${users.email}) = ${emailNorm}`).limit(1);
      if (existingByEmail) {
        await tx.update(users).set({
          name: cleanName,
          phone: cleanPhone || existingByEmail.phone,
          passwordHash,
          isPlatformAdmin: true,
          lastLoginAt: now
        }).where(eq13(users.id, existingByEmail.id));
        return {
          conflict: null,
          user: {
            id: existingByEmail.id,
            name: cleanName,
            username: existingByEmail.username,
            email: existingByEmail.email,
            phone: cleanPhone || existingByEmail.phone,
            avatarInitials: makeInitials(cleanName),
            createdAt: existingByEmail.createdAt
          }
        };
      }
      const userId = makeId("adm");
      const rawUsername = emailNorm.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 28) || `admin_${Date.now().toString(36)}`;
      const [usernameCollision] = await tx.select({ id: users.id }).from(users).where(sql9`lower(${users.username}) = ${rawUsername.toLowerCase()}`).limit(1);
      const finalUsername = usernameCollision ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}` : rawUsername;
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
        lastLoginAt: now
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
          createdAt: now
        }
      };
    });
    if (claimedUser.conflict === "ALREADY_CLAIMED" || !claimedUser.user) {
      return res.status(409).json({
        error: "A Super Admin account has already been configured. Please sign in instead.",
        code: "SUPER_ADMIN_ALREADY_CLAIMED"
      });
    }
    const token = issueSessionToken({
      sub: claimedUser.user.id,
      email: claimedUser.user.email,
      name: claimedUser.user.name
    });
    return res.status(201).json({
      token,
      user: {
        id: claimedUser.user.id,
        name: claimedUser.user.name,
        username: claimedUser.user.username,
        email: claimedUser.user.email,
        phone: claimedUser.user.phone,
        role: "owner",
        status: "active",
        joinedDate: formatServerDate(claimedUser.user.createdAt),
        avatarInitials: claimedUser.user.avatarInitials,
        permissionOverrides: {}
      },
      isPlatformAdmin: true
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: "Account with this email or username already exists." });
    }
    console.error("Super Admin claim failed:", err);
    return res.status(500).json({ error: "Unable to complete Super Admin setup." });
  }
});
platformAdminRouter.post("/platform/auth/replace", requireDatabase, async (req, res) => {
  const configuredSecret = (process.env.PLATFORM_ADMIN_SECRET || "").trim();
  if (!configuredSecret) {
    return res.status(503).json({
      error: "Super Admin recovery is not enabled yet. Set PLATFORM_ADMIN_SECRET in Settings -> Secrets first, then enter that key here.",
      code: "RECOVERY_SECRET_NOT_CONFIGURED"
    });
  }
  const clientIp = String(req.ip || req.socket.remoteAddress || "unknown");
  const limit = checkReplaceRateLimit(clientIp);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec || 900));
    return res.status(429).json({
      error: "Too many invalid recovery attempts. Please wait 15 minutes and try again."
    });
  }
  if (!hasValidPlatformAdminKey(req)) {
    recordReplaceFailure(clientIp);
    return res.status(403).json({
      error: "Invalid Recovery Key. Enter the exact PLATFORM_ADMIN_SECRET from Settings -> Secrets."
    });
  }
  replaceFailBucket.delete(clientIp);
  const parsed = claimSuperAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || "Invalid Super Admin details."
    });
  }
  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const now = /* @__PURE__ */ new Date();
    const emailNorm = parsed.data.email.toLowerCase();
    const cleanName = parsed.data.name.trim();
    const cleanPhone = parsed.data.phone.trim();
    const passwordHash = await hashPassword(parsed.data.password);
    const replaced = await db.transaction(async (tx) => {
      await tx.execute(sql9`SELECT pg_advisory_xact_lock(77420911)`);
      const existingAdmins = await tx.select().from(users).where(eq13(users.isPlatformAdmin, true));
      let removedOrDemoted = 0;
      for (const oldAdmin of existingAdmins) {
        const isSameTargetEmail = oldAdmin.email.toLowerCase() === emailNorm;
        const [invRef] = await tx.select({ id: shopInvitations.id }).from(shopInvitations).where(eq13(shopInvitations.invitedByUserId, oldAdmin.id)).limit(1);
        const [memRef] = await tx.select({ id: shopMemberships.id }).from(shopMemberships).where(eq13(shopMemberships.userId, oldAdmin.id)).limit(1);
        if (!invRef && !memRef) {
          await tx.delete(users).where(eq13(users.id, oldAdmin.id));
          removedOrDemoted += 1;
        } else if (!isSameTargetEmail) {
          await tx.update(users).set({
            isPlatformAdmin: false,
            ...!memRef ? { passwordHash: null } : {}
          }).where(eq13(users.id, oldAdmin.id));
          removedOrDemoted += 1;
        }
      }
      const [existingByEmail] = await tx.select().from(users).where(sql9`lower(${users.email}) = ${emailNorm}`).limit(1);
      if (existingByEmail) {
        await tx.update(users).set({
          name: cleanName,
          phone: cleanPhone || existingByEmail.phone,
          passwordHash,
          avatarInitials: makeInitials(cleanName),
          isPlatformAdmin: true,
          lastLoginAt: now
        }).where(eq13(users.id, existingByEmail.id));
        return {
          removedOrDemoted,
          user: {
            id: existingByEmail.id,
            name: cleanName,
            username: existingByEmail.username,
            email: existingByEmail.email,
            phone: cleanPhone || existingByEmail.phone,
            avatarInitials: makeInitials(cleanName),
            createdAt: existingByEmail.createdAt
          }
        };
      }
      const userId = makeId("adm");
      const rawUsername = emailNorm.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 28) || `admin_${Date.now().toString(36)}`;
      const [usernameCollision] = await tx.select({ id: users.id }).from(users).where(sql9`lower(${users.username}) = ${rawUsername.toLowerCase()}`).limit(1);
      const finalUsername = usernameCollision ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}` : rawUsername;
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
        lastLoginAt: now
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
          createdAt: now
        }
      };
    });
    const token = issueSessionToken({
      sub: replaced.user.id,
      email: replaced.user.email,
      name: replaced.user.name
    });
    return res.json({
      token,
      user: {
        id: replaced.user.id,
        name: replaced.user.name,
        username: replaced.user.username,
        email: replaced.user.email,
        phone: replaced.user.phone,
        role: "owner",
        status: "active",
        joinedDate: formatServerDate(replaced.user.createdAt),
        avatarInitials: replaced.user.avatarInitials,
        permissionOverrides: {}
      },
      isPlatformAdmin: true,
      removedOrDemoted: replaced.removedOrDemoted
    });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: "Account with this email or username already exists." });
    }
    console.error("Super Admin replace failed:", err);
    return res.status(500).json({ error: "Unable to replace Super Admin account." });
  }
});
async function fetchPlatformStockCostsByShop(db) {
  const [accRows, phoneRows] = await Promise.all([
    db.select({
      shopId: products.shopId,
      cost: sql9`coalesce(sum(coalesce(${inventoryLocations.quantity}, 0) * ${products.purchaseCost}), 0)`
    }).from(products).leftJoin(
      inventoryLocations,
      and12(
        eq13(inventoryLocations.productId, products.id),
        eq13(inventoryLocations.shopId, products.shopId)
      )
    ).where(ne3(products.trackingType, "serialized")).groupBy(products.shopId),
    db.select({
      shopId: mobileUnits.shopId,
      cost: sql9`coalesce(sum(${mobileUnits.purchaseCost}), 0)`
    }).from(mobileUnits).where(eq13(mobileUnits.status, "available")).groupBy(mobileUnits.shopId)
  ]);
  const accMap = new Map(accRows.map((r) => [r.shopId, Math.round(Number(r.cost || 0))]));
  const phoneMap = new Map(phoneRows.map((r) => [r.shopId, Math.round(Number(r.cost || 0))]));
  return (shopId) => {
    const accessoriesCost = accMap.get(shopId) || 0;
    const phonesCost = phoneMap.get(shopId) || 0;
    return {
      accessoriesCost,
      phonesCost,
      totalStockCost: accessoriesCost + phonesCost
    };
  };
}
platformAdminRouter.post("/platform/auth/login", requireDatabase, async (req, res) => {
  const parsed = superAdminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || "Enter your Super Admin email and password."
    });
  }
  try {
    await ensureRuntimeSchema();
    await ensureOwnerAdminAccount();
    const db = getDb();
    const identifierNorm = parsed.data.identifier.toLowerCase();
    const rows = await db.select().from(users).where(sql9`lower(${users.email}) = ${identifierNorm} OR lower(${users.username}) = ${identifierNorm}`).limit(1);
    const userRecord = rows[0];
    const isValid = await verifyPassword(parsed.data.password, userRecord?.passwordHash);
    if (!userRecord || !isValid) {
      return res.status(401).json({ error: "Invalid Owner email or password." });
    }
    const isAdmin = Boolean(userRecord.isPlatformAdmin) || isPlatformAdminEmail(userRecord.email);
    if (!isAdmin) {
      return res.status(403).json({
        error: "Access denied. This account does not have Owner Dashboard privileges.",
        code: "PLATFORM_ADMIN_REQUIRED"
      });
    }
    const now = /* @__PURE__ */ new Date();
    await db.update(users).set({ lastLoginAt: now }).where(eq13(users.id, userRecord.id));
    const token = issueSessionToken({
      sub: userRecord.id,
      email: userRecord.email,
      name: userRecord.name
    });
    return res.json({
      token,
      user: {
        id: userRecord.id,
        name: userRecord.name,
        username: userRecord.username,
        email: userRecord.email,
        phone: userRecord.phone,
        role: "owner",
        status: "active",
        joinedDate: formatServerDate(userRecord.createdAt),
        avatarInitials: userRecord.avatarInitials,
        permissionOverrides: {}
      },
      isPlatformAdmin: true
    });
  } catch (err) {
    console.error("Super Admin login error:", err);
    return res.status(500).json({ error: "Unable to sign in right now." });
  }
});
platformAdminRouter.get(
  "/platform/overview",
  requirePlatformAdmin,
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const { period, start, end, label } = parsePeriodBounds(req.query.period);
      const periodConditions = [eq13(sales.isReversed, false)];
      if (start) periodConditions.push(gte4(sales.createdAtTs, start));
      if (end) periodConditions.push(lt(sales.createdAtTs, end));
      const payConditions = [eq13(payments.isReversed, false)];
      if (start) payConditions.push(gte4(payments.createdAtTs, start));
      if (end) payConditions.push(lt(payments.createdAtTs, end));
      const expConditions = [eq13(expenses.isReversed, false)];
      if (start) expConditions.push(gte4(expenses.createdAtTs, start));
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
        getShopStockCost
      ] = await Promise.all([
        db.select({
          id: shops.id,
          name: shops.name,
          slug: shops.slug,
          logoUrl: shops.logoUrl,
          currency: shops.currency,
          status: shops.status,
          featureConfig: shops.featureConfig,
          createdAt: shops.createdAt
        }).from(shops).orderBy(desc7(shops.createdAt)),
        db.select({
          shopId: sales.shopId,
          grossSales: sql9`coalesce(sum(${sales.total}), 0)`,
          outstanding: sql9`coalesce(sum(${sales.outstandingAmount}), 0)`,
          invoiceCount: sql9`count(*)::int`
        }).from(sales).where(and12(...periodConditions)).groupBy(sales.shopId),
        db.select({
          shopId: sales.shopId,
          grossSales: sql9`coalesce(sum(${sales.total}), 0)`,
          invoiceCount: sql9`count(*)::int`
        }).from(sales).where(eq13(sales.isReversed, false)).groupBy(sales.shopId),
        db.select({
          shopId: payments.shopId,
          totalPayments: sql9`coalesce(sum(${payments.amount}), 0)`
        }).from(payments).where(and12(...payConditions)).groupBy(payments.shopId),
        db.select({
          shopId: expenses.shopId,
          totalExpenses: sql9`coalesce(sum(${expenses.amount}), 0)`
        }).from(expenses).where(and12(...expConditions)).groupBy(expenses.shopId),
        db.select({
          shopId: dealers.shopId,
          count: sql9`count(*)::int`
        }).from(dealers).where(eq13(dealers.isWalkIn, false)).groupBy(dealers.shopId),
        db.select({
          shopId: shopMemberships.shopId,
          count: sql9`count(*)::int`
        }).from(shopMemberships).where(eq13(shopMemberships.status, "active")).groupBy(shopMemberships.shopId),
        db.select({
          shopId: products.shopId,
          count: sql9`count(*)::int`
        }).from(products).groupBy(products.shopId),
        db.select({
          shopId: mobileUnits.shopId,
          count: sql9`count(*)::int`
        }).from(mobileUnits).where(eq13(mobileUnits.status, "available")).groupBy(mobileUnits.shopId),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          grossSales: sql9`coalesce(sum(${sales.total}), 0)`,
          invoiceCount: sql9`count(*)::int`,
          activeShops: sql9`count(distinct ${sales.shopId})::int`
        }).from(sales).where(and12(eq13(sales.isReversed, false), gte4(sales.createdAtTs, sixMonthStart))).groupBy(sql9`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          paymentsCollected: sql9`coalesce(sum(${payments.amount}), 0)`
        }).from(payments).where(and12(eq13(payments.isReversed, false), gte4(payments.createdAtTs, sixMonthStart))).groupBy(sql9`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          totalExpenses: sql9`coalesce(sum(${expenses.amount}), 0)`
        }).from(expenses).where(and12(eq13(expenses.isReversed, false), gte4(expenses.createdAtTs, sixMonthStart))).groupBy(sql9`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        fetchPlatformStockCostsByShop(db)
      ]);
      const activeShopsCount = allShops.filter((s) => s.status === "active").length;
      const suspendedShopsCount = allShops.length - activeShopsCount;
      const salesByMonth = new Map(monthlySalesRows.map((r) => [r.monthKey, r]));
      const payByMonth = new Map(monthlyPayRows.map((r) => [r.monthKey, Number(r.paymentsCollected || 0)]));
      const expByMonth = new Map(monthlyExpRows.map((r) => [r.monthKey, Number(r.totalExpenses || 0)]));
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
          activeShops: Number(sRow?.activeShops || 0)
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
      const collectionRate = periodGrossSales > 0 ? Math.round(periodCashCollected / periodGrossSales * 1e3) / 10 : 0;
      const totalDealers = dealerCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const totalStaff = staffCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const totalProducts = productCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const totalAvailableMobiles = mobileCountsByShop.reduce((s, r) => s + Number(r.count || 0), 0);
      const topShops = allShops.map((s) => {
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
          createdAt: s.createdAt.toISOString()
        };
      }).sort((a, b) => b.periodSales - a.periodSales || b.allTimeSales - a.allTimeSales);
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
          totalStockCost: totalAccessoriesCost + totalPhonesCost
        },
        monthlySeries,
        topShops
      });
    } catch (err) {
      console.error("Failed to load platform overview:", err);
      return res.status(500).json({ error: "Unable to load platform overview metrics." });
    }
  }
);
platformAdminRouter.get(
  "/platform/shops",
  requirePlatformAdmin,
  async (_req, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const { year: pktYear, month: pktMonth } = getPktDateParts(/* @__PURE__ */ new Date());
      const thisMonthStart = pktMidnightToUtc(pktYear, pktMonth, 1);
      const [
        shopRows,
        membershipRows,
        thisMonthSalesRows,
        thisMonthPaymentsRows,
        thisMonthExpensesRows,
        allTimeSalesRows,
        dealerCounts,
        mobileCounts
      ] = await Promise.all([
        db.select().from(shops).orderBy(desc7(shops.createdAt)),
        db.select({
          membershipId: shopMemberships.id,
          shopId: shopMemberships.shopId,
          userId: shopMemberships.userId,
          role: shopMemberships.role,
          status: shopMemberships.status,
          displayName: shopMemberships.displayName,
          displayPhone: shopMemberships.displayPhone,
          name: users.name,
          email: users.email,
          phone: users.phone
        }).from(shopMemberships).innerJoin(users, eq13(shopMemberships.userId, users.id)),
        db.select({
          shopId: sales.shopId,
          total: sql9`coalesce(sum(${sales.total}), 0)`,
          outstanding: sql9`coalesce(sum(${sales.outstandingAmount}), 0)`,
          count: sql9`count(*)::int`
        }).from(sales).where(and12(eq13(sales.isReversed, false), gte4(sales.createdAtTs, thisMonthStart))).groupBy(sales.shopId),
        db.select({
          shopId: payments.shopId,
          totalPayments: sql9`coalesce(sum(${payments.amount}), 0)`
        }).from(payments).where(and12(eq13(payments.isReversed, false), gte4(payments.createdAtTs, thisMonthStart))).groupBy(payments.shopId),
        db.select({
          shopId: expenses.shopId,
          totalExpenses: sql9`coalesce(sum(${expenses.amount}), 0)`
        }).from(expenses).where(and12(eq13(expenses.isReversed, false), gte4(expenses.createdAtTs, thisMonthStart))).groupBy(expenses.shopId),
        db.select({
          shopId: sales.shopId,
          total: sql9`coalesce(sum(${sales.total}), 0)`,
          count: sql9`count(*)::int`
        }).from(sales).where(eq13(sales.isReversed, false)).groupBy(sales.shopId),
        db.select({
          shopId: dealers.shopId,
          count: sql9`count(*)::int`
        }).from(dealers).where(eq13(dealers.isWalkIn, false)).groupBy(dealers.shopId),
        db.select({
          shopId: mobileUnits.shopId,
          count: sql9`count(*)::int`
        }).from(mobileUnits).where(eq13(mobileUnits.status, "available")).groupBy(mobileUnits.shopId),
        fetchPlatformStockCostsByShop(db)
      ]);
      const membersByShop = /* @__PURE__ */ new Map();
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
          const activeMembers = members.filter((m) => m.status === "active");
          const primaryContacts = activeMembers.length > 0 ? activeMembers : members;
          const mSales = monthSalesMap.get(row.id);
          const aSales = allSalesMap.get(row.id);
          const thisMonthCashCollected = monthPayMap.get(row.id) || 0;
          return {
            shopId: row.id,
            shopName: row.name,
            slug: row.slug,
            tagline: row.tagline || "",
            logoUrl: row.logoUrl || null,
            address: row.address,
            phone: row.phone,
            email: row.email,
            currency: row.currency,
            ntn: row.ntn || "",
            taxNumber: row.taxNumber || "",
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
              name: (o.displayName || "").trim() || o.name,
              email: o.email,
              phone: o.displayPhone !== null && o.displayPhone !== void 0 ? o.displayPhone : o.phone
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
            allTimeInvoices: Number(aSales?.count || 0)
          };
        }),
        packs: ADDON_PACKS,
        definitions: FEATURE_DEFINITIONS
      });
    } catch (err) {
      console.error("Failed to list platform shops:", err);
      return res.status(500).json({ error: "Unable to load tenant shops." });
    }
  }
);
platformAdminRouter.get(
  "/platform/shops/:shopId",
  requirePlatformAdmin,
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || "").trim();
      if (!shopId) {
        return res.status(400).json({ error: "Missing shopId." });
      }
      const [shopRow] = await db.select().from(shops).where(eq13(shops.id, shopId)).limit(1);
      if (!shopRow) {
        return res.status(404).json({ error: "Shop workspace not found." });
      }
      const buckets = buildMonthBuckets(6);
      const [rawMembers, monthlyRows, monthlyPayRows, [totalsRow], [dealerCount], [productCount]] = await Promise.all([
        db.select({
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
          username: users.username
        }).from(shopMemberships).innerJoin(users, eq13(shopMemberships.userId, users.id)).where(eq13(shopMemberships.shopId, shopId)).orderBy(desc7(shopMemberships.joinedAt)),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          grossSales: sql9`coalesce(sum(${sales.total}), 0)`,
          invoiceCount: sql9`count(*)::int`
        }).from(sales).where(
          and12(
            eq13(sales.shopId, shopId),
            eq13(sales.isReversed, false),
            gte4(sales.createdAtTs, buckets[0].start)
          )
        ).groupBy(
          sql9`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`
        ),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          paymentsCollected: sql9`coalesce(sum(${payments.amount}), 0)`
        }).from(payments).where(
          and12(
            eq13(payments.shopId, shopId),
            eq13(payments.isReversed, false),
            gte4(payments.createdAtTs, buckets[0].start)
          )
        ).groupBy(
          sql9`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`
        ),
        db.select({
          allTimeSales: sql9`coalesce(sum(${sales.total}), 0)`,
          allTimeInvoices: sql9`count(*)::int`
        }).from(sales).where(and12(eq13(sales.shopId, shopId), eq13(sales.isReversed, false))),
        db.select({ count: sql9`count(*)::int` }).from(dealers).where(and12(eq13(dealers.shopId, shopId), eq13(dealers.isWalkIn, false))),
        db.select({ count: sql9`count(*)::int` }).from(products).where(eq13(products.shopId, shopId))
      ]);
      const members = rawMembers.map((m) => ({
        membershipId: m.membershipId,
        userId: m.userId,
        role: m.role,
        status: m.status,
        joinedAt: m.joinedAt,
        name: (m.displayName || "").trim() || m.name,
        email: m.email,
        phone: m.displayPhone !== null && m.displayPhone !== void 0 ? m.displayPhone : m.phone,
        username: m.username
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
          invoiceCount: Number(r?.invoiceCount || 0)
        };
      });
      const config = normalizeTenantFeatureConfig(shopRow.featureConfig);
      const resolved = resolveTenantFeatures(config);
      return res.json({
        shop: {
          shopId: shopRow.id,
          shopName: shopRow.name,
          slug: shopRow.slug,
          tagline: shopRow.tagline || "",
          logoUrl: shopRow.logoUrl || null,
          address: shopRow.address,
          phone: shopRow.phone,
          email: shopRow.email,
          currency: shopRow.currency,
          ntn: shopRow.ntn || "",
          taxNumber: shopRow.taxNumber || "",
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
          productCount: Number(productCount?.count || 0)
        },
        members: members.map((m) => ({
          ...m,
          joinedAt: m.joinedAt.toISOString()
        })),
        monthlySales
      });
    } catch (err) {
      console.error("Failed to fetch platform shop detail:", err);
      return res.status(500).json({ error: "Unable to load shop details." });
    }
  }
);
platformAdminRouter.post(
  "/platform/shops",
  requirePlatformAdmin,
  requireBranchManagementEnabled,
  async (req, res) => {
    const parsed = createPlatformShopSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Please check the shop details and try again."
      });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const data = parsed.data;
      const now = /* @__PURE__ */ new Date();
      const today = formatServerDate(now);
      const nowTs = formatServerTimestamp(now, true);
      const shopId = makeId("shop");
      const slug = makeShopSlug(data.name);
      const initialFeatureConfig = buildNextFeatureConfig(
        createDefaultTenantFeatureConfig(),
        data.featureConfig
      );
      const initialCreditPolicy = {
        ...DEFAULT_CREDIT_POLICY,
        ...data.creditPolicy || {}
      };
      const ownerPasswordHash = data.owner.mode === "create" ? await hashPassword(data.owner.password) : null;
      const actor = req.platformAdminActor || {
        id: "platform-admin",
        name: "Super Admin"
      };
      const outcome = await db.transaction(async (tx) => {
        let ownerUserId = null;
        let ownerSummary = null;
        if (data.owner.mode === "create") {
          const emailNorm = data.owner.email.toLowerCase();
          const [existing] = await tx.select({ id: users.id }).from(users).where(sql9`lower(${users.email}) = ${emailNorm}`).limit(1);
          if (existing) {
            return {
              errorStatus: 409,
              errorMessage: 'An account with this owner email already exists. Switch to "Link Existing User" to attach them.'
            };
          }
          ownerUserId = makeId("usr");
          const rawUsername = emailNorm.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 28) || `owner_${Date.now().toString(36)}`;
          const [usernameCheck] = await tx.select({ id: users.id }).from(users).where(sql9`lower(${users.username}) = ${rawUsername.toLowerCase()}`).limit(1);
          const finalUsername = usernameCheck ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}` : rawUsername;
          await tx.insert(users).values({
            id: ownerUserId,
            email: emailNorm,
            passwordHash: ownerPasswordHash,
            name: data.owner.name,
            username: finalUsername,
            phone: data.owner.phone || "",
            avatarInitials: makeInitials(data.owner.name),
            isPlatformAdmin: false,
            createdAt: now,
            lastLoginAt: now
          });
          ownerSummary = {
            userId: ownerUserId,
            name: data.owner.name,
            email: emailNorm,
            phone: data.owner.phone || ""
          };
        } else if (data.owner.mode === "link") {
          const emailNorm = data.owner.email.toLowerCase();
          const [existing] = await tx.select().from(users).where(sql9`lower(${users.email}) = ${emailNorm}`).limit(1);
          if (!existing) {
            return {
              errorStatus: 404,
              errorMessage: `No existing user found with email "${emailNorm}". Switch to "Create New Owner" instead.`
            };
          }
          ownerUserId = existing.id;
          ownerSummary = {
            userId: existing.id,
            name: existing.name,
            email: existing.email,
            phone: existing.phone
          };
        }
        await tx.insert(shops).values({
          id: shopId,
          name: data.name,
          slug,
          tagline: data.tagline || "Mobile Phones & Accessories Wholesale",
          logoUrl: data.logoUrl ? data.logoUrl.trim() : null,
          address: data.address || "",
          phone: data.phone || "",
          email: data.email || ownerSummary?.email || "",
          currency: data.currency || "PKR",
          ntn: data.ntn || null,
          taxNumber: data.taxNumber || null,
          invoiceFooterText: data.invoiceFooterText || "Thank you for your business!",
          termsConditions: data.termsConditions || "Goods once sold can be exchanged within 7 days with original receipt.",
          creditPolicy: initialCreditPolicy,
          featureConfig: initialFeatureConfig,
          status: data.status || "active",
          createdAt: now,
          updatedAt: now
        });
        if (ownerUserId) {
          await tx.insert(shopMemberships).values({
            id: makeId("mem"),
            shopId,
            userId: ownerUserId,
            role: HARDCODED_BRANCH_STAFF_ROLE,
            status: "active",
            permissionOverrides: { ...HARDCODED_BRANCH_STAFF_PERMISSIONS }
          });
        }
        await tx.insert(dealers).values({
          id: `dealer-walkin-${shopId.slice(-6)}`,
          shopId,
          isWalkIn: true,
          businessName: "Cash Customer",
          contactPerson: "Counter Customer",
          phone: "",
          whatsapp: "",
          address: data.address || "Shop Counter",
          city: data.address || "",
          notes: "Default cash counter account (no credit ledger)",
          creditLimit: 0,
          status: "active",
          createdAt: today
        });
        await tx.insert(shelves).values([
          {
            id: makeId("shf"),
            shopId,
            shelfNumber: "SH-01",
            name: "Main Display Counter",
            description: "Fast-moving accessories and counter display",
            warehouseId: "wh-main",
            status: "active"
          },
          {
            id: makeId("shf"),
            shopId,
            shelfNumber: "VLT-01",
            name: "Mobile Phone Vault",
            description: "Secured serialized IMEI phones and Dubai lots",
            warehouseId: "wh-main",
            status: "active"
          }
        ]);
        await tx.insert(categories).values([
          {
            id: makeId("cat"),
            shopId,
            name: "Mobile Phones",
            description: "Serialized IMEI smartphones (PTA, Non-PTA, JV)",
            status: "active"
          },
          {
            id: makeId("cat"),
            shopId,
            name: "Chargers & Cables",
            description: "Fast adapters, PD cables, and car chargers",
            status: "active"
          }
        ]);
        await tx.insert(brands).values([
          { id: makeId("brd"), shopId, name: "Apple", status: "active" },
          { id: makeId("brd"), shopId, name: "Samsung", status: "active" },
          { id: makeId("brd"), shopId, name: "Generic", status: "active" }
        ]);
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId,
          timestamp: nowTs,
          actorId: actor.id,
          actorName: actor.name,
          actorRole: "platform_admin",
          actionVerb: "Created",
          entityType: "Settings",
          entityId: shopId,
          summary: `Super Admin provisioned shop "${data.name}" (${initialFeatureConfig.enabledPacks.length} add-on packs)`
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
          tagline: data.tagline || "Mobile Phones & Accessories Wholesale",
          logoUrl: data.logoUrl ? data.logoUrl.trim() : null,
          address: data.address || "",
          phone: data.phone || "",
          email: data.email || outcome.ownerSummary?.email || "",
          currency: data.currency || "PKR",
          ntn: data.ntn || "",
          taxNumber: data.taxNumber || "",
          invoiceFooterText: data.invoiceFooterText || "Thank you for your business!",
          termsConditions: data.termsConditions || "Goods once sold can be exchanged within 7 days with original receipt.",
          creditPolicy: initialCreditPolicy,
          status: data.status || "active",
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          config: initialFeatureConfig,
          resolved,
          summary: summarizeResolvedFeatures(resolved),
          owners: outcome.ownerSummary ? [{ membershipId: "", ...outcome.ownerSummary }] : [],
          staffCount: outcome.ownerSummary ? 1 : 0,
          dealerCount: 0,
          thisMonthSales: 0,
          thisMonthInvoices: 0,
          allTimeSales: 0,
          allTimeInvoices: 0
        }
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "Shop slug or owner email already exists." });
      }
      console.error("Super Admin create shop failed:", err);
      return res.status(500).json({ error: "Unable to create shop workspace." });
    }
  }
);
platformAdminRouter.patch(
  "/platform/shops/:shopId",
  requirePlatformAdmin,
  async (req, res) => {
    const parsed = updatePlatformShopSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid branch update payload."
      });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetShopId = String(req.params.shopId || "").trim();
      if (!targetShopId) {
        return res.status(400).json({ error: "Missing target shopId." });
      }
      const [existingShop] = await db.select().from(shops).where(eq13(shops.id, targetShopId)).limit(1);
      if (!existingShop) {
        return res.status(404).json({ error: "Branch workspace not found." });
      }
      const data = parsed.data;
      if (data.status !== void 0 && data.status !== existingShop.status && !isBranchManagementAllowed()) {
        return res.status(403).json({
          error: 'Branch suspension/reactivation is disabled in owner-config.json. Set "allowBranchManagement": true to re-enable.',
          code: "BRANCH_MANAGEMENT_DISABLED"
        });
      }
      const now = /* @__PURE__ */ new Date();
      const prevConfig = normalizeTenantFeatureConfig(existingShop.featureConfig);
      const nextConfig = buildNextFeatureConfig(prevConfig, data.featureConfig);
      const nextCreditPolicy = data.creditPolicy ? {
        ...existingShop.creditPolicy || DEFAULT_CREDIT_POLICY,
        ...data.creditPolicy
      } : existingShop.creditPolicy || DEFAULT_CREDIT_POLICY;
      const updateValues = {
        updatedAt: now
      };
      if (data.name !== void 0) updateValues.name = data.name;
      if (data.tagline !== void 0) updateValues.tagline = data.tagline;
      if (data.logoUrl !== void 0) {
        updateValues.logoUrl = data.logoUrl && data.logoUrl.trim() ? data.logoUrl.trim() : null;
      }
      if (data.address !== void 0) updateValues.address = data.address;
      if (data.phone !== void 0) updateValues.phone = data.phone;
      if (data.email !== void 0) updateValues.email = data.email;
      if (data.currency !== void 0) updateValues.currency = data.currency;
      if (data.ntn !== void 0) updateValues.ntn = data.ntn || null;
      if (data.taxNumber !== void 0) updateValues.taxNumber = data.taxNumber || null;
      if (data.invoiceFooterText !== void 0) updateValues.invoiceFooterText = data.invoiceFooterText;
      if (data.termsConditions !== void 0) updateValues.termsConditions = data.termsConditions;
      if (data.status !== void 0) updateValues.status = data.status;
      if (data.creditPolicy !== void 0) updateValues.creditPolicy = nextCreditPolicy;
      if (data.featureConfig !== void 0) updateValues.featureConfig = nextConfig;
      await db.update(shops).set(updateValues).where(eq13(shops.id, targetShopId));
      const actor = req.platformAdminActor || {
        id: "platform-admin",
        name: "Super Admin"
      };
      const changedSections = [];
      if (data.name !== void 0 || data.logoUrl !== void 0 || data.phone !== void 0) {
        changedSections.push("profile/branding");
      }
      if (data.status !== void 0 && data.status !== existingShop.status) {
        changedSections.push(`status -> ${data.status}`);
      }
      if (data.featureConfig !== void 0) changedSections.push("modules/flags");
      if (data.creditPolicy !== void 0) changedSections.push("credit policy");
      await db.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: targetShopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: actor.id,
        actorName: actor.name,
        actorRole: "platform_admin",
        actionVerb: "Updated",
        entityType: "Settings",
        entityId: targetShopId,
        summary: `Super Admin updated ${changedSections.join(", ") || "shop settings"}`
      });
      const [updated] = await db.select().from(shops).where(eq13(shops.id, targetShopId)).limit(1);
      const finalConfig = normalizeTenantFeatureConfig(updated.featureConfig);
      const resolved = resolveTenantFeatures(finalConfig);
      return res.json({
        shop: {
          shopId: updated.id,
          shopName: updated.name,
          slug: updated.slug,
          tagline: updated.tagline || "",
          logoUrl: updated.logoUrl || null,
          address: updated.address,
          phone: updated.phone,
          email: updated.email,
          currency: updated.currency,
          ntn: updated.ntn || "",
          taxNumber: updated.taxNumber || "",
          invoiceFooterText: updated.invoiceFooterText,
          termsConditions: updated.termsConditions,
          creditPolicy: updated.creditPolicy || DEFAULT_CREDIT_POLICY,
          status: updated.status,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
          config: finalConfig,
          resolved,
          summary: summarizeResolvedFeatures(resolved)
        }
      });
    } catch (err) {
      console.error("Super Admin update shop failed:", err);
      return res.status(500).json({ error: "Unable to save shop updates." });
    }
  }
);
platformAdminRouter.delete(
  "/platform/shops/:shopId",
  requirePlatformAdmin,
  requireBranchManagementEnabled,
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetShopId = String(req.params.shopId || "").trim();
      if (!targetShopId) {
        return res.status(400).json({ error: "Missing branch ID." });
      }
      const [existingShop] = await db.select({ id: shops.id, name: shops.name }).from(shops).where(eq13(shops.id, targetShopId)).limit(1);
      if (!existingShop) {
        return res.status(404).json({ error: "Branch workspace not found." });
      }
      await db.transaction(async (tx) => {
        await tx.delete(paymentAllocations).where(eq13(paymentAllocations.shopId, targetShopId));
        await tx.delete(supplierPaymentAllocations).where(eq13(supplierPaymentAllocations.shopId, targetShopId));
        await tx.delete(supplierPayments).where(eq13(supplierPayments.shopId, targetShopId));
        await tx.delete(supplierPurchases).where(eq13(supplierPurchases.shopId, targetShopId));
        await tx.delete(saleItems).where(eq13(saleItems.shopId, targetShopId));
        await tx.delete(mobileUnits).where(eq13(mobileUnits.shopId, targetShopId));
        await tx.delete(payments).where(eq13(payments.shopId, targetShopId));
        await tx.delete(dealerLoans).where(eq13(dealerLoans.shopId, targetShopId));
        await tx.delete(sales).where(eq13(sales.shopId, targetShopId));
        await tx.delete(expenses).where(eq13(expenses.shopId, targetShopId));
        await tx.delete(ownerCapitalEntries).where(eq13(ownerCapitalEntries.shopId, targetShopId));
        await tx.delete(dailyRegisters).where(eq13(dailyRegisters.shopId, targetShopId));
        await tx.delete(stockMovements).where(eq13(stockMovements.shopId, targetShopId));
        await tx.delete(stockAdjustments).where(eq13(stockAdjustments.shopId, targetShopId));
        await tx.delete(inventoryLocations).where(eq13(inventoryLocations.shopId, targetShopId));
        await tx.delete(products).where(eq13(products.shopId, targetShopId));
        await tx.delete(dealers).where(eq13(dealers.shopId, targetShopId));
        await tx.delete(shelves).where(eq13(shelves.shopId, targetShopId));
        await tx.delete(categories).where(eq13(categories.shopId, targetShopId));
        await tx.delete(brands).where(eq13(brands.shopId, targetShopId));
        await tx.delete(auditLogs).where(eq13(auditLogs.shopId, targetShopId));
        await tx.delete(notifications).where(eq13(notifications.shopId, targetShopId));
        await tx.delete(idempotencyKeys).where(eq13(idempotencyKeys.shopId, targetShopId));
        await tx.delete(shopInvitations).where(eq13(shopInvitations.shopId, targetShopId));
        await tx.delete(shopMemberships).where(eq13(shopMemberships.shopId, targetShopId));
        await tx.delete(shops).where(eq13(shops.id, targetShopId));
      });
      return res.json({
        success: true,
        deletedShopId: existingShop.id,
        deletedShopName: existingShop.name
      });
    } catch (err) {
      console.error("Owner delete branch failed:", err);
      return res.status(500).json({ error: "Unable to delete branch workspace." });
    }
  }
);
platformAdminRouter.post(
  "/platform/shops/:shopId/owners",
  requirePlatformAdmin,
  async (req, res) => {
    if (!isStaffCreationAllowed()) {
      return res.status(403).json({
        error: "Staff creation is disabled in owner-config.json (branch staff accounts are already provisioned).",
        code: "STAFF_CREATION_DISABLED"
      });
    }
    const parsed = addShopOwnerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid branch staff details."
      });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || "").trim();
      const [shopRow] = await db.select({ id: shops.id, name: shops.name }).from(shops).where(eq13(shops.id, shopId)).limit(1);
      if (!shopRow) {
        return res.status(404).json({ error: "Branch workspace not found." });
      }
      const data = parsed.data;
      const emailNorm = data.email.toLowerCase();
      const now = /* @__PURE__ */ new Date();
      const pwHash = data.mode === "create" ? await hashPassword(data.password) : null;
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql9`SELECT pg_advisory_xact_lock(77420913)`);
        const existingBranchMembers = await tx.select({
          id: shopMemberships.id,
          userId: shopMemberships.userId
        }).from(shopMemberships).where(eq13(shopMemberships.shopId, shopId));
        let userId;
        let userName;
        let userPhone;
        if (data.mode === "create") {
          if (existingBranchMembers.length >= MAX_STAFF_PER_BRANCH) {
            return {
              errorStatus: 403,
              errorMessage: `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Only ${MAX_STAFF_PER_BRANCH} staff account is allowed per branch. Edit or remove the existing staff account first.`
            };
          }
          const [existing] = await tx.select({ id: users.id }).from(users).where(sql9`lower(${users.email}) = ${emailNorm}`).limit(1);
          if (existing) {
            return {
              errorStatus: 409,
              errorMessage: 'An account with this email already exists. Use "Link Existing Account" instead.'
            };
          }
          userId = makeId("usr");
          userName = data.name;
          userPhone = data.phone || "";
          const rawUsername = emailNorm.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 28) || `staff_${Date.now().toString(36)}`;
          const [collision] = await tx.select({ id: users.id }).from(users).where(sql9`lower(${users.username}) = ${rawUsername.toLowerCase()}`).limit(1);
          const finalUsername = collision ? `${rawUsername}_${Math.random().toString(36).slice(2, 5)}` : rawUsername;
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
            lastLoginAt: now
          });
        } else {
          const [existing] = await tx.select().from(users).where(sql9`lower(${users.email}) = ${emailNorm}`).limit(1);
          if (!existing) {
            return {
              errorStatus: 404,
              errorMessage: `No account found for "${emailNorm}". Switch to "Create New Staff".`
            };
          }
          userId = existing.id;
          userName = existing.name;
          userPhone = existing.phone;
        }
        const existingSameMember = existingBranchMembers.find((m) => m.userId === userId);
        if (!existingSameMember && existingBranchMembers.length >= MAX_STAFF_PER_BRANCH) {
          return {
            errorStatus: 403,
            errorMessage: `Staff limit reached (${MAX_STAFF_PER_BRANCH}/${MAX_STAFF_PER_BRANCH}). Only ${MAX_STAFF_PER_BRANCH} staff account is allowed per branch. Edit or remove the existing staff account first.`
          };
        }
        const hardcodedRole = HARDCODED_BRANCH_STAFF_ROLE;
        const hardcodedPerms = { ...HARDCODED_BRANCH_STAFF_PERMISSIONS };
        if (existingSameMember) {
          await tx.update(shopMemberships).set({
            role: hardcodedRole,
            status: "active",
            permissionOverrides: hardcodedPerms
          }).where(eq13(shopMemberships.id, existingSameMember.id));
          return {
            errorStatus: null,
            member: {
              membershipId: existingSameMember.id,
              userId,
              name: userName,
              email: emailNorm,
              phone: userPhone,
              role: hardcodedRole,
              status: "active"
            }
          };
        }
        const membershipId = makeId("mem");
        await tx.insert(shopMemberships).values({
          id: membershipId,
          shopId,
          userId,
          role: hardcodedRole,
          status: "active",
          permissionOverrides: hardcodedPerms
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
            status: "active"
          }
        };
      });
      if (result.errorStatus) {
        return res.status(result.errorStatus).json({ error: result.errorMessage });
      }
      return res.status(201).json({ member: result.member });
    } catch (err) {
      console.error("Failed to add branch staff:", err);
      return res.status(500).json({ error: "Unable to add staff account to branch." });
    }
  }
);
platformAdminRouter.patch(
  "/platform/shops/:shopId/members/:membershipId",
  requirePlatformAdmin,
  async (req, res) => {
    const parsed = updateShopMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid staff update payload."
      });
    }
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || "").trim();
      const membershipId = String(req.params.membershipId || "").trim();
      const [existing] = await db.select().from(shopMemberships).where(and12(eq13(shopMemberships.id, membershipId), eq13(shopMemberships.shopId, shopId))).limit(1);
      if (!existing) {
        return res.status(404).json({ error: "Branch staff member not found." });
      }
      const patch = {
        // Keep role and operational restrictions strictly hardcoded
        role: HARDCODED_BRANCH_STAFF_ROLE,
        permissionOverrides: { ...HARDCODED_BRANCH_STAFF_PERMISSIONS }
      };
      if (parsed.data.status) patch.status = parsed.data.status;
      if (parsed.data.name !== void 0) patch.displayName = parsed.data.name.trim() || null;
      if (parsed.data.phone !== void 0) patch.displayPhone = parsed.data.phone.trim();
      await db.transaction(async (tx) => {
        await tx.update(shopMemberships).set(patch).where(eq13(shopMemberships.id, membershipId));
        if (parsed.data.name || parsed.data.phone !== void 0 || parsed.data.password) {
          const userPatch = {};
          if (parsed.data.name) {
            userPatch.name = parsed.data.name.trim();
            userPatch.avatarInitials = makeInitials(parsed.data.name.trim());
          }
          if (parsed.data.phone !== void 0) userPatch.phone = parsed.data.phone.trim();
          if (parsed.data.password) {
            userPatch.passwordHash = await hashPassword(parsed.data.password);
          }
          await tx.update(users).set(userPatch).where(eq13(users.id, existing.userId));
        }
      });
      return res.json({ success: true });
    } catch (err) {
      console.error("Failed to update branch staff:", err);
      return res.status(500).json({ error: "Unable to update branch staff." });
    }
  }
);
platformAdminRouter.delete(
  "/platform/shops/:shopId/members/:membershipId",
  requirePlatformAdmin,
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const shopId = String(req.params.shopId || "").trim();
      const membershipId = String(req.params.membershipId || "").trim();
      const [existing] = await db.select().from(shopMemberships).where(and12(eq13(shopMemberships.id, membershipId), eq13(shopMemberships.shopId, shopId))).limit(1);
      if (!existing) {
        return res.status(404).json({ error: "Branch staff member not found." });
      }
      await db.delete(shopMemberships).where(and12(eq13(shopMemberships.id, membershipId), eq13(shopMemberships.shopId, shopId)));
      return res.json({ success: true });
    } catch (err) {
      console.error("Failed to remove branch staff:", err);
      return res.status(500).json({ error: "Unable to remove branch staff." });
    }
  }
);
platformAdminRouter.get(
  "/platform/sales",
  requirePlatformAdmin,
  async (req, res) => {
    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const { period, start, end, label } = parsePeriodBounds(req.query.period);
      const filterShopId = String(req.query.shopId || "").trim();
      const allShops = await db.select({
        id: shops.id,
        name: shops.name,
        logoUrl: shops.logoUrl,
        currency: shops.currency,
        status: shops.status
      }).from(shops).orderBy(desc7(shops.createdAt));
      const buckets = buildMonthBuckets(12);
      const twelveMonthStart = buckets[0].start;
      const seriesConditions = [eq13(sales.isReversed, false), gte4(sales.createdAtTs, twelveMonthStart)];
      if (filterShopId) seriesConditions.push(eq13(sales.shopId, filterShopId));
      const paySeriesConditions = [eq13(payments.isReversed, false), gte4(payments.createdAtTs, twelveMonthStart)];
      if (filterShopId) paySeriesConditions.push(eq13(payments.shopId, filterShopId));
      const expSeriesConditions = [eq13(expenses.isReversed, false), gte4(expenses.createdAtTs, twelveMonthStart)];
      if (filterShopId) expSeriesConditions.push(eq13(expenses.shopId, filterShopId));
      const periodSaleConds = [eq13(sales.isReversed, false)];
      if (start) periodSaleConds.push(gte4(sales.createdAtTs, start));
      if (end) periodSaleConds.push(lt(sales.createdAtTs, end));
      if (filterShopId) periodSaleConds.push(eq13(sales.shopId, filterShopId));
      const periodPayConds = [eq13(payments.isReversed, false)];
      if (start) periodPayConds.push(gte4(payments.createdAtTs, start));
      if (end) periodPayConds.push(lt(payments.createdAtTs, end));
      if (filterShopId) periodPayConds.push(eq13(payments.shopId, filterShopId));
      const periodExpConds = [eq13(expenses.isReversed, false)];
      if (start) periodExpConds.push(gte4(expenses.createdAtTs, start));
      if (end) periodExpConds.push(lt(expenses.createdAtTs, end));
      if (filterShopId) periodExpConds.push(eq13(expenses.shopId, filterShopId));
      const revConds = [eq13(sales.isReversed, true)];
      if (start) revConds.push(gte4(sales.createdAtTs, start));
      if (end) revConds.push(lt(sales.createdAtTs, end));
      if (filterShopId) revConds.push(eq13(sales.shopId, filterShopId));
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
        getShopStockCost
      ] = await Promise.all([
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          grossSales: sql9`coalesce(sum(${sales.total}), 0)`,
          outstanding: sql9`coalesce(sum(${sales.outstandingAmount}), 0)`,
          invoiceCount: sql9`count(*)::int`
        }).from(sales).where(and12(...seriesConditions)).groupBy(sql9`to_char(date_trunc('month', ${sales.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          paymentsCollected: sql9`coalesce(sum(${payments.amount}), 0)`
        }).from(payments).where(and12(...paySeriesConditions)).groupBy(sql9`to_char(date_trunc('month', ${payments.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db.select({
          monthKey: sql9`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`,
          totalExpenses: sql9`coalesce(sum(${expenses.amount}), 0)`
        }).from(expenses).where(and12(...expSeriesConditions)).groupBy(sql9`to_char(date_trunc('month', ${expenses.createdAtTs} AT TIME ZONE 'Asia/Karachi'), 'YYYY-MM')`),
        db.select({
          shopId: sales.shopId,
          grossSales: sql9`coalesce(sum(${sales.total}), 0)`,
          outstanding: sql9`coalesce(sum(${sales.outstandingAmount}), 0)`,
          invoiceCount: sql9`count(*)::int`
        }).from(sales).where(and12(...periodSaleConds)).groupBy(sales.shopId),
        db.select({
          shopId: payments.shopId,
          paymentsCollected: sql9`coalesce(sum(${payments.amount}), 0)`
        }).from(payments).where(and12(...periodPayConds)).groupBy(payments.shopId),
        db.select({
          shopId: expenses.shopId,
          totalExpenses: sql9`coalesce(sum(${expenses.amount}), 0)`
        }).from(expenses).where(and12(...periodExpConds)).groupBy(expenses.shopId),
        db.select({
          shopId: sales.shopId,
          reversedCount: sql9`count(*)::int`,
          reversedTotal: sql9`coalesce(sum(${sales.total}), 0)`
        }).from(sales).where(and12(...revConds)).groupBy(sales.shopId),
        db.select({
          shopId: sales.shopId,
          allTimeSales: sql9`coalesce(sum(${sales.total}), 0)`
        }).from(sales).where(eq13(sales.isReversed, false)).groupBy(sales.shopId),
        db.select({
          shopId: shopMemberships.shopId,
          count: sql9`count(*)::int`
        }).from(shopMemberships).where(eq13(shopMemberships.status, "active")).groupBy(shopMemberships.shopId),
        db.select({
          shopId: dealers.shopId,
          count: sql9`count(*)::int`
        }).from(dealers).where(eq13(dealers.isWalkIn, false)).groupBy(dealers.shopId),
        db.select({
          shopId: products.shopId,
          count: sql9`count(*)::int`
        }).from(products).groupBy(products.shopId),
        db.select({
          shopId: mobileUnits.shopId,
          count: sql9`count(*)::int`
        }).from(mobileUnits).where(eq13(mobileUnits.status, "available")).groupBy(mobileUnits.shopId),
        fetchPlatformStockCostsByShop(db)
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
          invoiceCount: Number(sRow?.invoiceCount || 0)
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
      const rawBreakdown = allShops.filter((s) => !filterShopId || s.id === filterShopId).map((s) => {
        const sRow = saleMap.get(s.id);
        const pVal = payMap.get(s.id) || 0;
        const eVal = expMap.get(s.id) || 0;
        const rRow = revMap.get(s.id);
        const grossSales = Number(sRow?.grossSales || 0);
        const cashCollected = pVal;
        const outstanding = Number(sRow?.outstanding || 0);
        const invoiceCount = Number(sRow?.invoiceCount || 0);
        const netCashFlow = cashCollected - eVal;
        const collectionRate = grossSales > 0 ? Math.round(cashCollected / grossSales * 1e3) / 10 : 0;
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
          totalStockCost: stockCost.totalStockCost
        };
      }).sort((a, b) => b.grossSales - a.grossSales);
      const combinedGross = rawBreakdown.reduce((sum, r) => sum + r.grossSales, 0);
      const shopBreakdown = rawBreakdown.map((row) => ({
        ...row,
        revenueSharePct: combinedGross > 0 ? Math.round(row.grossSales / combinedGross * 1e3) / 10 : 0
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
          totalStockCost: acc.totalStockCost + row.totalStockCost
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
          totalStockCost: 0
        }
      );
      const totals = {
        ...rawTotals,
        netCashFlow: rawTotals.cashCollected - rawTotals.expenses,
        collectionRate: rawTotals.grossSales > 0 ? Math.round(rawTotals.cashCollected / rawTotals.grossSales * 1e3) / 10 : 0,
        avgInvoiceValue: rawTotals.invoiceCount > 0 ? Math.round(rawTotals.grossSales / rawTotals.invoiceCount) : 0
      };
      return res.json({
        period,
        periodLabel: label,
        allowBranchManagement: isBranchManagementAllowed(),
        shopId: filterShopId || null,
        totals,
        monthlySeries,
        shopBreakdown
      });
    } catch (err) {
      console.error("Failed to load platform sales analytics:", err);
      return res.status(500).json({ error: "Unable to load monthly sales analytics." });
    }
  }
);
var DEMO_CONFIG_KEY = "demo_sandbox_config";
var DEFAULT_ALLOWED_DEMO_ROLES = ["owner", "manager", "sales"];
function normalizeDemoSandboxConfig(raw) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const featureConfig = normalizeTenantFeatureConfig(obj.featureConfig);
  const rawRoles = Array.isArray(obj.allowedDemoRoles) ? obj.allowedDemoRoles : [];
  const validRoles = Array.from(
    new Set(
      rawRoles.filter(
        (r) => r === "owner" || r === "manager" || r === "sales"
      )
    )
  );
  return {
    featureConfig,
    allowedDemoRoles: validRoles.length > 0 ? validRoles : [...DEFAULT_ALLOWED_DEMO_ROLES],
    presetLabel: typeof obj.presetLabel === "string" ? obj.presetLabel.slice(0, 80) : void 0,
    updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : void 0
  };
}
async function readDemoSandboxConfig() {
  if (!isDatabaseConfigured()) {
    return normalizeDemoSandboxConfig({});
  }
  await ensureRuntimeSchema();
  const db = getDb();
  const [row] = await db.select({ value: platformSettings.value }).from(platformSettings).where(eq13(platformSettings.key, DEMO_CONFIG_KEY)).limit(1);
  return normalizeDemoSandboxConfig(row?.value);
}
platformAdminRouter.get("/public/demo-config", async (_req, res) => {
  try {
    const config = await readDemoSandboxConfig();
    const resolvedFeatures = resolveTenantFeatures(config.featureConfig);
    return res.json({
      ...config,
      resolvedFeatures
    });
  } catch (err) {
    console.warn("Fallback default demo-config due to read error:", err);
    const fallback = normalizeDemoSandboxConfig({});
    return res.json({
      ...fallback,
      resolvedFeatures: resolveTenantFeatures(fallback.featureConfig)
    });
  }
});
platformAdminRouter.get(
  "/platform/demo-config",
  requireDatabase,
  requirePlatformAdmin,
  async (_req, res) => {
    try {
      const config = await readDemoSandboxConfig();
      const resolvedFeatures = resolveTenantFeatures(config.featureConfig);
      return res.json({
        ...config,
        resolvedFeatures
      });
    } catch (err) {
      console.error("Failed to read platform demo config:", err);
      return res.status(500).json({ error: "Unable to load demo sandbox configuration." });
    }
  }
);
var demoConfigPatchSchema = z5.object({
  enabledPacks: z5.array(z5.string()).refine((arr) => arr.every((id) => validPackSet2.has(id)), {
    message: "One or more add-on pack IDs are invalid."
  }).optional(),
  overrides: z5.record(z5.string(), z5.union([z5.boolean(), z5.null()])).refine((rec) => Object.keys(rec).every((k) => validFeatureSet2.has(k)), {
    message: "One or more feature keys are invalid."
  }).optional(),
  allowedDemoRoles: z5.array(z5.enum(["owner", "manager", "sales"])).min(1, "Select at least one demo role.").optional(),
  presetLabel: z5.string().trim().max(80).optional()
});
platformAdminRouter.patch(
  "/platform/demo-config",
  requireDatabase,
  requirePlatformAdmin,
  async (req, res) => {
    const parsed = demoConfigPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid demo configuration payload."
      });
    }
    try {
      const current = await readDemoSandboxConfig();
      const nextOverrides = {
        ...current.featureConfig.overrides
      };
      if (parsed.data.overrides) {
        for (const [key, val] of Object.entries(parsed.data.overrides)) {
          if (val === null) {
            delete nextOverrides[key];
          } else {
            nextOverrides[key] = val;
          }
        }
      }
      const nextFeatureConfig = normalizeTenantFeatureConfig({
        plan: "base",
        enabledPacks: parsed.data.enabledPacks ?? current.featureConfig.enabledPacks,
        overrides: nextOverrides
      });
      const nextPayload = {
        featureConfig: nextFeatureConfig,
        allowedDemoRoles: parsed.data.allowedDemoRoles ?? current.allowedDemoRoles,
        presetLabel: parsed.data.presetLabel !== void 0 ? parsed.data.presetLabel : current.presetLabel,
        updatedAt: formatServerTimestamp()
      };
      await ensureRuntimeSchema();
      const db = getDb();
      await db.insert(platformSettings).values({
        key: DEMO_CONFIG_KEY,
        value: nextPayload,
        updatedAt: /* @__PURE__ */ new Date()
      }).onConflictDoUpdate({
        target: platformSettings.key,
        set: {
          value: nextPayload,
          updatedAt: /* @__PURE__ */ new Date()
        }
      });
      return res.json({
        ...nextPayload,
        resolvedFeatures: resolveTenantFeatures(nextPayload.featureConfig)
      });
    } catch (err) {
      console.error("Failed to update platform demo config:", err);
      return res.status(500).json({ error: "Unable to update demo sandbox configuration." });
    }
  }
);

// src/server/routes/inventoryAndAdminRoutes.ts
import { Router as Router16 } from "express";

// src/server/routes/inventory-admin/dealersRoutes.ts
import { Router as Router11 } from "express";
import { and as and13, asc as asc2, eq as eq14, ilike as ilike2, inArray as inArray7, ne as ne4, or as or5, sql as sql10 } from "drizzle-orm";

// src/server/routes/inventory-admin/schemas.ts
import { z as z6 } from "zod";
var dealerSchema = z6.object({
  id: z6.string().optional(),
  businessName: z6.string().trim().min(1).max(160),
  accountType: z6.enum(["customer", "supplier", "both"]).optional().default("customer"),
  contactPerson: z6.string().trim().max(120).optional().default(""),
  phone: z6.string().trim().max(40).optional().default(""),
  whatsapp: z6.string().trim().max(40).optional().default(""),
  address: z6.string().trim().max(240).optional().default(""),
  city: z6.string().trim().max(80).optional().default(""),
  notes: z6.string().trim().max(500).optional().default(""),
  creditLimit: z6.number().nonnegative().optional().default(0),
  status: z6.enum(["active", "inactive"]).optional().default("active")
});
var productSchema = z6.object({
  id: z6.string().optional(),
  sku: z6.string().trim().min(1).max(80),
  barcode: z6.string().trim().max(120).optional().default(""),
  name: z6.string().trim().min(1).max(200),
  brandId: z6.string().optional().default(""),
  brandName: z6.string().trim().max(100).optional().default(""),
  categoryId: z6.string().optional().default(""),
  categoryName: z6.string().trim().max(100).optional().default(""),
  description: z6.string().trim().max(500).optional().default(""),
  purchaseCost: z6.number().nonnegative().default(0),
  sellingPrice: z6.number().nonnegative().default(0),
  dozenPrice: z6.number().nonnegative().optional(),
  cartonPrice: z6.number().nonnegative().optional(),
  minStockLevel: z6.number().int().nonnegative().default(5),
  unit: z6.string().trim().max(40).default("Piece"),
  cartonPackSize: z6.number().int().positive().optional(),
  trackingType: z6.enum(["quantity", "serialized"]).default("quantity"),
  status: z6.enum(["active", "inactive"]).default("active"),
  initialLocations: z6.array(z6.object({ shelfId: z6.string().optional().default(""), quantity: z6.number().int().nonnegative() })).optional()
});
var categoryCreateSchema = z6.object({
  id: z6.string().optional(),
  name: z6.string().trim().min(1).max(100),
  description: z6.string().trim().max(240).optional().default(""),
  status: z6.enum(["active", "inactive"]).optional().default("active")
});
var categoryPatchSchema = categoryCreateSchema.omit({ id: true }).partial();
var brandCreateSchema = z6.object({
  id: z6.string().optional(),
  name: z6.string().trim().min(1).max(100),
  status: z6.enum(["active", "inactive"]).optional().default("active")
});
var brandPatchSchema = brandCreateSchema.omit({ id: true }).partial();
var shelfCreateSchema = z6.object({
  id: z6.string().trim().regex(/^[a-zA-Z0-9_-]{3,80}$/).optional(),
  shelfNumber: z6.string().trim().min(1).max(40),
  name: z6.string().trim().min(1).max(120),
  description: z6.string().trim().max(240).optional().default(""),
  warehouseId: z6.string().trim().max(60).optional().default("wh-main"),
  status: z6.enum(["active", "inactive"]).optional().default("active")
});
var shelfPatchSchema = shelfCreateSchema.omit({ id: true }).partial();

// src/server/routes/inventory-admin/dealersRoutes.ts
var dealersAdminRouter = Router11();
dealersAdminRouter.get(
  "/dealers/paginated",
  requireFeature("dealers.directory"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const rawPage = Number(req.query.page);
      const rawLimit = Number(req.query.limit);
      const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
      const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(100, Math.floor(rawLimit)) : 20;
      const offset = (page - 1) * limit;
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const accountType = typeof req.query.accountType === "string" ? req.query.accountType.trim() : "all";
      const city = typeof req.query.city === "string" ? req.query.city.trim() : "all";
      const status = typeof req.query.status === "string" ? req.query.status.trim() : "all";
      const filters = [eq14(dealers.shopId, ctx.shopId)];
      if (accountType && accountType !== "all") {
        if (accountType === "customer") {
          const cond = or5(eq14(dealers.accountType, "customer"), eq14(dealers.accountType, "both"));
          if (cond) filters.push(cond);
        } else if (accountType === "supplier") {
          const cond = or5(eq14(dealers.accountType, "supplier"), eq14(dealers.accountType, "both"));
          if (cond) filters.push(cond);
        } else {
          filters.push(eq14(dealers.accountType, accountType));
        }
      }
      if (city && city !== "all") filters.push(eq14(dealers.city, city));
      if (status && status !== "all") filters.push(eq14(dealers.status, status));
      if (q) {
        const escaped = q.replace(/[%_\\]/g, "\\$&");
        const pattern = `%${escaped}%`;
        const searchCond = or5(
          ilike2(dealers.businessName, pattern),
          ilike2(dealers.contactPerson, pattern),
          ilike2(dealers.phone, pattern),
          ilike2(dealers.city, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and13(...filters);
      const [countRows, pageRows] = await Promise.all([
        db.select({ count: sql10`count(*)::int` }).from(dealers).where(whereClause),
        db.select().from(dealers).where(whereClause).orderBy(asc2(dealers.businessName)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const dealerIds = pageRows.map((d) => d.id);
      const [salesAgg, loansAgg, paysAgg, supPurAgg, supPayAgg] = dealerIds.length > 0 ? await Promise.all([
        db.select({
          dealerId: sales.dealerId,
          totalSales: sql10`coalesce(sum(${sales.total}), 0)::bigint`
        }).from(sales).where(
          and13(
            eq14(sales.shopId, ctx.shopId),
            ne4(sales.isReversed, true),
            inArray7(sales.dealerId, dealerIds)
          )
        ).groupBy(sales.dealerId),
        db.select({
          dealerId: dealerLoans.dealerId,
          totalLoans: sql10`coalesce(sum(${dealerLoans.amount}), 0)::bigint`
        }).from(dealerLoans).where(
          and13(
            eq14(dealerLoans.shopId, ctx.shopId),
            ne4(dealerLoans.isReversed, true),
            inArray7(dealerLoans.dealerId, dealerIds)
          )
        ).groupBy(dealerLoans.dealerId),
        db.select({
          dealerId: payments.dealerId,
          totalPaid: sql10`coalesce(sum(${payments.amount}), 0)::bigint`
        }).from(payments).where(
          and13(
            eq14(payments.shopId, ctx.shopId),
            ne4(payments.isReversed, true),
            inArray7(payments.dealerId, dealerIds)
          )
        ).groupBy(payments.dealerId),
        db.select({
          dealerId: supplierPurchases.dealerId,
          totalTaken: sql10`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`
        }).from(supplierPurchases).where(
          and13(
            eq14(supplierPurchases.shopId, ctx.shopId),
            ne4(supplierPurchases.isReversed, true),
            inArray7(supplierPurchases.dealerId, dealerIds)
          )
        ).groupBy(supplierPurchases.dealerId),
        db.select({
          dealerId: supplierPayments.dealerId,
          totalPaidToShop: sql10`coalesce(sum(${supplierPayments.amount}), 0)::bigint`
        }).from(supplierPayments).where(
          and13(
            eq14(supplierPayments.shopId, ctx.shopId),
            ne4(supplierPayments.isReversed, true),
            inArray7(supplierPayments.dealerId, dealerIds)
          )
        ).groupBy(supplierPayments.dealerId)
      ]) : [[], [], [], [], []];
      const salesMap = new Map(salesAgg.map((r) => [r.dealerId, Number(r.totalSales || 0)]));
      const loansMap = new Map(loansAgg.map((r) => [r.dealerId, Number(r.totalLoans || 0)]));
      const paysMap = new Map(paysAgg.map((r) => [r.dealerId, Number(r.totalPaid || 0)]));
      const supPurMap = new Map(supPurAgg.map((r) => [r.dealerId, Number(r.totalTaken || 0)]));
      const supPayMap = new Map(supPayAgg.map((r) => [r.dealerId, Number(r.totalPaidToShop || 0)]));
      const showFinancials = ctx.role === "owner" || ctx.role === "manager";
      const items = pageRows.map((d) => {
        const totalSales = salesMap.get(d.id) || 0;
        const totalLoans = loansMap.get(d.id) || 0;
        const totalPaid = paysMap.get(d.id) || 0;
        const balance = Math.max(0, totalSales + totalLoans - totalPaid);
        const totalTaken = showFinancials ? supPurMap.get(d.id) || 0 : 0;
        const totalPaidToShop = showFinancials ? supPayMap.get(d.id) || 0 : 0;
        const payableBalance = showFinancials ? Math.max(0, totalTaken - totalPaidToShop) : 0;
        return {
          ...d,
          creditLimit: Number(d.creditLimit || 0),
          balance,
          totalSales: showFinancials ? totalSales : 0,
          totalLoans: showFinancials ? totalLoans : 0,
          totalPaid: showFinancials ? totalPaid : 0,
          totalTaken,
          totalPaidToShop,
          payableBalance
        };
      });
      return res.json({
        items,
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages
      });
    } catch (err) {
      console.error("Failed to load paginated dealers:", err);
      return res.status(500).json({ error: "Unable to load dealers." });
    }
  }
);
dealersAdminRouter.get(
  "/dealers/:id/summary",
  requireFeature("dealers.directory"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const dealerId = String(req.params.id || "").trim();
      const db = getDb();
      const [dealerRow] = await db.select().from(dealers).where(and13(eq14(dealers.id, dealerId), eq14(dealers.shopId, ctx.shopId))).limit(1);
      if (!dealerRow) return res.status(404).json({ error: "Dealer not found." });
      const [salesAgg, loansAgg, paysAgg, supPurAgg, supPayAgg] = await Promise.all([
        db.select({
          billsCount: sql10`count(*)::int`,
          totalSales: sql10`coalesce(sum(${sales.total}), 0)::bigint`
        }).from(sales).where(
          and13(eq14(sales.shopId, ctx.shopId), eq14(sales.dealerId, dealerId), ne4(sales.isReversed, true))
        ),
        db.select({
          loansCount: sql10`count(*)::int`,
          totalLoans: sql10`coalesce(sum(${dealerLoans.amount}), 0)::bigint`
        }).from(dealerLoans).where(
          and13(
            eq14(dealerLoans.shopId, ctx.shopId),
            eq14(dealerLoans.dealerId, dealerId),
            ne4(dealerLoans.isReversed, true)
          )
        ),
        db.select({
          paymentsCount: sql10`count(*)::int`,
          totalPaid: sql10`coalesce(sum(${payments.amount}), 0)::bigint`
        }).from(payments).where(
          and13(
            eq14(payments.shopId, ctx.shopId),
            eq14(payments.dealerId, dealerId),
            ne4(payments.isReversed, true)
          )
        ),
        db.select({
          purchasesCount: sql10`count(*)::int`,
          totalTaken: sql10`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`
        }).from(supplierPurchases).where(
          and13(
            eq14(supplierPurchases.shopId, ctx.shopId),
            eq14(supplierPurchases.dealerId, dealerId),
            ne4(supplierPurchases.isReversed, true)
          )
        ),
        db.select({
          supplierPaymentsCount: sql10`count(*)::int`,
          totalPaidToShop: sql10`coalesce(sum(${supplierPayments.amount}), 0)::bigint`
        }).from(supplierPayments).where(
          and13(
            eq14(supplierPayments.shopId, ctx.shopId),
            eq14(supplierPayments.dealerId, dealerId),
            ne4(supplierPayments.isReversed, true)
          )
        )
      ]);
      const showFinancials = ctx.role === "owner" || ctx.role === "manager";
      const totalSales = Number(salesAgg[0]?.totalSales || 0);
      const totalLoans = Number(loansAgg[0]?.totalLoans || 0);
      const totalPaid = Number(paysAgg[0]?.totalPaid || 0);
      const balance = Math.max(0, totalSales + totalLoans - totalPaid);
      const totalTaken = showFinancials ? Number(supPurAgg[0]?.totalTaken || 0) : 0;
      const totalPaidToShop = showFinancials ? Number(supPayAgg[0]?.totalPaidToShop || 0) : 0;
      const payableBalance = showFinancials ? Math.max(0, totalTaken - totalPaidToShop) : 0;
      return res.json({
        dealer: {
          ...dealerRow,
          creditLimit: Number(dealerRow.creditLimit || 0)
        },
        receivable: {
          billsCount: Number(salesAgg[0]?.billsCount || 0),
          loansCount: showFinancials ? Number(loansAgg[0]?.loansCount || 0) : 0,
          paymentsCount: Number(paysAgg[0]?.paymentsCount || 0),
          totalSales: showFinancials ? totalSales : 0,
          totalLoans: showFinancials ? totalLoans : 0,
          totalPaid: showFinancials ? totalPaid : 0,
          balance
        },
        payable: {
          purchasesCount: showFinancials ? Number(supPurAgg[0]?.purchasesCount || 0) : 0,
          supplierPaymentsCount: showFinancials ? Number(supPayAgg[0]?.supplierPaymentsCount || 0) : 0,
          totalTaken,
          totalPaidToShop,
          payableBalance
        }
      });
    } catch (err) {
      console.error("Failed to load dealer summary:", err);
      return res.status(500).json({ error: "Unable to load dealer summary." });
    }
  }
);
dealersAdminRouter.get(
  "/dealers",
  requireFeature("dealers.directory"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const [dealerRows, saleRows, loanRows, paymentRows, supPurRows, supPayRows] = await Promise.all([
        db.select().from(dealers).where(eq14(dealers.shopId, ctx.shopId)).limit(1e3),
        db.select({
          id: sales.id,
          dealerId: sales.dealerId,
          total: sales.total,
          isReversed: sales.isReversed
        }).from(sales).where(eq14(sales.shopId, ctx.shopId)),
        db.select({
          id: dealerLoans.id,
          dealerId: dealerLoans.dealerId,
          amount: dealerLoans.amount,
          isReversed: dealerLoans.isReversed
        }).from(dealerLoans).where(eq14(dealerLoans.shopId, ctx.shopId)),
        db.select({
          id: payments.id,
          dealerId: payments.dealerId,
          amount: payments.amount,
          isReversed: payments.isReversed
        }).from(payments).where(eq14(payments.shopId, ctx.shopId)),
        db.select({
          id: supplierPurchases.id,
          dealerId: supplierPurchases.dealerId,
          totalAmount: supplierPurchases.totalAmount,
          isReversed: supplierPurchases.isReversed
        }).from(supplierPurchases).where(eq14(supplierPurchases.shopId, ctx.shopId)),
        db.select({
          id: supplierPayments.id,
          dealerId: supplierPayments.dealerId,
          amount: supplierPayments.amount,
          isReversed: supplierPayments.isReversed
        }).from(supplierPayments).where(eq14(supplierPayments.shopId, ctx.shopId))
      ]);
      const mappedSales = saleRows.map((s) => ({
        ...s,
        items: [],
        subtotal: Number(s.total),
        discount: 0,
        total: Number(s.total),
        amountPaid: 0,
        outstandingAmount: 0
      }));
      const mappedLoans = loanRows.map((l) => ({
        ...l,
        amount: Number(l.amount)
      }));
      const mappedPayments = paymentRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: []
      }));
      const mappedSupPurchases = supPurRows.map((p) => ({
        ...p,
        totalAmount: Number(p.totalAmount),
        amountPaid: 0,
        balanceOwed: 0
      }));
      const mappedSupPayments = supPayRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: []
      }));
      const showFinancials = ctx.role === "owner" || ctx.role === "manager";
      return res.json({
        dealers: dealerRows.map((d) => ({
          id: d.id,
          businessName: d.businessName,
          accountType: d.accountType || "customer",
          contactPerson: d.contactPerson,
          phone: d.phone,
          whatsapp: d.whatsapp,
          address: d.address,
          city: d.city,
          notes: d.notes,
          creditLimit: Number(d.creditLimit),
          status: d.status,
          createdAt: d.createdAt,
          isWalkIn: d.isWalkIn,
          currentBalance: computeDealerBalance(mappedSales, mappedLoans, mappedPayments, d.id),
          totalSales: showFinancials ? computeDealerTotalSales(mappedSales, d.id) : 0,
          totalLoans: showFinancials ? computeDealerTotalLoans(mappedLoans, d.id) : 0,
          totalPaid: showFinancials ? computeDealerTotalPaid(mappedPayments, d.id) : 0,
          payableBalance: showFinancials ? computeDealerPayableBalance(mappedSupPurchases, mappedSupPayments, d.id) : 0,
          totalTaken: showFinancials ? computeDealerTotalTakenFromShop(mappedSupPurchases, d.id) : 0,
          totalPaidToShop: showFinancials ? computeDealerTotalPaidToShop(mappedSupPayments, d.id) : 0
        }))
      });
    } catch (err) {
      console.error("Failed to list dealers:", err);
      return res.status(500).json({ error: "Unable to load dealers." });
    }
  }
);
dealersAdminRouter.post(
  "/dealers",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    const parsed = dealerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Please enter a valid dealer name." });
    }
    const requestedLimit = roundPKR(parsed.data.creditLimit);
    if (!canManageDealers(ctx) && requestedLimit > 0) {
      return res.status(403).json({ error: "Unauthorized: Only Managers or Owners can assign dealer credit limits." });
    }
    try {
      const db = getDb();
      let id = makeId("dlr");
      if (parsed.data.id) {
        const collision = await db.select({ id: dealers.id }).from(dealers).where(eq14(dealers.id, parsed.data.id)).limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      const createdAt = formatServerDate();
      const incomingPhoneKey = normalizePhoneKey(parsed.data.phone);
      if (incomingPhoneKey.length >= 7) {
        const existingDealers = await db.select({ id: dealers.id, businessName: dealers.businessName, phone: dealers.phone, isWalkIn: dealers.isWalkIn }).from(dealers).where(eq14(dealers.shopId, ctx.shopId));
        const phoneConflict = existingDealers.find(
          (d) => !d.isWalkIn && normalizePhoneKey(d.phone) === incomingPhoneKey
        );
        if (phoneConflict) {
          return res.status(409).json({
            error: `Duplicate phone blocked: ${parsed.data.phone} already belongs to dealer "${phoneConflict.businessName}".`
          });
        }
      }
      await db.transaction(async (tx) => {
        await tx.insert(dealers).values({
          id,
          shopId: ctx.shopId,
          isWalkIn: false,
          accountType: parsed.data.accountType,
          businessName: parsed.data.businessName,
          contactPerson: parsed.data.contactPerson,
          phone: parsed.data.phone,
          whatsapp: parsed.data.whatsapp || parsed.data.phone,
          address: parsed.data.address,
          city: parsed.data.city,
          notes: parsed.data.notes,
          creditLimit: canManageDealers(ctx) ? requestedLimit : 0,
          status: canManageDealers(ctx) ? parsed.data.status : "active",
          createdAt
        });
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Created",
          entityType: "Dealer",
          entityId: id,
          summary: `Added dealer ${parsed.data.businessName} (Limit: Rs. ${(canManageDealers(ctx) ? requestedLimit : 0).toLocaleString()})`
        });
      });
      return res.status(201).json({
        dealer: {
          ...parsed.data,
          id,
          creditLimit: canManageDealers(ctx) ? requestedLimit : 0,
          createdAt
        }
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "A dealer with this phone number already exists in this shop." });
      }
      console.error("Failed to create dealer:", err);
      return res.status(500).json({ error: "Unable to create dealer." });
    }
  }
);
dealersAdminRouter.patch(
  "/dealers/:id",
  requireFeature("dealers.directory"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canManageDealers(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Updating dealer profiles and credit limits requires Manager or Owner privileges." });
    }
    const parsed = dealerSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid dealer update payload." });
    try {
      const db = getDb();
      const id = String(req.params.id || "").trim();
      const [existing] = await db.select().from(dealers).where(and13(eq14(dealers.id, id), eq14(dealers.shopId, ctx.shopId))).limit(1);
      if (!existing) return res.status(404).json({ error: "Dealer not found." });
      if (parsed.data.phone !== void 0 && !existing.isWalkIn) {
        const incomingPhoneKey = normalizePhoneKey(parsed.data.phone);
        if (incomingPhoneKey.length >= 7) {
          const existingDealers = await db.select({ id: dealers.id, businessName: dealers.businessName, phone: dealers.phone, isWalkIn: dealers.isWalkIn }).from(dealers).where(eq14(dealers.shopId, ctx.shopId));
          const phoneConflict = existingDealers.find(
            (d) => d.id !== id && !d.isWalkIn && normalizePhoneKey(d.phone) === incomingPhoneKey
          );
          if (phoneConflict) {
            return res.status(409).json({
              error: `Duplicate phone blocked: ${parsed.data.phone} already belongs to dealer "${phoneConflict.businessName}".`
            });
          }
        }
      }
      await db.update(dealers).set({
        businessName: parsed.data.businessName ?? existing.businessName,
        accountType: parsed.data.accountType ?? existing.accountType,
        contactPerson: parsed.data.contactPerson ?? existing.contactPerson,
        phone: parsed.data.phone ?? existing.phone,
        whatsapp: parsed.data.whatsapp ?? existing.whatsapp,
        address: parsed.data.address ?? existing.address,
        city: parsed.data.city ?? existing.city,
        notes: parsed.data.notes ?? existing.notes,
        creditLimit: parsed.data.creditLimit !== void 0 ? roundPKR(parsed.data.creditLimit) : existing.creditLimit,
        status: parsed.data.status ?? existing.status,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq14(dealers.id, id));
      await db.insert(auditLogs).values({
        id: makeId("aud"),
        shopId: ctx.shopId,
        timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: "Updated",
        entityType: "Dealer",
        entityId: id,
        summary: `Updated dealer ${parsed.data.businessName ?? existing.businessName}`
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "A dealer with this phone number already exists in this shop." });
      }
      console.error("Failed to update dealer:", err);
      return res.status(500).json({ error: "Unable to update dealer." });
    }
  }
);
dealersAdminRouter.get(
  "/dealers/:id/ledger",
  requireFeature("dealers.credit_ledger"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const dealerId = String(req.params.id || "").trim();
      const db = getDb();
      const [dealerRow] = await db.select().from(dealers).where(and13(eq14(dealers.id, dealerId), eq14(dealers.shopId, ctx.shopId))).limit(1);
      if (!dealerRow) return res.status(404).json({ error: "Dealer not found." });
      const [saleRows, loanRows, paymentRows, supPurRows, supPayRows] = await Promise.all([
        db.select().from(sales).where(and13(eq14(sales.shopId, ctx.shopId), eq14(sales.dealerId, dealerId))),
        db.select().from(dealerLoans).where(and13(eq14(dealerLoans.shopId, ctx.shopId), eq14(dealerLoans.dealerId, dealerId))),
        db.select().from(payments).where(and13(eq14(payments.shopId, ctx.shopId), eq14(payments.dealerId, dealerId))),
        db.select().from(supplierPurchases).where(and13(eq14(supplierPurchases.shopId, ctx.shopId), eq14(supplierPurchases.dealerId, dealerId))),
        db.select().from(supplierPayments).where(and13(eq14(supplierPayments.shopId, ctx.shopId), eq14(supplierPayments.dealerId, dealerId)))
      ]);
      const dealerSaleIds = saleRows.map((s) => s.id);
      const itemRows = [];
      for (let i = 0; i < dealerSaleIds.length; i += 500) {
        const chunk = dealerSaleIds.slice(i, i + 500);
        const rows = await db.select().from(saleItems).where(and13(eq14(saleItems.shopId, ctx.shopId), inArray7(saleItems.saleId, chunk)));
        itemRows.push(...rows);
      }
      const itemsBySale = /* @__PURE__ */ new Map();
      for (const it of itemRows) {
        const list = itemsBySale.get(it.saleId) || [];
        list.push(it);
        itemsBySale.set(it.saleId, list);
      }
      const mappedSales = saleRows.map((s) => ({
        ...s,
        subtotal: Number(s.subtotal),
        discount: Number(s.discount),
        total: Number(s.total),
        amountPaid: Number(s.amountPaid),
        outstandingAmount: Number(s.outstandingAmount),
        items: (itemsBySale.get(s.id) || []).map((it) => ({
          ...it,
          imeis: it.imeisSnapshot ?? void 0
        }))
      }));
      const mappedLoans = loanRows.map((l) => ({
        ...l,
        amount: Number(l.amount)
      }));
      const mappedPayments = paymentRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: []
      }));
      const mappedSupPurchases = supPurRows.map((p) => ({
        ...p,
        totalAmount: Number(p.totalAmount),
        amountPaid: 0,
        balanceOwed: 0
      }));
      const mappedSupPayments = supPayRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: []
      }));
      const showFinancials = ctx.role === "owner" || ctx.role === "manager";
      const ledger = computeDealerLedger(mappedSales, mappedLoans, mappedPayments, dealerId);
      const balance = computeDealerBalance(mappedSales, mappedLoans, mappedPayments, dealerId);
      const payableLedger = showFinancials ? computeSupplierPayableLedger(mappedSupPurchases, mappedSupPayments, dealerId) : [];
      const payableBalance = showFinancials ? computeDealerPayableBalance(mappedSupPurchases, mappedSupPayments, dealerId) : 0;
      const totalTaken = showFinancials ? computeDealerTotalTakenFromShop(mappedSupPurchases, dealerId) : 0;
      const totalPaidToShop = showFinancials ? computeDealerTotalPaidToShop(mappedSupPayments, dealerId) : 0;
      return res.json({
        dealerId,
        balance,
        ledger,
        payableBalance,
        totalTaken,
        totalPaidToShop,
        payableLedger,
        businessName: dealerRow.businessName,
        currentBalance: balance,
        totalSales: showFinancials ? computeDealerTotalSales(mappedSales, dealerId) : 0,
        totalLoans: showFinancials ? computeDealerTotalLoans(mappedLoans, dealerId) : 0,
        totalPaid: showFinancials ? computeDealerTotalPaid(mappedPayments, dealerId) : 0
      });
    } catch (err) {
      console.error("Failed to build dealer ledger:", err);
      return res.status(500).json({ error: "Unable to load dealer ledger." });
    }
  }
);

// src/server/routes/inventory-admin/catalogRoutes.ts
import { Router as Router12 } from "express";
import { and as and14, asc as asc3, eq as eq15, ilike as ilike3, inArray as inArray8, ne as ne5, or as or6, sql as sql11 } from "drizzle-orm";
var catalogAdminRouter = Router12();
catalogAdminRouter.get(
  "/meta/catalog-refs",
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const [catRows, brandRows, shelfRows] = await Promise.all([
        db.select().from(categories).where(eq15(categories.shopId, ctx.shopId)).orderBy(asc3(categories.name)),
        db.select().from(brands).where(eq15(brands.shopId, ctx.shopId)).orderBy(asc3(brands.name)),
        db.select().from(shelves).where(eq15(shelves.shopId, ctx.shopId)).orderBy(asc3(shelves.shelfNumber))
      ]);
      return res.json({
        categories: catRows,
        brands: brandRows,
        shelves: shelfRows
      });
    } catch (err) {
      console.error("Failed to load catalog refs:", err);
      return res.status(500).json({ error: "Unable to load catalog references." });
    }
  }
);
catalogAdminRouter.get(
  "/products/paginated",
  requireFeature("inventory.products_catalog"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const rawPage = Number(req.query.page);
      const rawLimit = Number(req.query.limit);
      const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
      const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(100, Math.floor(rawLimit)) : 15;
      const offset = (page - 1) * limit;
      const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
      const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId.trim() : "";
      const brandId = typeof req.query.brandId === "string" ? req.query.brandId.trim() : "";
      const includeSerialized = req.query.includeSerialized === "true";
      const filters = [eq15(products.shopId, ctx.shopId)];
      if (!includeSerialized) {
        filters.push(ne5(products.trackingType, "serialized"));
      }
      if (categoryId && categoryId !== "all") {
        filters.push(eq15(products.categoryId, categoryId));
      }
      if (brandId && brandId !== "all") {
        filters.push(eq15(products.brandId, brandId));
      }
      if (q) {
        const escaped = q.replace(/[%_\\]/g, "\\$&");
        const pattern = `%${escaped}%`;
        const searchCond = or6(
          ilike3(products.name, pattern),
          ilike3(products.sku, pattern),
          ilike3(products.barcode, pattern),
          ilike3(products.brandName, pattern),
          ilike3(products.categoryName, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }
      const whereClause = and14(...filters);
      const [countRows, pageRows] = await Promise.all([
        db.select({ count: sql11`count(*)::int` }).from(products).where(whereClause),
        db.select().from(products).where(whereClause).orderBy(asc3(products.name)).limit(limit).offset(offset)
      ]);
      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const pageProductIds = pageRows.map((p) => p.id);
      const locRows = pageProductIds.length > 0 ? await db.select().from(inventoryLocations).where(
        and14(
          eq15(inventoryLocations.shopId, ctx.shopId),
          inArray8(inventoryLocations.productId, pageProductIds)
        )
      ) : [];
      const qtyByProduct = /* @__PURE__ */ new Map();
      const shelvesByProduct = /* @__PURE__ */ new Map();
      for (const loc of locRows) {
        qtyByProduct.set(loc.productId, (qtyByProduct.get(loc.productId) || 0) + Number(loc.quantity || 0));
        const list = shelvesByProduct.get(loc.productId) || [];
        list.push({
          shelfId: loc.shelfId,
          shelfNumber: loc.shelfNumber,
          quantity: Number(loc.quantity || 0)
        });
        shelvesByProduct.set(loc.productId, list);
      }
      const items = pageRows.map(
        (p) => redactCost(
          {
            ...p,
            totalStock: qtyByProduct.get(p.id) || 0,
            shelves: shelvesByProduct.get(p.id) || []
          },
          ctx
        )
      );
      return res.json({
        items,
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages
      });
    } catch (err) {
      console.error("Failed to load paginated products:", err);
      return res.status(500).json({ error: "Unable to load products." });
    }
  }
);
catalogAdminRouter.get(
  "/products",
  requireFeature("inventory.products_catalog"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      const db = getDb();
      const rows = await db.select().from(products).where(eq15(products.shopId, ctx.shopId));
      return res.json({
        products: rows.map(
          (p) => redactCost(
            {
              ...p,
              purchaseCost: Number(p.purchaseCost),
              sellingPrice: Number(p.sellingPrice),
              dozenPrice: p.dozenPrice !== null ? Number(p.dozenPrice) : void 0,
              cartonPrice: p.cartonPrice !== null ? Number(p.cartonPrice) : void 0
            },
            ctx
          )
        )
      });
    } catch (err) {
      console.error("Failed to list products:", err);
      return res.status(500).json({ error: "Unable to load products." });
    }
  }
);
catalogAdminRouter.post(
  "/products",
  requireFeature("inventory.products_catalog"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid product payload." });
    try {
      const db = getDb();
      let id = makeId("prd");
      if (parsed.data.id) {
        const collision = await db.select({ id: products.id }).from(products).where(eq15(products.id, parsed.data.id)).limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      const data = parsed.data;
      const skuKey = normalizeSkuKey(data.sku);
      const barcodeKey = normalizeBarcodeKey(data.barcode);
      const existingProducts = await db.select({ id: products.id, name: products.name, sku: products.sku, barcode: products.barcode }).from(products).where(eq15(products.shopId, ctx.shopId));
      const skuConflict = existingProducts.find((p) => normalizeSkuKey(p.sku) === skuKey);
      if (skuConflict) {
        return res.status(409).json({
          error: `Duplicate SKU blocked: "${data.sku}" is already used by "${skuConflict.name}".`
        });
      }
      if (barcodeKey) {
        const barcodeConflict = existingProducts.find(
          (p) => normalizeBarcodeKey(p.barcode) === barcodeKey
        );
        if (barcodeConflict) {
          return res.status(409).json({
            error: `Duplicate barcode blocked: "${data.barcode}" is already used by "${barcodeConflict.name}".`
          });
        }
      }
      const racksEnabled = isShopFeatureEnabled(ctx, "inventory.racks_shelves");
      await db.transaction(async (tx) => {
        let resolvedBrandId = null;
        let resolvedBrandName = data.brandName;
        if (data.brandId) {
          const [brandRow] = await tx.select({ id: brands.id, name: brands.name }).from(brands).where(and14(eq15(brands.id, data.brandId), eq15(brands.shopId, ctx.shopId))).limit(1);
          if (brandRow) {
            resolvedBrandId = brandRow.id;
            resolvedBrandName = resolvedBrandName || brandRow.name;
          }
        }
        let resolvedCategoryId = null;
        let resolvedCategoryName = data.categoryName;
        if (data.categoryId) {
          const [catRow] = await tx.select({ id: categories.id, name: categories.name }).from(categories).where(and14(eq15(categories.id, data.categoryId), eq15(categories.shopId, ctx.shopId))).limit(1);
          if (catRow) {
            resolvedCategoryId = catRow.id;
            resolvedCategoryName = resolvedCategoryName || catRow.name;
          }
        }
        await tx.insert(products).values({
          id,
          shopId: ctx.shopId,
          sku: data.sku.trim(),
          barcode: data.barcode.trim(),
          name: data.name,
          brandId: resolvedBrandId,
          brandName: resolvedBrandName,
          categoryId: resolvedCategoryId,
          categoryName: resolvedCategoryName,
          description: data.description,
          purchaseCost: roundPKR(data.purchaseCost),
          sellingPrice: roundPKR(data.sellingPrice),
          dozenPrice: data.dozenPrice !== void 0 ? roundPKR(data.dozenPrice) : null,
          cartonPrice: data.cartonPrice !== void 0 ? roundPKR(data.cartonPrice) : null,
          minStockLevel: data.minStockLevel,
          unit: data.unit,
          cartonPackSize: data.cartonPackSize ?? 50,
          trackingType: data.trackingType,
          status: data.status
        });
        if (data.trackingType !== "serialized" && data.initialLocations && data.initialLocations.length > 0) {
          const shopShelves = await tx.select().from(shelves).where(eq15(shelves.shopId, ctx.shopId));
          const fallbackShelf = !racksEnabled ? await ensureDefaultShelfTx(tx, ctx.shopId) : void 0;
          const insertedShelfQty = /* @__PURE__ */ new Map();
          for (const loc of data.initialLocations) {
            const sh = shopShelves.find((s) => s.id === loc.shelfId) || fallbackShelf;
            if (sh) {
              const prev = insertedShelfQty.get(sh.id);
              insertedShelfQty.set(sh.id, {
                shelf: sh,
                quantity: (prev?.quantity || 0) + Math.max(0, loc.quantity)
              });
            }
          }
          for (const { shelf: sh, quantity } of insertedShelfQty.values()) {
            await tx.insert(inventoryLocations).values({
              id: makeId("inv"),
              shopId: ctx.shopId,
              productId: id,
              shelfId: sh.id,
              shelfNumber: sh.shelfNumber,
              quantity
            });
          }
        }
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Created",
          entityType: "Product",
          entityId: data.sku,
          summary: `Added product ${data.name} (${data.sku})`
        });
      });
      return res.status(201).json({ product: { ...data, id } });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "Duplicate SKU or barcode already exists in this shop." });
      }
      console.error("Failed to create product:", err);
      return res.status(500).json({ error: "Unable to create product." });
    }
  }
);
catalogAdminRouter.patch(
  "/products/:id",
  requireFeature("inventory.products_catalog"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid product update payload." });
    try {
      const db = getDb();
      const id = String(req.params.id || "").trim();
      const [existing] = await db.select().from(products).where(and14(eq15(products.id, id), eq15(products.shopId, ctx.shopId))).limit(1);
      if (!existing) return res.status(404).json({ error: "Product not found." });
      const p = parsed.data;
      const nextSku = p.sku !== void 0 ? p.sku.trim() : existing.sku;
      const nextBarcode = p.barcode !== void 0 ? p.barcode.trim() : existing.barcode;
      if (p.sku !== void 0 || p.barcode !== void 0) {
        const existingProducts = await db.select({ id: products.id, name: products.name, sku: products.sku, barcode: products.barcode }).from(products).where(eq15(products.shopId, ctx.shopId));
        const nextSkuKey = normalizeSkuKey(nextSku);
        const skuConflict = existingProducts.find(
          (row) => row.id !== id && normalizeSkuKey(row.sku) === nextSkuKey
        );
        if (skuConflict) {
          return res.status(409).json({
            error: `Duplicate SKU blocked: "${nextSku}" is already used by "${skuConflict.name}".`
          });
        }
        const nextBarcodeKey = normalizeBarcodeKey(nextBarcode);
        if (nextBarcodeKey) {
          const barcodeConflict = existingProducts.find(
            (row) => row.id !== id && normalizeBarcodeKey(row.barcode) === nextBarcodeKey
          );
          if (barcodeConflict) {
            return res.status(409).json({
              error: `Duplicate barcode blocked: "${nextBarcode}" is already used by "${barcodeConflict.name}".`
            });
          }
        }
      }
      const racksEnabled = isShopFeatureEnabled(ctx, "inventory.racks_shelves");
      await db.transaction(async (tx) => {
        let nextBrandId = existing.brandId;
        if (p.brandId !== void 0) {
          if (!p.brandId) {
            nextBrandId = null;
          } else {
            const [brandRow] = await tx.select({ id: brands.id }).from(brands).where(and14(eq15(brands.id, p.brandId), eq15(brands.shopId, ctx.shopId))).limit(1);
            nextBrandId = brandRow ? brandRow.id : null;
          }
        }
        let nextCategoryId = existing.categoryId;
        if (p.categoryId !== void 0) {
          if (!p.categoryId) {
            nextCategoryId = null;
          } else {
            const [catRow] = await tx.select({ id: categories.id }).from(categories).where(and14(eq15(categories.id, p.categoryId), eq15(categories.shopId, ctx.shopId))).limit(1);
            nextCategoryId = catRow ? catRow.id : null;
          }
        }
        await tx.update(products).set({
          sku: nextSku,
          barcode: nextBarcode,
          name: p.name ?? existing.name,
          brandId: nextBrandId,
          brandName: p.brandName ?? existing.brandName,
          categoryId: nextCategoryId,
          categoryName: p.categoryName ?? existing.categoryName,
          description: p.description ?? existing.description,
          purchaseCost: canViewProfit(ctx) && p.purchaseCost !== void 0 ? roundPKR(p.purchaseCost) : existing.purchaseCost,
          sellingPrice: p.sellingPrice !== void 0 ? roundPKR(p.sellingPrice) : existing.sellingPrice,
          dozenPrice: p.dozenPrice !== void 0 ? roundPKR(p.dozenPrice) : existing.dozenPrice,
          cartonPrice: p.cartonPrice !== void 0 ? roundPKR(p.cartonPrice) : existing.cartonPrice,
          minStockLevel: p.minStockLevel ?? existing.minStockLevel,
          unit: p.unit ?? existing.unit,
          cartonPackSize: p.cartonPackSize ?? existing.cartonPackSize,
          status: p.status ?? existing.status,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq15(products.id, id));
        if (existing.trackingType !== "serialized" && p.initialLocations && Array.isArray(p.initialLocations)) {
          await tx.delete(inventoryLocations).where(and14(eq15(inventoryLocations.productId, id), eq15(inventoryLocations.shopId, ctx.shopId)));
          const shopShelves = await tx.select().from(shelves).where(eq15(shelves.shopId, ctx.shopId));
          const fallbackShelf = !racksEnabled ? await ensureDefaultShelfTx(tx, ctx.shopId) : void 0;
          const insertedShelfQty = /* @__PURE__ */ new Map();
          for (const loc of p.initialLocations) {
            const sh = shopShelves.find((s) => s.id === loc.shelfId) || fallbackShelf;
            if (sh) {
              const prev = insertedShelfQty.get(sh.id);
              insertedShelfQty.set(sh.id, {
                shelf: sh,
                quantity: (prev?.quantity || 0) + Math.max(0, loc.quantity)
              });
            }
          }
          for (const { shelf: sh, quantity } of insertedShelfQty.values()) {
            await tx.insert(inventoryLocations).values({
              id: makeId("inv"),
              shopId: ctx.shopId,
              productId: id,
              shelfId: sh.id,
              shelfNumber: sh.shelfNumber,
              quantity
            });
          }
        }
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "Duplicate SKU or barcode already exists in this shop." });
      }
      console.error("Failed to update product:", err);
      return res.status(500).json({ error: "Unable to update product." });
    }
  }
);
catalogAdminRouter.post(
  "/categories",
  requireFeature("catalog.categories_brands"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = categoryCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid category." });
    try {
      const db = getDb();
      const existing = await db.select().from(categories).where(eq15(categories.shopId, ctx.shopId));
      if (existing.some((c) => c.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
        return res.status(409).json({ error: `Category "${parsed.data.name}" already exists.` });
      }
      let id = makeId("cat");
      if (parsed.data.id) {
        const collision = await db.select({ id: categories.id }).from(categories).where(eq15(categories.id, parsed.data.id)).limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      await db.insert(categories).values({ id, shopId: ctx.shopId, name: parsed.data.name, description: parsed.data.description, status: parsed.data.status });
      return res.status(201).json({ category: { id, name: parsed.data.name, description: parsed.data.description, status: parsed.data.status } });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: "Category already exists." });
      return res.status(500).json({ error: "Unable to create category." });
    }
  }
);
catalogAdminRouter.patch(
  "/categories/:id",
  requireFeature("catalog.categories_brands"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = categoryPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid category update payload." });
    try {
      const db = getDb();
      const id = String(req.params.id || "").trim();
      if (parsed.data.name) {
        const existing = await db.select().from(categories).where(eq15(categories.shopId, ctx.shopId));
        if (existing.some((c) => c.id !== id && c.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
          return res.status(409).json({ error: `Category "${parsed.data.name}" already exists.` });
        }
      }
      await db.transaction(async (tx) => {
        await tx.update(categories).set({
          ...parsed.data.name ? { name: parsed.data.name } : {},
          ...parsed.data.description !== void 0 ? { description: parsed.data.description } : {},
          ...parsed.data.status ? { status: parsed.data.status } : {}
        }).where(and14(eq15(categories.id, id), eq15(categories.shopId, ctx.shopId)));
        if (parsed.data.name) {
          await tx.update(products).set({ categoryName: parsed.data.name }).where(and14(eq15(products.shopId, ctx.shopId), eq15(products.categoryId, id)));
        }
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: "Category already exists." });
      return res.status(500).json({ error: "Unable to update category." });
    }
  }
);
catalogAdminRouter.post(
  "/brands",
  requireFeature("catalog.categories_brands"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = brandCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid brand." });
    try {
      const db = getDb();
      const existing = await db.select().from(brands).where(eq15(brands.shopId, ctx.shopId));
      if (existing.some((b) => b.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
        return res.status(409).json({ error: `Brand "${parsed.data.name}" already exists.` });
      }
      let id = makeId("brd");
      if (parsed.data.id) {
        const collision = await db.select({ id: brands.id }).from(brands).where(eq15(brands.id, parsed.data.id)).limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      await db.insert(brands).values({ id, shopId: ctx.shopId, name: parsed.data.name, status: parsed.data.status });
      return res.status(201).json({ brand: { id, name: parsed.data.name, status: parsed.data.status } });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: "Brand already exists." });
      return res.status(500).json({ error: "Unable to create brand." });
    }
  }
);
catalogAdminRouter.patch(
  "/brands/:id",
  requireFeature("catalog.categories_brands"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = brandPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid brand update payload." });
    try {
      const db = getDb();
      const id = String(req.params.id || "").trim();
      if (parsed.data.name) {
        const existing = await db.select().from(brands).where(eq15(brands.shopId, ctx.shopId));
        if (existing.some((b) => b.id !== id && b.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
          return res.status(409).json({ error: `Brand "${parsed.data.name}" already exists.` });
        }
      }
      await db.transaction(async (tx) => {
        await tx.update(brands).set({
          ...parsed.data.name ? { name: parsed.data.name } : {},
          ...parsed.data.status ? { status: parsed.data.status } : {}
        }).where(and14(eq15(brands.id, id), eq15(brands.shopId, ctx.shopId)));
        if (parsed.data.name) {
          await tx.update(products).set({ brandName: parsed.data.name }).where(and14(eq15(products.shopId, ctx.shopId), eq15(products.brandId, id)));
        }
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: "Brand already exists." });
      return res.status(500).json({ error: "Unable to update brand." });
    }
  }
);
catalogAdminRouter.post(
  "/shelves",
  requireFeature("inventory.racks_shelves"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = shelfCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid shelf." });
    try {
      const db = getDb();
      const existing = await db.select().from(shelves).where(eq15(shelves.shopId, ctx.shopId));
      if (existing.some((s) => s.shelfNumber.trim().toLowerCase() === parsed.data.shelfNumber.toLowerCase())) {
        return res.status(409).json({ error: `Shelf "${parsed.data.shelfNumber}" already exists in this shop.` });
      }
      let id = makeId("shf");
      if (parsed.data.id) {
        const collision = await db.select({ id: shelves.id }).from(shelves).where(eq15(shelves.id, parsed.data.id)).limit(1);
        if (collision.length === 0) {
          id = parsed.data.id;
        }
      }
      await db.transaction(async (tx) => {
        await tx.insert(shelves).values({
          id,
          shopId: ctx.shopId,
          shelfNumber: parsed.data.shelfNumber,
          name: parsed.data.name,
          description: parsed.data.description,
          warehouseId: parsed.data.warehouseId,
          status: parsed.data.status
        });
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Created",
          entityType: "Shelf",
          entityId: id,
          summary: `Created shelf ${parsed.data.shelfNumber} (${parsed.data.name})`
        });
      });
      return res.status(201).json({ shelf: { ...parsed.data, id } });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: "Shelf number already exists in this shop." });
      return res.status(500).json({ error: "Unable to create shelf." });
    }
  }
);
catalogAdminRouter.patch(
  "/shelves/:id",
  requireFeature("inventory.racks_shelves"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const parsed = shelfPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid shelf update payload." });
    try {
      const db = getDb();
      const id = String(req.params.id || "").trim();
      const shopShelves = await db.select().from(shelves).where(eq15(shelves.shopId, ctx.shopId));
      const current = shopShelves.find((s) => s.id === id);
      if (!current) {
        return res.status(404).json({ error: "Shelf not found in this shop." });
      }
      if (parsed.data.shelfNumber && shopShelves.some(
        (s) => s.id !== id && s.shelfNumber.trim().toLowerCase() === parsed.data.shelfNumber.toLowerCase()
      )) {
        return res.status(409).json({ error: `Shelf "${parsed.data.shelfNumber}" already exists in this shop.` });
      }
      await db.transaction(async (tx) => {
        await tx.update(shelves).set({
          ...parsed.data.shelfNumber ? { shelfNumber: parsed.data.shelfNumber } : {},
          ...parsed.data.name ? { name: parsed.data.name } : {},
          ...parsed.data.description !== void 0 ? { description: parsed.data.description } : {},
          ...parsed.data.status ? { status: parsed.data.status } : {}
        }).where(and14(eq15(shelves.id, id), eq15(shelves.shopId, ctx.shopId)));
        if (parsed.data.shelfNumber && parsed.data.shelfNumber !== current.shelfNumber) {
          await tx.update(inventoryLocations).set({ shelfNumber: parsed.data.shelfNumber }).where(and14(eq15(inventoryLocations.shopId, ctx.shopId), eq15(inventoryLocations.shelfId, id)));
          await tx.update(mobileUnits).set({ shelfNumber: parsed.data.shelfNumber }).where(and14(eq15(mobileUnits.shopId, ctx.shopId), eq15(mobileUnits.shelfId, id)));
        }
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Updated",
          entityType: "Shelf",
          entityId: id,
          summary: `Updated shelf ${parsed.data.shelfNumber || current.shelfNumber} (${parsed.data.name || current.name})`
        });
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: "Shelf number already exists in this shop." });
      return res.status(500).json({ error: "Unable to update shelf." });
    }
  }
);
catalogAdminRouter.delete(
  "/shelves/:id",
  requireFeature("inventory.racks_shelves"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid shelf ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const shopShelves = await tx.select().from(shelves).where(eq15(shelves.shopId, ctx.shopId));
        const target = shopShelves.find((s) => s.id === id);
        if (!target) {
          return { status: 404, body: { error: "Shelf not found in this shop." } };
        }
        if (shopShelves.length <= 1) {
          return { status: 409, body: { error: "At least one shelf is required for your shop." } };
        }
        const historyTokens = [target.id, target.shelfNumber, target.name];
        const shelfMobileUnits = await tx.select({ id: mobileUnits.id, imei: mobileUnits.imei }).from(mobileUnits).where(and14(eq15(mobileUnits.shopId, ctx.shopId), eq15(mobileUnits.shelfId, id)));
        for (const mu of shelfMobileUnits) {
          historyTokens.push(mu.id, mu.imei);
        }
        if (shelfMobileUnits.length > 0) {
          await tx.delete(mobileUnits).where(and14(eq15(mobileUnits.shopId, ctx.shopId), eq15(mobileUnits.shelfId, id)));
        }
        await tx.delete(stockMovements).where(
          and14(
            eq15(stockMovements.shopId, ctx.shopId),
            or6(eq15(stockMovements.fromShelfId, id), eq15(stockMovements.toShelfId, id))
          )
        );
        await tx.delete(stockAdjustments).where(and14(eq15(stockAdjustments.shopId, ctx.shopId), eq15(stockAdjustments.shelfId, id)));
        await tx.delete(inventoryLocations).where(and14(eq15(inventoryLocations.shopId, ctx.shopId), eq15(inventoryLocations.shelfId, id)));
        await tx.delete(shelves).where(and14(eq15(shelves.id, id), eq15(shelves.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete shelf failed:", err);
      return res.status(500).json({ error: "Unable to delete shelf." });
    }
  }
);

// src/server/routes/inventory-admin/stockOpsRoutes.ts
import { Router as Router13 } from "express";
import { and as and15, eq as eq16 } from "drizzle-orm";
import { z as z7 } from "zod";
var stockOpsAdminRouter = Router13();
stockOpsAdminRouter.post(
  "/stock/move",
  requireFeature("inventory.stock_movements"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required to move stock." });
    }
    const schema = z7.object({
      productId: z7.string().min(1),
      fromShelfId: z7.string().min(1),
      toShelfId: z7.string().min(1),
      quantity: z7.number().int().positive(),
      notes: z7.string().max(400).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid stock movement payload." });
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey: extractIdempotencyKey(req),
        endpoint: "/api/v1/stock/move",
        requestBody: parsed.data,
        run: async (tx) => {
          const { productId, fromShelfId, toShelfId, quantity, notes } = parsed.data;
          if (fromShelfId === toShelfId) {
            return { status: 400, body: { error: "Source and destination shelves must differ." } };
          }
          const [prod] = await tx.select().from(products).where(and15(eq16(products.id, productId), eq16(products.shopId, ctx.shopId))).limit(1);
          const [fromShelf] = await tx.select().from(shelves).where(and15(eq16(shelves.id, fromShelfId), eq16(shelves.shopId, ctx.shopId))).limit(1);
          const [toShelf] = await tx.select().from(shelves).where(and15(eq16(shelves.id, toShelfId), eq16(shelves.shopId, ctx.shopId))).limit(1);
          if (!prod || !fromShelf || !toShelf) {
            return { status: 404, body: { error: "Product or shelf not found." } };
          }
          if (prod.trackingType === "serialized") {
            return {
              status: 400,
              body: {
                error: "Serialized phones must be moved individually by IMEI on the Mobile Stock page to preserve IMEI-shelf parity."
              }
            };
          }
          const [fromLoc] = await tx.select().from(inventoryLocations).where(
            and15(
              eq16(inventoryLocations.shopId, ctx.shopId),
              eq16(inventoryLocations.productId, productId),
              eq16(inventoryLocations.shelfId, fromShelfId)
            )
          ).for("update").limit(1);
          if (!fromLoc || fromLoc.quantity < quantity) {
            return {
              status: 400,
              body: { error: `Insufficient quantity on ${fromShelf.shelfNumber} to move.` }
            };
          }
          const now = /* @__PURE__ */ new Date();
          await tx.update(inventoryLocations).set({ quantity: fromLoc.quantity - quantity, updatedAt: now }).where(eq16(inventoryLocations.id, fromLoc.id));
          const [toLoc] = await tx.select().from(inventoryLocations).where(
            and15(
              eq16(inventoryLocations.shopId, ctx.shopId),
              eq16(inventoryLocations.productId, productId),
              eq16(inventoryLocations.shelfId, toShelfId)
            )
          ).for("update").limit(1);
          if (toLoc) {
            await tx.update(inventoryLocations).set({ quantity: toLoc.quantity + quantity, updatedAt: now }).where(eq16(inventoryLocations.id, toLoc.id));
          } else {
            await tx.insert(inventoryLocations).values({
              id: makeId("inv"),
              shopId: ctx.shopId,
              productId,
              shelfId: toShelf.id,
              shelfNumber: toShelf.shelfNumber,
              quantity
            });
          }
          const movementId = makeId("mov");
          const ts = formatServerTimestamp(now);
          await tx.insert(stockMovements).values({
            id: movementId,
            shopId: ctx.shopId,
            productId,
            productName: prod.name,
            sku: prod.sku,
            fromShelfId,
            fromShelfNumber: fromShelf.shelfNumber,
            toShelfId,
            toShelfNumber: toShelf.shelfNumber,
            quantity,
            performedById: authUser.id,
            performedByName: authUser.name,
            createdAt: ts,
            notes: notes || null
          });
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Moved",
            entityType: "Inventory",
            entityId: prod.sku,
            summary: `Moved ${quantity}x ${prod.name} from ${fromShelf.shelfNumber} to ${toShelf.shelfNumber}`
          });
          return { status: 201, body: { success: true, movementId } };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to move stock:", err);
      return res.status(500).json({ error: "Unable to move stock." });
    }
  }
);
stockOpsAdminRouter.post(
  "/stock/adjust",
  requireFeature("inventory.stock_adjustments"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const schema = z7.object({
      productId: z7.string().min(1),
      shelfId: z7.string().optional().default(""),
      newQuantity: z7.number().int().nonnegative(),
      reason: z7.enum(["Damaged", "Lost", "Missing", "Counting error", "Unknown", "Other"]),
      notes: z7.string().max(400).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid stock adjustment payload." });
    try {
      const racksEnabled = isShopFeatureEnabled(ctx, "inventory.racks_shelves");
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey: extractIdempotencyKey(req),
        endpoint: "/api/v1/stock/adjust",
        requestBody: parsed.data,
        run: async (tx) => {
          const { productId, shelfId: rawShelfId, newQuantity, reason, notes } = parsed.data;
          const [prod] = await tx.select().from(products).where(and15(eq16(products.id, productId), eq16(products.shopId, ctx.shopId))).limit(1);
          if (!prod) return { status: 404, body: { error: "Product not found." } };
          let shelf;
          if (rawShelfId) {
            const [foundShelf] = await tx.select().from(shelves).where(and15(eq16(shelves.id, rawShelfId), eq16(shelves.shopId, ctx.shopId))).limit(1);
            shelf = foundShelf;
          }
          if (!shelf && !racksEnabled) {
            const [existingProdLoc] = await tx.select({ shelfId: inventoryLocations.shelfId }).from(inventoryLocations).where(and15(eq16(inventoryLocations.shopId, ctx.shopId), eq16(inventoryLocations.productId, productId))).limit(1);
            if (existingProdLoc) {
              const [existingShelf] = await tx.select().from(shelves).where(and15(eq16(shelves.id, existingProdLoc.shelfId), eq16(shelves.shopId, ctx.shopId))).limit(1);
              shelf = existingShelf;
            }
            if (!shelf) {
              shelf = await ensureDefaultShelfTx(tx, ctx.shopId);
            }
          }
          if (!shelf) return { status: 404, body: { error: "Product or shelf not found." } };
          const shelfId = shelf.id;
          if (prod.trackingType === "serialized") {
            return {
              status: 400,
              body: {
                error: "Cannot manually adjust bulk quantity for serialized phones. Update IMEI unit status on the Mobile Stock page instead."
              }
            };
          }
          const [loc] = await tx.select().from(inventoryLocations).where(
            and15(
              eq16(inventoryLocations.shopId, ctx.shopId),
              eq16(inventoryLocations.productId, productId),
              eq16(inventoryLocations.shelfId, shelfId)
            )
          ).for("update").limit(1);
          const prevQty = loc ? loc.quantity : 0;
          const diff = newQuantity - prevQty;
          const now = /* @__PURE__ */ new Date();
          if (loc) {
            await tx.update(inventoryLocations).set({ quantity: newQuantity, updatedAt: now }).where(eq16(inventoryLocations.id, loc.id));
          } else {
            await tx.insert(inventoryLocations).values({
              id: makeId("inv"),
              shopId: ctx.shopId,
              productId,
              shelfId,
              shelfNumber: shelf.shelfNumber,
              quantity: newQuantity
            });
          }
          const adjId = makeId("adj");
          await tx.insert(stockAdjustments).values({
            id: adjId,
            shopId: ctx.shopId,
            productId,
            productName: prod.name,
            sku: prod.sku,
            shelfId,
            shelfNumber: shelf.shelfNumber,
            previousQuantity: prevQty,
            newQuantity,
            difference: diff,
            reason,
            performedById: authUser.id,
            performedByName: authUser.name,
            createdAt: formatServerTimestamp(now),
            approvalStatus: "approved",
            approvedBy: authUser.name,
            notes: notes || null
          });
          await tx.insert(auditLogs).values({
            id: makeId("aud"),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: "Adjusted",
            entityType: "Inventory",
            entityId: prod.sku,
            summary: `Adjusted ${prod.name} on ${shelf.shelfNumber}: ${prevQty} -> ${newQuantity} (${reason})`
          });
          return { status: 201, body: { success: true, adjustmentId: adjId, newQuantity } };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to adjust stock:", err);
      return res.status(500).json({ error: "Unable to adjust stock." });
    }
  }
);
stockOpsAdminRouter.post(
  "/stock/restock",
  requireFeature("inventory.products_catalog"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const schema = z7.object({
      productId: z7.string().min(1),
      shelfId: z7.string().optional().default(""),
      addedQuantity: z7.number().int().positive(),
      unitCost: z7.number().nonnegative().optional(),
      sellingPrice: z7.number().nonnegative().optional(),
      notes: z7.string().max(400).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid restock payload." });
    try {
      const racksEnabled = isShopFeatureEnabled(ctx, "inventory.racks_shelves");
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey: extractIdempotencyKey(req),
        endpoint: "/api/v1/stock/restock",
        requestBody: parsed.data,
        run: async (tx) => {
          const { productId, shelfId: rawShelfId, addedQuantity, unitCost, sellingPrice, notes } = parsed.data;
          const [prod] = await tx.select().from(products).where(and15(eq16(products.id, productId), eq16(products.shopId, ctx.shopId))).limit(1);
          if (!prod) return { status: 404, body: { error: "Product not found." } };
          let shelf;
          if (rawShelfId) {
            const [foundShelf] = await tx.select().from(shelves).where(and15(eq16(shelves.id, rawShelfId), eq16(shelves.shopId, ctx.shopId))).limit(1);
            shelf = foundShelf;
          }
          if (!shelf && !racksEnabled) {
            const [existingProdLoc] = await tx.select({ shelfId: inventoryLocations.shelfId }).from(inventoryLocations).where(and15(eq16(inventoryLocations.shopId, ctx.shopId), eq16(inventoryLocations.productId, productId))).limit(1);
            if (existingProdLoc) {
              const [existingShelf] = await tx.select().from(shelves).where(and15(eq16(shelves.id, existingProdLoc.shelfId), eq16(shelves.shopId, ctx.shopId))).limit(1);
              shelf = existingShelf;
            }
            if (!shelf) {
              shelf = await ensureDefaultShelfTx(tx, ctx.shopId);
            }
          }
          if (!shelf) return { status: 404, body: { error: "Product or shelf not found." } };
          const shelfId = shelf.id;
          if (prod.trackingType === "serialized") {
            return {
              status: 400,
              body: {
                error: "Serialized phones must be restocked through IMEI Lot Intake so every unit has a unique IMEI."
              }
            };
          }
          const allProductLocs = await tx.select().from(inventoryLocations).where(and15(eq16(inventoryLocations.shopId, ctx.shopId), eq16(inventoryLocations.productId, productId))).for("update");
          const totalExistingQty = allProductLocs.reduce(
            (sum, row) => sum + Math.max(0, Number(row.quantity || 0)),
            0
          );
          const loc = allProductLocs.find((row) => row.shelfId === shelfId);
          const prevQty = loc ? loc.quantity : 0;
          const newQty = prevQty + addedQuantity;
          const now = /* @__PURE__ */ new Date();
          const canSeeCost = ctx.role === "owner" || ctx.role === "manager" && Boolean(ctx.permissionOverrides?.canViewProfit);
          const effectiveUnitCost = canSeeCost ? unitCost : void 0;
          const oldCost = Number(prod.purchaseCost || 0);
          const oldSellingPrice = Number(prod.sellingPrice || 0);
          const nextPurchaseCost = effectiveUnitCost !== void 0 ? computeWeightedAverageCost({
            existingQuantity: totalExistingQty,
            existingUnitCost: oldCost,
            addedQuantity,
            newUnitCost: effectiveUnitCost
          }) : oldCost;
          const nextSellingPrice = sellingPrice !== void 0 ? roundPKR(sellingPrice) : oldSellingPrice;
          if (loc) {
            await tx.update(inventoryLocations).set({ quantity: newQty, updatedAt: now }).where(eq16(inventoryLocations.id, loc.id));
          } else {
            await tx.insert(inventoryLocations).values({
              id: makeId("inv"),
              shopId: ctx.shopId,
              productId,
              shelfId,
              shelfNumber: shelf.shelfNumber,
              quantity: newQty
            });
          }
          if (nextPurchaseCost !== oldCost || nextSellingPrice !== oldSellingPrice) {
            await tx.update(products).set({
              purchaseCost: nextPurchaseCost,
              sellingPrice: nextSellingPrice,
              updatedAt: now
            }).where(and15(eq16(products.id, productId), eq16(products.shopId, ctx.shopId)));
          }
          const costNote = effectiveUnitCost !== void 0 && nextPurchaseCost !== oldCost ? ` \xB7 Avg Cost: Rs. ${oldCost.toLocaleString()} -> Rs. ${nextPurchaseCost.toLocaleString()}` : "";
          await tx.insert(stockAdjustments).values({
            id: makeId("adj"),
            shopId: ctx.shopId,
            productId,
            productName: prod.name,
            sku: prod.sku,
            shelfId,
            shelfNumber: shelf.shelfNumber,
            previousQuantity: prevQty,
            newQuantity: newQty,
            difference: addedQuantity,
            reason: "Other",
            performedById: authUser.id,
            performedByName: authUser.name,
            createdAt: formatServerTimestamp(now),
            approvalStatus: "approved",
            approvedBy: authUser.name,
            notes: `${notes || `Restocked +${addedQuantity} units`}${costNote}`
          });
          if (nextPurchaseCost !== oldCost || nextSellingPrice !== oldSellingPrice) {
            await tx.insert(auditLogs).values({
              id: makeId("aud"),
              shopId: ctx.shopId,
              timestamp: formatServerTimestamp(now, true),
              actorId: authUser.id,
              actorName: authUser.name,
              actorRole: ctx.role,
              actionVerb: "Adjusted",
              entityType: "Inventory",
              entityId: prod.sku,
              summary: `Restocked +${addedQuantity} pcs of ${prod.name} on ${shelf.shelfNumber}${costNote}`,
              beforeState: `${prevQty} pcs \xB7 Cost Rs. ${oldCost.toLocaleString()}`,
              afterState: `${newQty} pcs \xB7 Avg Cost Rs. ${nextPurchaseCost.toLocaleString()}`
            });
          }
          return {
            status: 201,
            body: {
              success: true,
              newQuantity: newQty,
              purchaseCost: canSeeCost ? nextPurchaseCost : 0,
              sellingPrice: nextSellingPrice
            }
          };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error("Failed to restock product:", err);
      return res.status(500).json({ error: "Unable to restock product." });
    }
  }
);

// src/server/routes/inventory-admin/shopAdminRoutes.ts
import { Router as Router14 } from "express";
import { and as and16, desc as desc8, eq as eq17 } from "drizzle-orm";
import { z as z8 } from "zod";
var shopAdminRouter = Router14();
shopAdminRouter.patch(
  "/notifications/:id/read",
  requireFeature("admin.notifications"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const db = getDb();
    const id = String(req.params.id || "").trim();
    await db.update(notifications).set({ read: true }).where(and16(eq17(notifications.id, id), eq17(notifications.shopId, ctx.shopId)));
    return res.json({ success: true });
  }
);
shopAdminRouter.post(
  "/notifications/read-all",
  requireFeature("admin.notifications"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const db = getDb();
    await db.update(notifications).set({ read: true }).where(eq17(notifications.shopId, ctx.shopId));
    return res.json({ success: true });
  }
);
shopAdminRouter.patch(
  "/settings/business",
  requireFeature("settings.business_profile"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can update business settings." });
    }
    const schema = z8.object({
      businessName: z8.string().trim().min(1).max(160).optional(),
      tagline: z8.string().trim().max(180).optional(),
      logoUrl: z8.string().nullable().optional().refine((val) => isValidSafeLogoUrl(val), {
        message: "Logo must be a valid HTTPS URL or PNG/JPEG/WEBP image under 500KB."
      }),
      address: z8.string().trim().max(260).optional(),
      phone: z8.string().trim().max(40).optional(),
      email: z8.string().trim().max(160).optional(),
      currency: z8.string().trim().max(10).optional(),
      invoiceFooterText: z8.string().trim().max(300).optional(),
      termsConditions: z8.string().trim().max(2e3).optional(),
      ntn: z8.string().trim().max(60).optional(),
      taxNumber: z8.string().trim().max(60).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid business settings." });
    }
    const db = getDb();
    const d = parsed.data;
    await db.update(shops).set({
      ...d.businessName ? { name: d.businessName } : {},
      ...d.tagline !== void 0 ? { tagline: d.tagline } : {},
      ...d.logoUrl !== void 0 ? { logoUrl: d.logoUrl && d.logoUrl.trim() ? d.logoUrl.trim() : null } : {},
      ...d.address !== void 0 ? { address: d.address } : {},
      ...d.phone !== void 0 ? { phone: d.phone } : {},
      ...d.email !== void 0 ? { email: d.email } : {},
      ...d.currency !== void 0 ? { currency: d.currency } : {},
      ...d.invoiceFooterText !== void 0 ? { invoiceFooterText: d.invoiceFooterText } : {},
      ...d.termsConditions !== void 0 ? { termsConditions: d.termsConditions } : {},
      ...d.ntn !== void 0 ? { ntn: d.ntn } : {},
      ...d.taxNumber !== void 0 ? { taxNumber: d.taxNumber } : {},
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq17(shops.id, ctx.shopId));
    await db.insert(auditLogs).values({
      id: makeId("aud"),
      shopId: ctx.shopId,
      timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
      actorId: authUser.id,
      actorName: authUser.name,
      actorRole: ctx.role,
      actionVerb: "Updated",
      entityType: "Settings",
      entityId: ctx.shopId,
      summary: "Updated business profile settings"
    });
    return res.json({ success: true });
  }
);
shopAdminRouter.patch(
  "/settings/credit-policy",
  requireFeature("dealers.credit_ledger"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can update credit policy." });
    }
    const policySchema = z8.object({
      defaultCreditLimit: z8.number().finite().nonnegative().max(999999999).optional(),
      creditExceededBehavior: z8.enum(["block", "manager_approval", "owner_approval"]).optional(),
      allowNegativeInventory: z8.boolean().optional(),
      allowExceedWithApproval: z8.boolean().optional(),
      requireManagerOverrideReason: z8.boolean().optional(),
      maxOverLimitPercentage: z8.number().finite().min(0).max(500).optional()
    });
    const parsed = policySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid credit policy settings payload." });
    }
    const db = getDb();
    const [shopRow] = await db.select().from(shops).where(eq17(shops.id, ctx.shopId)).limit(1);
    if (!shopRow) return res.status(404).json({ error: "Shop not found." });
    const d = parsed.data;
    const nextPolicy = {
      ...shopRow.creditPolicy,
      ...d.defaultCreditLimit !== void 0 ? { defaultCreditLimit: roundPKR(d.defaultCreditLimit) } : {},
      ...d.creditExceededBehavior !== void 0 ? { creditExceededBehavior: d.creditExceededBehavior } : {},
      ...d.allowNegativeInventory !== void 0 ? { allowNegativeInventory: d.allowNegativeInventory } : {},
      ...d.allowExceedWithApproval !== void 0 ? { allowExceedWithApproval: d.allowExceedWithApproval } : {},
      ...d.requireManagerOverrideReason !== void 0 ? { requireManagerOverrideReason: d.requireManagerOverrideReason } : {},
      ...d.maxOverLimitPercentage !== void 0 ? { maxOverLimitPercentage: d.maxOverLimitPercentage } : {}
    };
    await db.update(shops).set({ creditPolicy: nextPolicy, updatedAt: /* @__PURE__ */ new Date() }).where(eq17(shops.id, ctx.shopId));
    await db.insert(auditLogs).values({
      id: makeId("aud"),
      shopId: ctx.shopId,
      timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
      actorId: authUser.id,
      actorName: authUser.name,
      actorRole: ctx.role,
      actionVerb: "Updated",
      entityType: "Settings",
      entityId: ctx.shopId,
      summary: "Updated shop credit policy"
    });
    return res.json({ success: true, creditPolicy: nextPolicy });
  }
);
shopAdminRouter.get(
  "/integrity-audit",
  requireFeature("platform.integrity_audit"),
  async (req, res) => {
    try {
      const ctx = req.shopCtx;
      if (ctx.role !== "owner" && ctx.role !== "manager") {
        return res.status(403).json({ error: "Unauthorized: Financial integrity audit is restricted to Owner and Manager roles." });
      }
      const db = getDb();
      const [
        dealerRows,
        saleRows,
        loanRows,
        paymentRows,
        productRows,
        locRows,
        unitRows,
        supPurRows,
        supPayRows,
        expenseRows,
        ownerCapitalRows
      ] = await Promise.all([
        db.select().from(dealers).where(eq17(dealers.shopId, ctx.shopId)),
        db.select().from(sales).where(eq17(sales.shopId, ctx.shopId)),
        db.select().from(dealerLoans).where(eq17(dealerLoans.shopId, ctx.shopId)),
        db.select().from(payments).where(eq17(payments.shopId, ctx.shopId)),
        db.select().from(products).where(eq17(products.shopId, ctx.shopId)),
        db.select().from(inventoryLocations).where(eq17(inventoryLocations.shopId, ctx.shopId)),
        db.select().from(mobileUnits).where(eq17(mobileUnits.shopId, ctx.shopId)),
        db.select().from(supplierPurchases).where(eq17(supplierPurchases.shopId, ctx.shopId)),
        db.select().from(supplierPayments).where(eq17(supplierPayments.shopId, ctx.shopId)),
        db.select().from(expenses).where(eq17(expenses.shopId, ctx.shopId)),
        db.select().from(ownerCapitalEntries).where(eq17(ownerCapitalEntries.shopId, ctx.shopId))
      ]);
      const report = verifyFinancialIntegrity({
        dealers: dealerRows,
        sales: saleRows.map((s) => ({
          ...s,
          items: [],
          subtotal: Number(s.subtotal),
          discount: Number(s.discount),
          total: Number(s.total),
          amountPaid: Number(s.amountPaid),
          outstandingAmount: Number(s.outstandingAmount)
        })),
        loans: loanRows.map((l) => ({ ...l, amount: Number(l.amount) })),
        payments: paymentRows.map((p) => ({
          ...p,
          amount: Number(p.amount),
          allocations: []
        })),
        products: productRows,
        inventoryLocations: locRows,
        mobileUnits: unitRows.map((u) => ({
          ...u,
          ptaStatus: u.ptaStatus,
          purchaseCost: Number(u.purchaseCost),
          sellingPrice: Number(u.sellingPrice)
        })),
        supplierPurchases: supPurRows.map((p) => ({
          ...p,
          totalAmount: Number(p.totalAmount),
          amountPaid: Number(p.amountPaid),
          balanceOwed: Number(p.balanceOwed)
        })),
        supplierPayments: supPayRows.map((p) => ({
          ...p,
          amount: Number(p.amount),
          allocations: []
        })),
        expenses: expenseRows.map((e) => ({
          ...e,
          amount: Number(e.amount)
        })),
        ownerCapitalEntries: ownerCapitalRows.map((e) => ({
          ...e,
          amount: Number(e.amount)
        }))
      });
      return res.json(report);
    } catch (err) {
      console.error("Integrity audit failed:", err);
      return res.status(500).json({ error: "Unable to run financial integrity audit." });
    }
  }
);
shopAdminRouter.post(
  "/sync/outbox",
  requireFeature("platform.offline_sync"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const idempotencyKey = extractIdempotencyKey(req);
    const entityType = String(req.body?.entityType || "");
    const action = String(req.body?.action || "");
    const data = req.body?.data || {};
    const targetFeatureMap = {
      dealer: "dealers.directory",
      category: "catalog.categories_brands",
      brand: "catalog.categories_brands",
      shelf: "inventory.racks_shelves"
    };
    const entityFeatureKey = targetFeatureMap[entityType];
    if (entityFeatureKey) {
      const restriction = getFeatureRestriction(ctx.resolvedFeatures, entityFeatureKey);
      if (restriction) {
        return res.status(restriction.status).json(restriction.body);
      }
    }
    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: "/api/v1/sync/outbox",
        requestBody: req.body,
        run: async (tx) => {
          if (entityType === "dealer" && action === "create") {
            const parsed = dealerSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: "Invalid dealer outbox payload." } };
            const requestedLimit = roundPKR(parsed.data.creditLimit);
            if (!canManageDealers(ctx) && requestedLimit > 0) {
              return { status: 403, body: { error: "Unauthorized: Cannot assign credit limit." } };
            }
            const phoneKey = normalizePhoneKey(parsed.data.phone);
            if (phoneKey.length >= 7) {
              const existingDealers = await tx.select({ businessName: dealers.businessName, phone: dealers.phone, isWalkIn: dealers.isWalkIn }).from(dealers).where(eq17(dealers.shopId, ctx.shopId));
              const conflict = existingDealers.find(
                (d) => !d.isWalkIn && normalizePhoneKey(d.phone) === phoneKey
              );
              if (conflict) {
                return {
                  status: 409,
                  body: { error: `Duplicate dealer phone (${parsed.data.phone}) belongs to "${conflict.businessName}".` }
                };
              }
            }
            let id = makeId("dlr");
            if (parsed.data.id) {
              const collision = await tx.select({ id: dealers.id }).from(dealers).where(eq17(dealers.id, parsed.data.id)).limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(dealers).values({
              id,
              shopId: ctx.shopId,
              isWalkIn: false,
              accountType: parsed.data.accountType,
              businessName: parsed.data.businessName,
              contactPerson: parsed.data.contactPerson,
              phone: parsed.data.phone,
              whatsapp: parsed.data.whatsapp || parsed.data.phone,
              address: parsed.data.address,
              city: parsed.data.city,
              notes: parsed.data.notes,
              creditLimit: canManageDealers(ctx) ? requestedLimit : 0,
              status: "active",
              createdAt: formatServerDate()
            });
            return { status: 201, body: { synced: true, entityType, id } };
          }
          if (entityType === "category" && action === "create") {
            if (!canAdjustInventory(ctx)) {
              return { status: 403, body: { error: "Unauthorized: Manager or Owner privileges required." } };
            }
            const parsed = categoryCreateSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: "Invalid category payload." } };
            const existing = await tx.select().from(categories).where(eq17(categories.shopId, ctx.shopId));
            if (existing.some((c) => c.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
              return { status: 409, body: { error: `Category "${parsed.data.name}" already exists.` } };
            }
            let id = makeId("cat");
            if (parsed.data.id) {
              const collision = await tx.select({ id: categories.id }).from(categories).where(eq17(categories.id, parsed.data.id)).limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(categories).values({
              id,
              shopId: ctx.shopId,
              name: parsed.data.name,
              description: parsed.data.description,
              status: "active"
            });
            return { status: 201, body: { synced: true, entityType, id } };
          }
          if (entityType === "brand" && action === "create") {
            if (!canAdjustInventory(ctx)) {
              return { status: 403, body: { error: "Unauthorized: Manager or Owner privileges required." } };
            }
            const parsed = brandCreateSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: "Invalid brand payload." } };
            const existing = await tx.select().from(brands).where(eq17(brands.shopId, ctx.shopId));
            if (existing.some((b) => b.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
              return { status: 409, body: { error: `Brand "${parsed.data.name}" already exists.` } };
            }
            let id = makeId("brd");
            if (parsed.data.id) {
              const collision = await tx.select({ id: brands.id }).from(brands).where(eq17(brands.id, parsed.data.id)).limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(brands).values({ id, shopId: ctx.shopId, name: parsed.data.name, status: "active" });
            return { status: 201, body: { synced: true, entityType, id } };
          }
          if (entityType === "shelf" && action === "create") {
            if (ctx.role !== "owner" && ctx.role !== "manager") {
              return { status: 403, body: { error: "Unauthorized: Manager or Owner privileges required." } };
            }
            const parsed = shelfCreateSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: "Invalid shelf payload." } };
            const existing = await tx.select().from(shelves).where(eq17(shelves.shopId, ctx.shopId));
            if (existing.some((s) => s.shelfNumber.trim().toLowerCase() === parsed.data.shelfNumber.toLowerCase())) {
              return { status: 409, body: { error: `Shelf "${parsed.data.shelfNumber}" already exists.` } };
            }
            let id = makeId("shf");
            if (parsed.data.id) {
              const collision = await tx.select({ id: shelves.id }).from(shelves).where(eq17(shelves.id, parsed.data.id)).limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(shelves).values({
              id,
              shopId: ctx.shopId,
              shelfNumber: parsed.data.shelfNumber,
              name: parsed.data.name,
              description: parsed.data.description,
              warehouseId: parsed.data.warehouseId,
              status: parsed.data.status
            });
            return { status: 201, body: { synced: true, entityType, id } };
          }
          return { status: 400, body: { error: `Unsupported outbox operation: ${entityType}/${action}` } };
        }
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: "Duplicate record blocked during sync." });
      }
      console.error("Outbox sync op failed:", err);
      return res.status(500).json({ error: "Unable to sync outbox operation." });
    }
  }
);
shopAdminRouter.post(
  "/admin/reset-zero",
  requireFeature("platform.data_tools"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const authUser = req.authUser;
    if (ctx.role !== "owner") {
      return res.status(403).json({ error: "Only the Shop Owner can reset workspace data." });
    }
    if (req.body?.confirm !== "RESET_SHOP_ZERO") {
      return res.status(400).json({
        error: "Explicit confirmation token required to reset shop workspace."
      });
    }
    try {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.delete(paymentAllocations).where(eq17(paymentAllocations.shopId, ctx.shopId));
        await tx.delete(supplierPaymentAllocations).where(eq17(supplierPaymentAllocations.shopId, ctx.shopId));
        await tx.delete(supplierPayments).where(eq17(supplierPayments.shopId, ctx.shopId));
        await tx.delete(supplierPurchases).where(eq17(supplierPurchases.shopId, ctx.shopId));
        await tx.delete(expenses).where(eq17(expenses.shopId, ctx.shopId));
        await tx.delete(ownerCapitalEntries).where(eq17(ownerCapitalEntries.shopId, ctx.shopId));
        await tx.delete(dailyRegisters).where(eq17(dailyRegisters.shopId, ctx.shopId));
        await tx.delete(saleItems).where(eq17(saleItems.shopId, ctx.shopId));
        await tx.delete(mobileUnits).where(eq17(mobileUnits.shopId, ctx.shopId));
        await tx.delete(payments).where(eq17(payments.shopId, ctx.shopId));
        await tx.delete(dealerLoans).where(eq17(dealerLoans.shopId, ctx.shopId));
        await tx.delete(sales).where(eq17(sales.shopId, ctx.shopId));
        await tx.delete(stockMovements).where(eq17(stockMovements.shopId, ctx.shopId));
        await tx.delete(stockAdjustments).where(eq17(stockAdjustments.shopId, ctx.shopId));
        await tx.delete(inventoryLocations).where(eq17(inventoryLocations.shopId, ctx.shopId));
        await tx.delete(products).where(eq17(products.shopId, ctx.shopId));
        await tx.delete(notifications).where(eq17(notifications.shopId, ctx.shopId));
        await tx.delete(idempotencyKeys).where(eq17(idempotencyKeys.shopId, ctx.shopId));
        await tx.delete(dealers).where(and16(eq17(dealers.shopId, ctx.shopId), eq17(dealers.isWalkIn, false)));
        await tx.update(shops).set({
          invoiceSeq: 1e4,
          paymentSeq: 5e3,
          loanSeq: 2e3,
          purchaseSeq: 3e3,
          supplierPaymentSeq: 6e3,
          expenseSeq: 7e3,
          ownerEntrySeq: 8e3,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(eq17(shops.id, ctx.shopId));
        await tx.insert(auditLogs).values({
          id: makeId("aud"),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(/* @__PURE__ */ new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: "Deleted",
          entityType: "Settings",
          entityId: ctx.shopId,
          summary: "Reset shop workspace records to clean zero state"
        });
      });
      return res.json({ success: true });
    } catch (err) {
      console.error("Failed to reset shop workspace:", err);
      return res.status(500).json({ error: "Unable to reset workspace data." });
    }
  }
);
shopAdminRouter.get(
  "/audit-logs",
  requireFeature("admin.audit_log"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Audit logs are restricted to Owner and Manager roles." });
    }
    const db = getDb();
    const rows = await db.select().from(auditLogs).where(eq17(auditLogs.shopId, ctx.shopId)).orderBy(desc8(auditLogs.createdAtTs)).limit(500);
    return res.json({ auditLogs: rows });
  }
);
shopAdminRouter.get(
  "/stock/movements",
  requireFeature("inventory.stock_movements"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const db = getDb();
    const rows = await db.select().from(stockMovements).where(eq17(stockMovements.shopId, ctx.shopId)).orderBy(desc8(stockMovements.createdAtTs)).limit(300);
    return res.json({ movements: rows });
  }
);
shopAdminRouter.get(
  "/stock/adjustments",
  requireFeature("inventory.stock_adjustments"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (ctx.role !== "owner" && ctx.role !== "manager") {
      return res.status(403).json({ error: "Unauthorized: Stock adjustments are restricted to Owner and Manager roles." });
    }
    const db = getDb();
    const rows = await db.select().from(stockAdjustments).where(eq17(stockAdjustments.shopId, ctx.shopId)).orderBy(desc8(stockAdjustments.createdAtTs)).limit(300);
    return res.json({ adjustments: rows });
  }
);
shopAdminRouter.get(
  "/notifications",
  requireFeature("admin.notifications"),
  async (req, res) => {
    const ctx = req.shopCtx;
    const db = getDb();
    const rows = await db.select().from(notifications).where(eq17(notifications.shopId, ctx.shopId)).orderBy(desc8(notifications.createdAtTs)).limit(200);
    return res.json({ notifications: rows });
  }
);

// src/server/routes/inventory-admin/hardDeleteRoutes.ts
import { Router as Router15 } from "express";
import { and as and17, eq as eq18 } from "drizzle-orm";
var hardDeleteAdminRouter = Router15();
hardDeleteAdminRouter.delete(
  "/products/:id",
  requireFeature("inventory.products_catalog"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid product ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [prod] = await tx.select().from(products).where(and17(eq18(products.id, id), eq18(products.shopId, ctx.shopId))).limit(1);
        if (!prod) {
          return { status: 404, body: { error: "Product not found." } };
        }
        const historyTokens = [prod.id, prod.sku, prod.name];
        const linkedSaleItems = await tx.select().from(saleItems).where(and17(eq18(saleItems.shopId, ctx.shopId), eq18(saleItems.productId, id)));
        const affectedSaleIds = Array.from(new Set(linkedSaleItems.map((it) => it.saleId)));
        if (linkedSaleItems.length > 0) {
          await tx.delete(saleItems).where(and17(eq18(saleItems.shopId, ctx.shopId), eq18(saleItems.productId, id)));
        }
        for (const sId of affectedSaleIds) {
          const remaining = await tx.select({ id: saleItems.id, lineTotal: saleItems.lineTotal }).from(saleItems).where(and17(eq18(saleItems.shopId, ctx.shopId), eq18(saleItems.saleId, sId)));
          if (remaining.length === 0) {
            const [orphanSale] = await tx.select().from(sales).where(and17(eq18(sales.id, sId), eq18(sales.shopId, ctx.shopId))).for("update").limit(1);
            if (orphanSale) {
              historyTokens.push(orphanSale.id, orphanSale.invoiceNumber);
              const allocs = await tx.select().from(paymentAllocations).where(and17(eq18(paymentAllocations.shopId, ctx.shopId), eq18(paymentAllocations.saleId, sId)));
              const payIds = Array.from(new Set(allocs.map((a) => a.paymentId)));
              await tx.delete(paymentAllocations).where(and17(eq18(paymentAllocations.shopId, ctx.shopId), eq18(paymentAllocations.saleId, sId)));
              for (const pId of payIds) {
                const otherAllocs = await tx.select({ id: paymentAllocations.id }).from(paymentAllocations).where(and17(eq18(paymentAllocations.shopId, ctx.shopId), eq18(paymentAllocations.paymentId, pId)));
                if (otherAllocs.length === 0) {
                  const [payRow] = await tx.select().from(payments).where(and17(eq18(payments.id, pId), eq18(payments.shopId, ctx.shopId))).for("update").limit(1);
                  if (payRow) {
                    historyTokens.push(payRow.id, payRow.paymentNumber);
                    await tx.delete(payments).where(and17(eq18(payments.id, pId), eq18(payments.shopId, ctx.shopId)));
                  }
                }
              }
              await tx.delete(sales).where(and17(eq18(sales.id, sId), eq18(sales.shopId, ctx.shopId)));
            }
          } else {
            const [parentSale] = await tx.select().from(sales).where(and17(eq18(sales.id, sId), eq18(sales.shopId, ctx.shopId))).for("update").limit(1);
            if (parentSale) {
              const nextSubtotal = roundPKR(
                remaining.reduce((sum, it) => sum + Number(it.lineTotal || 0), 0)
              );
              const nextDiscount = Math.min(
                nextSubtotal,
                Math.max(0, roundPKR(Number(parentSale.discount || 0)))
              );
              const nextTotal = Math.max(0, roundPKR(nextSubtotal - nextDiscount));
              const nextAmountPaid = Math.min(
                nextTotal,
                Math.max(0, roundPKR(Number(parentSale.amountPaid || 0)))
              );
              const nextOutstanding = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
              const nextStatus = nextAmountPaid >= nextTotal ? "paid" : nextAmountPaid > 0 ? "partial" : "outstanding";
              await tx.update(sales).set({
                subtotal: nextSubtotal,
                discount: nextDiscount,
                total: nextTotal,
                amountPaid: nextAmountPaid,
                outstandingAmount: nextOutstanding,
                status: nextStatus
              }).where(and17(eq18(sales.id, sId), eq18(sales.shopId, ctx.shopId)));
              const existingAllocs = await tx.select().from(paymentAllocations).where(and17(eq18(paymentAllocations.shopId, ctx.shopId), eq18(paymentAllocations.saleId, sId)));
              let allocRemainingCap = nextAmountPaid;
              for (const alloc of existingAllocs) {
                const allocAmt = Math.max(0, roundPKR(Number(alloc.amount || 0)));
                if (allocRemainingCap <= 0) {
                  await tx.delete(paymentAllocations).where(and17(eq18(paymentAllocations.id, alloc.id), eq18(paymentAllocations.shopId, ctx.shopId)));
                } else if (allocAmt > allocRemainingCap) {
                  await tx.update(paymentAllocations).set({ amount: allocRemainingCap }).where(and17(eq18(paymentAllocations.id, alloc.id), eq18(paymentAllocations.shopId, ctx.shopId)));
                  allocRemainingCap = 0;
                } else {
                  allocRemainingCap = roundPKR(allocRemainingCap - allocAmt);
                }
              }
            }
          }
        }
        const prodMobiles = await tx.select({ id: mobileUnits.id, imei: mobileUnits.imei }).from(mobileUnits).where(and17(eq18(mobileUnits.shopId, ctx.shopId), eq18(mobileUnits.productId, id)));
        for (const m of prodMobiles) {
          historyTokens.push(m.id, m.imei);
        }
        if (prodMobiles.length > 0) {
          await tx.delete(mobileUnits).where(and17(eq18(mobileUnits.shopId, ctx.shopId), eq18(mobileUnits.productId, id)));
        }
        await tx.delete(stockMovements).where(and17(eq18(stockMovements.shopId, ctx.shopId), eq18(stockMovements.productId, id)));
        await tx.delete(stockAdjustments).where(and17(eq18(stockAdjustments.shopId, ctx.shopId), eq18(stockAdjustments.productId, id)));
        await tx.delete(inventoryLocations).where(and17(eq18(inventoryLocations.shopId, ctx.shopId), eq18(inventoryLocations.productId, id)));
        await tx.delete(products).where(and17(eq18(products.id, id), eq18(products.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete product failed:", err);
      return res.status(500).json({ error: "Unable to delete product." });
    }
  }
);
hardDeleteAdminRouter.delete(
  "/categories/:id",
  requireFeature("catalog.categories_brands"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid category ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [cat] = await tx.select().from(categories).where(and17(eq18(categories.id, id), eq18(categories.shopId, ctx.shopId))).limit(1);
        if (!cat) {
          return { status: 404, body: { error: "Category not found." } };
        }
        await tx.update(products).set({ categoryId: null, categoryName: "", updatedAt: /* @__PURE__ */ new Date() }).where(and17(eq18(products.shopId, ctx.shopId), eq18(products.categoryId, id)));
        await tx.delete(categories).where(and17(eq18(categories.id, id), eq18(categories.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [cat.id, cat.name]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete category failed:", err);
      return res.status(500).json({ error: "Unable to delete category." });
    }
  }
);
hardDeleteAdminRouter.delete(
  "/brands/:id",
  requireFeature("catalog.categories_brands"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid brand ID." });
    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [brand] = await tx.select().from(brands).where(and17(eq18(brands.id, id), eq18(brands.shopId, ctx.shopId))).limit(1);
        if (!brand) {
          return { status: 404, body: { error: "Brand not found." } };
        }
        await tx.update(products).set({ brandId: null, brandName: "", updatedAt: /* @__PURE__ */ new Date() }).where(and17(eq18(products.shopId, ctx.shopId), eq18(products.brandId, id)));
        await tx.delete(brands).where(and17(eq18(brands.id, id), eq18(brands.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [brand.id, brand.name]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error("Delete brand failed:", err);
      return res.status(500).json({ error: "Unable to delete brand." });
    }
  }
);
hardDeleteAdminRouter.delete(
  "/stock/movements/:id",
  requireFeature("inventory.stock_movements"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid movement ID." });
    try {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.delete(stockMovements).where(and17(eq18(stockMovements.id, id), eq18(stockMovements.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [id]);
      });
      return res.json({ success: true });
    } catch (err) {
      console.error("Delete stock movement failed:", err);
      return res.status(500).json({ error: "Unable to delete stock movement." });
    }
  }
);
hardDeleteAdminRouter.delete(
  "/stock/adjustments/:id",
  requireFeature("inventory.stock_adjustments"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid adjustment ID." });
    try {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.delete(stockAdjustments).where(and17(eq18(stockAdjustments.id, id), eq18(stockAdjustments.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [id]);
      });
      return res.json({ success: true });
    } catch (err) {
      console.error("Delete stock adjustment failed:", err);
      return res.status(500).json({ error: "Unable to delete stock adjustment." });
    }
  }
);
hardDeleteAdminRouter.delete(
  "/audit-logs/:id",
  requireFeature("admin.audit_log"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Manager or Owner privileges required." });
    }
    const id = String(req.params.id || "").trim();
    if (!id) return res.status(400).json({ error: "Invalid audit log ID." });
    try {
      const db = getDb();
      await db.delete(auditLogs).where(and17(eq18(auditLogs.id, id), eq18(auditLogs.shopId, ctx.shopId)));
      return res.json({ success: true });
    } catch (err) {
      console.error("Delete audit log failed:", err);
      return res.status(500).json({ error: "Unable to delete audit log entry." });
    }
  }
);
hardDeleteAdminRouter.delete(
  "/audit-logs",
  requireFeature("admin.audit_log"),
  async (req, res) => {
    const ctx = req.shopCtx;
    if (ctx.role !== "owner" && !canReverseTransactions(ctx)) {
      return res.status(403).json({ error: "Unauthorized: Owner or Manager privileges required." });
    }
    try {
      const db = getDb();
      await db.delete(auditLogs).where(eq18(auditLogs.shopId, ctx.shopId));
      return res.json({ success: true });
    } catch (err) {
      console.error("Clear audit logs failed:", err);
      return res.status(500).json({ error: "Unable to clear audit logs." });
    }
  }
);

// src/server/routes/inventoryAndAdminRoutes.ts
var inventoryAdminRouter = Router16();
inventoryAdminRouter.use(requireAuth, requireShopContext);
inventoryAdminRouter.use(async (_req, res, next) => {
  try {
    await ensureRuntimeSchema();
    return next();
  } catch (err) {
    console.error("Runtime schema check failed:", err);
    return res.status(500).json({ error: "Unable to prepare database schema." });
  }
});
inventoryAdminRouter.use(dealersAdminRouter);
inventoryAdminRouter.use(catalogAdminRouter);
inventoryAdminRouter.use(stockOpsAdminRouter);
inventoryAdminRouter.use(shopAdminRouter);
inventoryAdminRouter.use(hardDeleteAdminRouter);

// src/server/app.ts
var COMPRESSION_MIN_BYTES = 1024;
function jsonCompressionAndEtagMiddleware(req, res, next) {
  const originalJson = res.json.bind(res);
  res.json = ((body) => {
    if (res.headersSent) {
      return originalJson(body);
    }
    const jsonStr = JSON.stringify(body);
    if (jsonStr === void 0) {
      return originalJson(body);
    }
    const rawBuf = Buffer.from(jsonStr, "utf8");
    if (req.method === "GET" && res.statusCode >= 200 && res.statusCode < 300) {
      const etag = `W/"${rawBuf.length.toString(16)}-${crypto3.createHash("sha1").update(rawBuf).digest("base64url").slice(0, 16)}"`;
      res.setHeader("ETag", etag);
      const ifNoneMatch = req.headers["if-none-match"];
      if (typeof ifNoneMatch === "string" && ifNoneMatch.trim() === etag) {
        return res.status(304).end();
      }
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Vary", "Accept-Encoding");
    if (rawBuf.length < COMPRESSION_MIN_BYTES || req.headers["x-no-compression"]) {
      res.setHeader("Content-Length", String(rawBuf.length));
      return res.send(rawBuf);
    }
    const acceptEncoding = String(req.headers["accept-encoding"] || "").toLowerCase();
    if (acceptEncoding.includes("br")) {
      zlib.brotliCompress(
        rawBuf,
        {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 4
          }
        },
        (err, compressed) => {
          if (err || res.headersSent) {
            if (!res.headersSent) res.send(rawBuf);
            return;
          }
          res.setHeader("Content-Encoding", "br");
          res.setHeader("Content-Length", String(compressed.length));
          res.send(compressed);
        }
      );
      return res;
    }
    if (acceptEncoding.includes("gzip")) {
      zlib.gzip(rawBuf, { level: 6 }, (err, compressed) => {
        if (err || res.headersSent) {
          if (!res.headersSent) res.send(rawBuf);
          return;
        }
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Content-Length", String(compressed.length));
        res.send(compressed);
      });
      return res;
    }
    res.setHeader("Content-Length", String(rawBuf.length));
    return res.send(rawBuf);
  });
  next();
}
function createApp() {
  const app2 = express();
  app2.disable("x-powered-by");
  app2.set("trust proxy", 1);
  app2.use(express.json({ limit: "2mb" }));
  app2.use("/api", jsonCompressionAndEtagMiddleware);
  app2.use("/v1", jsonCompressionAndEtagMiddleware);
  app2.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "geolocation=(), microphone=()");
    next();
  });
  const allowedOrigins = new Set(
    (process.env.CORS_ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean)
  );
  const corsHandler = (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const forwardedHost = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim();
      let isSameHost = false;
      try {
        const parsedOrigin = new URL(origin);
        if (forwardedHost && (parsedOrigin.host === forwardedHost || origin === `${req.protocol}://${forwardedHost}` || origin === `https://${forwardedHost}` || origin === `http://${forwardedHost}`)) {
          isSameHost = true;
        }
      } catch {
        isSameHost = false;
      }
      if (isSameHost || allowedOrigins.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type,Authorization,X-Shop-Id,Idempotency-Key,X-Requested-With,X-Platform-Admin-Key"
        );
      } else if (req.method === "OPTIONS") {
        return res.status(403).json({ error: "Origin not allowed." });
      }
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return next();
  };
  app2.use("/api", corsHandler);
  app2.use("/v1", corsHandler);
  const createRateLimiter = (maxRequests, windowMs, message, keyGenerator) => {
    const buckets = /* @__PURE__ */ new Map();
    return (req, res, next) => {
      const key = keyGenerator ? keyGenerator(req) : req.ip || req.socket.remoteAddress || "unknown";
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
        const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1e3));
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({ error: message });
      }
      existing.count += 1;
      return next();
    };
  };
  const getWriteRateLimitKey = (req) => {
    const shopHeader = typeof req.headers["x-shop-id"] === "string" ? req.headers["x-shop-id"].trim() : "";
    const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization.trim() : "";
    if (authHeader.startsWith("Bearer ") && authHeader.length > 10) {
      const tokenHash = crypto3.createHash("sha256").update(authHeader).digest("hex").slice(0, 12);
      return `shop:${shopHeader || "default"}:tok:${tokenHash}`;
    }
    return `shop:${shopHeader || "default"}:ip:${req.ip || req.socket.remoteAddress || "unknown"}`;
  };
  const authRateLimit = createRateLimiter(
    30,
    15 * 60 * 1e3,
    "Too many sign-in attempts. Please wait a few minutes and try again."
  );
  const writeRateLimit = createRateLimiter(
    240,
    60 * 1e3,
    "Too many requests in a short window. Please slow down briefly.",
    getWriteRateLimitKey
  );
  let lastIdempotencySweepMs = 0;
  const maybeSweepExpiredIdempotency = () => {
    const now = Date.now();
    if (now - lastIdempotencySweepMs < 6 * 60 * 60 * 1e3) return;
    lastIdempotencySweepMs = now;
    void cleanupExpiredIdempotencyKeys(30).catch(() => {
    });
  };
  for (const prefix of ["/api/v1", "/v1"]) {
    app2.use(`${prefix}/auth/login`, authRateLimit);
    app2.use(`${prefix}/auth/register`, authRateLimit);
    app2.use(`${prefix}/auth/change-password`, authRateLimit);
    app2.use(`${prefix}/platform/auth/login`, authRateLimit);
    app2.use(`${prefix}/platform/auth/claim`, authRateLimit);
    app2.use(prefix, (req, res, next) => {
      if (req.method === "POST" || req.method === "PATCH" || req.method === "DELETE") {
        maybeSweepExpiredIdempotency();
        return writeRateLimit(req, res, next);
      }
      return next();
    });
  }
  const healthHandler = async (_req, res) => {
    const dbConfigured = isDatabaseConfigured();
    if (!dbConfigured) {
      return res.status(200).json({
        ok: true,
        service: "munshi-erp-api",
        database: "unconfigured",
        authMode: "password",
        multiShop: isBranchManagementAllowed(),
        message: "Express API running. Add DATABASE_URL (Neon PostgreSQL) to activate cloud persistence."
      });
    }
    try {
      const pool = getPool();
      const started = Date.now();
      await pool.query("SELECT 1");
      await ensureRuntimeSchema();
      return res.status(200).json({
        ok: true,
        service: "munshi-erp-api",
        database: "connected",
        latencyMs: Date.now() - started,
        authMode: "password",
        multiShop: isBranchManagementAllowed()
      });
    } catch (err) {
      console.error("Neon health check failed:", err);
      return res.status(503).json({
        ok: false,
        service: "munshi-erp-api",
        database: "unreachable",
        authMode: "password",
        error: "Unable to reach Neon PostgreSQL database."
      });
    }
  };
  app2.get("/api/v1/health", healthHandler);
  app2.get("/v1/health", healthHandler);
  app2.get("/api/health", healthHandler);
  app2.get("/health", healthHandler);
  for (const prefix of ["/api/v1", "/v1"]) {
    app2.use(prefix, authRouter);
    app2.use(prefix, platformAdminRouter);
    app2.use(prefix, featureRouter);
    app2.use(prefix, commerceRouter);
    app2.use(prefix, inventoryAdminRouter);
  }
  app2.use(["/api", "/v1"], (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app2.use(
    (err, _req, res, _next) => {
      console.error("Unhandled server error:", err);
      if (res.headersSent) return;
      res.status(500).json({ error: "Internal server error." });
    }
  );
  return app2;
}

// src/server/vercelEntry.ts
var app = createApp();
var vercelEntry_default = app;
export {
  vercelEntry_default as default
};
