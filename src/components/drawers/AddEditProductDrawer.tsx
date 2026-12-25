import React, { useState, useEffect } from 'react';
import { Drawer } from '../ui/Drawer';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import {
  CashOutflowSource,
  ClosedShiftPostingMode,
  PaymentBreakdownPart,
  Product,
  SupplierPurchase,
} from '../../types';
import { evaluateSupplierUpfrontPayment } from '../../lib/financialEngine';
import { parseProductNumericInputs } from '../../lib/hardening';
import { formatLocalDate } from '../../lib/dateUtils';
import {
  Sparkles,
  RefreshCw,
} from '../icons';
import { QuickCreateSelectField } from './product-form/QuickCreateSelectField';
import { ProductStockAndSupplierSection } from './product-form/ProductStockAndSupplierSection';
import { ProductAdvancedPricingSection } from './product-form/ProductAdvancedPricingSection';
import { useFeature } from '../../hooks/useFeature';
import { isRestrictedBranchStaff } from '../../config/ownerPortal';

export interface AddEditProductDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  product?: Product | null;
  initialBarcode?: string;
  initialSearchQuery?: string;
  onProductCreated?: (product: Product) => void;
}

export const AddEditProductDrawer: React.FC<AddEditProductDrawerProps> = ({
  isOpen,
  onClose,
  product,
  initialBarcode,
  initialSearchQuery,
  onProductCreated,
}) => {
  const {
    categories,
    brands,
    shelves,
    addProduct,
    updateProduct,
    addBrand,
    addCategory,
    addShelf,
    recordSupplierPurchase,
    getClosedRegisterForDate,
    currentUser,
    inventoryLocations,
    getProductStock,
    showToast,
  } = useApp();

  const wholesalePackaging = useFeature('inventory.wholesale_packaging');
  const racksShelves = useFeature('inventory.racks_shelves');
  const catalogFeat = useFeature('catalog.categories_brands');
  const lowStockAlerts = useFeature('inventory.low_stock_alerts');

  // Essential 1-Screen Quick Add fields
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brandId, setBrandId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purchaseCost, setPurchaseCost] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');

  // Optional Bulk / Advanced section (collapsed by default for fast 1-screen creation)
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('Piece');
  const [cartonPackSize, setCartonPackSize] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive'>('active');
  const [dozenPrice, setDozenPrice] = useState('');
  const [cartonPrice, setCartonPrice] = useState('');
  const [isCustomDozenPrice, setIsCustomDozenPrice] = useState(false);
  const [isCustomCartonPrice, setIsCustomCartonPrice] = useState(false);
  const [minStockLevel, setMinStockLevel] = useState('');

  // Opening Stock & Rack allocations (new product)
  const [shelfAllocations, setShelfAllocations] = useState<{ shelfId: string; quantity: number }[]>([
    { shelfId: shelves[0]?.id || '', quantity: 0 },
  ]);

  // Inline Quick Creation States
  const [showAddBrandInput, setShowAddBrandInput] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');

  const [showAddCatInput, setShowAddCatInput] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [showAddShelfInput, setShowAddShelfInput] = useState(false);
  const [newShelfNumber, setNewShelfNumber] = useState('');
  const [newShelfName, setNewShelfName] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  // Optional Supplier Payable linking when adding Opening Stock
  const [supDealerId, setSupDealerId] = useState('');
  const [supTotalAmount, setSupTotalAmount] = useState('');
  const [supIsCustomTotal, setSupIsCustomTotal] = useState(false);
  const [supPaidNow, setSupPaidNow] = useState('');
  const [supPaymentMethod, setSupPaymentMethod] =
    useState<SupplierPurchase['paymentMethod']>('Cash');
  const [supPaymentBreakdown, setSupPaymentBreakdown] = useState<PaymentBreakdownPart[]>([]);
  const [supCashSource, setSupCashSource] = useState<CashOutflowSource>('drawer');
  const [supClosedShiftMode, setSupClosedShiftMode] =
    useState<ClosedShiftPostingMode | null>(null);
  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));

  const handleGenerateBarcode = () => {
    const random12 = Math.floor(690000000000 + Math.random() * 9999999999);
    setBarcode(String(random12));
  };

  const handleGenerateSku = () => {
    const selectedBrand = brands.find((b) => b.id === brandId);
    const prefix = selectedBrand?.name ? selectedBrand.name.substring(0, 3).toUpperCase() : 'ACC';
    const rand = Math.floor(100 + Math.random() * 900);
    setSku(`${prefix}-${rand}`);
  };

  useEffect(() => {
    if (!isOpen) return;

    if (product) {
      setName(product.name);
      setSku(product.sku);
      setBarcode(product.barcode);
      setBrandId(product.brandId);
      setCategoryId(product.categoryId);
      setDescription(product.description || '');
      setUnit(product.unit || 'Piece');
      const cSize = product.cartonPackSize || 50;
      setCartonPackSize(String(cSize));
      setStatus(product.status);
      setPurchaseCost(product.purchaseCost ? String(product.purchaseCost) : '');
      setSellingPrice(product.sellingPrice ? String(product.sellingPrice) : '');

      if (product.dozenPrice) {
        setDozenPrice(String(product.dozenPrice));
        setIsCustomDozenPrice(true);
      } else {
        setDozenPrice(product.sellingPrice ? String(product.sellingPrice * 12) : '');
        setIsCustomDozenPrice(false);
      }

      if (product.cartonPrice) {
        setCartonPrice(String(product.cartonPrice));
        setIsCustomCartonPrice(true);
      } else {
        setCartonPrice(product.sellingPrice ? String(product.sellingPrice * cSize) : '');
        setIsCustomCartonPrice(false);
      }

      setMinStockLevel(String(product.minStockLevel ?? 10));
      // Load current shelf locations and quantities for existing product
      const existingLocs = inventoryLocations.filter((l) => l.productId === product.id);
      if (existingLocs.length > 0) {
        setShelfAllocations(existingLocs.map((l) => ({ shelfId: l.shelfId, quantity: l.quantity })));
      } else {
        setShelfAllocations([{ shelfId: shelves[0]?.id || '', quantity: 0 }]);
      }
      setShowAdvanced(false);
    } else {
      setName(initialSearchQuery || '');
      const defaultBarcode = initialBarcode || `${Math.floor(690000000000 + Math.random() * 9999999999)}`;
      setBarcode(defaultBarcode);
      const defaultBrand = brands[0]?.id || '';
      setBrandId(defaultBrand);
      const bObj = brands.find((b) => b.id === defaultBrand);
      const bPrefix = bObj?.name ? bObj.name.substring(0, 3).toUpperCase() : 'ACC';
      setSku(`${bPrefix}-${Math.floor(100 + Math.random() * 900)}`);
      setCategoryId(categories[0]?.id || '');
      setDescription('');
      setUnit('Piece');
      setCartonPackSize('');
      setStatus('active');
      // Leave prices blank so staff never accidentally save fake default prices!
      setPurchaseCost('');
      setSellingPrice('');
      setDozenPrice('');
      setCartonPrice('');
      setIsCustomDozenPrice(false);
      setIsCustomCartonPrice(false);
      setMinStockLevel('');
      setCartonPackSize('');
      setShelfAllocations([{ shelfId: shelves[0]?.id || '', quantity: 0 }]);
      setShowAdvanced(false);
    }
    setErrors({});
    setShowAddBrandInput(false);
    setShowAddCatInput(false);
    setShowAddShelfInput(false);
    setSupDealerId('');
    setSupTotalAmount('');
    setSupIsCustomTotal(false);
    setSupPaidNow('');
    setSupPaymentMethod('Cash');
    setSupPaymentBreakdown([]);
    setSupCashSource('drawer');
    setSupClosedShiftMode(null);
    // Intentionally omit brands/categories/shelves so inline quick-create never wipes active user input
  }, [product?.id, isOpen, initialBarcode, initialSearchQuery]);

  const handleSellingPriceChange = (val: string) => {
    setSellingPrice(val);
    const num = parseFloat(val) || 0;
    const cSize = Math.max(1, parseInt(cartonPackSize, 10) || 50);
    if (!isCustomDozenPrice) {
      setDozenPrice(num > 0 ? String(num * 12) : '');
    }
    if (!isCustomCartonPrice) {
      setCartonPrice(num > 0 ? String(num * cSize) : '');
    }
  };

  const handleCartonPackSizeChange = (val: string) => {
    setCartonPackSize(val);
    const cSize = Math.max(1, parseInt(val, 10) || 50);
    const num = parseFloat(sellingPrice) || 0;
    if (!isCustomCartonPrice && num > 0) {
      setCartonPrice(String(num * cSize));
    }
  };

  const handleQuickAddBrand = () => {
    if (!newBrandName.trim()) return;
    const res = addBrand({ name: newBrandName.trim(), status: 'active' });
    if (res.success && res.brand) {
      setBrandId(res.brand.id);
      setNewBrandName('');
      setShowAddBrandInput(false);
      showToast({ type: 'success', title: 'Brand Added', description: `"${res.brand.name}" selected.` });
    }
  };

  const handleQuickAddCategory = () => {
    if (!newCatName.trim()) return;
    const res = addCategory({ name: newCatName.trim(), description: '', status: 'active' });
    if (res.success && res.category) {
      setCategoryId(res.category.id);
      setNewCatName('');
      setShowAddCatInput(false);
      showToast({ type: 'success', title: 'Category Added', description: `"${res.category.name}" selected.` });
    }
  };

  const handleQuickAddShelf = () => {
    if (!newShelfNumber.trim()) return;
    const res = addShelf({
      shelfNumber: newShelfNumber.trim().toUpperCase(),
      name: newShelfName.trim() || `Rack ${newShelfNumber.trim().toUpperCase()}`,
      description: 'Quick created from item form',
      warehouseId: 'wh-main',
      status: 'active',
    });
    if (res.success && res.shelf) {
      setShelfAllocations((prev) => {
        if (prev.length === 1 && prev[0].quantity === 20) {
          return [{ shelfId: res.shelf!.id, quantity: 20 }];
        }
        return [...prev, { shelfId: res.shelf!.id, quantity: 20 }];
      });
      setNewShelfNumber('');
      setNewShelfName('');
      setShowAddShelfInput(false);
      showToast({ type: 'success', title: 'Rack Created', description: `Rack "${res.shelf.shelfNumber}" ready.` });
    }
  };

  const handleAddShelfRow = () => {
    const nextShelf = shelves.find((s) => !shelfAllocations.some((a) => a.shelfId === s.id)) || shelves[0];
    if (nextShelf) {
      setShelfAllocations((prev) => [...prev, { shelfId: nextShelf.id, quantity: 10 }]);
    }
  };

  const handleRemoveShelfRow = (idx: number) => {
    setShelfAllocations((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleShelfChange = (idx: number, sId: string) => {
    setShelfAllocations((prev) => prev.map((item, i) => (i === idx ? { ...item, shelfId: sId } : item)));
  };

  const handleQuantityChange = (idx: number, qtyStr: string) => {
    const qty = Math.max(0, parseInt(qtyStr, 10) || 0);
    setShelfAllocations((prev) => prev.map((item, i) => (i === idx ? { ...item, quantity: qty } : item)));
  };

  const selectedCatObj = categories.find((c) => c.id === categoryId);
  const isPhoneCatalogProduct =
    product?.trackingType === 'serialized' ||
    Boolean(selectedCatObj && /mobile|phone/i.test(selectedCatObj.name));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = 'Item name is required.';
    if (!sku.trim()) errs.sku = 'SKU code is required.';

    const numeric = parseProductNumericInputs({
      purchaseCostRaw: purchaseCost,
      sellingPriceRaw: sellingPrice,
      cartonPackSizeRaw: cartonPackSize,
      dozenPriceRaw: dozenPrice,
      cartonPriceRaw: cartonPrice,
      minStockLevelRaw: minStockLevel,
      isPhoneCatalogProduct,
      skipPurchaseCost: isRestrictedBranchStaff(currentUser.role),
      fallbackPurchaseCost: product?.purchaseCost ?? 0,
    });
    if (numeric.errors.sellingPrice) errs.sellingPrice = numeric.errors.sellingPrice;
    if (numeric.errors.purchaseCost) errs.purchaseCost = numeric.errors.purchaseCost;
    if (numeric.errors.minStockLevel) {
      errs.minStockLevel = numeric.errors.minStockLevel;
      setShowAdvanced(true);
    }

    const totalOpeningQty = !product
      ? (racksShelves.enabled ? shelfAllocations : shelfAllocations.slice(0, 1)).reduce(
          (sum, a) => sum + (Number(a.quantity) || 0),
          0
        )
      : 0;
    const suggestedOpeningPayable = Math.max(
      0,
      Math.round(totalOpeningQty * numeric.purchaseCost)
    );
    const effectiveSupTotal = supIsCustomTotal
      ? Math.max(0, Math.round(Number(supTotalAmount) || 0))
      : suggestedOpeningPayable;
    if (!product && supDealerId && effectiveSupTotal <= 0) {
      errs.supplier =
        'Enter Cost (PKR) + Opening Qty or Bill Total (PKR) to record on Shop Payable Khata, or clear the supplier link.';
    }
    const supEval = evaluateSupplierUpfrontPayment({
      totalAmount: effectiveSupTotal,
      paidInput: supPaidNow,
      paymentMethod: supPaymentMethod,
      paymentBreakdown: supPaymentBreakdown,
      cashSource: supCashSource,
      hasClosedRegister: Boolean(closedTodayRegister),
      closedShiftMode: supClosedShiftMode,
    });
    if (!product && supDealerId && effectiveSupTotal > 0 && supEval.validationError) {
      errs.supplier = supEval.validationError;
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setIsLoading(true);
    const selectedBrand = brands.find((b) => b.id === brandId);
    const selectedCat = categories.find((c) => c.id === categoryId);

    if (product) {
      const res = updateProduct(
        product.id,
        {
          name: name.trim(),
          sku: sku.trim(),
          barcode: barcode.trim(),
          brandId,
          brandName: selectedBrand?.name || 'Generic',
          categoryId,
          categoryName: selectedCat?.name || 'Accessories',
          description,
          unit,
          cartonPackSize: numeric.cartonPackSize,
          status,
          purchaseCost: numeric.purchaseCost,
          sellingPrice: numeric.sellingPrice,
          dozenPrice: numeric.dozenPrice,
          cartonPrice: numeric.cartonPrice,
          minStockLevel: numeric.minStockLevel,
        },
        product.trackingType === 'serialized' ? undefined : shelfAllocations
      );
      if (!res.success) {
        setErrors({ sku: res.error || 'Unable to update product.' });
        setIsLoading(false);
        return;
      }
    } else {
      const result = addProduct(
        {
          name: name.trim(),
          sku: sku.trim(),
          barcode: barcode.trim(),
          brandId,
          brandName: selectedBrand?.name || 'Generic',
          categoryId,
          categoryName: selectedCat?.name || 'Accessories',
          description,
          unit,
          cartonPackSize: numeric.cartonPackSize,
          status,
          purchaseCost: numeric.purchaseCost,
          sellingPrice: numeric.sellingPrice,
          dozenPrice: numeric.dozenPrice,
          cartonPrice: numeric.cartonPrice,
          minStockLevel: numeric.minStockLevel,
        },
        shelfAllocations
      );

      if (!result.success) {
        setErrors({ sku: result.error || 'Unable to create product.' });
        setIsLoading(false);
        return;
      }

      if (supDealerId && effectiveSupTotal > 0) {
        const purRes = recordSupplierPurchase({
          dealerId: supDealerId,
          totalAmount: effectiveSupTotal,
          initialPaid: supEval.paidNum,
          paymentMethod: supEval.effectiveMethod,
          paymentBreakdown:
            supEval.paidNum > 0 && supEval.effectiveMethod === 'Split'
              ? supEval.splitParts
              : undefined,
          cashSource: supEval.cashPortion > 0 ? supCashSource : undefined,
          itemsSummary: `${totalOpeningQty > 0 ? `${totalOpeningQty}x ` : ''}${name.trim()}`,
          closedShiftMode:
            supEval.affectsDrawerCash && closedTodayRegister
              ? supClosedShiftMode || undefined
              : undefined,
        });
        if (!purRes.success) {
          showToast({
            type: 'warning',
            title: 'Product Added — Supplier Bill Not Recorded',
            description: purRes.error || 'Could not update linked dealer payable balance.',
          });
        }
      }

      if (result.product && onProductCreated) {
        onProductCreated(result.product);
      }
    }

    setIsLoading(false);
    onClose();
  };

  const existingShelves = product
    ? inventoryLocations.filter((l) => l.productId === product.id)
    : [];

  const parsedPrice = parseFloat(sellingPrice) || 0;
  const parsedPack = Math.max(1, parseInt(cartonPackSize, 10) || 50);
  const openingStockTotalQty = (
    racksShelves.enabled ? shelfAllocations : shelfAllocations.slice(0, 1)
  ).reduce((sum, a) => sum + (Number(a.quantity) || 0), 0);
  const suggestedOpeningPayableTotal = Math.max(
    0,
    Math.round(openingStockTotalQty * (parseFloat(purchaseCost) || 0))
  );

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={product ? `Edit Item: ${product.name}` : 'Quick Add Accessory Item'}
      subtitle="1-screen setup: name, rate, barcode, and opening rack stock"
      size="lg"
      footer={
        <>
          <Button variant="outline" size="md" onClick={onClose} disabled={isLoading} className="min-h-[42px]">
            Cancel
          </Button>
          <Button variant="primary" size="md" onClick={handleSubmit} isLoading={isLoading} className="min-h-[42px]">
            {product ? 'Save Changes' : 'Save & Add to Stock'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* 1. Core Item Identity */}
        <div className="space-y-4">
          <Input
            label="Item Name"
            requiredIndicator
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
            }}
            placeholder="e.g. Baseus 65W Type-C Fast Cable (1.2m)"
            error={errors.name}
          />

          {/* Brand & Category */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <QuickCreateSelectField
              label="Brand"
              canCreate={catalogFeat.enabled}
              isCreating={showAddBrandInput}
              onToggleCreate={() => setShowAddBrandInput(!showAddBrandInput)}
              createLabel="New Brand"
              createValue={newBrandName}
              onCreateValueChange={setNewBrandName}
              createPlaceholder="Brand name (e.g. Anker)"
              onSaveCreate={handleQuickAddBrand}
              selectValue={brandId}
              onSelectChange={setBrandId}
              searchPlaceholder="Search brands..."
              options={brands}
            />

            <QuickCreateSelectField
              label="Category"
              canCreate={catalogFeat.enabled}
              isCreating={showAddCatInput}
              onToggleCreate={() => setShowAddCatInput(!showAddCatInput)}
              createLabel="New Category"
              createValue={newCatName}
              onCreateValueChange={setNewCatName}
              createPlaceholder="Category (e.g. Chargers)"
              onSaveCreate={handleQuickAddCategory}
              selectValue={categoryId}
              onSelectChange={setCategoryId}
              searchPlaceholder="Search categories..."
              options={categories}
            />
          </div>
        </div>

        {/* 2. Pricing (PKR) */}
        <div className="p-4 bg-[#f7f8f4] border border-[#dde5dc] rounded-xl space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label={isPhoneCatalogProduct ? 'Selling Rate (1 Pc, PKR, Optional)' : 'Selling Rate (1 Pc, PKR)'}
              requiredIndicator={!isPhoneCatalogProduct}
              type="number"
              min={0}
              value={sellingPrice}
              onChange={(e) => {
                handleSellingPriceChange(e.target.value);
                if (errors.sellingPrice) setErrors((prev) => ({ ...prev, sellingPrice: '' }));
              }}
              placeholder={isPhoneCatalogProduct ? 'Optional (set at sale)' : 'e.g. 650'}
              error={errors.sellingPrice}
            />
            {!isRestrictedBranchStaff(currentUser.role) && (
              <Input
                label="Purchase Cost (1 Pc, PKR)"
                type="number"
                min={0}
                value={purchaseCost}
                onChange={(e) => {
                  setPurchaseCost(e.target.value);
                  if (errors.purchaseCost) setErrors((prev) => ({ ...prev, purchaseCost: '' }));
                }}
                placeholder="e.g. 420"
                error={errors.purchaseCost}
              />
            )}
          </div>

          {parsedPrice > 0 && wholesalePackaging.enabled && (
            <div className="flex items-center gap-3 text-xs text-[#4b5563] flex-wrap pt-1 font-mono tabular-nums">
              <span>
                1 Pc: <strong className="text-[#1b1f1c]">Rs. {parsedPrice.toLocaleString()}</strong>
              </span>
              <span className="text-[#9ca3af]">·</span>
              <span>
                1 Doz (12):{' '}
                <strong className="text-[#1b1f1c]">
                  Rs. {(parseFloat(dozenPrice) || parsedPrice * 12).toLocaleString()}
                </strong>
              </span>
              <span className="text-[#9ca3af]">·</span>
              <span>
                1 Ctn ({parsedPack}):{' '}
                <strong className="text-primary">
                  Rs. {(parseFloat(cartonPrice) || parsedPrice * parsedPack).toLocaleString()}
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* 3. Opening Stock & Rack Assignment (or Current Rack View on Edit) */}
        <ProductStockAndSupplierSection
          product={product}
          racksEnabled={racksShelves.enabled}
          currentStockTotal={product ? getProductStock(product.id) : 0}
          existingShelves={existingShelves}
          shelves={shelves}
          shelfAllocations={shelfAllocations}
          showAddShelfInput={showAddShelfInput}
          onToggleAddShelfInput={() => setShowAddShelfInput(!showAddShelfInput)}
          newShelfNumber={newShelfNumber}
          onNewShelfNumberChange={setNewShelfNumber}
          newShelfName={newShelfName}
          onNewShelfNameChange={setNewShelfName}
          onQuickAddShelf={handleQuickAddShelf}
          onAddShelfRow={handleAddShelfRow}
          onRemoveShelfRow={handleRemoveShelfRow}
          onShelfChange={handleShelfChange}
          onQuantityChange={handleQuantityChange}
          supplierError={errors.supplier}
          supDealerId={supDealerId}
          onSupDealerIdChange={(id) => {
            setSupDealerId(id);
            if (errors.supplier) setErrors((prev) => ({ ...prev, supplier: '' }));
          }}
          supTotalAmount={supTotalAmount}
          onSupTotalAmountChange={(v) => {
            setSupIsCustomTotal(true);
            setSupTotalAmount(v);
            if (errors.supplier) setErrors((prev) => ({ ...prev, supplier: '' }));
          }}
          supIsCustomTotal={supIsCustomTotal}
          onResetSupCustomTotal={() => {
            setSupIsCustomTotal(false);
            setSupTotalAmount('');
          }}
          suggestedOpeningPayableTotal={suggestedOpeningPayableTotal}
          supPaidNow={supPaidNow}
          onSupPaidNowChange={setSupPaidNow}
          supPaymentMethod={supPaymentMethod}
          onSupPaymentMethodChange={setSupPaymentMethod}
          supPaymentBreakdown={supPaymentBreakdown}
          onSupPaymentBreakdownChange={setSupPaymentBreakdown}
          supCashSource={supCashSource}
          onSupCashSourceChange={(val) => {
            setSupCashSource(val);
            if (val === 'external') setSupClosedShiftMode(null);
          }}
          supClosedShiftMode={supClosedShiftMode}
          onSupClosedShiftModeChange={setSupClosedShiftMode}
        />

        {/* 4. Barcode & SKU (Scan with USB Scanner or Auto) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Barcode (Scan or Auto)"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Scan barcode or generate"
            labelAction={
              <button
                type="button"
                onClick={handleGenerateBarcode}
                className="text-xs text-primary hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                <span>Generate</span>
              </button>
            }
          />

          <Input
            label="SKU Code"
            requiredIndicator
            value={sku}
            onChange={(e) => {
              setSku(e.target.value);
              if (errors.sku) setErrors((prev) => ({ ...prev, sku: '' }));
            }}
            placeholder="e.g. BAS-101"
            error={errors.sku}
            labelAction={
              <button
                type="button"
                onClick={handleGenerateSku}
                className="text-xs text-primary hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Auto SKU</span>
              </button>
            }
          />
        </div>

        {/* 5. Collapsible Optional Section: Carton / Dozen Rates, Low Stock Buffer & Notes */}
        <ProductAdvancedPricingSection
          showAdvanced={showAdvanced}
          onToggleAdvanced={() => setShowAdvanced(!showAdvanced)}
          wholesalePackagingEnabled={wholesalePackaging.enabled}
          lowStockAlertsEnabled={lowStockAlerts.enabled}
          parsedPack={parsedPack}
          cartonPackSize={cartonPackSize}
          onCartonPackSizeChange={handleCartonPackSizeChange}
          dozenPrice={dozenPrice}
          onDozenPriceChange={(val) => {
            setDozenPrice(val);
            setIsCustomDozenPrice(true);
          }}
          cartonPrice={cartonPrice}
          onCartonPriceChange={(val) => {
            setCartonPrice(val);
            setIsCustomCartonPrice(true);
          }}
          minStockLevel={minStockLevel}
          minStockError={errors.minStockLevel}
          onMinStockLevelChange={(val) => {
            setMinStockLevel(val);
            if (errors.minStockLevel) setErrors((prev) => ({ ...prev, minStockLevel: '' }));
          }}
          unit={unit}
          onUnitChange={setUnit}
          status={status}
          onStatusChange={setStatus}
          description={description}
          onDescriptionChange={setDescription}
        />
      </form>
    </Drawer>
  );
};
