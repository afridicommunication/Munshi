import { Category, Brand, Shelf, Product, InventoryLocation } from '../types';

export const SPARE_PARTS_CATEGORY_PREFIX = 'cat-sp-';
export const SPARE_PARTS_SHELF_PREFIX = 'shf-sp-';
export const SPARE_PARTS_PRODUCT_PREFIX = 'prd-sp-';

export function isSparePartCategoryId(categoryId?: string | null): boolean {
  return Boolean(categoryId && categoryId.startsWith(SPARE_PARTS_CATEGORY_PREFIX));
}

export function isSparePartProductId(productId?: string | null): boolean {
  return Boolean(productId && productId.startsWith(SPARE_PARTS_PRODUCT_PREFIX));
}

export const accessoryCategories: Category[] = [
  { id: 'cat-1', name: 'Cables', description: 'Type-C, Lightning and Micro USB charging cables', status: 'active' },
  { id: 'cat-2', name: 'Fast Chargers', description: 'Wall adapters, PD fast chargers and travel plugs', status: 'active' },
  { id: 'cat-3', name: 'Power Banks', description: '10000mAh and 20000mAh portable power banks', status: 'active' },
  { id: 'cat-4', name: 'Handsfree', description: 'Wired 3.5mm and Type-C handsfree earphones', status: 'active' },
  { id: 'cat-5', name: 'Earbuds', description: 'Wireless Bluetooth earbuds and neckbands', status: 'active' },
  { id: 'cat-6', name: 'Mobile Covers', description: 'Silicone, matte, clear and MagSafe back covers', status: 'active' },
  { id: 'cat-7', name: 'Screen Protectors', description: '9D, 11D, privacy glass and camera lens protectors', status: 'active' },
  { id: 'cat-8', name: 'Adapters & Hubs', description: 'OTG connectors, Type-C hubs and audio splitters', status: 'active' },
  { id: 'cat-9', name: 'Car Accessories', description: 'Car holders, car chargers and FM modulators', status: 'active' },
  { id: 'cat-10', name: 'Smart Watches', description: 'Calling smart watches, fitness bands and straps', status: 'active' },
];

export const sparePartsCategories: Category[] = [
  { id: 'cat-sp-1', name: 'LCD & Panels', description: 'iPhone, Samsung, Vivo, Infinix and Tecno display panels', status: 'active' },
  { id: 'cat-sp-2', name: 'Mobile Batteries', description: 'Zero-cycle iPhone and Android replacement batteries', status: 'active' },
  { id: 'cat-sp-3', name: 'Charging Strips & Ports', description: 'Sub-boards, charging flex strips and Type-C jacks', status: 'active' },
  { id: 'cat-sp-4', name: 'Back Glass & Housing', description: 'Replacement back glass, middle frames and SIM trays', status: 'active' },
  { id: 'cat-sp-5', name: 'Camera & Speakers', description: 'Camera glass, ear speakers, ringers and mic flex', status: 'active' },
  { id: 'cat-sp-6', name: 'Glue & Repair Tools', description: 'T-7000 / B-7000 glue, solder wire, flux and repair tools', status: 'active' },
];

export const initialCategories: Category[] = [
  ...accessoryCategories,
  ...sparePartsCategories,
];

export const initialBrands: Brand[] = [
  { id: 'brd-1', name: 'Faster', status: 'active' },
  { id: 'brd-2', name: 'Ronin', status: 'active' },
  { id: 'brd-3', name: 'Audionic', status: 'active' },
  { id: 'brd-4', name: 'Dany', status: 'active' },
  { id: 'brd-5', name: 'Samsung', status: 'active' },
  { id: 'brd-6', name: 'Apple', status: 'active' },
  { id: 'brd-7', name: 'Generic', status: 'active' },
  { id: 'brd-8', name: 'Xiaomi', status: 'active' },
  { id: 'brd-9', name: 'Anker', status: 'active' },
  { id: 'brd-10', name: 'Baseus', status: 'active' },
  { id: 'brd-11', name: 'Joyroom', status: 'active' },
  { id: 'brd-12', name: 'Ugreen', status: 'active' },
  { id: 'brd-13', name: 'LDNIO', status: 'active' },
  { id: 'brd-14', name: 'Remax', status: 'active' },
  { id: 'brd-15', name: 'Infinix', status: 'active' },
  { id: 'brd-16', name: 'Tecno', status: 'active' },
  { id: 'brd-17', name: 'Vivo', status: 'active' },
  { id: 'brd-18', name: 'Oppo', status: 'active' },
  { id: 'brd-19', name: 'OEM Original', status: 'active' },
  { id: 'brd-20', name: 'Sunshine', status: 'active' },
  { id: 'brd-21', name: 'Mechanic', status: 'active' },
];

