import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import {
  canAdjustInventory,
  canViewFinancials,
  canViewProfit,
  getDefaultOwnerAdminConfig,
  isBranchManagementAllowed,
  isRequestPlatformAdmin,
  isStaffCreationAllowed,
  isValidSafeLogoUrl,
  type AuthenticatedRequest,
  type ShopMembershipContext,
} from '../src/server/auth';
import { BRAND_CONFIG, PRODUCT_BRAND } from '../src/config/brand';
import {
  canUserViewBranchFinancials,
  HARDCODED_BRANCH_STAFF_PERMISSIONS,
  HARDCODED_BRANCH_STAFF_ROLE,
  isRestrictedBranchStaff,
  MAX_STAFF_PER_BRANCH,
  OWNER_PORTAL_CONFIG,
  resolveAllowBranchManagement,
  resolveAllowStaffCreation,
} from '../src/config/ownerPortal';
import {
  HIDDEN_ADDON_PACK_IDS,
  HIDDEN_FEATURE_KEYS,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
  VISIBLE_ADDON_PACK_IDS,
} from '../src/lib/featureFlags';
import { routeToSection } from '../src/components/admin/portal/adminPortalUtils';

describe('Owner Dashboard security guards, branding & branch toggle', () => {
  it('separates Munshi product brand (login & attribution) from Afridi Communication dashboard brand', () => {
    assert.equal(PRODUCT_BRAND.name, 'Munshi');
    assert.equal(PRODUCT_BRAND.developedByText, 'Developed by Khubaib Shah');
    assert.equal(PRODUCT_BRAND.poweredByText, 'Powered by Khubaib Shah');
    assert.equal(BRAND_CONFIG.name, 'Afridi Communication');
    assert.match(BRAND_CONFIG.fullName, /^Afridi Communication/);
    assert.match(BRAND_CONFIG.logoWhiteBg, /^https:\/\/res\.cloudinary\.com\//);
    assert.match(BRAND_CONFIG.logoPrimaryBg, /^https:\/\/res\.cloudinary\.com\//);
  });

  it('defaults owner credentials to afridi.communication@gmail.com / Password@123!', () => {
    const prevOwnerEmail = process.env.OWNER_ADMIN_EMAIL;
    const prevOwnerPw = process.env.OWNER_ADMIN_PASSWORD;
    const prevAllowlist = process.env.PLATFORM_ADMIN_EMAILS;
    delete process.env.OWNER_ADMIN_EMAIL;
    delete process.env.OWNER_ADMIN_PASSWORD;
    delete process.env.PLATFORM_ADMIN_EMAILS;

    try {
      const cfg = getDefaultOwnerAdminConfig();
      assert.equal(cfg.email, 'afridi.communication@gmail.com');
      assert.equal(cfg.password, 'Password@123!');
      assert.equal(cfg.name, 'Afridi Communication');
    } finally {
      if (prevOwnerEmail !== undefined) process.env.OWNER_ADMIN_EMAIL = prevOwnerEmail;
      if (prevOwnerPw !== undefined) process.env.OWNER_ADMIN_PASSWORD = prevOwnerPw;
      if (prevAllowlist !== undefined) process.env.PLATFORM_ADMIN_EMAILS = prevAllowlist;
    }
  });

  it('disables branch & staff creation by default via owner-config.json while supporting env overrides', () => {
    assert.equal(OWNER_PORTAL_CONFIG.allowBranchManagement, false);
    assert.equal(OWNER_PORTAL_CONFIG.allowStaffCreation, false);
    assert.equal(resolveAllowBranchManagement(undefined), false);
    assert.equal(resolveAllowBranchManagement('false'), false);
    assert.equal(resolveAllowBranchManagement('0'), false);
    assert.equal(resolveAllowBranchManagement('true'), true);
    assert.equal(resolveAllowBranchManagement(true), true);

    assert.equal(resolveAllowStaffCreation(undefined), false);
    assert.equal(resolveAllowStaffCreation('true'), true);
    assert.equal(resolveAllowStaffCreation('false'), false);

    const prevServerOverride = process.env.ALLOW_BRANCH_MANAGEMENT;
    const prevStaffOverride = process.env.ALLOW_STAFF_CREATION;
    try {
      delete process.env.ALLOW_BRANCH_MANAGEMENT;
      delete process.env.ALLOW_STAFF_CREATION;
      assert.equal(isBranchManagementAllowed(), false);
      assert.equal(isStaffCreationAllowed(), false);
      process.env.ALLOW_BRANCH_MANAGEMENT = 'true';
      process.env.ALLOW_STAFF_CREATION = 'true';
      assert.equal(isBranchManagementAllowed(), true);
      assert.equal(isStaffCreationAllowed(), true);
    } finally {
      if (prevServerOverride === undefined) {
        delete process.env.ALLOW_BRANCH_MANAGEMENT;
      } else {
        process.env.ALLOW_BRANCH_MANAGEMENT = prevServerOverride;
      }
      if (prevStaffOverride === undefined) {
        delete process.env.ALLOW_STAFF_CREATION;
      } else {
        process.env.ALLOW_STAFF_CREATION = prevStaffOverride;
      }
    }
  });

  it('permanently hides Mobile Spare Parts while keeping Thermal Printer visible and enabled', () => {
    assert.ok(HIDDEN_ADDON_PACK_IDS.includes('pack_spare_parts'));
    assert.equal(HIDDEN_ADDON_PACK_IDS.includes('pack_thermal_printing'), false);
    assert.ok(HIDDEN_FEATURE_KEYS.includes('inventory.spare_parts'));
    assert.equal(HIDDEN_FEATURE_KEYS.includes('pos.thermal_printer'), false);
    assert.equal(VISIBLE_ADDON_PACK_IDS.includes('pack_spare_parts'), false);
    assert.equal(VISIBLE_ADDON_PACK_IDS.includes('pack_thermal_printing'), true);

    const normalized = normalizeTenantFeatureConfig({
      plan: 'base',
      enabledPacks: ['pack_pos_pro', 'pack_spare_parts', 'pack_thermal_printing'],
      overrides: {
        'inventory.spare_parts': true,
        'pos.thermal_printer': true,
      },
    });

    assert.equal(normalized.enabledPacks.includes('pack_spare_parts'), false);
    assert.equal(normalized.enabledPacks.includes('pack_thermal_printing'), true);
    assert.equal(normalized.overrides['inventory.spare_parts'], undefined);
    assert.equal(normalized.overrides['pos.thermal_printer'], true);

    const resolved = resolveTenantFeatures(normalized);
    assert.equal(resolved['inventory.spare_parts'].state, 'disabled');
    assert.equal(resolved['pos.thermal_printer'].state, 'enabled');
  });

  it('routes Owner Dashboard sections including Branch Features (/admin/modules)', () => {
    assert.equal(routeToSection('/admin'), 'overview');
    assert.equal(routeToSection('/admin/shops'), 'shops');
    assert.equal(routeToSection('/admin/modules'), 'modules');
    assert.equal(routeToSection('/admin/sales'), 'sales');
  });

  it('hardcodes MAX 1 staff per branch, fixed sales_worker role, and strict financial restrictions', () => {
    assert.equal(MAX_STAFF_PER_BRANCH, 1);
    assert.equal(HARDCODED_BRANCH_STAFF_ROLE, 'sales_worker');
    assert.deepEqual(HARDCODED_BRANCH_STAFF_PERMISSIONS, {
      canReceivePayments: true,
      canAdjustInventory: true,
      canViewProfit: false,
      canOverrideCreditLimit: false,
      canDeleteOrReverse: false,
    });

    assert.equal(isRestrictedBranchStaff('sales_worker'), true);
    assert.equal(isRestrictedBranchStaff('owner'), false);
    assert.equal(isRestrictedBranchStaff('manager'), false);

    assert.equal(canUserViewBranchFinancials('sales_worker'), false);
    assert.equal(canUserViewBranchFinancials('owner'), true);
    assert.equal(canUserViewBranchFinancials('manager'), true);

    const staffCtx = {
      membershipId: 'mem-1',
      shopId: 'shop-1',
      shopName: 'Afridi Communication Branch 1',
      role: 'sales_worker',
      status: 'active',
      permissionOverrides: {
        ...HARDCODED_BRANCH_STAFF_PERMISSIONS,
        // Even if tampered to true, server guards must still deny profit & financials for sales_worker
        canViewProfit: true,
      },
      featureConfig: {} as ShopMembershipContext['featureConfig'],
      resolvedFeatures: {} as ShopMembershipContext['resolvedFeatures'],
    } as ShopMembershipContext;

    assert.equal(canViewFinancials(staffCtx), false);
    assert.equal(canViewProfit(staffCtx), false);
    assert.equal(canAdjustInventory(staffCtx), true);

    const ownerCtx = {
      ...staffCtx,
      role: 'owner',
    } as ShopMembershipContext;

    assert.equal(canViewFinancials(ownerCtx), true);
    assert.equal(canViewProfit(ownerCtx), true);
  });

  it('accepts safe logo values (empty, null, https URLs, and raster base64 data URLs)', () => {
    assert.equal(isValidSafeLogoUrl(undefined), true);
    assert.equal(isValidSafeLogoUrl(null), true);
    assert.equal(isValidSafeLogoUrl(''), true);
    assert.equal(isValidSafeLogoUrl('https://cdn.example.com/shops/logo.png'), true);
    assert.equal(isValidSafeLogoUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA'), true);
    assert.equal(isValidSafeLogoUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
    assert.equal(isValidSafeLogoUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  });

  it('rejects unsafe logo URLs (javascript, http, SVG XSS, HTML data URLs, oversized payloads)', () => {
    assert.equal(isValidSafeLogoUrl('javascript:alert(1)'), false);
    assert.equal(isValidSafeLogoUrl('http://insecure.example.com/logo.png'), false);
    assert.equal(isValidSafeLogoUrl('data:image/svg+xml;base64,PHN2Zy8+'), false);
    assert.equal(isValidSafeLogoUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isValidSafeLogoUrl('not-a-url'), false);
    assert.equal(
      isValidSafeLogoUrl(`data:image/png;base64,${'A'.repeat(750_000)}`),
      false
    );
  });

  it('recognizes DB-backed Super Admin flag while blocking regular tenant users', () => {
    const prevEmails = process.env.PLATFORM_ADMIN_EMAILS;
    const prevSecret = process.env.PLATFORM_ADMIN_SECRET;
    process.env.PLATFORM_ADMIN_EMAILS = '';
    process.env.PLATFORM_ADMIN_SECRET = '';

    try {
      const regularReq = {
        headers: {},
        authUser: {
          id: 'usr-1',
          email: 'shopowner@example.com',
          name: 'Shop Owner',
          username: 'owner',
          avatarInitials: 'SO',
          phone: '',
          isPlatformAdmin: false,
        },
      } as unknown as AuthenticatedRequest;

      assert.equal(isRequestPlatformAdmin(regularReq), false);

      const dbSuperAdminReq = {
        headers: {},
        authUser: {
          id: 'adm-1',
          email: 'superadmin@example.com',
          name: 'Super Admin',
          username: 'superadmin',
          avatarInitials: 'SA',
          phone: '',
          isPlatformAdmin: true,
        },
      } as unknown as AuthenticatedRequest;

      assert.equal(isRequestPlatformAdmin(dbSuperAdminReq), true);
    } finally {
      process.env.PLATFORM_ADMIN_EMAILS = prevEmails;
      process.env.PLATFORM_ADMIN_SECRET = prevSecret;
    }
  });

  it('still honors server-side PLATFORM_ADMIN_SECRET header override', () => {
    const prevSecret = process.env.PLATFORM_ADMIN_SECRET;
    process.env.PLATFORM_ADMIN_SECRET = 'unit-test-super-secret-key';

    try {
      const validKeyReq = {
        headers: { 'x-platform-admin-key': 'unit-test-super-secret-key' },
      } as unknown as Request;
      const wrongKeyReq = {
        headers: { 'x-platform-admin-key': 'wrong-key' },
      } as unknown as Request;

      assert.equal(isRequestPlatformAdmin(validKeyReq as AuthenticatedRequest), true);
      assert.equal(isRequestPlatformAdmin(wrongKeyReq as AuthenticatedRequest), false);
    } finally {
      process.env.PLATFORM_ADMIN_SECRET = prevSecret;
    }
  });
});
