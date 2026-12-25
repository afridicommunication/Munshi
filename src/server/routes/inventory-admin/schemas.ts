import { z } from 'zod';

export const dealerSchema = z.object({
  id: z.string().optional(),
  businessName: z.string().trim().min(1).max(160),
  accountType: z.enum(['customer', 'supplier', 'both']).optional().default('customer'),
  contactPerson: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  whatsapp: z.string().trim().max(40).optional().default(''),
  address: z.string().trim().max(240).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  creditLimit: z.number().nonnegative().optional().default(0),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});

export const productSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(1).max(80),
  barcode: z.string().trim().max(120).optional().default(''),
  name: z.string().trim().min(1).max(200),
  brandId: z.string().optional().default(''),
  brandName: z.string().trim().max(100).optional().default(''),
  categoryId: z.string().optional().default(''),
  categoryName: z.string().trim().max(100).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  purchaseCost: z.number().nonnegative().default(0),
  sellingPrice: z.number().nonnegative().default(0),
  dozenPrice: z.number().nonnegative().optional(),
  cartonPrice: z.number().nonnegative().optional(),
  minStockLevel: z.number().int().nonnegative().default(5),
  unit: z.string().trim().max(40).default('Piece'),
  cartonPackSize: z.number().int().positive().optional(),
  trackingType: z.enum(['quantity', 'serialized']).default('quantity'),
  status: z.enum(['active', 'inactive']).default('active'),
  initialLocations: z
    .array(z.object({ shelfId: z.string().optional().default(''), quantity: z.number().int().nonnegative() }))
    .optional(),
});

export const categoryCreateSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(240).optional().default(''),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});
export const categoryPatchSchema = categoryCreateSchema.omit({ id: true }).partial();

export const brandCreateSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(100),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});
export const brandPatchSchema = brandCreateSchema.omit({ id: true }).partial();

export const shelfCreateSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{3,80}$/)
    .optional(),
  shelfNumber: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(240).optional().default(''),
  warehouseId: z.string().trim().max(60).optional().default('wh-main'),
  status: z.enum(['active', 'inactive']).optional().default('active'),
});
export const shelfPatchSchema = shelfCreateSchema.omit({ id: true }).partial();
