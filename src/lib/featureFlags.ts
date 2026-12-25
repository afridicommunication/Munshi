// =============================================================================
// Munshi Multi-Tenant Dynamic Feature Flag Registry & Deterministic Evaluator
// =============================================================================
// Every feature key below maps 1:1 to real audited functionality in Munshi.
// Shared between Express backend enforcement and React frontend UI gating.

export type AddonPackId =
  | 'pack_pos_pro'
  | 'pack_dealer_khata'
  | 'pack_serialized_mobiles'
  | 'pack_warehouse_stock'
  | 'pack_spare_parts'
  | 'pack_reports_analytics'
  | 'pack_expense_management'
  | 'pack_team_governance'
  | 'pack_cloud_enterprise'
  | 'pack_thermal_printing';

export type FeaturePlanBucket = 'base' | AddonPackId;

export type FeatureKey =
  // Base Plan (13)
  | 'dashboard.overview'
  | 'dashboard.analytics_charts'
  | 'pos.checkout'
  | 'pos.walkin_customer_capture'
  | 'pos.invoice_discounts'
  | 'pos.invoice_printing'
  | 'pos.live_profit_preview'
  | 'sales.history'
  | 'sales.reversals'
  | 'payments.receipts'
  | 'cash.owner_drawings'
  | 'settings.business_profile'
  | 'platform.command_palette'
  // Add-On Pack 1: POS Pro Tools (2)
  | 'pos.parked_bills'
  | 'pos.barcode_scanner'
  // Add-On Pack 2: Dealers & Khata (4)
  | 'dealers.directory'
  | 'dealers.credit_ledger'
  | 'dealers.cash_loans'
  | 'dealers.whatsapp_statements'
  // Add-On Pack 3: Serialized Phones & IMEI (2)
  | 'mobiles.imei_inventory'
  | 'mobiles.lot_qr_intake'
  // Add-On Pack 4: Warehouse & Accessories (8)
  | 'inventory.products_catalog'
  | 'inventory.accessories'
  | 'inventory.wholesale_packaging'
  | 'inventory.racks_shelves'
  | 'inventory.stock_movements'
  | 'inventory.stock_adjustments'
  | 'inventory.low_stock_alerts'
  | 'catalog.categories_brands'
  // Add-On Pack 4B: Mobile Spare Parts (1)
  | 'inventory.spare_parts'
  // Add-On Pack 5: Reports & Analytics (4)
  | 'reports.sales_summary'
  | 'reports.receivables_aging'
  | 'reports.stock_valuation'
  | 'reports.staff_performance'
  // Add-On Pack 6: Expense Management (1)
  | 'expenses.management'
  // Add-On Pack 7: Team & Governance (3)
  | 'admin.staff_management'
  | 'admin.audit_log'
  | 'admin.notifications'
  // Add-On Pack 8: Cloud & Enterprise Ops (4)
  | 'platform.offline_sync'
  | 'platform.integrity_audit'
  | 'platform.multi_shop'
  | 'platform.data_tools'
  // Add-On Pack 9: Thermal Receipt Printer Bridge (1)
  | 'pos.thermal_printer';

export type FeatureAccessState = 'enabled' | 'disabled' | 'locked';

export type FeatureResolutionReason =
  | 'base_plan'
  | 'pack_included'
  | 'admin_override_enabled'
  | 'disabled_by_admin'
  | 'upgrade_required'
  | 'dependency_disabled'
  | 'dependency_locked';

export interface TenantFeatureConfig {
  plan: 'base';
  enabledPacks: AddonPackId[];
  overrides: Partial<Record<FeatureKey, boolean>>;
}

export interface AddonPackDefinition {
  id: AddonPackId;
  name: string;
  tagline: string;
  description: string;
  badgeColor: string;
}

export interface FeatureDefinition {
  key: FeatureKey;
  name: string;
  shortName: string;
  module: string;
  packId: FeaturePlanBucket;
  description: string;
  dependsOn: FeatureKey[];
}

export interface ResolvedFeatureEntry {
  key: FeatureKey;
  state: FeatureAccessState;
  reason: FeatureResolutionReason;
  packId: FeaturePlanBucket;
  requiredPackId?: AddonPackId;
  blockedByDependency?: FeatureKey;
  override?: boolean;
}

export type ResolvedFeatureMap = Record<FeatureKey, ResolvedFeatureEntry>;

export const ALL_ADDON_PACK_IDS: readonly AddonPackId[] = [
  'pack_pos_pro',
  'pack_dealer_khata',
  'pack_serialized_mobiles',
  'pack_warehouse_stock',
  'pack_spare_parts',
  'pack_reports_analytics',
  'pack_expense_management',
  'pack_team_governance',
  'pack_cloud_enterprise',
  'pack_thermal_printing',
] as const;

/**
 * Packs and features permanently hidden across Owner Dashboard, Branch Features,
 * POS Receipts, and Settings for Afridi Communication.
 */
export const HIDDEN_ADDON_PACK_IDS: readonly AddonPackId[] = [
  'pack_spare_parts',
  'pack_thermal_printing',
] as const;

export const HIDDEN_FEATURE_KEYS: readonly FeatureKey[] = [
  'inventory.spare_parts',
  'pos.thermal_printer',
] as const;

