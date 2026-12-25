import ownerConfigJson from '../../owner-config.json';
import type { UserPermissionOverrides, UserRole } from '../types/index.ts';

function parseOptionalBoolean(raw: unknown): boolean | undefined {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return undefined;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return undefined;
}

/**
 * Hardcoded limit: Each branch is strictly limited to 1 staff account
 * (enforced across Owner Dashboard, Branch Employees UI, and all backend APIs).
 */
export const MAX_STAFF_PER_BRANCH = 1 as const;

/**
 * Hardcoded branch staff role & operational permissions.
 * Branch staff can run day-to-day operations (POS selling, payments, expenses,
 * daily opening/closing, adding/moving stock) while profit, COGS, total branch
 * revenue, reports, owner capital, audit logs, settings, and deletions remain restricted.
 */
export const HARDCODED_BRANCH_STAFF_ROLE: UserRole = 'sales_worker';

export const HARDCODED_BRANCH_STAFF_PERMISSIONS: Readonly<Required<UserPermissionOverrides>> = {
  canReceivePayments: true,
  canAdjustInventory: true,
  canViewProfit: false,
  canOverrideCreditLimit: false,
  canDeleteOrReverse: false,
};

export function isRestrictedBranchStaff(role?: UserRole | string | null): boolean {
  return role === 'sales_worker';
}

export function canUserViewBranchFinancials(role?: UserRole | string | null): boolean {
  return role === 'owner' || role === 'manager';
}

/**
 * Resolves whether branch creation, suspension, and deletion are enabled
 * in the Owner Dashboard. (Editing branch details, managing the 1 staff account,
 * and toggling branch features remain available to the Owner.)
 *
 * Single-switch source of truth: root `owner-config.json` -> `allowBranchManagement`.
 * Can also be overridden via `VITE_ALLOW_BRANCH_MANAGEMENT` (frontend) or
 * `ALLOW_BRANCH_MANAGEMENT` (server) environment variables if needed.
 */
export function resolveAllowBranchManagement(envOverride?: unknown): boolean {
  const fromEnv = parseOptionalBoolean(envOverride);
  if (fromEnv !== undefined) return fromEnv;
  return Boolean(ownerConfigJson.allowBranchManagement);
}

/**
 * Resolves whether creating/inviting new staff accounts is enabled in the UI & API.
 * Both Afridi Communication branches already have their 1/1 staff accounts provisioned,
 * so `allowStaffCreation` defaults to `false` in `/owner-config.json` to hide all
 * "Create / Add Staff" buttons while keeping Edit & Password Reset available.
 */
export function resolveAllowStaffCreation(envOverride?: unknown): boolean {
  const fromEnv = parseOptionalBoolean(envOverride);
  if (fromEnv !== undefined) return fromEnv;
  return Boolean((ownerConfigJson as { allowStaffCreation?: boolean }).allowStaffCreation);
}

const viteEnv =
  typeof import.meta !== 'undefined' &&
  typeof (import.meta as unknown as { env?: Record<string, unknown> }).env !== 'undefined'
    ? (import.meta as unknown as { env: Record<string, unknown> }).env
    : undefined;

const viteEnvOverride = viteEnv?.VITE_ALLOW_BRANCH_MANAGEMENT;
const viteStaffEnvOverride = viteEnv?.VITE_ALLOW_STAFF_CREATION;

export const OWNER_PORTAL_CONFIG = {
  /** Flip `allowBranchManagement` in `/owner-config.json` to `true` to re-enable Create / Suspend / Delete Branch controls. */
  allowBranchManagement: resolveAllowBranchManagement(viteEnvOverride),
  /** Flip `allowStaffCreation` in `/owner-config.json` to `true` to re-enable Add / Invite Staff controls. */
  allowStaffCreation: resolveAllowStaffCreation(viteStaffEnvOverride),
  /** Hardcoded maximum number of staff accounts allowed per branch. */
  maxStaffPerBranch: MAX_STAFF_PER_BRANCH,
} as const;
