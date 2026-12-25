import {
  AddonPackDefinition,
  AddonPackId,
  ApiErrorCategory,
  AppNotification,
  AuditLog,
  AuthServerConfig,
  BackendConnectionConfig,
  Brand,
  BusinessSettings,
  Category,
  CreditPolicySettings,
  DailyRegister,
  Dealer,
  DealerLoan,
  Expense,
  FeatureDefinition,
  FeatureKey,
  FinancialIntegrityReport,
  InventoryLocation,
  MobileUnit,
  OwnerCapitalEntry,
  Payment,
  Product,
  ResolvedFeatureMap,
  Sale,
  Shelf,
  ShopInvitation,
  ShopSummary,
  StockAdjustment,
  StockMovement,
  SupplierPayment,
  SupplierPurchase,
  SyncOutboxOperation,
  TenantFeatureConfig,
  User,
  UserPermissionOverrides,
  UserRole,
} from '../types';

const CONFIG_STORAGE_KEY = 'munshi_backend_config_v1';
const CLOUD_TOKEN_STORAGE_KEY = 'munshi_cloud_api_token_v1';
const CLOUD_SHOP_ID_STORAGE_KEY = 'munshi_cloud_active_shop_id_v1';

function readBrowserStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(key);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

function writeBrowserStorage(key: string, value: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (value && value.trim().length > 0) {
      window.localStorage.setItem(key, value.trim());
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

// Restored across browser refreshes; cleared explicitly on Sign Out or HTTP 401
let runtimeApiBearerToken: string | null = readBrowserStorage(CLOUD_TOKEN_STORAGE_KEY);
let runtimeActiveShopId: string | null = readBrowserStorage(CLOUD_SHOP_ID_STORAGE_KEY);
let runtimePlatformAdminKey: string | null = null;

export interface ClassifiedApiError {
  httpStatus?: number;
  errorCategory: ApiErrorCategory;
  retryable: boolean;
  retryAfterMs?: number;
  message: string;
}

export interface AuthSessionResponse {
  token: string;
  user: User;
  activeShop: ShopSummary | null;
  shops: ShopSummary[];
  pendingInvitations: ShopInvitation[];
  featureConfig?: TenantFeatureConfig;
  resolvedFeatures?: ResolvedFeatureMap;
  isPlatformAdmin?: boolean;
}

export interface WorkspaceMutationResponse {
  token: string;
  activeShop: ShopSummary | null;
  shops: ShopSummary[];
  pendingInvitations: ShopInvitation[];
  featureConfig?: TenantFeatureConfig;
  resolvedFeatures?: ResolvedFeatureMap;
  isPlatformAdmin?: boolean;
}

export interface BootstrapSnapshotResponse {
  shopId: string;
  featureConfig?: TenantFeatureConfig;
  resolvedFeatures?: ResolvedFeatureMap;
  isPlatformAdmin?: boolean;
  businessSettings: BusinessSettings;
  creditPolicy: CreditPolicySettings;
  dealers: Dealer[];
  categories: Category[];
  brands: Brand[];
  shelves: Shelf[];
  products: Product[];
  inventoryLocations: InventoryLocation[];
  mobileUnits: MobileUnit[];
  sales: Sale[];
  payments: Payment[];
  dealerLoans: DealerLoan[];
  supplierPurchases?: SupplierPurchase[];
  supplierPayments?: SupplierPayment[];
  expenses?: Expense[];
  ownerCapitalEntries?: OwnerCapitalEntry[];
  stockMovements: StockMovement[];
  stockAdjustments: StockAdjustment[];
  auditLogs: AuditLog[];
  notifications: AppNotification[];
  users: User[];
  invitations: ShopInvitation[];
  dailyRegisters?: DailyRegister[];
  canViewProfit: boolean;
  bootstrapMeta?: { historyDays: number; truncated: boolean };
}

export interface ShopFeaturesResponse {
  shopId: string;
  shopName: string;
  config: TenantFeatureConfig;
  resolved: ResolvedFeatureMap;
  summary: { total: number; enabled: number; disabled: number; locked: number };
  packs: Record<AddonPackId, AddonPackDefinition>;
  definitions: Record<FeatureKey, FeatureDefinition>;
  isPlatformAdmin: boolean;
}

export interface PlatformShopOwnerSummary {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
}

export interface PlatformShopFeatureItem {
  shopId: string;
  shopName: string;
  slug: string;
  tagline?: string;
  logoUrl?: string | null;
  address?: string;
  phone?: string;
  email: string;
  currency: string;
  ntn?: string;
  taxNumber?: string;
  invoiceFooterText?: string;
  termsConditions?: string;
  creditPolicy?: CreditPolicySettings;
  status: string;
  createdAt: string;
  updatedAt?: string;
  config: TenantFeatureConfig;
  resolved: ResolvedFeatureMap;
  summary: { total: number; enabled: number; disabled: number; locked: number };
  owners?: PlatformShopOwnerSummary[];
  staffCount?: number;
  dealerCount?: number;
  availableMobileCount?: number;
  thisMonthSales?: number;
  thisMonthCashCollected?: number;
  thisMonthExpenses?: number;
  thisMonthOutstanding?: number;
  thisMonthInvoices?: number;
  allTimeSales?: number;
  allTimeInvoices?: number;
}

export interface PlatformAuthStatusResponse {
  databaseConfigured: boolean;
  hasSuperAdmin: boolean;
  canClaimInitialAdmin: boolean;
  envAdminsConfigured: boolean;
  recoveryKeyConfigured?: boolean;
}

export interface PlatformAuthSessionResponse {
  token: string;
  user: User;
  isPlatformAdmin: boolean;
}

export type PlatformAnalyticsPeriod =
  | 'today'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_6_months'
  | 'all_time';

export interface PlatformMonthlySeriesPoint {
  monthKey: string;
  label: string;
  grossSales: number;
  cashCollected: number;
  expenses?: number;
  netCashFlow?: number;
  outstanding?: number;
  invoiceCount: number;
  activeShops?: number;
}

export interface PlatformOverviewResponse {
  period: PlatformAnalyticsPeriod;
  periodLabel: string;
  allowBranchManagement?: boolean;
  kpis: {
    totalShops: number;
    activeShops: number;
    suspendedShops: number;
    periodGrossSales: number;
    periodCashCollected: number;
    periodOutstanding: number;
    periodExpenses?: number;
    periodNetCashFlow?: number;
    collectionRate?: number;
    periodInvoiceCount: number;
    allTimeGrossSales: number;
    totalDealers: number;
    totalStaff: number;
    totalProducts: number;
    totalAvailableMobiles?: number;
    accessoriesCost?: number;
    phonesCost?: number;
    totalStockCost?: number;
  };
  monthlySeries: PlatformMonthlySeriesPoint[];
  topShops: Array<{
    shopId: string;
    shopName: string;
    slug: string;
    logoUrl: string | null;
    currency: string;
    status: string;
    periodSales: number;
    periodCashCollected?: number;
    periodExpenses?: number;
    periodNetCashFlow?: number;
    periodOutstanding?: number;
    periodInvoices: number;
    allTimeSales: number;
    allTimeInvoices: number;
    staffCount?: number;
    dealerCount?: number;
    productCount?: number;
    availableMobileCount?: number;
    accessoriesCost?: number;
    phonesCost?: number;
    totalStockCost?: number;
    enabledPacksCount: number;
    enabledFeaturesCount: number;
    totalFeaturesCount: number;
    createdAt: string;
  }>;
}

export interface PlatformShopMember {
  membershipId: string;
  userId: string;
  role: UserRole;
  status: 'active' | 'inactive';
  joinedAt: string;
  name: string;
  email: string;
  phone: string;
  username: string;
}

export interface PlatformShopDetailResponse {
  shop: PlatformShopFeatureItem & { productCount: number };
  members: PlatformShopMember[];
  monthlySales: PlatformMonthlySeriesPoint[];
}

export interface PlatformSalesAnalyticsResponse {
  period: PlatformAnalyticsPeriod;
  periodLabel: string;
  allowBranchManagement?: boolean;
  shopId: string | null;
  totals: {
    grossSales: number;
    cashCollected: number;
    expenses?: number;
    netCashFlow?: number;
    collectionRate?: number;
    avgInvoiceValue?: number;
    outstanding: number;
    invoiceCount: number;
    reversedCount: number;
    accessoriesCost?: number;
    phonesCost?: number;
    totalStockCost?: number;
  };
  monthlySeries: PlatformMonthlySeriesPoint[];
  shopBreakdown: Array<{
    shopId: string;
    shopName: string;
    logoUrl: string | null;
    currency: string;
    status: string;
    grossSales: number;
    cashCollected: number;
    expenses?: number;
    netCashFlow?: number;
    collectionRate?: number;
    revenueSharePct?: number;
    outstanding: number;
    invoiceCount: number;
    avgInvoiceValue: number;
    reversedCount: number;
    reversedTotal: number;
    allTimeSales?: number;
    staffCount?: number;
    dealerCount?: number;
    productCount?: number;
    availableMobileCount?: number;
    accessoriesCost?: number;
    phonesCost?: number;
    totalStockCost?: number;
  }>;
}

export type PlatformOwnerProvisionPayload =
  | { mode: 'create'; name: string; email: string; phone?: string; password: string }
  | { mode: 'link'; email: string }
  | { mode: 'none' };

export interface CreatePlatformShopPayload {
  name: string;
  tagline?: string;
  logoUrl?: string | null;
  address?: string;
  phone?: string;
  email?: string;
  currency?: 'PKR' | 'USD' | 'AED' | 'SAR' | 'GBP';
  ntn?: string | null;
  taxNumber?: string | null;
  invoiceFooterText?: string;
  termsConditions?: string;
  status?: 'active' | 'suspended';
  creditPolicy?: Partial<CreditPolicySettings>;
  featureConfig?: {
    enabledPacks?: AddonPackId[];
    overrides?: Partial<Record<FeatureKey, boolean | null>>;
    resetToDefaults?: boolean;
  };
  owner?: PlatformOwnerProvisionPayload;
}

export interface UpdatePlatformShopPayload {
  name?: string;
  tagline?: string | null;
  logoUrl?: string | null;
  address?: string;
  phone?: string;
  email?: string;
  currency?: 'PKR' | 'USD' | 'AED' | 'SAR' | 'GBP';
  ntn?: string | null;
  taxNumber?: string | null;
  invoiceFooterText?: string;
  termsConditions?: string;
  status?: 'active' | 'suspended';
  creditPolicy?: Partial<CreditPolicySettings>;
  featureConfig?: {
    enabledPacks?: AddonPackId[];
    overrides?: Partial<Record<FeatureKey, boolean | null>>;
    resetToDefaults?: boolean;
  };
}

function getEnvVar(key: string): string {
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return (metaEnv?.[key] || '').trim();
}

export function setRuntimeApiToken(token: string | null): void {
  runtimeApiBearerToken = token && token.trim().length > 0 ? token.trim() : null;
  writeBrowserStorage(CLOUD_TOKEN_STORAGE_KEY, runtimeApiBearerToken);
}

export function getRuntimeApiToken(): string | null {
  return runtimeApiBearerToken;
}

export function setRuntimeShopId(shopId: string | null): void {
  runtimeActiveShopId = shopId && shopId.trim().length > 0 ? shopId.trim() : null;
  writeBrowserStorage(CLOUD_SHOP_ID_STORAGE_KEY, runtimeActiveShopId);
}

export function getRuntimeShopId(): string | null {
  return runtimeActiveShopId;
}

export function setRuntimePlatformAdminKey(key: string | null): void {
  runtimePlatformAdminKey = key && key.trim().length > 0 ? key.trim() : null;
}

export function getRuntimePlatformAdminKey(): string | null {
  return runtimePlatformAdminKey;
}

export function generateIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

/**
 * Strictly validates user-provided backend API URLs.
 * Empty string '' is valid and targets the built-in same-origin Express + Neon PostgreSQL API.
 * Otherwise allows https:// for production servers and http://localhost or http://127.0.0.1 for local development only.
 */
export function validateApiBaseUrl(rawUrl: string): { valid: boolean; normalizedUrl?: string; error?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: true, normalizedUrl: '' };
  }

  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

    if (!isHttps && !isLocalHttp) {
      return {
        valid: false,
        error: 'Only secure HTTPS URLs (or http://localhost for local testing) are allowed.',
      };
    }

    const normalized = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
    return { valid: true, normalizedUrl: normalized };
  } catch {
    return { valid: false, error: 'Invalid URL format. Leave blank for built-in server or include https://.' };
  }
}