const HIDDEN_PACK_SET = new Set<string>(HIDDEN_ADDON_PACK_IDS);
const HIDDEN_FEATURE_SET = new Set<string>(HIDDEN_FEATURE_KEYS);

export const VISIBLE_ADDON_PACK_IDS: readonly AddonPackId[] = ALL_ADDON_PACK_IDS.filter(
  (id) => !HIDDEN_PACK_SET.has(id)
);

export const ADDON_PACKS: Record<AddonPackId, AddonPackDefinition> = {
  pack_pos_pro: {
    id: 'pack_pos_pro',
    name: 'POS Pro Tools',
    tagline: 'Hold bills and scan barcodes at speed',
    description:
      'Adds multi-bill parking (F6 hold & swap) and live Camera / USB barcode scanning directly inside the POS checkout.',
    badgeColor: 'amber',
  },
  pack_dealer_khata: {
    id: 'pack_dealer_khata',
    name: 'Dealers & Khata',
    tagline: 'Wholesale dealer accounts, credit limits & loans',
    description:
      'Unlocks the Dealer directory, running Khata ledger, credit-limit controls, dealer cash loans (Udhaar), and WhatsApp/printable statements.',
    badgeColor: 'blue',
  },
  pack_serialized_mobiles: {
    id: 'pack_serialized_mobiles',
    name: 'Serialized Phones & IMEI',
    tagline: 'Unit-level IMEI tracking, PTA status & lot intake',
    description:
      'Tracks individual mobile phones by 15-digit IMEI, battery health, PTA/JV status, rack location, and fast multi-unit QR/barcode lot intake.',
    badgeColor: 'violet',
  },
  pack_warehouse_stock: {
    id: 'pack_warehouse_stock',
    name: 'Warehouse & Accessories',
    tagline: 'SKU catalog, wholesale packs, racks & stock alerts',
    description:
      'Enables accessory SKU catalog, dozen/carton pricing, multi-rack warehouse tracking, rack transfers, stock adjustments, categories/brands, and low-stock alerts.',
    badgeColor: 'emerald',
  },
  pack_reports_analytics: {
    id: 'pack_reports_analytics',
    name: 'Reports & Analytics',
    tagline: 'Sales totals, aging dues, stock value & staff stats',
    description:
      'Provides the Reports Hub with Sales Summary, Receivables Aging (0-30 / 30+ days), Stock Valuation & projected profit, and Staff Performance.',
    badgeColor: 'cyan',
  },
  pack_expense_management: {
    id: 'pack_expense_management',
    name: 'Expense Management',
    tagline: 'Utility bills, Wi-Fi, rent, food, salaries & daily P&L expenses',
    description:
      'Unlocks the standalone Expenses ledger (utilities, Wi-Fi, rent, food/tea, rider, salaries) plus Daily Cash Expenses inside Daily Closing and Net Profit deduction.',
    badgeColor: 'rose',
  },
  pack_team_governance: {
    id: 'pack_team_governance',
    name: 'Team & Governance',
    tagline: 'Staff invites, role overrides, audit trail & alerts',
    description:
      'Enables staff member invitations, granular RBAC permission overrides, immutable activity audit logs, and system notifications.',
    badgeColor: 'indigo',
  },
  pack_cloud_enterprise: {
    id: 'pack_cloud_enterprise',
    name: 'Cloud & Enterprise Ops',
    tagline: 'Offline sync outbox, integrity audit & multi-shop',
    description:
      'Unlocks offline outbox queueing & cloud sync, financial integrity auditing, multi-shop switching/creation, and workspace data tools.',
    badgeColor: 'slate',
  },
  pack_thermal_printing: {
    id: 'pack_thermal_printing',
    name: 'Thermal Receipt Printer',
    tagline: 'Direct 80mm / 58mm silent thermal receipt printing',
    description:
      'Connects Munshi POS via IndexedDB queue to the local Windows Printer Service (Black Copper BC-87AC & ESC/POS thermal printers) for instant 80mm/58mm receipts without browser print dialogs.',
    badgeColor: 'teal',
  },
  pack_spare_parts: {
    id: 'pack_spare_parts',
    name: 'Mobile Spare Parts',
    tagline: 'LCD panels, batteries, charging strips & repair parts stock',
    description:
      'Enables mobile repair spare parts catalog (LCD/OLED panels, batteries, charging ports, back glass, repair tools) with dynamic Spare Parts / Accessories & Spare Parts labeling.',
    badgeColor: 'orange',
  },
};

