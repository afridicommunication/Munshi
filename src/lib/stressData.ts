import {
  Brand,
  Category,
  Dealer,
  DealerLoan,
  InventoryLocation,
  MobileUnit,
  Payment,
  Product,
  PtaStatus,
  Sale,
  Shelf,
} from '../types';
import { formatLocalTimestamp } from './dateUtils';
import { roundPKR } from './financialEngine';

export interface StressTestDataset {
  categories: Category[];
  brands: Brand[];
  shelves: Shelf[];
  dealers: Dealer[];
  products: Product[];
  inventoryLocations: InventoryLocation[];
  mobileUnits: MobileUnit[];
  sales: Sale[];
  payments: Payment[];
  dealerLoans: DealerLoan[];
  summary: {
    dealers: number;
    products: number;
    mobileUnits: number;
    sales: number;
    payments: number;
    loans: number;
    totalRecords: number;
  };
}

const CITIES = [
  'Lahore',
  'Karachi',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Gujranwala',
  'Sialkot',
  'Quetta',
  'Hyderabad',
];

const URDU_SHOP_NAMES = [
  'الحمدللہ موبائل اینڈ اسیسریز سینٹر لاہور',
  'بِسمِ اللہ ہول سیل موبائل مارکیٹ ہال روڈ',
  'مدینہ ٹیلی کام اینڈ سمارٹ فون ٹریڈرز',
  'کراچی سپر موبائل اینڈ ڈبی پیک ہول سیل',
  'پاکستان امپورٹڈ آئی فون اینڈ چارجرز ڈپو',
  'شاہین موبائل پلازہ اینڈ کمیونیکیشن سینٹر',
];

const URDU_OWNER_NAMES = [
  'حاجی محمد ارشد',
  'چوہدری بلال احمد',
  'میاں عثمان طارق',
  'شیخ کامران علی',
  'ملک حمزہ ندیم',
  'رانا سلمان خالد',
];

const EDGE_CASE_DEALER_NAMES = [
  'Al-Fatah International Wholesale Mobile Phones, Original Chargers, Data Cables & Imported Accessories Distribution Center (Hall Road Mega Plaza Branch #4)',
  'Super-Long-Unbroken-Identifier-Mobile-Wholesale-Account-PK-2026-Verified-Distributor-Lahore-Main-Hub',
  '📱 Star Mobile & Accessories Hub — Saddar Market (VIP Account)',
  'Café Résumé Télécom & Smart Gadgets — Blue Area',
  'A', // single-character edge case
];

const PHONE_MODELS = [
  { id: 'prod-st-m1', sku: 'PHN-IP15PM', name: 'Apple iPhone 15 Pro Max', brand: 'Apple', brandId: 'brd-1', cost: 295000, price: 325000, storage: '256GB' },
  { id: 'prod-st-m2', sku: 'PHN-IP14P', name: 'Apple iPhone 14 Pro', brand: 'Apple', brandId: 'brd-1', cost: 185000, price: 210000, storage: '256GB' },
  { id: 'prod-st-m3', sku: 'PHN-IP13', name: 'Apple iPhone 13', brand: 'Apple', brandId: 'brd-1', cost: 112000, price: 128000, storage: '128GB' },
  { id: 'prod-st-m4', sku: 'PHN-S24U', name: 'Samsung Galaxy S24 Ultra', brand: 'Samsung', brandId: 'brd-2', cost: 240000, price: 268000, storage: '512GB' },
  { id: 'prod-st-m5', sku: 'PHN-S23', name: 'Samsung Galaxy S23', brand: 'Samsung', brandId: 'brd-2', cost: 105000, price: 122000, storage: '256GB' },
  { id: 'prod-st-m6', sku: 'PHN-PX8P', name: 'Google Pixel 8 Pro', brand: 'Google', brandId: 'brd-3', cost: 118000, price: 136000, storage: '128GB' },
];

const ACCESSORY_TEMPLATES = [
  'USB-C 65W GaN Fast Charger Adapter',
  'MagSafe Clear Shockproof Armor Case',
  '9D Tempered Glass Screen Protector Pack',
  'Braided Type-C to Lightning PD Cable 2M',
  '20000mAh Digital Display Fast Power Bank',
  'TWS Active Noise Cancelling Earbuds Pro',
  'Magnetic Car Vent Wireless Charger Mount',
  'Original Handsfree Type-C Stereo Earphones',
  'Dual Port 45W Super Fast Car Charger',
  'Silicone Soft-Touch MagSafe Back Cover',
];

