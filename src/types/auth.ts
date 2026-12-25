export type UserRole = 'owner' | 'manager' | 'sales_worker';

export interface UserPermissionOverrides {
  canReceivePayments?: boolean;
  canAdjustInventory?: boolean;
  canViewProfit?: boolean;
  canOverrideCreditLimit?: boolean;
  canDeleteOrReverse?: boolean;
}

export interface User {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'active' | 'inactive';
  joinedDate: string;
  avatarInitials: string;
  password?: string;
  permissionOverrides?: UserPermissionOverrides;
}

export type ApiErrorCategory =
  | 'validation'
  | 'auth'
  | 'permission'
  | 'feature_restricted'
  | 'not_found'
  | 'rate_limit'
  | 'server'
  | 'timeout'
  | 'network'
  | 'invalid_url';

export interface SyncOutboxOperation {
  opId: string;
  idempotencyKey: string;
  entityType:
    | 'sale'
    | 'payment'
    | 'loan'
    | 'supplier_purchase'
    | 'supplier_payment'
    | 'mobile_lot'
    | 'reversal'
    | 'dealer'
    | 'product'
    | 'category'
    | 'brand'
    | 'shelf'
    | 'stock'
    | 'employee'
    | 'audit'
    | 'daily_register'
    | 'expense'
    | 'owner_capital'
    | 'settings';
  action: 'create' | 'update' | 'delete' | 'batch_create' | 'reverse' | 'move' | 'adjust' | 'restock';
  summary: string;
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  retryCount: number;
  lastError?: string;
  httpStatus?: number;
  errorCategory?: ApiErrorCategory;
  retryable?: boolean;
  retryAfterMs?: number;
  syncedAt?: string;
}

export interface ShopSummary {
  membershipId: string;
  shopId: string;
  shopName: string;
  slug: string;
  role: UserRole;
  permissionOverrides?: UserPermissionOverrides;
  currency: string;
}

export interface ShopInvitation {
  id: string;
  shopId: string;
  shopName?: string;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  permissionOverrides?: UserPermissionOverrides;
  status: 'pending' | 'accepted' | 'revoked';
  expiresAt: string;
  createdAt: string;
}

export interface AuthServerConfig {
  authMode: 'password';
  databaseConfigured: boolean;
  multiShopEnabled: boolean;
}

export interface BackendConnectionConfig {
  mode: 'local' | 'hybrid';
  apiBaseUrl: string;
  autoSyncOnReconnect: boolean;
  lastSyncedAt?: string;
  lastHealthCheckAt?: string;
  lastHealthStatus?: 'healthy' | 'unreachable' | 'unconfigured';
}