export const FEATURE_DEFINITIONS: Record<FeatureKey, FeatureDefinition> = {
  // ---- Base Plan (12) ----
  'dashboard.overview': {
    key: 'dashboard.overview',
    name: 'Dashboard Overview',
    shortName: 'Dashboard',
    module: 'Dashboard',
    packId: 'base',
    description: 'Home dashboard with KPI summary cards, date filtering, and recent bills.',
    dependsOn: [],
  },
  'dashboard.analytics_charts': {
    key: 'dashboard.analytics_charts',
    name: 'Dashboard Analytics Charts',
    shortName: 'Dashboard Charts',
    module: 'Dashboard',
    packId: 'base',
    description: 'Interactive revenue trend, category mix, and top-selling product charts on Dashboard.',
    dependsOn: ['dashboard.overview'],
  },
  'pos.checkout': {
    key: 'pos.checkout',
    name: 'POS Billing & Checkout',
    shortName: 'POS Billing',
    module: 'POS',
    packId: 'base',
    description: 'Create bills, manage cart items, accept Cash/Bank/Easypaisa/JazzCash payments, and save invoices.',
    dependsOn: [],
  },
  'pos.walkin_customer_capture': {
    key: 'pos.walkin_customer_capture',
    name: 'Walk-in Customer Name & Phone',
    shortName: 'Walk-in Capture',
    module: 'POS',
    packId: 'base',
    description: 'Capture optional walk-in customer name and phone number on POS bills and printed receipts.',
    dependsOn: ['pos.checkout'],
  },
  'pos.invoice_discounts': {
    key: 'pos.invoice_discounts',
    name: 'POS Bill & Line Discounts',
    shortName: 'Discounts',
    module: 'POS',
    packId: 'base',
    description: 'Apply item-level and invoice-level discounts during POS checkout.',
    dependsOn: ['pos.checkout'],
  },
  'pos.invoice_printing': {
    key: 'pos.invoice_printing',
    name: 'Receipt & A4 Invoice Printing',
    shortName: 'Invoice Printing',
    module: 'POS',
    packId: 'base',
    description: 'View and print thermal receipts and A4 invoices across POS, Sales History, and Dealer Detail.',
    dependsOn: [],
  },
  'pos.live_profit_preview': {
    key: 'pos.live_profit_preview',
    name: 'POS Live Cost & Profit Preview',
    shortName: 'Live Profit Bar',
    module: 'POS',
    packId: 'base',
    description: 'Collapsible real-time cost, profit, and margin summary bar on the POS screen for authorized roles.',
    dependsOn: ['pos.checkout'],
  },
  'sales.history': {
    key: 'sales.history',
    name: 'Sales History & Invoices',
    shortName: 'Sales History',
    module: 'Sales',
    packId: 'base',
    description: 'Search, filter, and inspect completed and partial invoices.',
    dependsOn: [],
  },
  'sales.reversals': {
    key: 'sales.reversals',
    name: 'Bill Cancellation & Reversals',
    shortName: 'Bill Reversals',
    module: 'Sales',
    packId: 'base',
    description: 'Reverse/cancel sales bills with automatic stock restoration and audit logging.',
    dependsOn: ['sales.history'],
  },
  'payments.receipts': {
    key: 'payments.receipts',
    name: 'Payment Receipts & Collections',
    shortName: 'Payments',
    module: 'Payments',
    packId: 'base',
    description: 'Record cash/bank collections against dealer balances, allocate to open bills, and reverse receipts.',
    dependsOn: [],
  },
  'cash.owner_drawings': {
    key: 'cash.owner_drawings',
    name: 'Owner Profit Drawings & Capital Deposits',
    shortName: 'Owner Drawings',
    module: 'Cash',
    packId: 'base',
    description: 'Withdraw personal profit from business cash/bank without lowering sales profit, and deposit returned cash back into the business drawer.',
    dependsOn: [],
  },
  'settings.business_profile': {
    key: 'settings.business_profile',
    name: 'Store Info & Invoice Settings',
    shortName: 'Store Profile',
    module: 'Settings',
    packId: 'base',
    description: 'Configure shop name, address, phone, currency, NTN/Tax ID, and invoice footer/terms.',
    dependsOn: [],
  },
  'platform.command_palette': {
    key: 'platform.command_palette',
    name: 'Quick Search & Command Palette',
    shortName: 'Command Palette',
    module: 'Platform',
    packId: 'base',
    description: 'Global Topbar search and Cmd/Ctrl+K quick navigation palette.',
    dependsOn: [],
  },

  // ---- Add-On Pack 1: POS Pro Tools (2) ----
  'pos.parked_bills': {
    key: 'pos.parked_bills',
    name: 'Parked / Held Bills (F6)',
    shortName: 'Parked Bills',
    module: 'POS',
    packId: 'pack_pos_pro',
    description: 'Park multiple in-progress POS carts and swap or resume customers effortlessly.',
    dependsOn: ['pos.checkout'],
  },
  'pos.barcode_scanner': {
    key: 'pos.barcode_scanner',
    name: 'Camera & USB Barcode Scanner',
    shortName: 'Barcode Scanner',
    module: 'POS',
    packId: 'pack_pos_pro',
    description: 'Scan SKU barcodes and 15-digit IMEIs using device camera (Alt+C) or USB hardware scanner.',
    dependsOn: ['pos.checkout'],
  },

  // ---- Add-On Pack 2: Dealers & Khata (4) ----
  'dealers.directory': {
    key: 'dealers.directory',
    name: 'Dealers Directory & Profiles',
    shortName: 'Dealers',
    module: 'Dealers',
    packId: 'pack_dealer_khata',
    description: 'Maintain wholesale dealer contacts, cities, notes, and quick preview drawers.',
    dependsOn: [],
  },
  'dealers.credit_ledger': {
    key: 'dealers.credit_ledger',
    name: 'Dealer Khata Ledger & Credit Limits',
    shortName: 'Credit Khata',
    module: 'Dealers',
    packId: 'pack_dealer_khata',
    description: 'Track running dealer balances, Baqi credit sales, credit limits, and Credit Policy settings.',
    dependsOn: ['dealers.directory'],
  },
  'dealers.cash_loans': {
    key: 'dealers.cash_loans',
    name: 'Dealer Cash Loans (Udhaar)',
    shortName: 'Cash Loans',
    module: 'Dealers',
    packId: 'pack_dealer_khata',
    description: 'Disburse direct cash/bank loans to dealers, track due dates, and reverse loan entries.',
    dependsOn: ['dealers.credit_ledger'],
  },
  'dealers.whatsapp_statements': {
    key: 'dealers.whatsapp_statements',
    name: 'WhatsApp & Printable Statements',
    shortName: 'Statements',
    module: 'Dealers',
    packId: 'pack_dealer_khata',
    description: 'Share formatted Khata balance reminders via WhatsApp and print formal dealer statements.',
    dependsOn: ['dealers.credit_ledger'],
  },

  // ---- Add-On Pack 3: Serialized Phones & IMEI (2) ----
  'mobiles.imei_inventory': {
    key: 'mobiles.imei_inventory',
    name: 'Mobile Phones & IMEI Inventory',
    shortName: 'IMEI Phones',
    module: 'Mobiles',
    packId: 'pack_serialized_mobiles',
    description: 'Manage individual IMEI phone units with PTA status, battery health, color, storage, and POS lookup.',
    dependsOn: [],
  },
  'mobiles.lot_qr_intake': {
    key: 'mobiles.lot_qr_intake',
    name: 'Batch Phone Lot & QR Intake',
    shortName: 'Lot QR Intake',
    module: 'Mobiles',
    packId: 'pack_serialized_mobiles',
    description: 'Batch-register incoming phone lots with sequential IMEI scanning and auto-generated lot numbers.',
    dependsOn: ['mobiles.imei_inventory'],
  },

  // ---- Add-On Pack 4: Warehouse & Accessories (8) ----
  'inventory.products_catalog': {
    key: 'inventory.products_catalog',
    name: 'Products Catalog Engine',
    shortName: 'Products Catalog',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Manage quantity-based SKUs, barcodes, pricing, quick restock, and POS billing.',
    dependsOn: [],
  },
  'inventory.accessories': {
    key: 'inventory.accessories',
    name: 'Mobile Accessories Stock',
    shortName: 'Accessories',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Enable mobile accessories catalog (cables, chargers, handsfree, power banks, covers, protectors).',
    dependsOn: ['inventory.products_catalog'],
  },
  'inventory.spare_parts': {
    key: 'inventory.spare_parts',
    name: 'Mobile Spare Parts Stock',
    shortName: 'Spare Parts',
    module: 'Inventory',
    packId: 'pack_spare_parts',
    description: 'Enable mobile repairing spare parts catalog (LCD panels, batteries, charging strips, back glass, tools).',
    dependsOn: [],
  },
  'inventory.wholesale_packaging': {
    key: 'inventory.wholesale_packaging',
    name: 'Wholesale Dozen & Carton Pricing',
    shortName: 'Dozen / Carton',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Configure Dozen and Carton bundle prices and sell in 1 Pc / 1 Doz / 1 Ctn units in POS.',
    dependsOn: ['inventory.products_catalog'],
  },
  'inventory.racks_shelves': {
    key: 'inventory.racks_shelves',
    name: 'Warehouse Racks & Shelves',
    shortName: 'Racks & Shelves',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Organize inventory across physical racks and shelves with per-rack quantity visibility.',
    dependsOn: [],
  },
  'inventory.stock_movements': {
    key: 'inventory.stock_movements',
    name: 'Rack-to-Rack Stock Transfers',
    shortName: 'Stock Transfers',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Move stock quantities between warehouse racks with full movement history logs.',
    dependsOn: ['inventory.products_catalog', 'inventory.racks_shelves'],
  },
  'inventory.stock_adjustments': {
    key: 'inventory.stock_adjustments',
    name: 'Stock Count Adjustments',
    shortName: 'Stock Adjustments',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Record damaged, missing, or count-correction stock adjustments with reason codes.',
    dependsOn: ['inventory.products_catalog'],
  },
  'inventory.low_stock_alerts': {
    key: 'inventory.low_stock_alerts',
    name: 'Low Stock Alerts & Drawer',
    shortName: 'Low Stock Alerts',
    module: 'Inventory',
    packId: 'pack_warehouse_stock',
    description: 'Monitor products below minimum stock thresholds via Topbar drawer and Dashboard widgets.',
    dependsOn: ['inventory.products_catalog'],
  },
  'catalog.categories_brands': {
    key: 'catalog.categories_brands',
    name: 'Categories & Brands Management',
    shortName: 'Categories & Brands',
    module: 'Catalog',
    packId: 'pack_warehouse_stock',
    description: 'Create and organize product categories and brands across the catalog.',
    dependsOn: [],
  },

  // ---- Add-On Pack 5: Reports & Analytics (4) ----
  'reports.sales_summary': {
    key: 'reports.sales_summary',
    name: 'Sales Summary & Top Products Report',
    shortName: 'Sales Report',
    module: 'Reports',
    packId: 'pack_reports_analytics',
    description: 'Revenue, collected cash, pending dues, top-selling products, and printable reports.',
    dependsOn: [],
  },
  'reports.receivables_aging': {
    key: 'reports.receivables_aging',
    name: 'Receivables Aging Report',
    shortName: 'Aging Report',
    module: 'Reports',
    packId: 'pack_reports_analytics',
    description: 'Breakdown of dealer Baqi receivables into 0-30 day and 30+ day overdue buckets.',
    dependsOn: ['dealers.credit_ledger'],
  },
  'reports.stock_valuation': {
    key: 'reports.stock_valuation',
    name: 'Stock Valuation & Projected Profit',
    shortName: 'Stock Valuation',
    module: 'Reports',
    packId: 'pack_reports_analytics',
    description: 'Total inventory cost value, retail value, and projected profit margin per SKU.',
    dependsOn: ['inventory.products_catalog'],
  },
  'reports.staff_performance': {
    key: 'reports.staff_performance',
    name: 'Staff Performance Report',
    shortName: 'Staff Report',
    module: 'Reports',
    packId: 'pack_reports_analytics',
    description: 'Per-employee bill counts, sales volume, and cash collection metrics.',
    dependsOn: ['admin.staff_management'],
  },

  // ---- Add-On Pack 6: Expense Management (1) ----
  'expenses.management': {
    key: 'expenses.management',
    name: 'Standalone Expenses & Daily Closing Expenses',
    shortName: 'Expenses',
    module: 'Expenses',
    packId: 'pack_expense_management',
    description: 'Manage shop expenses (utility bills, Wi-Fi, food/tea, rent, salaries) and show cash expense deduction inside Daily Closing & Net Profit.',
    dependsOn: [],
  },

  // ---- Add-On Pack 7: Team & Governance (3) ----
  'admin.staff_management': {
    key: 'admin.staff_management',
    name: 'Staff Directory, Invites & Roles',
    shortName: 'Staff & Roles',
    module: 'Team',
    packId: 'pack_team_governance',
    description: 'Invite employees, assign Owner/Manager/Worker roles, and customize per-user permission overrides.',
    dependsOn: [],
  },
  'admin.audit_log': {
    key: 'admin.audit_log',
    name: 'Activity & Audit Trail',
    shortName: 'Audit Log',
    module: 'Team',
    packId: 'pack_team_governance',
    description: 'Immutable chronological record of sales, reversals, stock edits, settings, and admin changes.',
    dependsOn: [],
  },
  'admin.notifications': {
    key: 'admin.notifications',
    name: 'Alerts & Notifications Center',
    shortName: 'Notifications',
    module: 'Team',
    packId: 'pack_team_governance',
    description: 'Topbar notification bell and full notifications center for operational alerts.',
    dependsOn: [],
  },

  // ---- Add-On Pack 7: Cloud & Enterprise Ops (4) ----
  'platform.offline_sync': {
    key: 'platform.offline_sync',
    name: 'Offline Queue & Cloud Sync Outbox',
    shortName: 'Offline Sync',
    module: 'Platform',
    packId: 'pack_cloud_enterprise',
    description: 'Queue POS sales offline when disconnected, manage retry outbox, and configure backend sync.',
    dependsOn: [],
  },
  'platform.integrity_audit': {
    key: 'platform.integrity_audit',
    name: 'Financial Integrity Audit',
    shortName: 'Integrity Audit',
    module: 'Platform',
    packId: 'pack_cloud_enterprise',
    description: 'Verify ledger math, payment allocations, stock consistency, and duplicate protection health.',
    dependsOn: [],
  },
  'platform.multi_shop': {
    key: 'platform.multi_shop',
    name: 'Multi-Shop Workspace Switching',
    shortName: 'Multi-Shop',
    module: 'Platform',
    packId: 'pack_cloud_enterprise',
    description: 'Create additional shop branches and switch workspaces from the Topbar menu.',
    dependsOn: [],
  },
  'platform.data_tools': {
    key: 'platform.data_tools',
    name: 'Workspace Data & Reset Tools',
    shortName: 'Data Tools',
    module: 'Platform',
    packId: 'pack_cloud_enterprise',
    description: 'Reset shop transactions to zero, load demo sample data, or run local stress benchmarks.',
    dependsOn: [],
  },

  // ---- Add-On Pack 9: Thermal Receipt Printer (1) ----
  'pos.thermal_printer': {
    key: 'pos.thermal_printer',
    name: 'Direct Thermal Receipt Printer (80mm/58mm)',
    shortName: 'Thermal Printer',
    module: 'POS',
    packId: 'pack_thermal_printing',
    description: 'Silent direct thermal receipt printing via local Printer Service & IndexedDB queue (Black Copper 87AC / 80mm / 58mm).',
    dependsOn: ['pos.invoice_printing'],
  },
};

