export interface Category {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'inactive';
}

export interface Brand {
  id: string;
  name: string;
  status: 'active' | 'inactive';
}

export interface Shelf {
  id: string;
  shelfNumber: string;
  name: string;
  description: string;
  warehouseId: string;
  status: 'active' | 'inactive';
}

export type ProductPackagingUnit = 'piece' | 'dozen' | 'carton';

export interface PackagingUnitConfig {
  unit: ProductPackagingUnit;
  label: string;
  shortLabel: string;
  multiplier: number;
}

export type PtaStatus = 'PTA Approved' | 'Non-PTA' | 'JV / Locked';
export type MobileUnitStatus = 'available' | 'sold' | 'returned';
export type MobileUnitSourceType = 'wholesale_lot' | 'customer_purchase';
export type CplcStatus = 'clear' | 'pending' | 'blocked' | 'not_applicable';
export type MobilePhoneType = 'iphone' | 'android' | 'keypad';

export interface MobileUnitSpecSnapshot {
  unitId: string;
  imei: string;
  phoneType?: MobilePhoneType;
  brandName?: string;
  ram?: string;
  storage: string;
  color: string;
  batteryHealth?: number | null;
  ptaStatus: PtaStatus;
  lotNumber: string;
}

export interface MobileUnit {
  id: string;
  imei: string;
  productId: string;
  modelName: string;
  brandName: string;
  phoneType?: MobilePhoneType;
  ram?: string;
  storage: string;
  color: string;
  batteryHealth?: number | null;
  ptaStatus: PtaStatus;
  lotNumber: string;
  supplier?: string;
  supplierPhone?: string;
  supplierDealerId?: string;
  supplierPurchaseId?: string;
  shelfId: string;
  shelfNumber: string;
  purchaseCost: number;
  sellingPrice: number;
  status: MobileUnitStatus;
  addedAt: string;
  addedBy: string;
  soldSaleId?: string;
  soldInvoiceNumber?: string;
  soldToDealerId?: string;
  soldToDealerName?: string;
  soldAt?: string;
  soldPrice?: number;
  notes?: string;
  idempotencyKey?: string;
  sourceType?: MobileUnitSourceType;
  sellerName?: string;
  sellerPhone?: string;
  sellerCnic?: string;
  isCplcClear?: boolean;
  cplcStatus?: CplcStatus;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  brandId: string;
  brandName: string;
  categoryId: string;
  categoryName: string;
  description: string;
  purchaseCost: number;
  sellingPrice: number;
  dozenPrice?: number;
  cartonPrice?: number;
  minStockLevel: number;
  unit: string;
  cartonPackSize?: number;
  trackingType?: 'quantity' | 'serialized';
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface InventoryLocation {
  id: string;
  productId: string;
  shelfId: string;
  shelfNumber: string;
  quantity: number;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  fromShelfId: string;
  fromShelfNumber: string;
  toShelfId: string;
  toShelfNumber: string;
  quantity: number;
  performedById: string;
  performedByName: string;
  createdAt: string;
  notes?: string;
}

export interface StockAdjustment {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  shelfId: string;
  shelfNumber: string;
  previousQuantity: number;
  newQuantity: number;
  difference: number;
  reason: 'Damaged' | 'Lost' | 'Missing' | 'Counting error' | 'Unknown' | 'Other';
  performedById: string;
  performedByName: string;
  createdAt: string;
  approvalStatus: 'approved' | 'pending_approval';
  approvedBy?: string;
  notes?: string;
}
