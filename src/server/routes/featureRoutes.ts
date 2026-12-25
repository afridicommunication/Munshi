import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { ensureRuntimeSchema, getDb } from '../../db/index.ts';
import { auditLogs, shops } from '../../db/schema.ts';
import {
  AuthenticatedRequest,
  formatServerTimestamp,
  isRequestPlatformAdmin,
  makeId,
  requireAuth,
  requirePlatformAdmin,
  requireShopContext,
} from '../auth.ts';
import {
  ADDON_PACKS,
  ALL_ADDON_PACK_IDS,
  ALL_FEATURE_KEYS,
  FEATURE_DEFINITIONS,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
  summarizeResolvedFeatures,
  type AddonPackId,
  type FeatureKey,
  type TenantFeatureConfig,
} from '../../lib/featureFlags.ts';

export const featureRouter = Router();

const validPackSet = new Set<string>(ALL_ADDON_PACK_IDS);
const validFeatureSet = new Set<string>(ALL_FEATURE_KEYS);

const updateFeaturesSchema = z.object({
  enabledPacks: z
    .array(z.string())
    .refine((arr) => arr.every((id) => validPackSet.has(id)), {
      message: 'One or more add-on pack IDs are invalid.',
    })
    .optional(),
  overrides: z
    .record(z.string(), z.union([z.boolean(), z.null()]))
    .refine((rec) => Object.keys(rec).every((k) => validFeatureSet.has(k)), {
      message: 'One or more feature flag keys are invalid.',
    })
    .optional(),
  resetToDefaults: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// GET /api/v1/features — Read-only effective entitlements for the active shop
// ---------------------------------------------------------------------------
featureRouter.get(
  '/features',
  requireAuth,
  requireShopContext,
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    return res.json({
      shopId: ctx.shopId,
      shopName: ctx.shopName,
      config: ctx.featureConfig,
      resolved: ctx.resolvedFeatures,
      summary: summarizeResolvedFeatures(ctx.resolvedFeatures),
      packs: ADDON_PACKS,
      definitions: FEATURE_DEFINITIONS,
      isPlatformAdmin: isRequestPlatformAdmin(req),
    });
  }
);

// Note: GET /api/v1/platform/shops (enriched with branding, owners, and monthly sales)
// is served by platformAdminRoutes.ts.

// ---------------------------------------------------------------------------
// PATCH /api/v1/platform/shops/:shopId/features — Platform Admin entitlement update
// ---------------------------------------------------------------------------
featureRouter.patch(
  '/platform/shops/:shopId/features',
  requirePlatformAdmin,
  async (req: AuthenticatedRequest, res) => {
    const parsed = updateFeaturesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid feature configuration payload.',
      });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const targetShopId = String(req.params.shopId || '').trim();
      if (!targetShopId) {
        return res.status(400).json({ error: 'Missing target shopId.' });
      }

      const [existingShop] = await db
        .select({
          id: shops.id,
          name: shops.name,
          featureConfig: shops.featureConfig,
        })
        .from(shops)
        .where(eq(shops.id, targetShopId))
        .limit(1);

      if (!existingShop) {
        return res.status(404).json({ error: 'Target shop workspace not found.' });
      }

      const prevConfig = normalizeTenantFeatureConfig(existingShop.featureConfig);
      let nextConfig: TenantFeatureConfig;

      if (parsed.data.resetToDefaults) {
        nextConfig = normalizeTenantFeatureConfig(null);
      } else {
        const nextEnabledPacks: AddonPackId[] =
          parsed.data.enabledPacks !== undefined
            ? Array.from(new Set(parsed.data.enabledPacks as AddonPackId[]))
            : [...prevConfig.enabledPacks];

        const nextOverrides: Partial<Record<FeatureKey, boolean>> = { ...prevConfig.overrides };
        if (parsed.data.overrides !== undefined) {
          for (const [k, v] of Object.entries(parsed.data.overrides)) {
            const key = k as FeatureKey;
            if (v === null) {
              delete nextOverrides[key];
            } else {
              nextOverrides[key] = v;
            }
          }
        }

        nextConfig = {
          plan: 'base',
          enabledPacks: nextEnabledPacks,
          overrides: nextOverrides,
        };
      }

      const resolved = resolveTenantFeatures(nextConfig);
      const summary = summarizeResolvedFeatures(resolved);
      const actor = req.platformAdminActor || {
        type: 'secret_key' as const,
        id: 'platform-admin',
        name: 'Platform Admin',
      };

      await db.transaction(async (tx) => {
        await tx
          .update(shops)
          .set({
            featureConfig: nextConfig,
            updatedAt: new Date(),
          })
          .where(eq(shops.id, targetShopId));

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: targetShopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: actor.id,
          actorName: actor.name,
          actorRole: 'owner',
          actionVerb: 'Updated',
          entityType: 'Settings',
          entityId: targetShopId,
          summary: `Platform Admin updated shop modules (${nextConfig.enabledPacks.length} packs active, ${Object.keys(nextConfig.overrides).length} overrides)`,
          beforeState: JSON.stringify(prevConfig),
          afterState: JSON.stringify(nextConfig),
        });
      });

      return res.json({
        shopId: existingShop.id,
        shopName: existingShop.name,
        config: nextConfig,
        resolved,
        summary,
      });
    } catch (err) {
      console.error('Failed to update shop feature flags:', err);
      return res.status(500).json({ error: 'Unable to update shop feature configuration.' });
    }
  }
);