export const ALL_FEATURE_KEYS: readonly FeatureKey[] = Object.keys(
  FEATURE_DEFINITIONS
) as FeatureKey[];

export const VISIBLE_FEATURE_KEYS: readonly FeatureKey[] = ALL_FEATURE_KEYS.filter(
  (key) => !HIDDEN_FEATURE_SET.has(key)
);

export const PACK_FEATURE_KEYS: Record<FeaturePlanBucket, FeatureKey[]> = (() => {
  const map: Record<FeaturePlanBucket, FeatureKey[]> = {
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
    pack_thermal_printing: [],
  };
  for (const key of ALL_FEATURE_KEYS) {
    const def = FEATURE_DEFINITIONS[key];
    map[def.packId].push(key);
  }
  return map;
})();

const VALID_PACK_SET = new Set<string>(ALL_ADDON_PACK_IDS);
const VALID_FEATURE_SET = new Set<string>(ALL_FEATURE_KEYS);

export function createDefaultTenantFeatureConfig(): TenantFeatureConfig {
  return {
    plan: 'base',
    enabledPacks: [...VISIBLE_ADDON_PACK_IDS],
    overrides: {},
  };
}

export const DEFAULT_TENANT_FEATURE_CONFIG: TenantFeatureConfig =
  createDefaultTenantFeatureConfig();