export function resolveApiPrefix(apiBaseUrl?: string): string {
  const trimmed = (apiBaseUrl || '').trim();
  if (!trimmed) return '';
  const check = validateApiBaseUrl(trimmed);
  if (!check.valid || !check.normalizedUrl) return '';

  // If the app is served over HTTPS, ignore stale http://localhost URLs saved in localStorage
  // so browser mixed-content rules never block requests to the built-in same-origin server.
  if (typeof window !== 'undefined' && window.location?.protocol === 'https:') {
    try {
      const parsed = new URL(check.normalizedUrl);
      if (parsed.protocol === 'http:') {
        return '';
      }
    } catch {
      return '';
    }
  }

  return check.normalizedUrl;
}

/**
 * Parses an HTTP Retry-After header (seconds or HTTP-date) into bounded milliseconds.
 */
export function parseRetryAfterMs(headerVal?: string | null): number | undefined {
  if (!headerVal) return undefined;
  const trimmed = headerVal.trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(300_000, Math.round(seconds * 1000));
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) return Math.min(300_000, delta);
  }
  return undefined;
}

/**
 * Classifies HTTP error status codes into actionable, plain-English diagnostics
 * and separates retryable transient failures (429, 5xx) from non-retryable client errors (400/401/403/404).
 */