export const accessoryShelves: Shelf[] = [
  { id: 'shf-1', shelfNumber: 'SH-01', name: 'Shelf 01 - Cables & Handsfree', warehouseId: 'wh-main', description: 'Type-C, Lightning cables and wired handsfree', status: 'active' },
  { id: 'shf-2', shelfNumber: 'SH-02', name: 'Shelf 02 - Chargers & Adapters', warehouseId: 'wh-main', description: 'Fast wall chargers and travel adapters', status: 'active' },
  { id: 'shf-3', shelfNumber: 'SH-03', name: 'Shelf 03 - Power Banks', warehouseId: 'wh-main', description: '10000mAh and 20000mAh power banks', status: 'active' },
  { id: 'shf-4', shelfNumber: 'SH-04', name: 'Shelf 04 - Earbuds & Watches', warehouseId: 'wh-main', description: 'Wireless earbuds and smart watches', status: 'active' },
  { id: 'shf-5', shelfNumber: 'SH-05', name: 'Shelf 05 - Glass & Protectors', warehouseId: 'wh-main', description: '9D, privacy and camera lens glass', status: 'active' },
  { id: 'shf-6', shelfNumber: 'SH-06', name: 'Shelf 06 - Mobile Covers', warehouseId: 'wh-main', description: 'Clear, silicone and MagSafe covers', status: 'active' },
  { id: 'shf-7', shelfNumber: 'SH-07', name: 'Shelf 07 - Bulk Reserve Store', warehouseId: 'wh-main', description: 'Master carton overstock storage', status: 'active' },
  { id: 'shf-8', shelfNumber: 'SH-08', name: 'Shelf 08 - Car & Hubs', warehouseId: 'wh-main', description: 'Car chargers, mounts and Type-C hubs', status: 'active' },
];

export const sparePartsShelves: Shelf[] = [
  { id: 'shf-sp-1', shelfNumber: 'SP-01', name: 'Rack SP-01 - LCD & Panels', warehouseId: 'wh-main', description: 'Original, GX OLED and Incell display panels', status: 'active' },
  { id: 'shf-sp-2', shelfNumber: 'SP-02', name: 'Rack SP-02 - Batteries & Strips', warehouseId: 'wh-main', description: 'Mobile batteries, charging boards and flex strips', status: 'active' },
  { id: 'shf-sp-3', shelfNumber: 'SP-03', name: 'Rack SP-03 - Back Glass & Tools', warehouseId: 'wh-main', description: 'Back glass, camera glass, glue and repair tools', status: 'active' },
];

export const initialShelves: Shelf[] = [
  ...accessoryShelves,
  ...sparePartsShelves,
];