/**
 * Normalizes any persisted or incoming JSON config into a strictly valid TenantFeatureConfig.
 * Hidden packs/features (Mobile Spare Parts & Thermal Printer) are always stripped.
 */
export function normalizeTenantFeatureConfig(raw: unknown): TenantFeatureConfig {
  if (!raw || typeof raw !== 'object') {
    return createDefaultTenantFeatureConfig();
  }

  const obj = raw as Record<string, unknown>;
  const enabledPacks: AddonPackId[] = Array.isArray(obj.enabledPacks)
    ? Array.from(
        new Set(
          obj.enabledPacks.filter(
            (id): id is AddonPackId =>
              typeof id === 'string' && VALID_PACK_SET.has(id) && !HIDDEN_PACK_SET.has(id)
          )
        )
      )
    : [...VISIBLE_ADDON_PACK_IDS];

  const overrides: Partial<Record<FeatureKey, boolean>> = {};
  if (obj.overrides && typeof obj.overrides === 'object' && !Array.isArray(obj.overrides)) {
    for (const [k, v] of Object.entries(obj.overrides as Record<string, unknown>)) {
      if (VALID_FEATURE_SET.has(k) && !HIDDEN_FEATURE_SET.has(k) && typeof v === 'boolean') {
        overrides[k as FeatureKey] = v;
      }
    }
  }

  return {
    plan: 'base',
    enabledPacks,
    overrides,
  };
}