export function classifyHttpError(
  status: number,
  serverMessage?: string,
  retryAfterHeader?: string | null,
  endpoint?: string
): ClassifiedApiError {
  const cleanDetail = serverMessage
    ? serverMessage.replace(/[\r\n]+/g, ' ').trim().slice(0, 160)
    : '';
  const suffix = cleanDetail ? `: ${cleanDetail}` : '';

  if (status === 400 || status === 422) {
    return {
      httpStatus: status,
      errorCategory: 'validation',
      retryable: false,
      message: `Request rejected (${status})${suffix || '. Check the bill or record fields before retrying.'}`,
    };
  }
  if (status === 401) {
    const isLoginEndpoint =
      Boolean(endpoint && (
        endpoint.includes('/auth/login') ||
        endpoint.includes('/platform/auth/login') ||
        endpoint.includes('/auth/claim') ||
        endpoint.includes('/auth/replace') ||
        endpoint.includes('/auth/verify-otp')
      ));

    const isCredentialError =
      cleanDetail.toLowerCase().includes('password') ||
      cleanDetail.toLowerCase().includes('credential') ||
      cleanDetail.toLowerCase().includes('username') ||
      cleanDetail.toLowerCase().includes('invalid email') ||
      cleanDetail.toLowerCase().includes('no account found');

    if (isLoginEndpoint || isCredentialError) {
      return {
        httpStatus: status,
        errorCategory: 'auth',
        retryable: false,
        message: cleanDetail || 'Invalid email/username or password.',
      };
    }

    return {
      httpStatus: status,
      errorCategory: 'auth',
      retryable: false,
      message: `Session expired or invalid API token (401). Please sign in again.${suffix}`,
    };
  }
  if (status === 403) {
    return {
      httpStatus: status,
      errorCategory: 'permission',
      retryable: false,
      message: `Permission denied by server (403). Your role does not allow this action.${suffix}`,
    };
  }
  if (status === 404) {
    return {
      httpStatus: status,
      errorCategory: 'not_found',
      retryable: false,
      message: `API endpoint not found (404${endpoint ? ` at ${endpoint}` : ''}). Check your Backend API Base URL.`,
    };
  }
  if (status === 409) {
    return {
      httpStatus: status,
      errorCategory: 'validation',
      retryable: false,
      message: `Duplicate or conflict rejected (409)${suffix || '. Check for duplicate IMEI, SKU, barcode, phone, or already-processed record.'}`,
    };
  }
  if (status === 429) {
    const retryAfterMs = parseRetryAfterMs(retryAfterHeader) ?? 15_000;
    const waitSec = Math.max(1, Math.round(retryAfterMs / 1000));
    return {
      httpStatus: status,
      errorCategory: 'rate_limit',
      retryable: true,
      retryAfterMs,
      message: `Rate limit reached (429). Please wait ~${waitSec}s before retrying sync.${suffix}`,
    };
  }
  if (status >= 500) {
    return {
      httpStatus: status,
      errorCategory: 'server',
      retryable: true,
      message: `Backend server error (${status}). Your data is safe locally and will retry automatically.${suffix}`,
    };
  }
  return {
    httpStatus: status,
    errorCategory: 'server',
    retryable: status >= 500 || status === 408,
    message: `Unexpected backend response (HTTP ${status})${suffix}.`,
  };
}

export function classifyFetchError(err: unknown, timeoutSeconds: number = 10): ClassifiedApiError {
  if (err instanceof Error && err.name === 'AbortError') {
    return {
      errorCategory: 'timeout',
      retryable: true,
      message: `Request timed out after ${timeoutSeconds} seconds. Your data stays queued locally.`,
    };
  }
  return {
    errorCategory: 'network',
    retryable: true,
    message: 'Backend unreachable (offline or server down). Local offline mode remains active.',
  };
}

/**
 * Determines whether a failed API call represents a transient connectivity, timeout,
 * or gateway outage where falling back to isolated local/IDB workspace cache is safe.
 * Explicit auth/access failures (401/403/404) are never treated as offline fallback triggers.
 */
export function isRecoverableNetworkError(
  res: { ok?: boolean; status?: number; error?: string },
  isNavigatorOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true
): boolean {
  if (!isNavigatorOnline) return true;
  if (
    res.status === 0 ||
    res.status === undefined ||
    res.status === 408 ||
    (res.status >= 500 && res.status < 600)
  ) {
    return true;
  }
  const msg = (res.error || '').toLowerCase();
  return (
    msg.includes('fetch') ||
    msg.includes('network') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('unreachable') ||
    msg.includes('offline')
  );
}

async function extractSafeErrorMessage(res: Response): Promise<string | undefined> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const body = (await res.json()) as Record<string, unknown> | null;
      if (body && typeof body === 'object') {
        const candidate = body.message ?? body.error ?? body.detail;
        if (typeof candidate === 'string' && candidate.trim()) {
          return candidate.trim().slice(0, 160);
        }
      }
    } else {
      const text = await res.text();
      if (text && !text.trim().startsWith('<')) {
        return text.trim().slice(0, 160);
      }
    }
  } catch {
    // Ignore body read/parse failures
  }
  return undefined;
}

export function loadBackendConfig(): BackendConnectionConfig {
  const envUrl = getEnvVar('VITE_API_BASE_URL');
  const envMode = getEnvVar('VITE_DATA_MODE').toLowerCase();

  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CONFIG_STORAGE_KEY) : null;
    if (raw) {
      const saved = JSON.parse(raw) as Partial<BackendConnectionConfig>;
      return {
        mode: saved.mode === 'hybrid' ? 'hybrid' : 'local',
        apiBaseUrl: typeof saved.apiBaseUrl === 'string' ? saved.apiBaseUrl : envUrl,
        autoSyncOnReconnect: saved.autoSyncOnReconnect ?? true,
        lastSyncedAt: saved.lastSyncedAt,
        lastHealthCheckAt: saved.lastHealthCheckAt,
        lastHealthStatus: saved.lastHealthStatus || 'unconfigured',
      };
    }
  } catch {
    // Ignore parse error and fall back to env defaults
  }

  const defaultMode: 'local' | 'hybrid' = envMode === 'hybrid' ? 'hybrid' : 'local';
  return {
    mode: defaultMode,
    apiBaseUrl: envUrl,
    autoSyncOnReconnect: true,
    lastHealthStatus: 'unconfigured',
  };
}

export function saveBackendConfig(config: BackendConnectionConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function buildHeaders(
  idempotencyKey?: string,
  shopIdOverride?: string,
  includePlatformAdminKey = false,
  platformAdminKeyOverride?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Requested-With': 'Munshi-ERP-Web',
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }
  if (runtimeApiBearerToken) {
    headers['Authorization'] = `Bearer ${runtimeApiBearerToken}`;
  }
  const activeShop = shopIdOverride || runtimeActiveShopId;
  if (activeShop) {
    headers['X-Shop-Id'] = activeShop;
  }
  if (platformAdminKeyOverride && platformAdminKeyOverride.trim()) {
    headers['X-Platform-Admin-Key'] = platformAdminKeyOverride.trim();
  } else if (includePlatformAdminKey && runtimePlatformAdminKey) {
    headers['X-Platform-Admin-Key'] = runtimePlatformAdminKey;
  }
  return headers;
}

export interface ApiResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  status?: number;
}

async function apiJsonRequest<T>(
  apiBaseUrl: string,
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
    shopId?: string;
    timeoutMs?: number;
    includePlatformAdminKey?: boolean;
    platformAdminKeyOverride?: string;
  } = {}
): Promise<ApiResult<T>> {
  const executeFetch = async (prefix: string): Promise<ApiResult<T> & { isNetworkError?: boolean }> => {
    const controller = new AbortController();
    const isColdStartProne =
      path.includes('/auth/login') ||
      path.includes('/auth/register') ||
      path.includes('/auth/me') ||
      path.includes('/bootstrap');
    const defaultTimeout = isColdStartProne ? 35000 : 20000;
    const timeoutMs = options.timeoutMs ?? defaultTimeout;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`${prefix}${path}`, {
        method: options.method || 'GET',
        headers: buildHeaders(
          options.idempotencyKey,
          options.shopId,
          Boolean(options.includePlatformAdminKey),
          options.platformAdminKeyOverride
        ),
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          return {
            ok: false,
            error: 'Server returned an unexpected non-JSON response. Please refresh the page and try again.',
            status: res.status,
          };
        }
        const data = (await res.json()) as T;
        return { ok: true, data, status: res.status };
      }
      const serverMsg = await extractSafeErrorMessage(res);
      const classified = classifyHttpError(res.status, serverMsg, res.headers.get('retry-after'), path);
      return { ok: false, error: classified.message, status: res.status };
    } catch (err: unknown) {
      const classified = classifyFetchError(err, Math.round(timeoutMs / 1000));
      return { ok: false, error: classified.message, isNetworkError: true };
    } finally {
      clearTimeout(timeout);
    }
  };

  const prefix = resolveApiPrefix(apiBaseUrl);
  const firstAttempt = await executeFetch(prefix);
  if (firstAttempt.ok || !firstAttempt.isNetworkError || !prefix) {
    return {
      ok: firstAttempt.ok,
      data: firstAttempt.data,
      error: firstAttempt.error,
      status: firstAttempt.status,
    };
  }

  // If a custom saved apiBaseUrl is unreachable, transparently fall back to the built-in same-origin API.
  const fallbackAttempt = await executeFetch('');
  return {
    ok: fallbackAttempt.ok,
    data: fallbackAttempt.data,
    error: fallbackAttempt.error,
    status: fallbackAttempt.status,
  };
}