export const accessoryProducts: Product[] = [
  { id: 'prd-1', sku: 'CAB-FST-001', name: 'Faster Type-C Fast Cable', barcode: '6953156281011', categoryId: 'cat-1', categoryName: 'Cables', brandId: 'brd-1', brandName: 'Faster', purchaseCost: 220, sellingPrice: 380, cartonPackSize: 50, minStockLevel: 30, unit: 'piece', status: 'active', description: 'Heavy duty fast charging Type-C data cable', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 10:30' },
  { id: 'prd-2', sku: 'CAB-ANK-002', name: 'Anker Lightning Cable', barcode: '848061031022', categoryId: 'cat-1', categoryName: 'Cables', brandId: 'brd-9', brandName: 'Anker', purchaseCost: 650, sellingPrice: 1050, cartonPackSize: 30, minStockLevel: 20, unit: 'piece', status: 'active', description: 'Braided iPhone Lightning fast charging cable', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 11:00' },
  { id: 'prd-3', sku: 'PB-RON-003', name: 'Ronin 20000mAh Power Bank', barcode: '848061031033', categoryId: 'cat-3', categoryName: 'Power Banks', brandId: 'brd-2', brandName: 'Ronin', purchaseCost: 2800, sellingPrice: 4200, cartonPackSize: 10, minStockLevel: 15, unit: 'piece', status: 'active', description: 'Dual port 22.5W fast charging power bank', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-19 09:15' },
  { id: 'prd-4', sku: 'CHG-BAS-004', name: 'Baseus 65W GaN Charger', barcode: '6953156281044', categoryId: 'cat-2', categoryName: 'Fast Chargers', brandId: 'brd-10', brandName: 'Baseus', purchaseCost: 2200, sellingPrice: 3400, cartonPackSize: 20, minStockLevel: 15, unit: 'piece', status: 'active', description: '3-port laptop and phone fast charger', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-17 12:45' },
  { id: 'prd-5', sku: 'CHG-SAM-005', name: 'Samsung 25W Original Charger', barcode: '880609015055', categoryId: 'cat-2', categoryName: 'Fast Chargers', brandId: 'brd-5', brandName: 'Samsung', purchaseCost: 1150, sellingPrice: 1850, cartonPackSize: 40, minStockLevel: 25, unit: 'piece', status: 'active', description: 'Super fast Type-C adapter', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 17:00' },
  { id: 'prd-6', sku: 'CHG-APP-006', name: 'Apple 20W Type-C Adapter', barcode: '194252157066', categoryId: 'cat-2', categoryName: 'Fast Chargers', brandId: 'brd-6', brandName: 'Apple', purchaseCost: 2100, sellingPrice: 3200, cartonPackSize: 25, minStockLevel: 20, unit: 'piece', status: 'active', description: 'iPhone fast charging 20W adapter', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-19 14:20' },
  { id: 'prd-7', sku: 'GLS-GEN-007', name: '9D Glass iPhone 15 Pro Max', barcode: '741258963077', categoryId: 'cat-7', categoryName: 'Screen Protectors', brandId: 'brd-7', brandName: 'Generic', purchaseCost: 120, sellingPrice: 250, cartonPackSize: 100, minStockLevel: 60, unit: 'piece', status: 'active', description: 'Full glue 9D tempered glass', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 16:15' },
  { id: 'prd-8', sku: 'COV-JOY-008', name: 'MagSafe Matte Cover iPhone 15', barcode: '694123712088', categoryId: 'cat-6', categoryName: 'Mobile Covers', brandId: 'brd-11', brandName: 'Joyroom', purchaseCost: 280, sellingPrice: 550, cartonPackSize: 50, minStockLevel: 40, unit: 'piece', status: 'active', description: 'Shockproof magnetic ring back cover', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-17 15:30' },
  { id: 'prd-9', sku: 'CAR-UGR-009', name: 'Ugreen Car Phone Holder', barcode: '695730381099', categoryId: 'cat-9', categoryName: 'Car Accessories', brandId: 'brd-12', brandName: 'Ugreen', purchaseCost: 650, sellingPrice: 1100, cartonPackSize: 30, minStockLevel: 12, unit: 'piece', status: 'active', description: 'AC vent gravity mobile mount', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-19 11:20' },
  { id: 'prd-10', sku: 'HF-SAM-010', name: 'Samsung AKG Type-C Handsfree', barcode: '880609015110', categoryId: 'cat-4', categoryName: 'Handsfree', brandId: 'brd-5', brandName: 'Samsung', purchaseCost: 420, sellingPrice: 700, cartonPackSize: 50, minStockLevel: 30, unit: 'piece', status: 'active', description: 'Clear mic Type-C stereo handsfree', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 10:45' },
  { id: 'prd-11', sku: 'EAR-AUD-011', name: 'Audionic Airbud 550', barcode: '848061031111', categoryId: 'cat-5', categoryName: 'Earbuds', brandId: 'brd-3', brandName: 'Audionic', purchaseCost: 2300, sellingPrice: 3400, cartonPackSize: 20, minStockLevel: 12, unit: 'piece', status: 'active', description: 'Popular Pakistani wireless earbuds with ENC', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-19 13:50' },
  { id: 'prd-12', sku: 'EAR-XIA-012', name: 'Xiaomi Redmi Buds 5', barcode: '693417772122', categoryId: 'cat-5', categoryName: 'Earbuds', brandId: 'brd-8', brandName: 'Xiaomi', purchaseCost: 1950, sellingPrice: 2850, cartonPackSize: 25, minStockLevel: 15, unit: 'piece', status: 'active', description: 'Active noise cancelling wireless buds', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-16 11:30' },
  { id: 'prd-13', sku: 'PB-FST-013', name: 'Faster 10000mAh Power Bank', barcode: '694123712133', categoryId: 'cat-3', categoryName: 'Power Banks', brandId: 'brd-1', brandName: 'Faster', purchaseCost: 1650, sellingPrice: 2500, cartonPackSize: 25, minStockLevel: 20, unit: 'piece', status: 'active', description: 'Slim fast charging power bank with built-in cables', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 12:00' },
  { id: 'prd-14', sku: 'PB-ANK-014', name: 'Anker 10000mAh Slim Bank', barcode: '6953156281144', categoryId: 'cat-3', categoryName: 'Power Banks', brandId: 'brd-9', brandName: 'Anker', purchaseCost: 3400, sellingPrice: 5100, cartonPackSize: 10, minStockLevel: 8, unit: 'piece', status: 'active', description: 'Compact 20W PD power bank', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-17 14:10' },
  { id: 'prd-15', sku: 'WCH-DNY-015', name: 'Dany Calling Smart Watch', barcode: '694123712155', categoryId: 'cat-10', categoryName: 'Smart Watches', brandId: 'brd-4', brandName: 'Dany', purchaseCost: 2600, sellingPrice: 3900, cartonPackSize: 20, minStockLevel: 10, unit: 'piece', status: 'active', description: 'Bluetooth calling watch with extra strap', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 15:00' },
  { id: 'prd-16', sku: 'WCH-XIA-016', name: 'Xiaomi Redmi Watch 4', barcode: '693417772166', categoryId: 'cat-10', categoryName: 'Smart Watches', brandId: 'brd-8', brandName: 'Xiaomi', purchaseCost: 5200, sellingPrice: 7500, cartonPackSize: 10, minStockLevel: 10, unit: 'piece', status: 'active', description: 'AMOLED calling smartwatch', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-19 16:30' },
  { id: 'prd-17', sku: 'CAB-RON-017', name: 'Ronin 100W Gaming Cable', barcode: '695730381177', categoryId: 'cat-1', categoryName: 'Cables', brandId: 'brd-2', brandName: 'Ronin', purchaseCost: 380, sellingPrice: 650, cartonPackSize: 40, minStockLevel: 20, unit: 'piece', status: 'active', description: 'L-shape Type-C gaming cable', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-17 09:30' },
  { id: 'prd-18', sku: 'CHG-LDN-018', name: 'LDNIO 2.4A Travel Charger', barcode: '693313869188', categoryId: 'cat-2', categoryName: 'Fast Chargers', brandId: 'brd-13', brandName: 'LDNIO', purchaseCost: 320, sellingPrice: 550, cartonPackSize: 60, minStockLevel: 40, unit: 'piece', status: 'active', description: 'Dual USB budget wall charger with cable', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 13:10' },
  { id: 'prd-19', sku: 'GLS-GEN-019', name: 'Privacy Glass S24 Ultra', barcode: '741258963199', categoryId: 'cat-7', categoryName: 'Screen Protectors', brandId: 'brd-7', brandName: 'Generic', purchaseCost: 190, sellingPrice: 360, cartonPackSize: 80, minStockLevel: 30, unit: 'piece', status: 'active', description: 'Anti-spy tempered glass', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-16 10:20' },
  { id: 'prd-20', sku: 'COV-GEN-020', name: 'Clear Anti-Drop Cover iPhone 15', barcode: '741258963200', categoryId: 'cat-6', categoryName: 'Mobile Covers', brandId: 'brd-7', brandName: 'Generic', purchaseCost: 90, sellingPrice: 180, cartonPackSize: 100, minStockLevel: 50, unit: 'piece', status: 'active', description: 'Transparent airbag corner case', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-17 16:40' },
  { id: 'prd-21', sku: 'ADP-UGR-021', name: 'Ugreen Type-C 5-in-1 Hub', barcode: '695730381211', categoryId: 'cat-8', categoryName: 'Adapters & Hubs', brandId: 'brd-12', brandName: 'Ugreen', purchaseCost: 1850, sellingPrice: 2900, cartonPackSize: 20, minStockLevel: 10, unit: 'piece', status: 'active', description: 'HDMI + 3x USB 3.0 + PD hub', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 14:20' },
  { id: 'prd-22', sku: 'CAR-FST-022', name: 'Faster 30W Car Charger', barcode: '6953156281222', categoryId: 'cat-9', categoryName: 'Car Accessories', brandId: 'brd-1', brandName: 'Faster', purchaseCost: 450, sellingPrice: 800, cartonPackSize: 50, minStockLevel: 25, unit: 'piece', status: 'active', description: 'Dual port fast car charger', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 11:45' },
  { id: 'prd-23', sku: 'HF-RMX-023', name: 'Remax RM-512 Handsfree', barcode: '695485123233', categoryId: 'cat-4', categoryName: 'Handsfree', brandId: 'brd-14', brandName: 'Remax', purchaseCost: 180, sellingPrice: 350, cartonPackSize: 100, minStockLevel: 50, unit: 'piece', status: 'active', description: '3.5mm bass wired handsfree', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-17 17:15' },
  { id: 'prd-24', sku: 'CHG-XIA-024', name: 'Xiaomi 33W Fast Charger', barcode: '695730381244', categoryId: 'cat-2', categoryName: 'Fast Chargers', brandId: 'brd-8', brandName: 'Xiaomi', purchaseCost: 950, sellingPrice: 1450, cartonPackSize: 30, minStockLevel: 15, unit: 'piece', status: 'active', description: '33W charger combo with Type-C cable', createdAt: '2026-08-01 10:00', updatedAt: '2026-09-18 15:50' },
];

export const sparePartsProducts: Product[] = [
  { id: 'prd-sp-1', sku: 'LCD-IP13-GX', name: 'iPhone 13 OLED Panel (GX)', barcode: '770100000101', categoryId: 'cat-sp-1', categoryName: 'LCD & Panels', brandId: 'brd-6', brandName: 'Apple', purchaseCost: 13500, sellingPrice: 16500, cartonPackSize: 10, minStockLevel: 5, unit: 'piece', status: 'active', description: 'GX soft OLED replacement display for iPhone 13', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-2', sku: 'LCD-IP11-INC', name: 'iPhone 11 Incell LCD', barcode: '770100000102', categoryId: 'cat-sp-1', categoryName: 'LCD & Panels', brandId: 'brd-6', brandName: 'Apple', purchaseCost: 3200, sellingPrice: 4500, cartonPackSize: 20, minStockLevel: 10, unit: 'piece', status: 'active', description: 'High brightness Incell screen panel for iPhone 11', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-3', sku: 'LCD-A32-ORG', name: 'Samsung A32 Original Panel', barcode: '770100000103', categoryId: 'cat-sp-1', categoryName: 'LCD & Panels', brandId: 'brd-5', brandName: 'Samsung', purchaseCost: 8800, sellingPrice: 11200, cartonPackSize: 10, minStockLevel: 5, unit: 'piece', status: 'active', description: 'Super AMOLED replacement panel for Galaxy A32', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-4', sku: 'LCD-INF-H12', name: 'Infinix Hot 12 LCD Unit', barcode: '770100000104', categoryId: 'cat-sp-1', categoryName: 'LCD & Panels', brandId: 'brd-15', brandName: 'Infinix', purchaseCost: 2450, sellingPrice: 3400, cartonPackSize: 20, minStockLevel: 12, unit: 'piece', status: 'active', description: 'Complete folder touch + LCD for Infinix Hot 12', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-5', sku: 'LCD-VIV-Y20', name: 'Vivo Y20 Complete Panel', barcode: '770100000105', categoryId: 'cat-sp-1', categoryName: 'LCD & Panels', brandId: 'brd-17', brandName: 'Vivo', purchaseCost: 2150, sellingPrice: 3000, cartonPackSize: 20, minStockLevel: 12, unit: 'piece', status: 'active', description: 'Universal Vivo Y20 / Y12s / Y20s display combo', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-6', sku: 'LCD-TEC-S10', name: 'Tecno Spark 10 LCD Panel', barcode: '770100000106', categoryId: 'cat-sp-1', categoryName: 'LCD & Panels', brandId: 'brd-16', brandName: 'Tecno', purchaseCost: 2300, sellingPrice: 3200, cartonPackSize: 20, minStockLevel: 10, unit: 'piece', status: 'active', description: 'Replacement folder LCD for Tecno Spark 10', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-7', sku: 'BAT-IP13-ZC', name: 'iPhone 13 Zero Cycle Battery', barcode: '770100000201', categoryId: 'cat-sp-2', categoryName: 'Mobile Batteries', brandId: 'brd-19', brandName: 'OEM Original', purchaseCost: 2600, sellingPrice: 3800, cartonPackSize: 25, minStockLevel: 10, unit: 'piece', status: 'active', description: '100% health zero-cycle battery with adhesive', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-8', sku: 'BAT-A52-ORG', name: 'Samsung A52 Original Battery', barcode: '770100000202', categoryId: 'cat-sp-2', categoryName: 'Mobile Batteries', brandId: 'brd-5', brandName: 'Samsung', purchaseCost: 1450, sellingPrice: 2200, cartonPackSize: 30, minStockLevel: 15, unit: 'piece', status: 'active', description: 'EB-BA525ABY replacement battery 4500mAh', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-9', sku: 'BAT-VIV-Y20', name: 'Vivo Y20 / Y12s Battery', barcode: '770100000203', categoryId: 'cat-sp-2', categoryName: 'Mobile Batteries', brandId: 'brd-17', brandName: 'Vivo', purchaseCost: 1100, sellingPrice: 1750, cartonPackSize: 30, minStockLevel: 15, unit: 'piece', status: 'active', description: 'B-O8 5000mAh replacement battery', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-10', sku: 'BAT-INF-N12', name: 'Infinix Note 12 Battery', barcode: '770100000204', categoryId: 'cat-sp-2', categoryName: 'Mobile Batteries', brandId: 'brd-15', brandName: 'Infinix', purchaseCost: 1150, sellingPrice: 1800, cartonPackSize: 30, minStockLevel: 12, unit: 'piece', status: 'active', description: 'BL-49NX 5000mAh replacement battery', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-11', sku: 'CHG-IP12-STR', name: 'iPhone 12 Charging Strip', barcode: '770100000301', categoryId: 'cat-sp-3', categoryName: 'Charging Strips & Ports', brandId: 'brd-19', brandName: 'OEM Original', purchaseCost: 950, sellingPrice: 1550, cartonPackSize: 40, minStockLevel: 15, unit: 'piece', status: 'active', description: 'Original pulled charging port flex with mic', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-12', sku: 'CHG-A14-BRD', name: 'Samsung A14 Charging Board', barcode: '770100000302', categoryId: 'cat-sp-3', categoryName: 'Charging Strips & Ports', brandId: 'brd-5', brandName: 'Samsung', purchaseCost: 380, sellingPrice: 700, cartonPackSize: 50, minStockLevel: 20, unit: 'piece', status: 'active', description: 'Complete sub-board with Type-C port & IC', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-13', sku: 'PRT-TYPC-10P', name: 'Type-C Charging Jack (10-Pack)', barcode: '770100000303', categoryId: 'cat-sp-3', categoryName: 'Charging Strips & Ports', brandId: 'brd-7', brandName: 'Generic', purchaseCost: 350, sellingPrice: 650, cartonPackSize: 100, minStockLevel: 25, unit: 'pack', status: 'active', description: 'Universal 16-pin Type-C soldering jacks', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-14', sku: 'BCK-IP14P-GLS', name: 'iPhone 14 Pro Back Glass', barcode: '770100000401', categoryId: 'cat-sp-4', categoryName: 'Back Glass & Housing', brandId: 'brd-6', brandName: 'Apple', purchaseCost: 650, sellingPrice: 1200, cartonPackSize: 30, minStockLevel: 15, unit: 'piece', status: 'active', description: 'Big camera hole replacement back glass', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-15', sku: 'BCK-S22U-GLS', name: 'Samsung S22 Ultra Back Glass', barcode: '770100000402', categoryId: 'cat-sp-4', categoryName: 'Back Glass & Housing', brandId: 'brd-5', brandName: 'Samsung', purchaseCost: 750, sellingPrice: 1400, cartonPackSize: 25, minStockLevel: 10, unit: 'piece', status: 'active', description: 'OEM quality back cover glass with tape', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-16', sku: 'CAM-IP13P-GLS', name: 'iPhone 13 Pro Camera Glass', barcode: '770100000501', categoryId: 'cat-sp-5', categoryName: 'Camera & Speakers', brandId: 'brd-6', brandName: 'Apple', purchaseCost: 180, sellingPrice: 400, cartonPackSize: 50, minStockLevel: 20, unit: 'piece', status: 'active', description: 'Sapphire replacement rear camera lens', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-17', sku: 'TOL-T7000-50', name: 'T-7000 Black Glue 50ml', barcode: '770100000601', categoryId: 'cat-sp-6', categoryName: 'Glue & Repair Tools', brandId: 'brd-21', brandName: 'Mechanic', purchaseCost: 160, sellingPrice: 320, cartonPackSize: 50, minStockLevel: 25, unit: 'piece', status: 'active', description: 'Panel and back glass black adhesive', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
  { id: 'prd-sp-18', sku: 'TOL-SUN-SLD', name: 'Sunshine Solder Wire 0.6mm', barcode: '770100000602', categoryId: 'cat-sp-6', categoryName: 'Glue & Repair Tools', brandId: 'brd-20', brandName: 'Sunshine', purchaseCost: 450, sellingPrice: 750, cartonPackSize: 20, minStockLevel: 10, unit: 'piece', status: 'active', description: 'High purity rosin core soldering wire', createdAt: '2026-09-01 10:00', updatedAt: '2026-10-12 11:00' },
];

export const initialProducts: Product[] = [
  ...accessoryProducts,
  ...sparePartsProducts,
];

export const accessoryInventoryLocations: InventoryLocation[] = [
  { id: 'inv-1', productId: 'prd-1', shelfId: 'shf-1', shelfNumber: 'SH-01', quantity: 85 },
  { id: 'inv-2', productId: 'prd-1', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 250 },
  { id: 'inv-3', productId: 'prd-2', shelfId: 'shf-1', shelfNumber: 'SH-01', quantity: 60 },
  { id: 'inv-4', productId: 'prd-2', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 180 },
  { id: 'inv-5', productId: 'prd-3', shelfId: 'shf-3', shelfNumber: 'SH-03', quantity: 14 },
  { id: 'inv-6', productId: 'prd-4', shelfId: 'shf-2', shelfNumber: 'SH-02', quantity: 38 },
  { id: 'inv-7', productId: 'prd-4', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 80 },
  { id: 'inv-8', productId: 'prd-5', shelfId: 'shf-2', shelfNumber: 'SH-02', quantity: 95 },
  { id: 'inv-9', productId: 'prd-5', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 220 },
  { id: 'inv-10', productId: 'prd-6', shelfId: 'shf-2', shelfNumber: 'SH-02', quantity: 45 },
  { id: 'inv-11', productId: 'prd-6', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 110 },
  { id: 'inv-12', productId: 'prd-7', shelfId: 'shf-5', shelfNumber: 'SH-05', quantity: 340 },
  { id: 'inv-13', productId: 'prd-7', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 800 },
  { id: 'inv-14', productId: 'prd-8', shelfId: 'shf-6', shelfNumber: 'SH-06', quantity: 120 },
  { id: 'inv-15', productId: 'prd-9', shelfId: 'shf-8', shelfNumber: 'SH-08', quantity: 9 },
  { id: 'inv-16', productId: 'prd-10', shelfId: 'shf-1', shelfNumber: 'SH-01', quantity: 110 },
  { id: 'inv-17', productId: 'prd-11', shelfId: 'shf-4', shelfNumber: 'SH-04', quantity: 8 },
  { id: 'inv-18', productId: 'prd-12', shelfId: 'shf-4', shelfNumber: 'SH-04', quantity: 32 },
  { id: 'inv-19', productId: 'prd-13', shelfId: 'shf-3', shelfNumber: 'SH-03', quantity: 42 },
  { id: 'inv-20', productId: 'prd-14', shelfId: 'shf-3', shelfNumber: 'SH-03', quantity: 16 },
  { id: 'inv-21', productId: 'prd-15', shelfId: 'shf-4', shelfNumber: 'SH-04', quantity: 24 },
  { id: 'inv-22', productId: 'prd-16', shelfId: 'shf-4', shelfNumber: 'SH-04', quantity: 5 },
  { id: 'inv-23', productId: 'prd-17', shelfId: 'shf-1', shelfNumber: 'SH-01', quantity: 75 },
  { id: 'inv-24', productId: 'prd-18', shelfId: 'shf-2', shelfNumber: 'SH-02', quantity: 140 },
  { id: 'inv-25', productId: 'prd-18', shelfId: 'shf-7', shelfNumber: 'SH-07', quantity: 400 },
  { id: 'inv-26', productId: 'prd-19', shelfId: 'shf-5', shelfNumber: 'SH-05', quantity: 180 },
  { id: 'inv-27', productId: 'prd-20', shelfId: 'shf-6', shelfNumber: 'SH-06', quantity: 210 },
  { id: 'inv-28', productId: 'prd-21', shelfId: 'shf-8', shelfNumber: 'SH-08', quantity: 22 },
  { id: 'inv-29', productId: 'prd-22', shelfId: 'shf-8', shelfNumber: 'SH-08', quantity: 65 },
  { id: 'inv-30', productId: 'prd-23', shelfId: 'shf-1', shelfNumber: 'SH-01', quantity: 280 },
  { id: 'inv-31', productId: 'prd-24', shelfId: 'shf-2', shelfNumber: 'SH-02', quantity: 48 },
];

export const sparePartsInventoryLocations: InventoryLocation[] = [
  { id: 'inv-sp-1', productId: 'prd-sp-1', shelfId: 'shf-sp-1', shelfNumber: 'SP-01', quantity: 14 },
  { id: 'inv-sp-2', productId: 'prd-sp-2', shelfId: 'shf-sp-1', shelfNumber: 'SP-01', quantity: 26 },
  { id: 'inv-sp-3', productId: 'prd-sp-3', shelfId: 'shf-sp-1', shelfNumber: 'SP-01', quantity: 9 },
  { id: 'inv-sp-4', productId: 'prd-sp-4', shelfId: 'shf-sp-1', shelfNumber: 'SP-01', quantity: 30 },
  { id: 'inv-sp-5', productId: 'prd-sp-5', shelfId: 'shf-sp-1', shelfNumber: 'SP-01', quantity: 35 },
  { id: 'inv-sp-6', productId: 'prd-sp-6', shelfId: 'shf-sp-1', shelfNumber: 'SP-01', quantity: 22 },
  { id: 'inv-sp-7', productId: 'prd-sp-7', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 18 },
  { id: 'inv-sp-8', productId: 'prd-sp-8', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 24 },
  { id: 'inv-sp-9', productId: 'prd-sp-9', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 40 },
  { id: 'inv-sp-10', productId: 'prd-sp-10', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 28 },
  { id: 'inv-sp-11', productId: 'prd-sp-11', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 20 },
  { id: 'inv-sp-12', productId: 'prd-sp-12', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 45 },
  { id: 'inv-sp-13', productId: 'prd-sp-13', shelfId: 'shf-sp-2', shelfNumber: 'SP-02', quantity: 60 },
  { id: 'inv-sp-14', productId: 'prd-sp-14', shelfId: 'shf-sp-3', shelfNumber: 'SP-03', quantity: 32 },
  { id: 'inv-sp-15', productId: 'prd-sp-15', shelfId: 'shf-sp-3', shelfNumber: 'SP-03', quantity: 18 },
  { id: 'inv-sp-16', productId: 'prd-sp-16', shelfId: 'shf-sp-3', shelfNumber: 'SP-03', quantity: 55 },
  { id: 'inv-sp-17', productId: 'prd-sp-17', shelfId: 'shf-sp-3', shelfNumber: 'SP-03', quantity: 70 },
  { id: 'inv-sp-18', productId: 'prd-sp-18', shelfId: 'shf-sp-3', shelfNumber: 'SP-03', quantity: 16 },
];

export const initialInventoryLocations: InventoryLocation[] = [
  ...accessoryInventoryLocations,
  ...sparePartsInventoryLocations,
];
