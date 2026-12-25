import 'dotenv/config';
import { ensureRuntimeSchema, getDb } from '../src/db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  dealerLoans,
  dealers,
  idempotencyKeys,
  inventoryLocations,
  mobileUnits,
  notifications,
  paymentAllocations,
  payments,
  products,
  saleItems,
  sales,
  shelves,
  shopInvitations,
  shopMemberships,
  shops,
  stockAdjustments,
  stockMovements,
  users,
} from '../src/db/schema.ts';
import { formatServerDate, formatServerTimestamp, hashPassword, makeId } from '../src/server/auth.ts';

async function main() {
  console.log('--- Wiping and Seeding Database for Yousafzai Cell Hub ---');

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set in environment.');
  }

  console.log('Ensuring runtime database schema...');
  await ensureRuntimeSchema();
  const db = getDb();

  console.log('Step 1: Deleting old data from all tables...');
  // Delete in foreign key dependency order
  await db.delete(paymentAllocations);
  await db.delete(payments);
  await db.delete(dealerLoans);
  await db.delete(saleItems);
  await db.delete(sales);
  await db.delete(mobileUnits);
  await db.delete(inventoryLocations);
  await db.delete(stockMovements);
  await db.delete(stockAdjustments);
  await db.delete(products);
  await db.delete(shelves);
  await db.delete(categories);
  await db.delete(brands);
  await db.delete(dealers);
  await db.delete(auditLogs);
  await db.delete(notifications);
  await db.delete(idempotencyKeys);
  await db.delete(shopInvitations);
  await db.delete(shopMemberships);
  await db.delete(shops);
  await db.delete(users);

  console.log('All previous database records wiped successfully.');

  const today = formatServerDate(new Date());
  const nowTs = new Date();

  // Step 2: Create Super Admin Account
  console.log('Step 2: Creating Super Admin Account...');
  const superAdminEmail = (process.env.PLATFORM_ADMIN_EMAILS || 'admin@munshicrm.pk')
    .split(',')[0]
    .trim()
    .toLowerCase();

  const superAdminPassword = 'Admin@12345';
  const superAdminHash = await hashPassword(superAdminPassword);

  const [superAdmin] = await db
    .insert(users)
    .values({
      id: 'usr_superadmin_01',
      email: superAdminEmail,
      name: 'Syed Khubaib Shah',
      username: 'syedkhubaibshah',
      phone: '0300-0000000',
      passwordHash: superAdminHash,
      avatarInitials: 'SK',
      isPlatformAdmin: true,
      createdAt: nowTs,
      lastLoginAt: nowTs,
    })
    .returning();

  console.log(`Super Admin created: ${superAdmin.email} (Password: ${superAdminPassword})`);

  // Step 3: Create Tenant Shop: Yousafzai Cell Hub
  console.log('Step 3: Creating Tenant Shop: Yousafzai Cell Hub...');
  const shopId = 'shop_yousafzai_cell_hub';
  const shopSlug = 'yousafzai-cell-hub';

  const [shop] = await db
    .insert(shops)
    .values({
      id: shopId,
      name: 'Yousafzai Cell Hub',
      slug: shopSlug,
      tagline: 'Wholesale iPhone & Pakistani Local Mobile Accessories',
      address: 'Shop # 14-16, 1st Floor, Khyber Plaza, Peshawar / Hall Road, Lahore',
      phone: '0300-1234567',
      email: 'contact@yousafzaicell.pk',
      currency: 'PKR',
      ntn: 'NTN-7869201-4',
      taxNumber: 'STRN-32778761234',
      invoiceFooterText: 'Thank you for choosing Yousafzai Cell Hub! Warranty valid with original receipt.',
      termsConditions:
        '1. Used iPhones carry 7-day checking warranty (no physical or liquid damage).\n2. Accessories wholesale packaging is non-returnable once opened.',
      creditPolicy: {
        defaultCreditLimit: 1500000,
        creditExceededBehavior: 'manager_approval',
        allowNegativeInventory: false,
        largeOutstandingThreshold: 2500000,
        allowExceedWithApproval: true,
        requireManagerOverrideReason: true,
        maxOverLimitPercentage: 25,
      },
      invoiceSeq: 10001,
      paymentSeq: 5001,
      loanSeq: 2001,
      featureConfig: null,
      status: 'active',
      createdAt: nowTs,
      updatedAt: nowTs,
    })
    .returning();

  console.log(`Tenant created: ${shop.name} (Slug: ${shop.slug})`);

  // Step 4: Create 1 Owner and 2 Staff Members
  console.log('Step 4: Creating 1 Owner & 2 Staff Members...');
  const defaultUserPassword = 'Yousafzai@123';
  const defaultUserHash = await hashPassword(defaultUserPassword);

  const [owner] = await db
    .insert(users)
    .values({
      id: 'usr_owner_yousafzai',
      email: 'owner@yousafzaicell.pk',
      name: 'Khan Yousafzai',
      username: 'khan.yousafzai',
      phone: '0300-9876543',
      passwordHash: defaultUserHash,
      avatarInitials: 'KY',
      isPlatformAdmin: false,
      createdAt: nowTs,
      lastLoginAt: nowTs,
    })
    .returning();

  await db.insert(shopMemberships).values({
    id: 'mem_owner_yousafzai',
    shopId: shop.id,
    userId: owner.id,
    role: 'owner',
    status: 'active',
    displayName: 'Khan Yousafzai',
    displayPhone: '0300-9876543',
    permissionOverrides: {
      canReceivePayments: true,
      canAdjustInventory: true,
      canViewProfit: true,
      canOverrideCreditLimit: true,
      canDeleteOrReverse: true,
    },
    joinedAt: nowTs,
  });

  const [staff1] = await db
    .insert(users)
    .values({
      id: 'usr_staff_bilal',
      email: 'bilal@yousafzaicell.pk',
      name: 'Bilal Ahmad',
      username: 'bilal.sales',
      phone: '0312-3456789',
      passwordHash: defaultUserHash,
      avatarInitials: 'BA',
      isPlatformAdmin: false,
      createdAt: nowTs,
      lastLoginAt: nowTs,
    })
    .returning();

  await db.insert(shopMemberships).values({
    id: 'mem_staff_bilal',
    shopId: shop.id,
    userId: staff1.id,
    role: 'sales_worker',
    status: 'active',
    displayName: 'Bilal Ahmad',
    displayPhone: '0312-3456789',
    permissionOverrides: {
      canReceivePayments: true,
      canAdjustInventory: false,
      canViewProfit: false,
      canOverrideCreditLimit: false,
      canDeleteOrReverse: false,
    },
    joinedAt: nowTs,
  });

  const [staff2] = await db
    .insert(users)
    .values({
      id: 'usr_staff_zubair',
      email: 'zubair@yousafzaicell.pk',
      name: 'Zubair Afridi',
      username: 'zubair.sales',
      phone: '0333-7654321',
      passwordHash: defaultUserHash,
      avatarInitials: 'ZA',
      isPlatformAdmin: false,
      createdAt: nowTs,
      lastLoginAt: nowTs,
    })
    .returning();

  await db.insert(shopMemberships).values({
    id: 'mem_staff_zubair',
    shopId: shop.id,
    userId: staff2.id,
    role: 'sales_worker',
    status: 'active',
    displayName: 'Zubair Afridi',
    displayPhone: '0333-7654321',
    permissionOverrides: {
      canReceivePayments: true,
      canAdjustInventory: false,
      canViewProfit: false,
      canOverrideCreditLimit: false,
      canDeleteOrReverse: false,
    },
    joinedAt: nowTs,
  });

  console.log(`Users created:
  - Owner: ${owner.email} (@${owner.username}) Password: ${defaultUserPassword}
  - Staff 1: ${staff1.email} (@${staff1.username}) Password: ${defaultUserPassword}
  - Staff 2: ${staff2.email} (@${staff2.username}) Password: ${defaultUserPassword}`);

  // Step 5: Create Shelves
  console.log('Step 5: Creating Shelves...');
  const shelfVault = {
    id: 'shf_vault_01',
    shopId: shop.id,
    shelfNumber: 'VLT-01',
    name: 'Vault Rack V-01 (iPhones)',
    description: 'Secured locked vault for serialized Apple iPhones',
    warehouseId: 'wh-main',
    status: 'active',
  };
  const shelfCounter = {
    id: 'shf_counter_01',
    shopId: shop.id,
    shelfNumber: 'DSP-01',
    name: 'Front Display D-01',
    description: 'Front glass counter for live display showcase',
    warehouseId: 'wh-main',
    status: 'active',
  };
  const shelfAccessories = {
    id: 'shf_acc_01',
    shopId: shop.id,
    shelfNumber: 'ACC-01',
    name: 'Accessory Wall A-01',
    description: 'Wall hooks & shelves for chargers, handfrees, and cables',
    warehouseId: 'wh-main',
    status: 'active',
  };
  const shelfBulk = {
    id: 'shf_bulk_01',
    shopId: shop.id,
    shelfNumber: 'BLK-01',
    name: 'Bulk Carton Storage B-01',
    description: 'Warehouse back storage for protectors and wholesale cartons',
    warehouseId: 'wh-main',
    status: 'active',
  };

  await db.insert(shelves).values([shelfVault, shelfCounter, shelfAccessories, shelfBulk]);

  // Step 6: Create Categories and Brands
  console.log('Step 6: Creating Categories and Brands...');
  const catPhones = { id: 'cat_iphones', shopId: shop.id, name: 'Smartphones (iPhones)', description: 'Apple iPhones (PTA / Non-PTA / JV)' };
  const catChargers = { id: 'cat_chargers', shopId: shop.id, name: 'Chargers & Adapters', description: 'Fast charging adapters and PD units' };
  const catHandsfree = { id: 'cat_handsfree', shopId: shop.id, name: 'Handsfree & Audio', description: '3.5mm, Type-C, and Lightning wired earphones' };
  const catCables = { id: 'cat_cables', shopId: shop.id, name: 'Cables & Converters', description: 'Braided fast charging cables' };
  const catProtection = { id: 'cat_protection', shopId: shop.id, name: 'Glass & Covers', description: '9D curved tempered glass and clear cases' };

  await db.insert(categories).values([catPhones, catChargers, catHandsfree, catCables, catProtection]);

  const brandApple = { id: 'brd_apple', shopId: shop.id, name: 'Apple' };
  const brandFaster = { id: 'brd_faster', shopId: shop.id, name: 'Faster Pakistan' };
  const brandRonin = { id: 'brd_ronin', shopId: shop.id, name: 'Ronin' };
  const brandDany = { id: 'brd_dany', shopId: shop.id, name: 'Dany' };
  const brandGTide = { id: 'brd_gtide', shopId: shop.id, name: 'G-Tide' };
  const brandLocal = { id: 'brd_local', shopId: shop.id, name: 'Local Master Build' };

  await db.insert(brands).values([brandApple, brandFaster, brandRonin, brandDany, brandGTide, brandLocal]);

  // Step 7: Create Dealers
  console.log('Step 7: Creating Dealers...');
  const dealerWalkIn = {
    id: 'dlr_walkin_yousafzai',
    shopId: shop.id,
    isWalkIn: true,
    businessName: 'Cash Customer',
    contactPerson: 'Counter Customer',
    phone: '0300-0000000',
    whatsapp: '',
    address: 'Counter Cash Desk',
    city: 'Peshawar',
    notes: 'Default walk-in retail counter sales',
    creditLimit: 0,
    status: 'active',
    createdAt: today,
  };

  const dealerRehman = {
    id: 'dlr_al_rehman',
    shopId: shop.id,
    isWalkIn: false,
    businessName: 'Al-Rehman Telecom (Hall Road)',
    contactPerson: 'Haji Rehman Ullah',
    phone: '0300-4455667',
    whatsapp: '0300-4455667',
    address: 'Shop 24, Basement, Al-Latif Centre, Hall Road',
    city: 'Lahore',
    notes: 'Major wholesale buyer for iPhones and bulk accessories',
    creditLimit: 2500000,
    status: 'active',
    createdAt: today,
  };

  const dealerKhyber = {
    id: 'dlr_khyber_traders',
    shopId: shop.id,
    isWalkIn: false,
    businessName: 'Khyber Mobile Traders (Karkhano)',
    contactPerson: 'Gulzar Khan',
    phone: '0333-9988776',
    whatsapp: '0333-9988776',
    address: 'Shop 8-9, United Plaza, Karkhano Market',
    city: 'Peshawar',
    notes: 'Regular dealer for Dubai lot phones and local packaging accessories',
    creditLimit: 3000000,
    status: 'active',
    createdAt: today,
  };

  await db.insert(dealers).values([dealerWalkIn, dealerRehman, dealerKhyber]);

  // Step 8: Create iPhone Products & Serialized Units
  console.log('Step 8: Creating iPhone Models and Serialized IMEIs...');

  const iphonesData = [
    {
      sku: 'IPH-12-128',
      barcode: '8806091212801',
      name: 'iPhone 12 (128GB)',
      purchaseCost: 95000,
      sellingPrice: 108000,
      shelfId: shelfVault.id,
      shelfNumber: shelfVault.shelfNumber,
      units: [
        {
          imei: '358941098234123',
          storage: '128GB',
          color: 'Black',
          batteryHealth: 87,
          ptaStatus: 'PTA Approved',
          lotNumber: 'DXB-LOT-12A',
          cost: 95000,
          price: 108000,
        },
        {
          imei: '358941098234124',
          storage: '128GB',
          color: 'Blue',
          batteryHealth: 89,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-12A',
          cost: 72000,
          price: 84000,
        },
      ],
    },
    {
      sku: 'IPH-13-128',
      barcode: '8806091312802',
      name: 'iPhone 13 (128GB)',
      purchaseCost: 135000,
      sellingPrice: 152000,
      shelfId: shelfVault.id,
      shelfNumber: shelfVault.shelfNumber,
      units: [
        {
          imei: '359124098712345',
          storage: '128GB',
          color: 'Midnight',
          batteryHealth: 92,
          ptaStatus: 'PTA Approved',
          lotNumber: 'DXB-LOT-13B',
          cost: 135000,
          price: 152000,
        },
        {
          imei: '359124098712346',
          storage: '128GB',
          color: 'Sierra Blue',
          batteryHealth: 94,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-13B',
          cost: 98000,
          price: 112000,
        },
        {
          imei: '359124098712347',
          storage: '128GB',
          color: 'Starlight',
          batteryHealth: 90,
          ptaStatus: 'JV / Locked',
          lotNumber: 'DXB-LOT-13B',
          cost: 82000,
          price: 94000,
        },
      ],
    },
    {
      sku: 'IPH-15-128',
      barcode: '8806091512803',
      name: 'iPhone 15 (128GB)',
      purchaseCost: 185000,
      sellingPrice: 205000,
      shelfId: shelfCounter.id,
      shelfNumber: shelfCounter.shelfNumber,
      units: [
        {
          imei: '354891104567891',
          storage: '128GB',
          color: 'Black',
          batteryHealth: 100,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-15C',
          cost: 165000,
          price: 182000,
        },
        {
          imei: '354891104567892',
          storage: '128GB',
          color: 'Blue',
          batteryHealth: 98,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-15C',
          cost: 165000,
          price: 182000,
        },
        {
          imei: '354891104567893',
          storage: '128GB',
          color: 'Pink',
          batteryHealth: 99,
          ptaStatus: 'PTA Approved',
          lotNumber: 'DXB-LOT-15C',
          cost: 215000,
          price: 238000,
        },
      ],
    },
    {
      sku: 'IPH-15PM-256',
      barcode: '8806091525604',
      name: 'iPhone 15 Pro Max (256GB)',
      purchaseCost: 260000,
      sellingPrice: 288000,
      shelfId: shelfVault.id,
      shelfNumber: shelfVault.shelfNumber,
      units: [
        {
          imei: '356789123456781',
          storage: '256GB',
          color: 'Natural Titanium',
          batteryHealth: 97,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-15PM',
          cost: 260000,
          price: 288000,
        },
        {
          imei: '356789123456782',
          storage: '256GB',
          color: 'Black Titanium',
          batteryHealth: 99,
          ptaStatus: 'JV / Locked',
          lotNumber: 'DXB-LOT-15PM',
          cost: 210000,
          price: 235000,
        },
      ],
    },
    {
      sku: 'IPH-16-128',
      barcode: '8806091612805',
      name: 'iPhone 16 (128GB)',
      purchaseCost: 245000,
      sellingPrice: 268000,
      shelfId: shelfCounter.id,
      shelfNumber: shelfCounter.shelfNumber,
      units: [
        {
          imei: '351234567890123',
          storage: '128GB',
          color: 'Ultramarine',
          batteryHealth: 100,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-16NEW',
          cost: 245000,
          price: 268000,
        },
        {
          imei: '351234567890124',
          storage: '128GB',
          color: 'Teal',
          batteryHealth: 100,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-16NEW',
          cost: 245000,
          price: 268000,
        },
      ],
    },
    {
      sku: 'IPH-16PM-256',
      barcode: '8806091625606',
      name: 'iPhone 16 Pro Max (256GB)',
      purchaseCost: 375000,
      sellingPrice: 410000,
      shelfId: shelfVault.id,
      shelfNumber: shelfVault.shelfNumber,
      units: [
        {
          imei: '352345678901234',
          storage: '256GB',
          color: 'Desert Titanium',
          batteryHealth: 100,
          ptaStatus: 'Non-PTA',
          lotNumber: 'DXB-LOT-16PM',
          cost: 375000,
          price: 410000,
        },
        {
          imei: '352345678901235',
          storage: '256GB',
          color: 'Natural Titanium',
          batteryHealth: 100,
          ptaStatus: 'PTA Approved',
          lotNumber: 'DXB-LOT-16PM',
          cost: 490000,
          price: 535000,
        },
      ],
    },
  ];

  for (const item of iphonesData) {
    const prodId = makeId('prd');
    await db.insert(products).values({
      id: prodId,
      shopId: shop.id,
      sku: item.sku,
      barcode: item.barcode,
      name: item.name,
      brandId: brandApple.id,
      brandName: brandApple.name,
      categoryId: catPhones.id,
      categoryName: catPhones.name,
      description: `Original Apple ${item.name} serialized IMEI phone`,
      purchaseCost: item.purchaseCost,
      sellingPrice: item.sellingPrice,
      dozenPrice: null,
      cartonPrice: null,
      minStockLevel: 2,
      unit: 'Piece',
      cartonPackSize: 1,
      trackingType: 'serialized',
      status: 'active',
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    await db.insert(inventoryLocations).values({
      id: makeId('loc'),
      shopId: shop.id,
      productId: prodId,
      shelfId: item.shelfId,
      shelfNumber: item.shelfNumber,
      quantity: item.units.length,
      updatedAt: nowTs,
    });

    for (const u of item.units) {
      await db.insert(mobileUnits).values({
        id: makeId('mob'),
        shopId: shop.id,
        imei: u.imei,
        productId: prodId,
        modelName: item.name,
        brandName: 'Apple',
        storage: u.storage,
        color: u.color,
        batteryHealth: u.batteryHealth,
        ptaStatus: u.ptaStatus,
        lotNumber: u.lotNumber,
        supplier: 'Dubai Wholesale Hub (Naif Road)',
        shelfId: item.shelfId,
        shelfNumber: item.shelfNumber,
        purchaseCost: u.cost,
        sellingPrice: u.price,
        status: 'available',
        addedAt: today,
        addedBy: owner.name,
        notes: `Imported Dubai Lot ${u.lotNumber} - Battery Health ${u.batteryHealth}% - ${u.ptaStatus}`,
        createdAt: nowTs,
      });
    }
  }

  // Step 9: Create Pakistani Local Market Wholesale Accessories
  console.log('Step 9: Creating Pakistani Market Wholesale Accessories...');
  const accessoriesData = [
    {
      sku: 'ACC-CHG-20W',
      barcode: '9780201379621',
      name: '20W PD Fast Charger Adapter (Local Master Copy)',
      brandId: brandLocal.id,
      brandName: brandLocal.name,
      categoryId: catChargers.id,
      categoryName: catChargers.name,
      description: 'Pakistani local market master build 20W USB-C PD fast charger. High demand fast mover.',
      purchaseCost: 650,
      sellingPrice: 950,
      dozenPrice: 9600,
      cartonPrice: 72000,
      cartonPackSize: 100,
      shelfId: shelfAccessories.id,
      shelfNumber: shelfAccessories.shelfNumber,
      stockQuantity: 180,
    },
    {
      sku: 'ACC-HF-FASTER-U10',
      barcode: '9780201379622',
      name: 'Faster U-10 Deep Bass 3.5mm Handsfree',
      brandId: brandFaster.id,
      brandName: brandFaster.name,
      categoryId: catHandsfree.id,
      categoryName: catHandsfree.name,
      description: 'Popular Pakistani local market wired handsfree with stereo mic and tangle-free cord.',
      purchaseCost: 220,
      sellingPrice: 350,
      dozenPrice: 3600,
      cartonPrice: 28000,
      cartonPackSize: 100,
      shelfId: shelfAccessories.id,
      shelfNumber: shelfAccessories.shelfNumber,
      stockQuantity: 250,
    },
    {
      sku: 'ACC-CBL-RONIN-R9',
      barcode: '9780201379623',
      name: 'Ronin R-9 Braided Fast Type-C to Lightning Cable',
      brandId: brandRonin.id,
      brandName: brandRonin.name,
      categoryId: catCables.id,
      categoryName: catCables.name,
      description: 'Heavy duty nylon braided fast charging cable for iPhone 11-14 series.',
      purchaseCost: 380,
      sellingPrice: 600,
      dozenPrice: 6000,
      cartonPrice: 46000,
      cartonPackSize: 100,
      shelfId: shelfAccessories.id,
      shelfNumber: shelfAccessories.shelfNumber,
      stockQuantity: 200,
    },
    {
      sku: 'ACC-CBL-RONIN-720',
      barcode: '9780201379624',
      name: 'Ronin R-720 PD 65W Type-C to Type-C Cable',
      brandId: brandRonin.id,
      brandName: brandRonin.name,
      categoryId: catCables.id,
      categoryName: catCables.name,
      description: '65W PD high-speed cable for iPhone 15/16 series and Type-C smartphones.',
      purchaseCost: 420,
      sellingPrice: 650,
      dozenPrice: 6600,
      cartonPrice: 50000,
      cartonPackSize: 100,
      shelfId: shelfAccessories.id,
      shelfNumber: shelfAccessories.shelfNumber,
      stockQuantity: 150,
    },
    {
      sku: 'ACC-CHG-DANY-18W',
      barcode: '9780201379625',
      name: 'Dany PowerBox 18W QC 3.0 Fast Adapter',
      brandId: brandDany.id,
      brandName: brandDany.name,
      categoryId: catChargers.id,
      categoryName: catChargers.name,
      description: 'Quick Charge 3.0 single port 18W adapter with local distributor warranty.',
      purchaseCost: 750,
      sellingPrice: 1100,
      dozenPrice: 11500,
      cartonPrice: 88000,
      cartonPackSize: 100,
      shelfId: shelfAccessories.id,
      shelfNumber: shelfAccessories.shelfNumber,
      stockQuantity: 90,
    },
    {
      sku: 'ACC-HF-GTIDE-TC',
      barcode: '9780201379626',
      name: 'G-Tide Type-C Digital Audio Earphones',
      brandId: brandGTide.id,
      brandName: brandGTide.name,
      categoryId: catHandsfree.id,
      categoryName: catHandsfree.name,
      description: 'DAC chip Type-C stereo earphones compatible with iPhone 15/16 & Android.',
      purchaseCost: 280,
      sellingPrice: 450,
      dozenPrice: 4800,
      cartonPrice: 36000,
      cartonPackSize: 100,
      shelfId: shelfAccessories.id,
      shelfNumber: shelfAccessories.shelfNumber,
      stockQuantity: 140,
    },
    {
      sku: 'ACC-GLS-9D-IPHONE',
      barcode: '9780201379627',
      name: '9D Full Curved Tempered Glass (iPhone 12-16 Mix)',
      brandId: brandLocal.id,
      brandName: brandLocal.name,
      categoryId: catProtection.id,
      categoryName: catProtection.name,
      description: 'Wholesale lot of 9D full glue tempered screen protectors for iPhone series.',
      purchaseCost: 80,
      sellingPrice: 180,
      dozenPrice: 1800,
      cartonPrice: 13000,
      cartonPackSize: 100,
      shelfId: shelfBulk.id,
      shelfNumber: shelfBulk.shelfNumber,
      stockQuantity: 500,
    },
    {
      sku: 'ACC-CVR-CLEAR-AIRBAG',
      barcode: '9780201379628',
      name: 'Anti-Shock Corner Clear Silicone Case (iPhone 12-16)',
      brandId: brandLocal.id,
      brandName: brandLocal.name,
      categoryId: catProtection.id,
      categoryName: catProtection.name,
      description: 'Airbag corner anti-drop transparent TPU back cover for iPhones.',
      purchaseCost: 95,
      sellingPrice: 200,
      dozenPrice: 2000,
      cartonPrice: 15000,
      cartonPackSize: 100,
      shelfId: shelfBulk.id,
      shelfNumber: shelfBulk.shelfNumber,
      stockQuantity: 350,
    },
  ];

  for (const acc of accessoriesData) {
    const prodId = makeId('prd');
    await db.insert(products).values({
      id: prodId,
      shopId: shop.id,
      sku: acc.sku,
      barcode: acc.barcode,
      name: acc.name,
      brandId: acc.brandId,
      brandName: acc.brandName,
      categoryId: acc.categoryId,
      categoryName: acc.categoryName,
      description: acc.description,
      purchaseCost: acc.purchaseCost,
      sellingPrice: acc.sellingPrice,
      dozenPrice: acc.dozenPrice,
      cartonPrice: acc.cartonPrice,
      minStockLevel: 20,
      unit: 'Piece',
      cartonPackSize: acc.cartonPackSize,
      trackingType: 'quantity',
      status: 'active',
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    await db.insert(inventoryLocations).values({
      id: makeId('loc'),
      shopId: shop.id,
      productId: prodId,
      shelfId: acc.shelfId,
      shelfNumber: acc.shelfNumber,
      quantity: acc.stockQuantity,
      updatedAt: nowTs,
    });
  }

  // Step 10: Insert Audit Log for clean seeding
  await db.insert(auditLogs).values({
    id: makeId('aud'),
    shopId: shop.id,
    timestamp: formatServerTimestamp(nowTs, true),
    actorId: superAdmin.id,
    actorName: superAdmin.name,
    actorRole: 'owner',
    actionVerb: 'Created',
    entityType: 'Store',
    entityId: shop.id,
    summary: 'Fresh deployment initialization: Yousafzai Cell Hub created with iPhones & Pakistani wholesale accessories',
  });

  console.log('--- All operations completed successfully! ---');
  console.log('Summary:');
  console.log(`- Super Admin: ${superAdminEmail} | Pass: ${superAdminPassword}`);
  console.log(`- Tenant: ${shop.name} (${shop.slug})`);
  console.log(`- Shop Owner: ${owner.email} (@${owner.username}) | Pass: ${defaultUserPassword}`);
  console.log(`- Staff 1: ${staff1.email} (@${staff1.username}) | Pass: ${defaultUserPassword}`);
  console.log(`- Staff 2: ${staff2.email} (@${staff2.username}) | Pass: ${defaultUserPassword}`);
  console.log(`- Dealers: ${dealerRehman.businessName}, ${dealerKhyber.businessName}`);
  console.log('- Products: 6 iPhone model lines with 14 serialized IMEI units');
  console.log('- Accessories: 8 Pakistani local wholesale accessories (Piece/Dozen/Carton)');

  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal error during wipe and seed:', err);
  process.exit(1);
});