export async function fetchAuthConfig(apiBaseUrl: string = ''): Promise<AuthServerConfig | null> {
  const res = await apiJsonRequest<AuthServerConfig>(apiBaseUrl, '/api/v1/auth/config', {
    method: 'GET',
    timeoutMs: 5000,
  });
  return res.ok && res.data ? res.data : null;
}

export async function fetchAuthMeApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<Omit<AuthSessionResponse, 'token'>>> {
  return apiJsonRequest<Omit<AuthSessionResponse, 'token'>>(apiBaseUrl, '/api/v1/auth/me', {
    method: 'GET',
    timeoutMs: 10000,
  });
}

export async function loginWithPasswordApi(
  identifier: string,
  password: string,
  apiBaseUrl: string = '',
  preferredShopId?: string
): Promise<ApiResult<AuthSessionResponse>> {
  return apiJsonRequest<AuthSessionResponse>(apiBaseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: { identifier, password, preferredShopId },
    timeoutMs: 40000,
  });
}

export async function registerWithPasswordApi(
  payload: {
    name: string;
    email: string;
    username?: string;
    phone?: string;
    password: string;
    shopName?: string;
    shopCity?: string;
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<AuthSessionResponse>> {
  return apiJsonRequest<AuthSessionResponse>(apiBaseUrl, '/api/v1/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(apiBaseUrl, '/api/v1/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword },
  });
}

export async function createShopApi(
  params: { name: string; city?: string; phone?: string; address?: string; tagline?: string },
  apiBaseUrl: string = ''
): Promise<ApiResult<WorkspaceMutationResponse>> {
  return apiJsonRequest<WorkspaceMutationResponse>(apiBaseUrl, '/api/v1/shops', {
    method: 'POST',
    body: params,
  });
}