/**
 * Pure, deterministic resolver for all 38 discovered features.
 * Evaluation order:
 * 1. Direct state:
 *    - override === false -> disabled ('disabled_by_admin')
 *    - override === true  -> enabled ('admin_override_enabled')
 *    - packId === 'base'  -> enabled ('base_plan')
 *    - packId in enabledPacks -> enabled ('pack_included')
 *    - otherwise -> locked ('upgrade_required', requiredPackId = def.packId)
 * 2. Iterative dependency cascade:
 *    - If an enabled feature depends on a disabled feature -> disabled ('dependency_disabled')
 *    - If an enabled feature depends on a locked feature -> locked ('dependency_locked', requiredPackId inherited)
 *    - If a locked feature has a disabled parent dependency -> stays disabled ('dependency_disabled')
 */
export function resolveTenantFeatures(
  rawConfig?: TenantFeatureConfig | null
): ResolvedFeatureMap {
  const config = normalizeTenantFeatureConfig(rawConfig);
  const activePackSet = new Set<AddonPackId>(config.enabledPacks);

  const resolved = {} as ResolvedFeatureMap;

  // Step 1: Direct entitlement + explicit admin override (hidden features always disabled)
  for (const key of ALL_FEATURE_KEYS) {
    const def = FEATURE_DEFINITIONS[key];
    if (HIDDEN_FEATURE_SET.has(key)) {
      resolved[key] = {
        key,
        state: 'disabled',
        reason: 'disabled_by_admin',
        packId: def.packId,
        override: false,
      };
      continue;
    }

    const override = config.overrides[key];

    if (override === false) {
      resolved[key] = {
        key,
        state: 'disabled',
        reason: 'disabled_by_admin',
        packId: def.packId,
        override: false,
      };
    } else if (override === true) {
      resolved[key] = {
        key,
        state: 'enabled',
        reason: 'admin_override_enabled',
        packId: def.packId,
        override: true,
      };
    } else if (def.packId === 'base') {
      resolved[key] = {
        key,
        state: 'enabled',
        reason: 'base_plan',
        packId: 'base',
      };
    } else if (activePackSet.has(def.packId)) {
      resolved[key] = {
        key,
        state: 'enabled',
        reason: 'pack_included',
        packId: def.packId,
      };
    } else {
      resolved[key] = {
        key,
        state: 'locked',
        reason: 'upgrade_required',
        packId: def.packId,
        requiredPackId: def.packId,
      };
    }
  }

  // Allow Spare-Parts-only tenants to access the shared products catalog engine
  if (
    resolved['inventory.spare_parts']?.state === 'enabled' &&
    resolved['inventory.products_catalog']?.state === 'locked'
  ) {
    resolved['inventory.products_catalog'] = {
      key: 'inventory.products_catalog',
      state: 'enabled',
      reason: 'pack_included',
      packId: 'pack_warehouse_stock',
    };
  }

  // Step 2: Iterative dependency cascade until fixed point
  let changed = true;
  let guard = 0;
  while (changed && guard < ALL_FEATURE_KEYS.length + 2) {
    changed = false;
    guard += 1;

    for (const key of ALL_FEATURE_KEYS) {
      const def = FEATURE_DEFINITIONS[key];
      if (def.dependsOn.length === 0) continue;

      const current = resolved[key];
      // Explicitly admin-disabled already has highest precedence
      if (current.state === 'disabled' && current.reason === 'disabled_by_admin') {
        continue;
      }

      let disabledParent: FeatureKey | undefined;
      let lockedParent: ResolvedFeatureEntry | undefined;

      for (const depKey of def.dependsOn) {
        const dep = resolved[depKey];
        if (dep.state === 'disabled') {
          disabledParent = depKey;
          break;
        }
        if (dep.state === 'locked' && !lockedParent) {
          lockedParent = dep;
        }
      }

      if (disabledParent) {
        if (
          current.state !== 'disabled' ||
          current.blockedByDependency !== disabledParent
        ) {
          resolved[key] = {
            ...current,
            state: 'disabled',
            reason: 'dependency_disabled',
            blockedByDependency: disabledParent,
            requiredPackId: undefined,
          };
          changed = true;
        }
      } else if (lockedParent && current.state === 'enabled') {
        const reqPack =
          lockedParent.requiredPackId ||
          (lockedParent.packId !== 'base' ? lockedParent.packId : undefined);
        resolved[key] = {
          ...current,
          state: 'locked',
          reason: 'dependency_locked',
          blockedByDependency: lockedParent.key,
          requiredPackId: reqPack,
        };
        changed = true;
      }
    }
  }

  return resolved;
}