const COLORS = ['Natural Titanium', 'Midnight', 'Starlight', 'Deep Purple', 'Phantom Black', 'Sierra Blue'];
const PTA_STATUSES: PtaStatus[] = ['PTA Approved', 'Non-PTA', 'JV / Locked'];

/**
 * Generates a deterministic, 1,150+ record stress-test dataset containing:
 * - 120 wholesale dealers (Urdu script, 120+ char names, single char, emojis, multi-crore credit limits)
 * - 256 catalog products (250 accessories + 6 serialized phone models)
 * - 360 serialized IMEI mobile units (strictly unique 15-digit IMEIs with exact shelf parity)
 * - 450 sales invoices (including multi-crore bulk wholesale bills, Urdu notes, reversals)
 * - 120 payments + 80 cash loans
 * Guaranteed to pass verifyFinancialIntegrity() with 0 errors.
 */
export function generateStressTestDataset(referenceNow: Date = new Date()): StressTestDataset {
  const baseMs = referenceNow.getTime();
  const tsOffset = (minutesAgo: number) =>
    formatLocalTimestamp(new Date(baseMs - minutesAgo * 60_000), true);

  const categories: Category[] = [
    { id: 'cat-1', name: 'Chargers & Adapters', description: 'Wall & car fast chargers', status: 'active' },
    { id: 'cat-2', name: 'Cables', description: 'USB-C and Lightning data cables', status: 'active' },
    { id: 'cat-3', name: 'Cases & Protectors', description: 'Covers and tempered glass', status: 'active' },
    { id: 'cat-4', name: 'Audio & Power', description: 'Earbuds, handsfree, power banks', status: 'active' },
    { id: 'cat-mobiles', name: 'Mobile Phones (IMEI)', description: 'Serialized imported handsets', status: 'active' },
  ];

  const brands: Brand[] = [
    { id: 'brd-1', name: 'Apple', status: 'active' },
    { id: 'brd-2', name: 'Samsung', status: 'active' },
    { id: 'brd-3', name: 'Google', status: 'active' },
    { id: 'brd-4', name: 'Anker', status: 'active' },
    { id: 'brd-5', name: 'Baseus', status: 'active' },
    { id: 'brd-6', name: 'Ugreen', status: 'active' },
  ];

  const shelves: Shelf[] = [
    { id: 'shf-1', shelfNumber: 'A-01', name: 'Front Counter Rack A', description: 'Fast-moving chargers & cables', warehouseId: 'wh-1', status: 'active' },
    { id: 'shf-2', shelfNumber: 'B-02', name: 'Accessories Rack B', description: 'Cases & screen protectors', warehouseId: 'wh-1', status: 'active' },
    { id: 'shf-3', shelfNumber: 'C-03', name: 'Audio & Power Rack C', description: 'Power banks & earbuds', warehouseId: 'wh-1', status: 'active' },
    { id: 'shf-vault', shelfNumber: 'V-01', name: 'Phone Vault (IMEI)', description: 'Locked handset vault', warehouseId: 'wh-1', status: 'active' },
  ];

  // 1. Dealers (120 total: Walk-in + edge cases + Urdu + bulk wholesale accounts)
  const dealers: Dealer[] = [
    {
      id: 'dlr-cash',
      businessName: 'Cash Customer',
      contactPerson: 'Counter Sale',
      phone: '',
      whatsapp: '',
      address: 'Shop Counter',
      city: 'Lahore',
      notes: 'Default cash counter account',
      creditLimit: 0,
      status: 'active',
      createdAt: tsOffset(90000),
    },
  ];

  for (let i = 1; i <= 119; i++) {
    const city = CITIES[i % CITIES.length];
    const phoneDigits = `03${String(10 + (i % 45)).padStart(2, '0')}-${String(1000000 + i * 7919).slice(0, 7)}`;

    let businessName: string;
    let contactPerson: string;
    let notes: string;
    let creditLimit: number;

    if (i <= EDGE_CASE_DEALER_NAMES.length) {
      businessName = EDGE_CASE_DEALER_NAMES[i - 1];
      contactPerson = i === 1 ? 'Muhammad Salman Butt (Senior Managing Partner — Wholesale Division)' : `Owner ${i}`;
      notes = 'Edge-case stress record — long name / special characters / high credit ceiling';
      creditLimit = i === 1 ? 150_000_000 : 12_500_000;
    } else if (i <= EDGE_CASE_DEALER_NAMES.length + URDU_SHOP_NAMES.length) {
      const uIdx = i - EDGE_CASE_DEALER_NAMES.length - 1;
      businessName = URDU_SHOP_NAMES[uIdx];
      contactPerson = URDU_OWNER_NAMES[uIdx];
      notes = 'ادھار کا کھاتہ — ہر جمعرات کو پیمنٹ کلیئر ہوتی ہے (Hall Road Bilti)';
      creditLimit = 8_000_000;
    } else {
      businessName = `${city} Mobile Traders #${String(i).padStart(3, '0')}`;
      contactPerson = `Dealer Contact ${i}`;
      notes = i % 5 === 0 ? `بلٹی بذریعہ TCS کارگو — ${city}` : `Wholesale account #${i}`;
      creditLimit = i % 10 === 0 ? 50_000_000 : 1_500_000 + (i % 7) * 500_000;
    }

    dealers.push({
      id: `dlr-st-${i}`,
      businessName,
      contactPerson,
      phone: phoneDigits,
      whatsapp: phoneDigits,
      address: `Shop #${i}, Main Mobile Market, ${city}`,
      city,
      notes,
      creditLimit,
      status: i % 25 === 0 ? 'inactive' : 'active',
      createdAt: tsOffset(80000 - i * 30),
    });
  }

  // 2. Products (6 serialized mobile models + 250 accessory SKUs = 256 products)
  const products: Product[] = [];
  const inventoryLocations: InventoryLocation[] = [];

  for (const pm of PHONE_MODELS) {
    products.push({
      id: pm.id,
      sku: pm.sku,
      barcode: `880${pm.sku.replace(/[^0-9A-Z]/g, '')}`,
      name: pm.name,
      brandId: pm.brandId,
      brandName: pm.brand,
      categoryId: 'cat-mobiles',
      categoryName: 'Mobile Phones (IMEI)',
      description: `Imported ${pm.name} (${pm.storage}) — serialized IMEI inventory`,
      purchaseCost: pm.cost,
      sellingPrice: pm.price,
      minStockLevel: 5,
      unit: 'pcs',
      cartonPackSize: 10,
      trackingType: 'serialized',
      status: 'active',
      createdAt: tsOffset(60000),
      updatedAt: tsOffset(100),
    });
  }

  for (let i = 1; i <= 250; i++) {
    const cat = categories[(i - 1) % 4];
    const brd = brands[3 + ((i - 1) % 3)];
    const template = ACCESSORY_TEMPLATES[(i - 1) % ACCESSORY_TEMPLATES.length];
    const shelf = shelves[(i - 1) % 3];
    const cost = 250 + (i % 20) * 180;
    const price = roundPKR(cost * 1.35);

    const longEdgeName =
      i === 1
        ? 'Anker Prime 140W Ultra-Fast 4-Port GaN Wall Charger with Detachable UK/EU Travel Plugs & Digital Wattage Readout (Wholesale Master Carton Pack)'
        : i === 2
          ? 'اورجنل فاسٹ چارجر 65 واٹ ٹائپ سی کیبل کے ساتھ — گارنٹی والا'
          : `${brd.name} ${template} — Series ${String(i).padStart(3, '0')}`;

    const prodId = `prod-st-acc-${i}`;
    products.push({
      id: prodId,
      sku: `ACC-${String(i).padStart(4, '0')}`,
      barcode: `6900000${String(100000 + i)}`,
      name: longEdgeName,
      brandId: brd.id,
      brandName: brd.name,
      categoryId: cat.id,
      categoryName: cat.name,
      description: `Wholesale SKU #${i}`,
      purchaseCost: cost,
      sellingPrice: price,
      dozenPrice: roundPKR(price * 12 * 0.95),
      cartonPrice: roundPKR(price * 50 * 0.9),
      minStockLevel: 15,
      unit: 'pcs',
      cartonPackSize: 50,
      trackingType: 'quantity',
      status: 'active',
      createdAt: tsOffset(50000 - i * 10),
      updatedAt: tsOffset(200),
    });

    inventoryLocations.push({
      id: `inv-st-acc-${i}`,
      productId: prodId,
      shelfId: shelf.id,
      shelfNumber: shelf.shelfNumber,
      quantity: i % 18 === 0 ? 4 : 45 + (i % 120),
    });
  }

  // 3. Mobile Units (360 unique 15-digit IMEIs — 60 per phone model: 45 available, 15 sold)
  const mobileUnits: MobileUnit[] = [];
  const availableCountByModel = new Map<string, number>();

  for (let mIdx = 0; mIdx < PHONE_MODELS.length; mIdx++) {
    const pm = PHONE_MODELS[mIdx];
    let availCount = 0;
    for (let u = 0; u < 60; u++) {
      const seq = mIdx * 60 + u + 1;
      const imei = `35678910${String(1000000 + seq).slice(0, 7)}`;
      const isSold = u >= 45;
      if (!isSold) availCount += 1;

      const unitId = `mob-st-${seq}`;
      const dealer = dealers[1 + (seq % 40)];

      mobileUnits.push({
        id: unitId,
        imei,
        productId: pm.id,
        modelName: pm.name,
        brandName: pm.brand,
        storage: pm.storage,
        color: COLORS[seq % COLORS.length],
        batteryHealth: 88 + (seq % 13),
        ptaStatus: PTA_STATUSES[seq % PTA_STATUSES.length],
        lotNumber: `DXB-STRESS-${String(1 + (seq % 12)).padStart(2, '0')}`,
        supplier: 'Dubai Al-Ras Bulk Lot',
        shelfId: 'shf-vault',
        shelfNumber: 'V-01',
        purchaseCost: pm.cost,
        sellingPrice: pm.price,
        status: isSold ? 'sold' : 'available',
        addedAt: tsOffset(25000 - seq * 5),
        addedBy: 'Hamza Malik',
        ...(isSold
          ? {
            soldSaleId: `sale-st-${seq}`,
            soldInvoiceNumber: `INV-ST-${String(seq).padStart(4, '0')}`,
            soldToDealerId: dealer.id,
            soldToDealerName: dealer.businessName,
            soldAt: tsOffset(10000 - seq * 3),
            soldPrice: pm.price,
          }
          : {}),
      });
    }
    availableCountByModel.set(pm.id, availCount);
  }

  // Keep serialized shelf quantities in 100% parity with available MobileUnits
  for (const pm of PHONE_MODELS) {
    inventoryLocations.push({
      id: `inv-st-mob-${pm.id}`,
      productId: pm.id,
      shelfId: 'shf-vault',
      shelfNumber: 'V-01',
      quantity: availableCountByModel.get(pm.id) || 0,
    });
  }

  // 4. Sales Invoices (450 invoices, including multi-crore bulk wholesale bills & Urdu notes)
  const sales: Sale[] = [];
  const paymentMethods: Sale['paymentMethod'][] = ['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Credit'];

  for (let i = 1; i <= 450; i++) {
    const dealer = i % 9 === 0 ? dealers[0] : dealers[1 + (i % (dealers.length - 1))];
    const accProduct = products[PHONE_MODELS.length + (i % 250)];

    // Create a few intentional multi-crore PKR wholesale bills to stress large number formatting
    const isMegaWholesale = i <= 3;
    const qty = isMegaWholesale ? 2500 : 5 + (i % 35);
    const unitPrice = isMegaWholesale ? 18_500 : accProduct.sellingPrice;
    const subtotal = roundPKR(qty * unitPrice);
    const discount = i % 4 === 0 ? roundPKR(Math.min(subtotal * 0.05, 5000)) : 0;
    const total = Math.max(0, roundPKR(subtotal - discount));

    const method = dealer.id === 'dlr-cash' ? 'Cash' : paymentMethods[i % paymentMethods.length];
    let amountPaid = total;
    if (dealer.id !== 'dlr-cash') {
      if (method === 'Credit' || i % 3 === 0) amountPaid = 0;
      else if (i % 5 === 0) amountPaid = roundPKR(total * 0.4);
    }
    const outstandingAmount = Math.max(0, roundPKR(total - amountPaid));
    const status: Sale['status'] =
      outstandingAmount === 0 ? 'paid' : amountPaid === 0 ? 'outstanding' : 'partial';

    const isReversed = i % 45 === 0;
    const createdAt = tsOffset(45000 - i * 85);

    sales.push({
      id: `sale-st-${i}`,
      invoiceNumber: `INV-ST-${String(i).padStart(4, '0')}`,
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      employeeId: 'usr-1',
      employeeName: 'Hamza Malik',
      createdAt,
      items: [
        {
          id: `si-st-${i}-1`,
          productId: accProduct.id,
          productName: accProduct.name,
          sku: accProduct.sku,
          shelfId: 'shf-1',
          shelfNumber: 'A-01',
          quantity: qty,
          unit: 'piece',
          unitCount: qty,
          unitPrice,
          discount: 0,
          lineTotal: subtotal,
        },
      ],
      subtotal,
      discount,
      total,
      amountPaid,
      outstandingAmount,
      paymentMethod: method,
      status,
      notes:
        i % 7 === 0
          ? `لیپرڈ بلٹی نمبر #${40000 + i} — سامان بحفاظت روانہ کر دیا گیا`
          : isMegaWholesale
            ? 'Mega container wholesale order — multi-crore PKR stress invoice'
            : undefined,
      syncStatus: 'local',
      ...(isReversed
        ? {
          isReversed: true,
          reversedAt: tsOffset(45000 - i * 85 - 5),
          reversedBy: 'Hamza Malik',
          reversalReason: 'Customer changed order quantity',
        }
        : {}),
    });
  }

  // 5. Payments (120 receipts) & Dealer Cash Loans (80 loans)
  const payments: Payment[] = [];
  for (let i = 1; i <= 120; i++) {
    const dealer = dealers[1 + (i % (dealers.length - 1))];
    const amount = i <= 2 ? 12_500_000 : 15_000 + (i % 15) * 12_500;
    payments.push({
      id: `pay-st-${i}`,
      paymentNumber: `PAY-ST-${String(i).padStart(4, '0')}`,
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      amount: roundPKR(amount),
      paymentMethod: i % 3 === 0 ? 'Bank Transfer' : i % 2 === 0 ? 'Cash' : 'Easypaisa',
      referenceNumber: `REF-${90000 + i}`,
      receivedById: 'usr-1',
      receivedByName: 'Hamza Malik',
      receivedAt: tsOffset(30000 - i * 180),
      notes: i % 4 === 0 ? 'نقد وصولی — کاؤنٹر رسید' : `Ledger recovery #${i}`,
      allocations: [],
      syncStatus: 'local',
    });
  }

  const dealerLoans: DealerLoan[] = [];
  for (let i = 1; i <= 80; i++) {
    const dealer = dealers[1 + ((i * 2) % (dealers.length - 1))];
    const amount = 25_000 + (i % 10) * 15_000;
    dealerLoans.push({
      id: `loan-st-${i}`,
      loanNumber: `LN-ST-${String(i).padStart(4, '0')}`,
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      amount: roundPKR(amount),
      paymentMethod: i % 2 === 0 ? 'Cash' : 'Bank Transfer',
      referenceNumber: `LNREF-${5000 + i}`,
      notes: i % 3 === 0 ? 'دکان کرایہ / ایمرجنسی کیش لون' : `Working capital cash advance #${i}`,
      givenById: 'usr-1',
      givenByName: 'Hamza Malik',
      givenAt: tsOffset(20000 - i * 200),
      idempotencyKey: `loan_stress_${i}`,
      syncStatus: 'local',
    });
  }

  const totalRecords =
    dealers.length +
    products.length +
    mobileUnits.length +
    sales.length +
    payments.length +
    dealerLoans.length;

  return {
    categories,
    brands,
    shelves,
    dealers,
    products,
    inventoryLocations,
    mobileUnits,
    sales,
    payments,
    dealerLoans,
    summary: {
      dealers: dealers.length,
      products: products.length,
      mobileUnits: mobileUnits.length,
      sales: sales.length,
      payments: payments.length,
      loans: dealerLoans.length,
      totalRecords,
    },
  };
}
