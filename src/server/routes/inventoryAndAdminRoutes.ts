import { Router } from 'express';
import { ensureRuntimeSchema } from '../../db/index.ts';
import { requireAuth, requireShopContext } from '../auth.ts';
import { dealersAdminRouter } from './inventory-admin/dealersRoutes.ts';
import { catalogAdminRouter } from './inventory-admin/catalogRoutes.ts';
import { stockOpsAdminRouter } from './inventory-admin/stockOpsRoutes.ts';
import { shopAdminRouter } from './inventory-admin/shopAdminRoutes.ts';
import { hardDeleteAdminRouter } from './inventory-admin/hardDeleteRoutes.ts';

export const inventoryAdminRouter = Router();

inventoryAdminRouter.use(requireAuth, requireShopContext);
inventoryAdminRouter.use(async (_req, res, next) => {
  try {
    await ensureRuntimeSchema();
    return next();
  } catch (err) {
    console.error('Runtime schema check failed:', err);
    return res.status(500).json({ error: 'Unable to prepare database schema.' });
  }
});

inventoryAdminRouter.use(dealersAdminRouter);
inventoryAdminRouter.use(catalogAdminRouter);
inventoryAdminRouter.use(stockOpsAdminRouter);
inventoryAdminRouter.use(shopAdminRouter);
inventoryAdminRouter.use(hardDeleteAdminRouter);