export const DEFAULT_RESOLVED_FEATURES: ResolvedFeatureMap = resolveTenantFeatures(
  DEFAULT_TENANT_FEATURE_CONFIG
);

export function getFeatureDependents(targetKey: FeatureKey): FeatureKey[] {
  return ALL_FEATURE_KEYS.filter((k) =>
    FEATURE_DEFINITIONS[k].dependsOn.includes(targetKey)
  );
}

/**
 * Evaluates a set of features with ANY semantics (e.g., a multi-tab page like /reports
 * or /catalog/categories is accessible if at least one of its features is enabled;
 * if none are enabled, locked takes precedence over disabled so users see the upgrade prompt).
 */
export function evaluateAnyFeatureAccess(
  keys: readonly FeatureKey[],
  resolved: ResolvedFeatureMap
): {
  state: FeatureAccessState;
  primaryEntry?: ResolvedFeatureEntry;
} {
  if (keys.length === 0) {
    return { state: 'enabled' };
  }

  let firstLocked: ResolvedFeatureEntry | undefined;
  let firstDisabled: ResolvedFeatureEntry | undefined;

  for (const key of keys) {
    const entry = resolved[key];
    if (!entry) continue;
    if (entry.state === 'enabled') {
      return { state: 'enabled', primaryEntry: entry };
    }
    if (entry.state === 'locked' && !firstLocked) {
      firstLocked = entry;
    }
    if (entry.state === 'disabled' && !firstDisabled) {
      firstDisabled = entry;
    }
  }

  if (firstLocked) {
    return { state: 'locked', primaryEntry: firstLocked };
  }
  return { state: 'disabled', primaryEntry: firstDisabled };
}

export interface RouteFeatureRule {
  path: string;
  matchPrefix?: boolean;
  /** Route is accessible if ANY of these features is enabled. Empty = always accessible. */
  anyOf: FeatureKey[];
  label: string;
}