export async function switchShopApi(
  shopId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<WorkspaceMutationResponse>> {
  return apiJsonRequest<WorkspaceMutationResponse>(
    apiBaseUrl,
    `/api/v1/shops/${encodeURIComponent(shopId)}/switch`,
    { method: 'POST' }
  );
}

export async function acceptShopInviteApi(
  shopId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<WorkspaceMutationResponse>> {
  return apiJsonRequest<WorkspaceMutationResponse>(
    apiBaseUrl,
    `/api/v1/shops/${encodeURIComponent(shopId)}/accept-invite`,
    { method: 'POST' }
  );
}

export async function fetchBootstrapApi(
  apiBaseUrl: string = '',
  shopId?: string,
  options?: { historyDays?: number }
): Promise<ApiResult<BootstrapSnapshotResponse>> {
  const qs =
    options?.historyDays && options.historyDays > 0
      ? `?historyDays=${Math.floor(options.historyDays)}`
      : '';
  return apiJsonRequest<BootstrapSnapshotResponse>(apiBaseUrl, `/api/v1/bootstrap${qs}`, {
    method: 'GET',
    shopId,
    timeoutMs: 15000,
  });
}

export async function inviteEmployeeApi(
  payload: {
    email: string;
    name?: string;
    username?: string;
    phone?: string;
    password?: string;
    role: UserRole;
    permissionOverrides?: UserPermissionOverrides;
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<{ mode: 'linked_directly' | 'invited'; employee?: User; invitation?: ShopInvitation }>> {
  return apiJsonRequest<{
    mode: 'linked_directly' | 'invited';
    employee?: User;
    invitation?: ShopInvitation;
  }>(apiBaseUrl, '/api/v1/employees/invite', {
    method: 'POST',
    body: payload,
  });
}

export async function updateEmployeeApi(
  membershipId: string,
  payload: Partial<User>,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/employees/${encodeURIComponent(membershipId)}`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}

export async function revokeInvitationApi(
  invitationId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/employees/invitations/${encodeURIComponent(invitationId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function deleteEmployeeApi(
  membershipId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/employees/${encodeURIComponent(membershipId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteSaleApi(
  saleId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean; deletedPaymentIds?: string[] }>> {
  return apiJsonRequest<{ success: boolean; deletedPaymentIds?: string[] }>(
    apiBaseUrl,
    `/api/v1/sales/${encodeURIComponent(saleId)}`,
    { method: 'DELETE' }
  );
}

export async function deletePaymentApi(
  paymentId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/payments/${encodeURIComponent(paymentId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteDealerLoanApi(
  loanId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/dealer-loans/${encodeURIComponent(loanId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteSupplierPurchaseApi(
  purchaseId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/supplier-purchases/${encodeURIComponent(purchaseId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteSupplierPaymentApi(
  paymentId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/supplier-payments/${encodeURIComponent(paymentId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteExpenseApi(
  expenseId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/expenses/${encodeURIComponent(expenseId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteOwnerCapitalApi(
  entryId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/owner-capital/${encodeURIComponent(entryId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteDealerApi(
  dealerId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/dealers/${encodeURIComponent(dealerId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteProductApi(
  productId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/products/${encodeURIComponent(productId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteMobileUnitApi(
  unitId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/mobile-units/${encodeURIComponent(unitId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteCategoryApi(
  categoryId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/categories/${encodeURIComponent(categoryId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteBrandApi(
  brandId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/brands/${encodeURIComponent(brandId)}`,
    { method: 'DELETE' }
  );
}

export async function deleteStockMovementApi(
  id: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/stock/movements/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

export async function deleteStockAdjustmentApi(
  id: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/stock/adjustments/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

export async function deleteAuditLogApi(
  id: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/audit-logs/${encodeURIComponent(id)}`,
    { method: 'DELETE' }
  );
}

export async function clearAuditLogsApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    '/api/v1/audit-logs',
    { method: 'DELETE' }
  );
}

export async function fetchIntegrityAuditApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<FinancialIntegrityReport>> {
  return apiJsonRequest<FinancialIntegrityReport>(apiBaseUrl, '/api/v1/integrity-audit', {
    method: 'GET',
  });
}

export async function markNotificationReadApi(id: string, apiBaseUrl: string = ''): Promise<void> {
  await apiJsonRequest(apiBaseUrl, `/api/v1/notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
  });
}

export async function markAllNotificationsReadApi(apiBaseUrl: string = ''): Promise<void> {
  await apiJsonRequest(apiBaseUrl, '/api/v1/notifications/read-all', { method: 'POST' });
}

export async function resetShopZeroApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(apiBaseUrl, '/api/v1/admin/reset-zero', {
    method: 'POST',
    body: { confirm: 'RESET_SHOP_ZERO' },
  });
}

export async function fetchShopFeaturesApi(
  apiBaseUrl: string = '',
  shopId?: string
): Promise<ApiResult<ShopFeaturesResponse>> {
  return apiJsonRequest<ShopFeaturesResponse>(apiBaseUrl, '/api/v1/features', {
    method: 'GET',
    shopId,
    includePlatformAdminKey: true,
  });
}

export async function fetchPlatformShopsApi(
  apiBaseUrl: string = ''
): Promise<
  ApiResult<{
    allowBranchManagement?: boolean;
    shops: PlatformShopFeatureItem[];
    packs: Record<AddonPackId, AddonPackDefinition>;
    definitions: Record<FeatureKey, FeatureDefinition>;
  }>
> {
  return apiJsonRequest(apiBaseUrl, '/api/v1/platform/shops', {
    method: 'GET',
    includePlatformAdminKey: true,
  });
}

export async function updatePlatformShopFeaturesApi(
  shopId: string,
  payload: {
    enabledPacks?: AddonPackId[];
    overrides?: Partial<Record<FeatureKey, boolean | null>>;
    resetToDefaults?: boolean;
  },
  apiBaseUrl: string = ''
): Promise<
  ApiResult<{
    shopId: string;
    shopName: string;
    config: TenantFeatureConfig;
    resolved: ResolvedFeatureMap;
    summary: { total: number; enabled: number; disabled: number; locked: number };
  }>
> {
  return apiJsonRequest(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}/features`,
    {
      method: 'PATCH',
      body: payload,
      includePlatformAdminKey: true,
    }
  );
}

export interface DemoSandboxConfigResponse {
  featureConfig: TenantFeatureConfig;
  resolvedFeatures?: ResolvedFeatureMap;
  allowedDemoRoles: Array<'owner' | 'manager' | 'sales'>;
  presetLabel?: string;
  updatedAt?: string;
}

export async function fetchPublicDemoConfigApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<DemoSandboxConfigResponse>> {
  return apiJsonRequest<DemoSandboxConfigResponse>(apiBaseUrl, '/api/v1/public/demo-config', {
    method: 'GET',
    timeoutMs: 6000,
  });
}

export async function fetchPlatformDemoConfigApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<DemoSandboxConfigResponse>> {
  return apiJsonRequest<DemoSandboxConfigResponse>(apiBaseUrl, '/api/v1/platform/demo-config', {
    method: 'GET',
    includePlatformAdminKey: true,
  });
}

export async function updatePlatformDemoConfigApi(
  payload: {
    enabledPacks?: AddonPackId[];
    overrides?: Partial<Record<FeatureKey, boolean | null>>;
    allowedDemoRoles?: Array<'owner' | 'manager' | 'sales'>;
    presetLabel?: string;
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<DemoSandboxConfigResponse>> {
  return apiJsonRequest<DemoSandboxConfigResponse>(apiBaseUrl, '/api/v1/platform/demo-config', {
    method: 'PATCH',
    body: payload,
    includePlatformAdminKey: true,
  });
}

export async function fetchPlatformAuthStatusApi(
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformAuthStatusResponse>> {
  return apiJsonRequest<PlatformAuthStatusResponse>(apiBaseUrl, '/api/v1/platform/auth/status', {
    method: 'GET',
    timeoutMs: 8000,
  });
}

export async function claimSuperAdminApi(
  payload: { name: string; email: string; password: string; phone?: string },
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformAuthSessionResponse>> {
  return apiJsonRequest<PlatformAuthSessionResponse>(apiBaseUrl, '/api/v1/platform/auth/claim', {
    method: 'POST',
    body: payload,
  });
}

export async function replaceSuperAdminApi(
  payload: { name: string; email: string; password: string; phone?: string; recoveryKey: string },
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformAuthSessionResponse>> {
  const { recoveryKey, ...body } = payload;
  return apiJsonRequest<PlatformAuthSessionResponse>(apiBaseUrl, '/api/v1/platform/auth/replace', {
    method: 'POST',
    body,
    platformAdminKeyOverride: recoveryKey,
  });
}

export async function loginSuperAdminApi(
  identifier: string,
  password: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformAuthSessionResponse>> {
  return apiJsonRequest<PlatformAuthSessionResponse>(apiBaseUrl, '/api/v1/platform/auth/login', {
    method: 'POST',
    body: { identifier, password },
  });
}

export async function fetchPlatformOverviewApi(
  period: PlatformAnalyticsPeriod = 'this_month',
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformOverviewResponse>> {
  return apiJsonRequest<PlatformOverviewResponse>(
    apiBaseUrl,
    `/api/v1/platform/overview?period=${encodeURIComponent(period)}`,
    {
      method: 'GET',
      includePlatformAdminKey: true,
      timeoutMs: 15000,
    }
  );
}

export async function fetchPlatformShopDetailApi(
  shopId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformShopDetailResponse>> {
  return apiJsonRequest<PlatformShopDetailResponse>(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}`,
    {
      method: 'GET',
      includePlatformAdminKey: true,
    }
  );
}

export async function createPlatformShopApi(
  payload: CreatePlatformShopPayload,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ shop: PlatformShopFeatureItem }>> {
  return apiJsonRequest<{ shop: PlatformShopFeatureItem }>(apiBaseUrl, '/api/v1/platform/shops', {
    method: 'POST',
    body: payload,
    includePlatformAdminKey: true,
    timeoutMs: 15000,
  });
}

export async function updatePlatformShopApi(
  shopId: string,
  payload: UpdatePlatformShopPayload,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ shop: PlatformShopFeatureItem }>> {
  return apiJsonRequest<{ shop: PlatformShopFeatureItem }>(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}`,
    {
      method: 'PATCH',
      body: payload,
      includePlatformAdminKey: true,
      timeoutMs: 15000,
    }
  );
}

export async function deletePlatformShopApi(
  shopId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean; deletedShopId: string; deletedShopName: string }>> {
  return apiJsonRequest<{ success: boolean; deletedShopId: string; deletedShopName: string }>(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}`,
    {
      method: 'DELETE',
      includePlatformAdminKey: true,
      timeoutMs: 20000,
    }
  );
}

export async function addPlatformShopOwnerApi(
  shopId: string,
  payload:
    | { mode: 'create'; name: string; email: string; phone?: string; password: string; role?: UserRole }
    | { mode: 'link'; email: string; role?: UserRole },
  apiBaseUrl: string = ''
): Promise<ApiResult<{ member: PlatformShopMember }>> {
  return apiJsonRequest<{ member: PlatformShopMember }>(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}/owners`,
    {
      method: 'POST',
      body: payload,
      includePlatformAdminKey: true,
    }
  );
}

export async function updatePlatformShopMemberApi(
  shopId: string,
  membershipId: string,
  payload: {
    name?: string;
    phone?: string;
    password?: string;
    role?: UserRole;
    status?: 'active' | 'inactive';
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}/members/${encodeURIComponent(membershipId)}`,
    {
      method: 'PATCH',
      body: payload,
      includePlatformAdminKey: true,
    }
  );
}

