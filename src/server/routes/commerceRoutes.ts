import { Router } from 'express';
import { requireAuth, requireShopContext } from '../auth.ts';
import { bootstrapRouter } from './commerce/bootstrapRoutes.ts';
import { salesPaymentsRouter } from './commerce/salesPaymentsRoutes.ts';
import { mobileUnitsRouter } from './commerce/mobileUnitsRoutes.ts';
import { reversalAndDeleteRouter } from './commerce/reversalAndDeleteRoutes.ts';
import { dailyRegisterAndFinanceRouter } from './commerce/dailyRegisterAndFinanceRoutes.ts';
import { scalableReadRouter } from './commerce/scalableReadRoutes.ts';

export const commerceRouter = Router();

commerceRouter.use(requireAuth, requireShopContext);
commerceRouter.use(bootstrapRouter);
commerceRouter.use(scalableReadRouter);
commerceRouter.use(salesPaymentsRouter);
commerceRouter.use(mobileUnitsRouter);
commerceRouter.use(reversalAndDeleteRouter);
commerceRouter.use(dailyRegisterAndFinanceRouter);