export const ROUTE_FEATURE_RULES: readonly RouteFeatureRule[] = [
  { path: '/dashboard', anyOf: ['dashboard.overview'], label: 'Dashboard' },
  { path: '/sales/new', anyOf: ['pos.checkout'], label: 'New Sale (POS)' },
  { path: '/sales', anyOf: ['sales.history'], label: 'Sales History' },
  { path: '/payments', anyOf: ['payments.receipts'], label: 'Payments' },
  { path: '/expenses', anyOf: ['expenses.management'], label: 'Expense Management' },
  {
    path: '/cash-register',
    anyOf: ['payments.receipts', 'dashboard.overview'],
    label: 'Daily Opening & Closing',
  },
  {
    path: '/dealers/',
    matchPrefix: true,
    anyOf: ['dealers.directory'],
    label: 'Dealer Profile & Ledger',
  },
  { path: '/dealers', anyOf: ['dealers.directory'], label: 'Dealers' },
  {
    path: '/inventory/mobiles',
    anyOf: ['mobiles.imei_inventory'],
    label: 'Mobile Phones & IMEI',
  },
  {
    path: '/inventory/movements',
    anyOf: ['inventory.stock_movements'],
    label: 'Stock Movements',
  },
  {
    path: '/inventory/adjustments',
    anyOf: ['inventory.stock_adjustments'],
    label: 'Stock Adjustments',
  },
  {
    path: '/inventory',
    anyOf: ['inventory.racks_shelves'],
    label: 'Racks & Inventory',
  },
  {
    path: '/products',
    anyOf: ['inventory.products_catalog'],
    label: 'Products & Accessories',
  },
  {
    path: '/catalog/categories',
    anyOf: ['catalog.categories_brands', 'inventory.racks_shelves'],
    label: 'Categories & Brands',
  },
  {
    path: '/catalog/brands',
    anyOf: ['catalog.categories_brands', 'inventory.racks_shelves'],
    label: 'Brands',
  },
  {
    path: '/catalog/shelves',
    anyOf: ['inventory.racks_shelves', 'catalog.categories_brands'],
    label: 'Racks & Shelves',
  },
  {
    path: '/reports',
    anyOf: [
      'reports.sales_summary',
      'reports.receivables_aging',
      'reports.stock_valuation',
      'reports.staff_performance',
    ],
    label: 'Reports Hub',
  },
  { path: '/employees', anyOf: ['admin.staff_management'], label: 'Staff Management' },
  { path: '/roles', anyOf: ['admin.staff_management'], label: 'Roles & Permissions' },
  { path: '/audit-log', anyOf: ['admin.audit_log'], label: 'Audit Log' },
  { path: '/notifications', anyOf: ['admin.notifications'], label: 'Notifications' },
  // Settings page always remains accessible so tenants can view their active Modules & Plans
  { path: '/settings', anyOf: [], label: 'Settings' },
];

const ROUTE_ALIASES: Record<string, string> = {
  '/': '/dashboard',
  '/movements': '/inventory/movements',
  '/adjustments': '/inventory/adjustments',
  '/stock-adjustments': '/inventory/adjustments',
  '/catalog': '/catalog/categories',
  '/categories-brands': '/catalog/categories',
};

export function evaluateRouteAccess(
  pathname: string,
  resolved: ResolvedFeatureMap
): {
  state: FeatureAccessState;
  rule?: RouteFeatureRule;
  primaryEntry?: ResolvedFeatureEntry;
} {
  const trimmed = pathname.split('?')[0] || '/';
  const normalized = trimmed.startsWith('/settings')
    ? '/settings'
    : ROUTE_ALIASES[trimmed] || trimmed;
  for (const rule of ROUTE_FEATURE_RULES) {
    const matched = rule.matchPrefix
      ? normalized.startsWith(rule.path) && normalized.length > rule.path.length
      : normalized === rule.path;
    if (matched) {
      if (rule.anyOf.length === 0) {
        return { state: 'enabled', rule };
      }
      const evaluation = evaluateAnyFeatureAccess(rule.anyOf, resolved);
      return {
        state: evaluation.state,
        rule,
        primaryEntry: evaluation.primaryEntry,
      };
    }
  }
  return { state: 'enabled' };
}

const PREFERRED_LANDING_ORDER: readonly string[] = [
  '/dashboard',
  '/sales/new',
  '/sales',
  '/payments',
  '/dealers',
  '/inventory/mobiles',
  '/products',
  '/inventory',
  '/expenses',
  '/reports',
  '/settings',
];

export function getFirstAccessibleRoute(resolved: ResolvedFeatureMap): string {
  for (const route of PREFERRED_LANDING_ORDER) {
    const access = evaluateRouteAccess(route, resolved);
    if (access.state === 'enabled') {
      return route;
    }
  }
  return '/settings';
}

export function summarizeResolvedFeatures(resolved: ResolvedFeatureMap): {
  total: number;
  enabled: number;
  disabled: number;
  locked: number;
} {
  let enabled = 0;
  let disabled = 0;
  let locked = 0;
  for (const key of VISIBLE_FEATURE_KEYS) {
    const state = resolved[key]?.state;
    if (state === 'enabled') enabled += 1;
    else if (state === 'disabled') disabled += 1;
    else if (state === 'locked') locked += 1;
  }
  return { total: VISIBLE_FEATURE_KEYS.length, enabled, disabled, locked };
}

export interface CatalogModuleLabel {
  title: string;
  stockTitle: string;
  shortTitle: string;
  hasAccessories: boolean;
  hasSpareParts: boolean;
}

export function getCatalogModuleLabel(
  resolved: ResolvedFeatureMap | null | undefined
): CatalogModuleLabel {
  const hasAccessories = resolved ? resolved['inventory.accessories']?.state === 'enabled' : true;
  const hasSpareParts = resolved ? resolved['inventory.spare_parts']?.state === 'enabled' : false;

  if (hasAccessories && hasSpareParts) {
    return {
      title: 'Accessories & Spare Parts',
      stockTitle: 'Accessories & Spare Parts',
      shortTitle: 'Accessories / Parts',
      hasAccessories: true,
      hasSpareParts: true,
    };
  }
  if (hasSpareParts && !hasAccessories) {
    return {
      title: 'Spare Parts',
      stockTitle: 'Spare Parts Stock',
      shortTitle: 'Spare Parts',
      hasAccessories: false,
      hasSpareParts: true,
    };
  }
  return {
    title: 'Accessories',
    stockTitle: 'Accessories Stock',
    shortTitle: 'Accessories',
    hasAccessories: true,
    hasSpareParts: false,
  };
}