export async function deletePlatformShopMemberApi(
  shopId: string,
  membershipId: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<{ success: boolean }>> {
  return apiJsonRequest<{ success: boolean }>(
    apiBaseUrl,
    `/api/v1/platform/shops/${encodeURIComponent(shopId)}/members/${encodeURIComponent(membershipId)}`,
    {
      method: 'DELETE',
      includePlatformAdminKey: true,
    }
  );
}

export async function fetchPlatformSalesAnalyticsApi(
  period: PlatformAnalyticsPeriod = 'this_month',
  shopId?: string,
  apiBaseUrl: string = ''
): Promise<ApiResult<PlatformSalesAnalyticsResponse>> {
  const qs = new URLSearchParams({ period });
  if (shopId) qs.set('shopId', shopId);
  return apiJsonRequest<PlatformSalesAnalyticsResponse>(
    apiBaseUrl,
    `/api/v1/platform/sales?${qs.toString()}`,
    {
      method: 'GET',
      includePlatformAdminKey: true,
      timeoutMs: 15000,
    }
  );
}

export async function testBackendHealth(
  apiBaseUrl: string
): Promise<{
  ok: boolean;
  latencyMs?: number;
  status?: number;
  databaseConfigured?: boolean;
  databaseStatus?: string;
  authMode?: string;
  errorCategory?: ApiErrorCategory;
  message: string;
}> {
  const check = validateApiBaseUrl(apiBaseUrl);
  if (!check.valid) {
    return { ok: false, errorCategory: 'invalid_url', message: check.error || 'Invalid API URL.' };
  }

  const start = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  const prefix = check.normalizedUrl || '';

  try {
    const res = await fetch(`${prefix}/api/v1/health`, {
      method: 'GET',
      headers: buildHeaders(),
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - start);
    if (res.ok) {
      let dbLabel = '';
      let databaseConfigured: boolean | undefined;
      let databaseStatus: string | undefined;
      let authMode: string | undefined;
      try {
        const json = (await res.json()) as {
          database?: string;
          databaseConfigured?: boolean;
          databaseStatus?: string;
          authMode?: string;
        };
        databaseStatus = json.databaseStatus ?? json.database;
        databaseConfigured = json.databaseConfigured ?? (databaseStatus ? databaseStatus !== 'unconfigured' : undefined);
        authMode = json.authMode;
        if (databaseConfigured === false) {
          dbLabel = ' · Neon DATABASE_URL not set yet';
        } else if (databaseStatus === 'connected') {
          dbLabel = ' · Neon PostgreSQL connected';
        }
      } catch {
        // Ignore optional body parse
      }

      return {
        ok: true,
        latencyMs,
        status: res.status,
        databaseConfigured,
        databaseStatus,
        authMode,
        message: `Connected cleanly (${res.status} OK · ${latencyMs}ms${dbLabel}).`,
      };
    }
    const serverMsg = await extractSafeErrorMessage(res);
    const classified = classifyHttpError(
      res.status,
      serverMsg,
      res.headers.get('retry-after'),
      '/api/v1/health'
    );
    return {
      ok: false,
      latencyMs,
      status: res.status,
      errorCategory: classified.errorCategory,
      message: classified.message,
    };
  } catch (err: unknown) {
    const classified = classifyFetchError(err, 7);
    return { ok: false, errorCategory: classified.errorCategory, message: classified.message };
  } finally {
    clearTimeout(timeout);
  }
}

function resolveOutboxRequest(op: SyncOutboxOperation): {
  method: 'POST' | 'PATCH' | 'DELETE';
  endpoint: string;
  body?: unknown;
} {
  const payload = op.payload || {};

  if (op.action === 'reverse') {
    return {
      method: 'POST',
      endpoint: '/api/v1/reversals',
      body: {
        idempotencyKey: op.idempotencyKey,
        entityType: op.entityType,
        action: op.action,
        createdAt: op.createdAt,
        data: payload,
      },
    };
  }

  switch (op.entityType) {
    case 'sale':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/sales/${encodeURIComponent(payload.id)}` };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/sales',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'payment':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/payments/${encodeURIComponent(payload.id)}` };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/payments',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'loan':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/dealer-loans/${encodeURIComponent(payload.id)}` };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/loans',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'supplier_purchase':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return {
          method: 'DELETE',
          endpoint: `/api/v1/supplier-purchases/${encodeURIComponent(payload.id)}`,
        };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/supplier-purchases',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'supplier_payment':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return {
          method: 'DELETE',
          endpoint: `/api/v1/supplier-payments/${encodeURIComponent(payload.id)}`,
        };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/supplier-payments',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'expense':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return {
          method: 'DELETE',
          endpoint: `/api/v1/expenses/${encodeURIComponent(payload.id)}`,
        };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/expenses',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'owner_capital':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return {
          method: 'DELETE',
          endpoint: `/api/v1/owner-capital/${encodeURIComponent(payload.id)}`,
        };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/owner-capital',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'mobile_lot':
      if (op.action === 'delete' && typeof payload.unitId === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/mobile-units/${encodeURIComponent(payload.unitId)}` };
      }
      if (op.action === 'update' && typeof payload.unitId === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/mobile-units/${encodeURIComponent(payload.unitId)}`,
          body: (payload.updates as Record<string, unknown>) || payload,
        };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/mobile-units/batch',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'dealer':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/dealers/${encodeURIComponent(payload.id)}` };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/dealers/${encodeURIComponent(payload.id)}`,
          body: (payload.updates as Record<string, unknown>) || payload,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/dealers', body: payload };
    case 'product':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/products/${encodeURIComponent(payload.id)}` };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        const body: Record<string, unknown> = {
          ...(((payload.updates as Record<string, unknown>) || payload)),
          ...(payload.initialLocations ? { initialLocations: payload.initialLocations } : {}),
        };
        return {
          method: 'PATCH',
          endpoint: `/api/v1/products/${encodeURIComponent(payload.id)}`,
          body,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/products', body: payload };
    case 'category':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/categories/${encodeURIComponent(payload.id)}` };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/categories/${encodeURIComponent(payload.id)}`,
          body: (payload.updates as Record<string, unknown>) || payload,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/categories', body: payload };
    case 'brand':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/brands/${encodeURIComponent(payload.id)}` };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/brands/${encodeURIComponent(payload.id)}`,
          body: (payload.updates as Record<string, unknown>) || payload,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/brands', body: payload };
    case 'shelf':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return {
          method: 'DELETE',
          endpoint: `/api/v1/shelves/${encodeURIComponent(payload.id)}`,
        };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/shelves/${encodeURIComponent(payload.id)}`,
          body: (payload.updates as Record<string, unknown>) || payload,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/shelves', body: payload };
    case 'stock':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return {
          method: 'DELETE',
          endpoint:
            payload.kind === 'adjustment'
              ? `/api/v1/stock/adjustments/${encodeURIComponent(payload.id)}`
              : `/api/v1/stock/movements/${encodeURIComponent(payload.id)}`,
        };
      }
      if (op.action === 'move') {
        return { method: 'POST', endpoint: '/api/v1/stock/move', body: payload };
      }
      if (op.action === 'adjust') {
        return { method: 'POST', endpoint: '/api/v1/stock/adjust', body: payload };
      }
      return { method: 'POST', endpoint: '/api/v1/stock/restock', body: payload };
    case 'employee':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/employees/${encodeURIComponent(payload.id)}` };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/employees/${encodeURIComponent(payload.id)}`,
          body: (payload.updates as Record<string, unknown>) || payload,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/employees/invite', body: payload };
    case 'audit':
      if (op.action === 'delete') {
        return payload.clearAll
          ? { method: 'DELETE', endpoint: '/api/v1/audit-logs' }
          : { method: 'DELETE', endpoint: `/api/v1/audit-logs/${encodeURIComponent(String(payload.id || ''))}` };
      }
      return {
        method: 'POST',
        endpoint: '/api/v1/sync/outbox',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
    case 'daily_register':
      if (op.action === 'delete' && typeof payload.id === 'string') {
        return { method: 'DELETE', endpoint: `/api/v1/daily-registers/${encodeURIComponent(payload.id)}` };
      }
      if (op.action === 'update' && typeof payload.id === 'string') {
        return {
          method: 'PATCH',
          endpoint: `/api/v1/daily-registers/${encodeURIComponent(payload.id)}`,
          body: payload,
        };
      }
      return { method: 'POST', endpoint: '/api/v1/daily-registers', body: payload };
    case 'settings':
      if (payload.section === 'credit') {
        return {
          method: 'PATCH',
          endpoint: '/api/v1/settings/credit-policy',
          body: (payload.settings as Record<string, unknown>) || payload,
        };
      }
      return {
        method: 'PATCH',
        endpoint: '/api/v1/settings/business',
        body: (payload.settings as Record<string, unknown>) || payload,
      };
    default:
      return {
        method: 'POST',
        endpoint: '/api/v1/sync/outbox',
        body: {
          idempotencyKey: op.idempotencyKey,
          entityType: op.entityType,
          action: op.action,
          createdAt: op.createdAt,
          data: payload,
        },
      };
  }
}

