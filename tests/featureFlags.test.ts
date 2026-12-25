import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADDON_PACKS,
  ALL_ADDON_PACK_IDS,
  ALL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  HIDDEN_ADDON_PACK_IDS,
  HIDDEN_FEATURE_KEYS,
  PACK_FEATURE_KEYS,
  VISIBLE_ADDON_PACK_IDS,
  createDefaultTenantFeatureConfig,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
  getFeatureDependents,
  evaluateAnyFeatureAccess,
  evaluateRouteAccess,
  getFirstAccessibleRoute,
  summarizeResolvedFeatures,
  type TenantFeatureConfig,
} from '../src/lib/featureFlags';

  test('Registry inventory: 43 granular features across Base (13) + 10 Add-On Packs (30), with 1 hidden pack', () => {
    assert.equal(ALL_FEATURE_KEYS.length, 43);
    assert.equal(ALL_ADDON_PACK_IDS.length, 10);
    assert.equal(VISIBLE_ADDON_PACK_IDS.length, 9);
    assert.equal(HIDDEN_ADDON_PACK_IDS.length, 1);
    assert.equal(Object.keys(ADDON_PACKS).length, 10);
    assert.equal(PACK_FEATURE_KEYS.base.length, 13);

    let addonCount = 0;
    for (const packId of ALL_ADDON_PACK_IDS) {
      assert.ok(PACK_FEATURE_KEYS[packId].length > 0, `Pack ${packId} must contain features`);
      addonCount += PACK_FEATURE_KEYS[packId].length;
    }
    assert.equal(addonCount, 30);

    // Verify every declared dependency refers to a real FeatureKey and has no self-dependency
    for (const key of ALL_FEATURE_KEYS) {
      const def = FEATURE_DEFINITIONS[key];
      for (const dep of def.dependsOn) {
        assert.ok(FEATURE_DEFINITIONS[dep], `Dependency ${dep} of ${key} must exist`);
        assert.notEqual(dep, key, `Feature ${key} cannot depend on itself`);
      }
    }
  });

    test('Safe migration default: null/undefined/malformed config resolves 42 visible features enabled and 1 hidden feature disabled', () => {
      for (const input of [null, undefined, 'invalid', 123] as unknown[]) {
        const normalized = normalizeTenantFeatureConfig(input);
        assert.equal(normalized.plan, 'base');
        assert.deepEqual(normalized.enabledPacks, [...VISIBLE_ADDON_PACK_IDS]);
        assert.deepEqual(normalized.overrides, {});

        const resolved = resolveTenantFeatures(normalized);
        const summary = summarizeResolvedFeatures(resolved);
        assert.equal(summary.total, 42);
        assert.equal(summary.enabled, 42);
        assert.equal(summary.disabled, 0);
        assert.equal(summary.locked, 0);
        for (const hiddenKey of HIDDEN_FEATURE_KEYS) {
          assert.equal(resolved[hiddenKey].state, 'disabled');
        }
      }
    });

    test('Normalization strips unknown pack IDs, invalid feature keys, and non-boolean overrides', () => {
      const normalized = normalizeTenantFeatureConfig({
        plan: 'enterprise_fake',
        enabledPacks: ['pack_pos_pro', 'pack_pos_pro', 'pack_nonexistent', 42],
        overrides: {
          'pos.invoice_discounts': false,
          'fake.feature': true,
          'pos.checkout': 'yes',
        },
      });

      assert.equal(normalized.plan, 'base');
      assert.deepEqual(normalized.enabledPacks, ['pack_pos_pro']);
      assert.deepEqual(normalized.overrides, { 'pos.invoice_discounts': false });
    });

      test('Base-only subscription: 13 base features enabled (incl. owner drawings), 29 visible add-on features locked, 1 hidden feature disabled', () => {
        const config: TenantFeatureConfig = {
          plan: 'base',
          enabledPacks: [],
          overrides: {},
        };
        const resolved = resolveTenantFeatures(config);
        const summary = summarizeResolvedFeatures(resolved);

        assert.equal(summary.enabled, 13);
        assert.equal(summary.locked, 29);
        assert.equal(summary.disabled, 0);
        assert.equal(resolved['cash.owner_drawings'].state, 'enabled');
        assert.equal(resolved['expenses.management'].state, 'locked');
        assert.equal(resolved['expenses.management'].requiredPackId, 'pack_expense_management');

        for (const key of PACK_FEATURE_KEYS.base) {
          assert.equal(resolved[key].state, 'enabled');
          assert.equal(resolved[key].reason, 'base_plan');
        }

        for (const packId of VISIBLE_ADDON_PACK_IDS) {
          for (const key of PACK_FEATURE_KEYS[packId]) {
            assert.equal(resolved[key].state, 'locked');
            assert.equal(resolved[key].requiredPackId, packId);
          }
        }
        for (const hiddenKey of HIDDEN_FEATURE_KEYS) {
          assert.equal(resolved[hiddenKey].state, 'disabled');
        }
      });

      test('Admin override precedence: explicit false disables even Base/Pack features; explicit true unlocks locked pack feature', () => {
        const config: TenantFeatureConfig = {
          plan: 'base',
          enabledPacks: ['pack_serialized_mobiles'],
          overrides: {
            'pos.invoice_discounts': false, // Base feature manually disabled
            'mobiles.lot_qr_intake': false, // Included pack feature manually disabled
            'dealers.directory': true, // Locked pack feature explicitly granted by Platform Admin
          },
        };

        const resolved = resolveTenantFeatures(config);

        assert.equal(resolved['pos.invoice_discounts'].state, 'disabled');
        assert.equal(resolved['pos.invoice_discounts'].reason, 'disabled_by_admin');

        assert.equal(resolved['mobiles.imei_inventory'].state, 'enabled');
        assert.equal(resolved['mobiles.lot_qr_intake'].state, 'disabled');
        assert.equal(resolved['mobiles.lot_qr_intake'].reason, 'disabled_by_admin');

        // Dealers directory unlocked via override while credit_ledger remains locked
        assert.equal(resolved['dealers.directory'].state, 'enabled');
        assert.equal(resolved['dealers.directory'].reason, 'admin_override_enabled');
        assert.equal(resolved['dealers.credit_ledger'].state, 'locked');
        assert.equal(resolved['dealers.credit_ledger'].requiredPackId, 'pack_dealer_khata');
      });

      test('Multi-level dependency cascade: disabling parent disables all transitive dependents', () => {
        const config = createDefaultTenantFeatureConfig();
        config.overrides['dealers.directory'] = false;

        const resolved = resolveTenantFeatures(config);

        assert.equal(resolved['dealers.directory'].state, 'disabled');
        assert.equal(resolved['dealers.directory'].reason, 'disabled_by_admin');

        // Direct dependent
        assert.equal(resolved['dealers.credit_ledger'].state, 'disabled');
        assert.equal(resolved['dealers.credit_ledger'].reason, 'dependency_disabled');
        assert.equal(resolved['dealers.credit_ledger'].blockedByDependency, 'dealers.directory');

        // Transitive dependents (depend on dealers.credit_ledger)
        assert.equal(resolved['dealers.cash_loans'].state, 'disabled');
        assert.equal(resolved['dealers.cash_loans'].reason, 'dependency_disabled');
        assert.equal(resolved['dealers.cash_loans'].blockedByDependency, 'dealers.credit_ledger');

        assert.equal(resolved['dealers.whatsapp_statements'].state, 'disabled');
        assert.equal(resolved['dealers.whatsapp_statements'].reason, 'dependency_disabled');

        assert.equal(resolved['reports.receivables_aging'].state, 'disabled');
        assert.equal(resolved['reports.receivables_aging'].reason, 'dependency_disabled');

        // Unrelated modules remain completely unaffected
        assert.equal(resolved['pos.checkout'].state, 'enabled');
        assert.equal(resolved['mobiles.imei_inventory'].state, 'enabled');
        assert.equal(resolved['inventory.products_catalog'].state, 'enabled');
        assert.equal(resolved['reports.sales_summary'].state, 'enabled');
      });

      test('Cross-pack dependency lock cascade: enabling Reports without Dealer Khata locks receivables_aging with pack_dealer_khata', () => {
        const config: TenantFeatureConfig = {
          plan: 'base',
          enabledPacks: ['pack_reports_analytics'],
          overrides: {},
        };

        const resolved = resolveTenantFeatures(config);

        // Sales summary has no cross-pack dependency -> enabled
        assert.equal(resolved['reports.sales_summary'].state, 'enabled');

        // Receivables aging depends on dealers.credit_ledger (pack_dealer_khata) -> locked
        assert.equal(resolved['reports.receivables_aging'].state, 'locked');
        assert.equal(resolved['reports.receivables_aging'].reason, 'dependency_locked');
        assert.equal(resolved['reports.receivables_aging'].blockedByDependency, 'dealers.credit_ledger');
        assert.equal(resolved['reports.receivables_aging'].requiredPackId, 'pack_dealer_khata');

        // Stock valuation depends on inventory.products_catalog (pack_warehouse_stock) -> locked
        assert.equal(resolved['reports.stock_valuation'].state, 'locked');
        assert.equal(resolved['reports.stock_valuation'].reason, 'dependency_locked');
        assert.equal(resolved['reports.stock_valuation'].requiredPackId, 'pack_warehouse_stock');

        // Staff performance depends on admin.staff_management (pack_team_governance) -> locked
        assert.equal(resolved['reports.staff_performance'].state, 'locked');
        assert.equal(resolved['reports.staff_performance'].reason, 'dependency_locked');
        assert.equal(resolved['reports.staff_performance'].requiredPackId, 'pack_team_governance');
      });

      test('Multi-parent dependency: stock_movements requires BOTH products_catalog and racks_shelves', () => {
        const config = createDefaultTenantFeatureConfig();
        config.overrides['inventory.racks_shelves'] = false;

        const resolved = resolveTenantFeatures(config);
        assert.equal(resolved['inventory.products_catalog'].state, 'enabled');
        assert.equal(resolved['inventory.stock_movements'].state, 'disabled');
        assert.equal(resolved['inventory.stock_movements'].blockedByDependency, 'inventory.racks_shelves');
        // Stock adjustments only requires products_catalog, so it stays enabled!
        assert.equal(resolved['inventory.stock_adjustments'].state, 'enabled');
      });

      test('getFeatureDependents returns direct dependents accurately', () => {
        const posDependents = getFeatureDependents('pos.checkout');
        assert.ok(posDependents.includes('pos.walkin_customer_capture'));
        assert.ok(posDependents.includes('pos.invoice_discounts'));
        assert.ok(posDependents.includes('pos.live_profit_preview'));
        assert.ok(posDependents.includes('pos.parked_bills'));
        assert.ok(posDependents.includes('pos.barcode_scanner'));
      });

      test('evaluateAnyFeatureAccess prioritizes enabled > locked > disabled', () => {
        const config: TenantFeatureConfig = {
          plan: 'base',
          enabledPacks: [],
          overrides: {
            'catalog.categories_brands': false,
          },
        };
        const resolved = resolveTenantFeatures(config);

        // categories_brands is disabled, racks_shelves is locked -> ANY access returns locked
        const mixed = evaluateAnyFeatureAccess(
          ['catalog.categories_brands', 'inventory.racks_shelves'],
          resolved
        );
        assert.equal(mixed.state, 'locked');
        assert.equal(mixed.primaryEntry?.key, 'inventory.racks_shelves');

        // One enabled + one disabled -> enabled
        const hasEnabled = evaluateAnyFeatureAccess(
          ['catalog.categories_brands', 'pos.checkout'],
          resolved
        );
        assert.equal(hasEnabled.state, 'enabled');
        assert.equal(hasEnabled.primaryEntry?.key, 'pos.checkout');
      });

      test('Route access guard handles aliases, dynamic dealer prefix, locked/disabled states, and Settings fallback', () => {
        const config: TenantFeatureConfig = {
          plan: 'base',
          enabledPacks: ['pack_warehouse_stock'],
          overrides: {
            'dashboard.overview': false,
            'inventory.stock_movements': false,
          },
        };
        const resolved = resolveTenantFeatures(config);

        // Root alias '/' -> '/dashboard' -> disabled
        assert.equal(evaluateRouteAccess('/', resolved).state, 'disabled');
        assert.equal(evaluateRouteAccess('/dashboard', resolved).state, 'disabled');

        // Alias '/movements' -> '/inventory/movements' -> disabled
        assert.equal(evaluateRouteAccess('/movements', resolved).state, 'disabled');

        // Alias '/adjustments' -> '/inventory/adjustments' -> enabled
        assert.equal(evaluateRouteAccess('/adjustments', resolved).state, 'enabled');

        // Locked pack route '/dealers', '/dealers/dlr-123', and '/expenses'
        assert.equal(evaluateRouteAccess('/dealers', resolved).state, 'locked');
        assert.equal(evaluateRouteAccess('/dealers/dlr-123', resolved).state, 'locked');
        assert.equal(evaluateRouteAccess('/expenses', resolved).state, 'locked');

        // Settings is ALWAYS accessible even when other modules are off
        assert.equal(evaluateRouteAccess('/settings', resolved).state, 'enabled');
        assert.equal(evaluateRouteAccess('/settings/plans', resolved).state, 'enabled');

        // First accessible route skips disabled /dashboard and lands on /sales/new
        assert.equal(getFirstAccessibleRoute(resolved), '/sales/new');
      });

      test('getFirstAccessibleRoute falls back to /settings if every operational route is disabled', () => {
        const overrides: Partial<Record<(typeof ALL_FEATURE_KEYS)[number], boolean>> = {};
        for (const key of ALL_FEATURE_KEYS) {
          overrides[key] = false;
        }
        const resolved = resolveTenantFeatures({
          plan: 'base',
          enabledPacks: [],
          overrides,
        });
        assert.equal(getFirstAccessibleRoute(resolved), '/settings');
      });

      test('Backend middleware requireFeature & requireAnyFeature enforce 403 FEATURE_DISABLED vs FEATURE_UPGRADE_REQUIRED with strict tenant isolation', async () => {
        const {
          requireFeature,
          requireAnyFeature,
          hasValidPlatformAdminKey,
          isPlatformAdminEmail,
          isRequestPlatformAdmin,
        } = await import('../src/server/auth.ts');

        const createMockRes = () => {
          const out: { statusCode: number; payload: any } = { statusCode: 200, payload: null };
          const res: any = {
            status(code: number) {
              out.statusCode = code;
              return res;
            },
            json(body: any) {
              out.payload = body;
              return res;
            },
          };
          return { res, out };
        };

        const tenantAConfig: TenantFeatureConfig = {
          plan: 'base',
          enabledPacks: ['pack_warehouse_stock'],
          overrides: {
            'mobiles.imei_inventory': false,
            'pos.invoice_discounts': false,
          },
        };
        const tenantAResolved = resolveTenantFeatures(tenantAConfig);
        const tenantBConfig = createDefaultTenantFeatureConfig();
        const tenantBResolved = resolveTenantFeatures(tenantBConfig);

        const reqA: any = {
          shopCtx: {
            membershipId: 'mem-a',
            shopId: 'shop-a',
            shopName: 'Tenant A',
            role: 'owner',
            status: 'active',
            permissionOverrides: {},
            featureConfig: tenantAConfig,
            resolvedFeatures: tenantAResolved,
          },
        };
        const reqB: any = {
          shopCtx: {
            membershipId: 'mem-b',
            shopId: 'shop-b',
            shopName: 'Tenant B',
            role: 'owner',
            status: 'active',
            permissionOverrides: {},
            featureConfig: tenantBConfig,
            resolvedFeatures: tenantBResolved,
          },
        };

        // Tenant A: Locked pack feature -> 403 FEATURE_UPGRADE_REQUIRED
        {
          const { res, out } = createMockRes();
          let calledNext = false;
          requireFeature('dealers.directory')(reqA, res, () => {
            calledNext = true;
          });
          assert.equal(calledNext, false);
          assert.equal(out.statusCode, 403);
          assert.equal(out.payload.code, 'FEATURE_UPGRADE_REQUIRED');
          assert.equal(out.payload.requiredPackId, 'pack_dealer_khata');
        }

        // Tenant A: Explicitly disabled feature -> 403 FEATURE_DISABLED
        {
          const { res, out } = createMockRes();
          let calledNext = false;
          requireFeature('mobiles.imei_inventory')(reqA, res, () => {
            calledNext = true;
          });
          assert.equal(calledNext, false);
          assert.equal(out.statusCode, 403);
          assert.equal(out.payload.code, 'FEATURE_DISABLED');
          assert.equal(out.payload.featureKey, 'mobiles.imei_inventory');
        }

        // Tenant A: Dependency-disabled child -> 403 FEATURE_DISABLED with blockedByDependency
        {
          const { res, out } = createMockRes();
          let calledNext = false;
          requireFeature('mobiles.lot_qr_intake')(reqA, res, () => {
            calledNext = true;
          });
          assert.equal(calledNext, false);
          assert.equal(out.statusCode, 403);
          assert.equal(out.payload.code, 'FEATURE_DISABLED');
          assert.equal(out.payload.blockedByDependency, 'mobiles.imei_inventory');
        }

        // Tenant A: Enabled module remains accessible (module independence)
        {
          const { res } = createMockRes();
          let calledNext = false;
          requireFeature('inventory.products_catalog')(reqA, res, () => {
            calledNext = true;
          });
          assert.equal(calledNext, true);
        }

        // Tenant B: Completely isolated from Tenant A's restrictions
        {
          const { res } = createMockRes();
          let dealersNext = false;
          let mobilesNext = false;
          requireFeature('dealers.directory')(reqB, res, () => {
            dealersNext = true;
          });
          requireFeature('mobiles.imei_inventory')(reqB, res, () => {
            mobilesNext = true;
          });
          assert.equal(dealersNext, true);
          assert.equal(mobilesNext, true);
        }

        // requireAnyFeature allows if ANY key is enabled, otherwise prefers locked over disabled
        {
          const { res, out } = createMockRes();
          let calledNext = false;
          requireAnyFeature(['mobiles.imei_inventory', 'dealers.directory'])(reqA, res, () => {
            calledNext = true;
          });
          assert.equal(calledNext, false);
          assert.equal(out.statusCode, 403);
          assert.equal(out.payload.code, 'FEATURE_UPGRADE_REQUIRED');
        }

        // Platform Admin governance (secret key + email allowlist, separated from shop owner role)
        const prevSecret = process.env.PLATFORM_ADMIN_SECRET;
        const prevEmails = process.env.PLATFORM_ADMIN_EMAILS;
        try {
          process.env.PLATFORM_ADMIN_SECRET = 'test-super-secret-key-12345';
          process.env.PLATFORM_ADMIN_EMAILS = 'ops@munshi.app, superadmin@munshi.app';

          assert.equal(hasValidPlatformAdminKey({ headers: {} } as any), false);
          assert.equal(
            hasValidPlatformAdminKey({ headers: { 'x-platform-admin-key': 'wrong-key' } } as any),
            false
          );
          assert.equal(
            hasValidPlatformAdminKey({
              headers: { 'x-platform-admin-key': 'test-super-secret-key-12345' },
            } as any),
            true
          );

          assert.equal(isPlatformAdminEmail('tenant-owner@shop.pk'), false);
          assert.equal(isPlatformAdminEmail('OPS@MUNSHI.APP'), true);
          assert.equal(
            isRequestPlatformAdmin({
              headers: {},
              authUser: { email: 'tenant-owner@shop.pk' },
            } as any),
            false
          );
          assert.equal(
            isRequestPlatformAdmin({
              headers: {},
              authUser: { email: 'superadmin@munshi.app' },
            } as any),
            true
          );
        } finally {
          if (prevSecret === undefined) delete process.env.PLATFORM_ADMIN_SECRET;
          else process.env.PLATFORM_ADMIN_SECRET = prevSecret;
          if (prevEmails === undefined) delete process.env.PLATFORM_ADMIN_EMAILS;
          else process.env.PLATFORM_ADMIN_EMAILS = prevEmails;
        }
      });