export function getOutboxEndpoint(
  entityType: SyncOutboxOperation['entityType'],
  action: SyncOutboxOperation['action']
): string {
  return resolveOutboxRequest({
    opId: '',
    idempotencyKey: '',
    entityType,
    action,
    summary: '',
    payload: {},
    createdAt: '',
    status: 'pending',
    retryCount: 0,
  }).endpoint;
}

export interface PushOutboxResult {
  success: boolean;
  error?: string;
  httpStatus?: number;
  errorCategory?: ApiErrorCategory;
  retryable?: boolean;
  retryAfterMs?: number;
  data?: Record<string, unknown>;
}

/**
 * Sends a single idempotent outbox operation to the built-in Express + Neon PostgreSQL API
 * (or custom HTTPS API URL if configured).
 * If mode is 'local' or no cloud session token is active, treats as locally committed.
 */
export async function pushOutboxOperation(
  config: BackendConnectionConfig,
  op: SyncOutboxOperation
): Promise<PushOutboxResult> {
  if (config.mode !== 'hybrid') {
    return { success: true };
  }

  // If using built-in same-origin Express API without an active cloud session JWT, stay local gracefully
  if (!config.apiBaseUrl && !runtimeApiBearerToken) {
    return { success: true };
  }

  const check = validateApiBaseUrl(config.apiBaseUrl);
  if (!check.valid) {
    return {
      success: false,
      error: check.error || 'Invalid API URL',
      errorCategory: 'invalid_url',
      retryable: false,
    };
  }

  const reqSpec = resolveOutboxRequest(op);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  const prefix = check.normalizedUrl || '';

  try {
    const res = await fetch(`${prefix}${reqSpec.endpoint}`, {
      method: reqSpec.method,
      headers: buildHeaders(op.idempotencyKey),
      ...(reqSpec.body !== undefined ? { body: JSON.stringify(reqSpec.body) } : {}),
      signal: controller.signal,
    });

    // True idempotent replays return 200/201 (_idempotentReplay: true).
    // HTTP 409 indicates a real duplicate or conflict rejection and must NOT be marked synced.
    if (res.ok) {
      let data: Record<string, unknown> | undefined;
      try {
        const parsed = await res.json();
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          data = parsed as Record<string, unknown>;
        }
      } catch {
        // Non-JSON / empty 2xx responses are valid
      }
      return { success: true, httpStatus: res.status, data };
    }
    const serverMsg = await extractSafeErrorMessage(res);
    const classified = classifyHttpError(
      res.status,
      serverMsg,
      res.headers.get('retry-after'),
      reqSpec.endpoint
    );
    return {
      success: false,
      error: classified.message,
      httpStatus: classified.httpStatus,
      errorCategory: classified.errorCategory,
      retryable: classified.retryable,
      retryAfterMs: classified.retryAfterMs,
    };
  } catch (err: unknown) {
    const classified = classifyFetchError(err, 12);
    return {
      success: false,
      error: classified.message,
      errorCategory: classified.errorCategory,
      retryable: classified.retryable,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export const BACKEND_API_CONTRACT = [
  { method: 'GET', path: '/api/v1/health', purpose: 'Neon PostgreSQL + API readiness probe' },
  { method: 'POST', path: '/api/v1/auth/register', purpose: 'Create account with scrypt password hash & optional shop' },
  { method: 'POST', path: '/api/v1/auth/login', purpose: 'Verify email/username + password and issue workspace JWT' },
  { method: 'POST', path: '/api/v1/auth/change-password', purpose: 'Authenticated user password update' },
  { method: 'POST', path: '/api/v1/shops', purpose: 'Create a new independent multi-tenant shop workspace' },
  { method: 'POST', path: '/api/v1/shops/:shopId/switch', purpose: 'Switch active shop workspace and permissions' },
  { method: 'GET', path: '/api/v1/bootstrap', purpose: 'Hydrate full shop catalog, IMEIs, dealers, and ledgers' },
  { method: 'POST', path: '/api/v1/sales', purpose: 'ACID sale creation with row locks on IMEIs & shelf stock' },
  { method: 'POST', path: '/api/v1/payments', purpose: 'Idempotent customer payment receipt & invoice allocations' },
  { method: 'POST', path: '/api/v1/loans', purpose: 'Idempotent dealer cash loan disbursement' },
  { method: 'POST', path: '/api/v1/supplier-purchases', purpose: 'Idempotent supplier/shop stock purchase payable & optional upfront payment' },
  { method: 'POST', path: '/api/v1/supplier-payments', purpose: 'Idempotent payment made to supplier/shop reducing payable balance' },
  { method: 'POST', path: '/api/v1/mobile-units/batch', purpose: 'Dubai lot batch IMEI intake with unique IMEI enforcement' },
  { method: 'POST', path: '/api/v1/reversals', purpose: 'Atomic reversal of Sale, Payment, or Loan with stock rollback' },
  { method: 'POST', path: '/api/v1/stock/move', purpose: 'Transactional stock transfer between physical racks' },
  { method: 'POST', path: '/api/v1/stock/adjust', purpose: 'Audited stock count adjustment & restocking' },
  { method: 'POST', path: '/api/v1/employees/invite', purpose: 'Owner-only staff onboarding (direct credentials or email invite)' },
  { method: 'GET', path: '/api/v1/integrity-audit', purpose: 'Server-side double-entry financial integrity verification' },
  { method: 'GET', path: '/api/v1/sales/paginated', purpose: 'Server-paginated sales history with search & date filters' },
  { method: 'GET', path: '/api/v1/mobile-units/paginated', purpose: 'Server-paginated IMEI inventory with search & lot filters' },
  { method: 'GET', path: '/api/v1/reports/summary', purpose: 'SQL-aggregated sales, stock valuation, expenses & payables summary' },
] as const;

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ServerReportsSummary {
  salesSummary: {
    billsCount: number;
    grossSales: number;
    discounts: number;
    netSales: number;
    totalPaid: number;
    outstandingReceivables: number;
  };
  mobilesSummary: {
    availableCount: number;
    soldCount: number;
    availableCostValue: number;
    availableSellingValue: number;
  };
  expensesSummary: {
    expenseCount: number;
    totalExpenses: number;
  };
  payablesSummary: {
    activePurchasesCount: number;
    totalTaken: number;
    totalOwed: number;
  };
}

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export async function fetchPaginatedSalesApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    paymentMethod?: string;
    dealerId?: string;
    dateFrom?: string;
    dateTo?: string;
    shopId?: string;
  } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<PaginatedResponse<Sale>>(
    apiBaseUrl,
    `/api/v1/sales/paginated${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export async function fetchPaginatedMobileUnitsApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    brand?: string;
    lotNumber?: string;
    phoneType?: string;
    sourceType?: string;
    cplc?: string;
    ptaStatus?: string;
    model?: string;
    dateFrom?: string;
    dateTo?: string;
    shopId?: string;
  } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<PaginatedResponse<MobileUnit>>(
    apiBaseUrl,
    `/api/v1/mobile-units/paginated${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export async function fetchReportsSummaryApi(
  apiBaseUrl: string = '',
  params: { dateFrom?: string; dateTo?: string; shopId?: string } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<ServerReportsSummary>(
    apiBaseUrl,
    `/api/v1/reports/summary${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export interface DashboardSummaryResponse {
  dateFrom: string | null;
  dateTo: string | null;
  today: string;
  kpis: {
    salesTotal: number;
    salesCount: number;
    cashCollected: number;
    totalReceivables: number;
    totalPayables: number;
    lowStockCount: number;
  };
  stockValuation: {
    mobilesCount: number;
    mobilesCostValue: number;
    mobilesSellingValue: number;
    accessoriesSkuCount: number;
    accessoriesPieces: number;
    accessoriesCostValue: number;
    accessoriesSellingValue: number;
  };
  recentSales: Sale[];
  lowStockItems: Array<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    minStockLevel: number;
  }>;
  todayRegister: DailyRegister | null;
}

export async function fetchDashboardSummaryApi(
  apiBaseUrl: string = '',
  params: { dateFrom?: string; dateTo?: string; today?: string; shopId?: string } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<DashboardSummaryResponse>(
    apiBaseUrl,
    `/api/v1/dashboard/summary${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export interface PaginatedProductItem extends Product {
  totalStock: number;
  shelves: Array<{ shelfId: string; shelfNumber: string; quantity: number }>;
}

export async function fetchPaginatedProductsApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    categoryId?: string;
    brandId?: string;
    includeSerialized?: boolean;
    shopId?: string;
  } = {}
) {
  const { shopId, includeSerialized, ...query } = params;
  return apiJsonRequest<PaginatedResponse<PaginatedProductItem>>(
    apiBaseUrl,
    `/api/v1/products/paginated${buildQueryString({
      ...query,
      includeSerialized: includeSerialized ? 'true' : undefined,
    })}`,
    { method: 'GET', shopId }
  );
}

export async function fetchCatalogRefsApi(
  apiBaseUrl: string = '',
  shopId?: string
) {
  return apiJsonRequest<{
    categories: Category[];
    brands: Brand[];
    shelves: Shelf[];
  }>(apiBaseUrl, '/api/v1/meta/catalog-refs', { method: 'GET', shopId });
}

export interface PaginatedDealerItem extends Dealer {
  balance: number;
  totalSales: number;
  totalLoans: number;
  totalPaid: number;
  totalTaken: number;
  totalPaidToShop: number;
  payableBalance: number;
}

export async function fetchPaginatedDealersApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    accountType?: string;
    city?: string;
    status?: string;
    shopId?: string;
  } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<PaginatedResponse<PaginatedDealerItem>>(
    apiBaseUrl,
    `/api/v1/dealers/paginated${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export interface DealerSummaryResponse {
  dealer: Dealer;
  receivable: {
    billsCount: number;
    loansCount: number;
    paymentsCount: number;
    totalSales: number;
    totalLoans: number;
    totalPaid: number;
    balance: number;
  };
  payable: {
    purchasesCount: number;
    supplierPaymentsCount: number;
    totalTaken: number;
    totalPaidToShop: number;
    payableBalance: number;
  };
}

export async function fetchDealerSummaryApi(
  apiBaseUrl: string = '',
  dealerId: string,
  shopId?: string
) {
  return apiJsonRequest<DealerSummaryResponse>(
    apiBaseUrl,
    `/api/v1/dealers/${encodeURIComponent(dealerId)}/summary`,
    { method: 'GET', shopId }
  );
}

export async function fetchPaginatedPaymentsApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    method?: string;
    dateFrom?: string;
    dateTo?: string;
    includeReversed?: boolean;
    shopId?: string;
  } = {}
) {
  const { shopId, includeReversed, ...query } = params;
  return apiJsonRequest<PaginatedResponse<Payment>>(
    apiBaseUrl,
    `/api/v1/payments/paginated${buildQueryString({
      ...query,
      includeReversed: includeReversed ? 'true' : undefined,
    })}`,
    { method: 'GET', shopId }
  );
}

export async function fetchPaginatedExpensesApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    category?: string;
    dateFrom?: string;
    dateTo?: string;
    includeReversed?: boolean;
    shopId?: string;
  } = {}
) {
  const { shopId, includeReversed, ...query } = params;
  return apiJsonRequest<PaginatedResponse<Expense>>(
    apiBaseUrl,
    `/api/v1/expenses/paginated${buildQueryString({
      ...query,
      includeReversed: includeReversed ? 'true' : undefined,
    })}`,
    { method: 'GET', shopId }
  );
}

export async function fetchPaginatedAuditLogsApi(
  apiBaseUrl: string = '',
  params: {
    page?: number;
    limit?: number;
    q?: string;
    entityType?: string;
    shopId?: string;
  } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<PaginatedResponse<AuditLog>>(
    apiBaseUrl,
    `/api/v1/audit-logs/paginated${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export async function fetchPaginatedStockMovementsApi(
  apiBaseUrl: string = '',
  params: { page?: number; limit?: number; q?: string; shopId?: string } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<PaginatedResponse<StockMovement>>(
    apiBaseUrl,
    `/api/v1/stock/movements/paginated${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export async function fetchPaginatedStockAdjustmentsApi(
  apiBaseUrl: string = '',
  params: { page?: number; limit?: number; q?: string; shopId?: string } = {}
) {
  const { shopId, ...query } = params;
  return apiJsonRequest<PaginatedResponse<StockAdjustment>>(
    apiBaseUrl,
    `/api/v1/stock/adjustments/paginated${buildQueryString(query)}`,
    { method: 'GET', shopId }
  );
}

export interface PosCatalogPackResponse {
  generatedAt: string;
  categories: Category[];
  brands: Brand[];
  shelves: Shelf[];
  products: Product[];
  inventoryLocations: InventoryLocation[];
  mobileUnits: MobileUnit[];
  dealers: Dealer[];
}

export async function fetchPosCatalogPackApi(
  apiBaseUrl: string = '',
  shopId?: string
) {
  return apiJsonRequest<PosCatalogPackResponse>(
    apiBaseUrl,
    '/api/v1/pos/catalog-pack',
    { method: 'GET', shopId }
  );
}

export interface UpdatePaymentMethodResponse {
  success: boolean;
  cashDelta: number;
  updatedRegisters: Array<{
    id: string;
    businessDate: string;
    openingCash: number;
    cashSalesTotal: number;
    cashPaymentsReceived: number;
    expectedClosingCash: number;
    actualClosingCash: number | null;
  }>;
  updatedSaleIds?: string[];
  updatedPaymentIds?: string[];
}

export async function updatePaymentMethodApi(
  paymentId: string,
  payload: {
    paymentMethod: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    referenceNumber?: string;
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<UpdatePaymentMethodResponse>> {
  return apiJsonRequest<UpdatePaymentMethodResponse>(
    apiBaseUrl,
    `/api/v1/payments/${encodeURIComponent(paymentId)}/payment-method`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}

export async function updateSalePaymentMethodApi(
  saleId: string,
  payload: {
    paymentMethod: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    referenceNumber?: string;
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<UpdatePaymentMethodResponse>> {
  return apiJsonRequest<UpdatePaymentMethodResponse>(
    apiBaseUrl,
    `/api/v1/sales/${encodeURIComponent(saleId)}/payment-method`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}

export interface ReturnSaleItemsResponse {
  success: boolean;
  sale: Partial<Sale> & { id: string };
  returnCredit: number;
  refundAmount: number;
  refundPayment?: Payment | null;
  restoredMobileUnitIds: string[];
}

export async function returnSaleItemsApi(
  saleId: string,
  payload: {
    returns: Array<{ saleItemId: string; returnQuantity: number }>;
    reason?: string;
    refundMethod?: 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';
    refundReference?: string;
  },
  apiBaseUrl: string = ''
): Promise<ApiResult<ReturnSaleItemsResponse>> {
  return apiJsonRequest<ReturnSaleItemsResponse>(
    apiBaseUrl,
    `/api/v1/sales/${encodeURIComponent(saleId)}/return-items`,
    {
      method: 'PATCH',
      body: payload,
    }
  );
}
