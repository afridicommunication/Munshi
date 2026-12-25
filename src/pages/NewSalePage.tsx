import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { formatMobileSpecs } from '../lib/mobileHelpers';
import { QuickAddDealerModal } from '../components/drawers/QuickAddDealerModal';
import { AddEditProductDrawer } from '../components/drawers/AddEditProductDrawer';
import { MobileLotScanModal } from '../components/drawers/MobileLotScanModal';
import { ReceiptModal } from '../components/modals/ReceiptModal';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import {
  ClosedShiftPostingMode,
  PaymentBreakdownPart,
  Sale,
  SaleItem,
  Product,
  ProductPackagingUnit,
  MobileUnit,
} from '../types';
import { formatLocalDate } from '../lib/dateUtils';
import {
  ClosedShiftGuardBanner,
  canUserReopenClosedShift,
} from '../components/shared/ClosedShiftGuardBanner';
import {
  breakdownPartsToSplitRows,
  buildDefaultSplitRows,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from '../components/shared/SplitPaymentFields';
import {
  adjustPaymentBreakdownToAppliedAmount,
  getCashPortionFromPayment,
  sumPaymentBreakdown,
} from '../lib/financialEngine';
import { SplitPosPicker } from '../components/pos/SplitPosPicker';
import { ParkedBillsBar, ParkedBill } from '../components/pos/ParkedBillsBar';
import { CartItemDraft } from '../components/pos/InlineCartItemRow';
import { PosHeaderBar } from '../components/pos/PosHeaderBar';
import { PosCartItemsPanel } from '../components/pos/PosCartItemsPanel';
import { PosMobileTabBar } from '../components/pos/PosMobileTabBar';
import { usePosKeyboardShortcuts } from '../hooks/usePosKeyboardShortcuts';
import { DealerCreditCard } from '../components/pos/DealerCreditCard';
import { QuickTenderPanel } from '../components/pos/QuickTenderPanel';
import { KeyboardShortcutsModal } from '../components/pos/KeyboardShortcutsModal';
import { VoidCartConfirmModal } from '../components/pos/VoidCartConfirmModal';
import { CameraBarcodeScannerModal } from '../components/pos/CameraBarcodeScannerModal';
import { PosSearchToolbar } from '../components/pos/PosSearchToolbar';
import { PosProfitPreviewCard } from '../components/pos/PosProfitPreviewCard';
import { useSubmitLock } from '../hooks/useHardening';
import {
  clampDiscount,
  findUnpricedMobileCartItem,
  matchesSearch,
  resolvePosCheckoutMode,
  sanitizeMoneyInput,
  sanitizeQuantityInput,
} from '../lib/hardening';
import { findWalkInDealer, isWalkInDealer } from '../lib/customerHelpers';
import { generateIdempotencyKey } from '../lib/apiAdapter';
import { LockBadge } from '../components/shared/FeatureGate';
import { useFeature } from '../hooks/useFeature';
import { playAppleSound } from '../lib/soundEngine';
import { getPosStorageKeys } from '../context/storageHelpers';

interface SaleFormDraft {
  selectedDealerId: string;
  walkInCustomerName?: string;
  walkInCustomerPhone?: string;
  cart: CartItemDraft[];
  discountAmount: number;
  initialCashPaid: number;
  notes: string;
  paymentMethod: Sale['paymentMethod'];
  paymentBreakdown?: PaymentBreakdownPart[];
  savedAt: string;
}

export const NewSalePage: React.FC = () => {
  const {
    dealers,
    products,
    mobileUnits,
    findMobileUnitByImei,
    getDealerBalance,
    getProductStock,
    getProductShelves,
    createSale,
    queueOfflineSale,
    getClosedRegisterForDate,
    isOnline,
    logAudit,
    currentUser,
    showToast,
    isCloudSession,
    activeShop,
    selectedDealerId: contextDealerId,
    setSelectedDealerId: setContextDealerId,
  } = useApp();

  const { posDraftKey, posParkedKey, posTargetDealerKey } = getPosStorageKeys(
    isCloudSession,
    activeShop?.shopId
  );

  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const lotIntakeFeat = useFeature('mobiles.lot_qr_intake');
  const productsFeat = useFeature('inventory.products_catalog');
  const wholesalePackagingFeat = useFeature('inventory.wholesale_packaging');
  const dealersDirFeat = useFeature('dealers.directory');
  const dealerCreditFeat = useFeature('dealers.credit_ledger');
  const walkinCaptureFeat = useFeature('pos.walkin_customer_capture');
  const discountsFeat = useFeature('pos.invoice_discounts');
  const invoicePrintingFeat = useFeature('pos.invoice_printing');
  const liveProfitFeat = useFeature('pos.live_profit_preview');
  const parkedBillsFeat = useFeature('pos.parked_bills');
  const barcodeScannerFeat = useFeature('pos.barcode_scanner');
  const offlineSyncFeat = useFeature('platform.offline_sync');
  const thermalFeat = useFeature('pos.thermal_printer');

  const walkInDealer = React.useMemo(() => findWalkInDealer(dealers), [dealers]);
  const walkInDealerId = walkInDealer?.id || 'dlr-cash';

  const [selectedDealerId, setSelectedDealerId] = useState<string>(() => {
    if (!dealersDirFeat.enabled) return walkInDealerId;
    if (contextDealerId) return contextDealerId;
    try {
      const stored = typeof window !== 'undefined' ? localStorage.getItem(posTargetDealerKey) : null;
      if (stored) return stored;
    } catch { }
    return walkInDealerId;
  });

  useEffect(() => {
    if (!dealersDirFeat.enabled) {
      if (selectedDealerId !== walkInDealerId) {
        setSelectedDealerId(walkInDealerId);
      }
    }
  }, [dealersDirFeat.enabled, selectedDealerId, walkInDealerId]);

  useEffect(() => {
    if (dealersDirFeat.enabled && contextDealerId) {
      setSelectedDealerId(contextDealerId);
    }
  }, [contextDealerId, dealersDirFeat.enabled]);

  // Keep walk-in selection valid when cloud shop dealers finish loading
  useEffect(() => {
    if (dealers.length === 0) return;
    if (!dealersDirFeat.enabled) {
      if (selectedDealerId !== walkInDealerId) setSelectedDealerId(walkInDealerId);
      return;
    }
    const exists = dealers.some((d) => d.id === selectedDealerId);
    if (!exists) {
      setSelectedDealerId(walkInDealerId);
    }
  }, [dealers, selectedDealerId, walkInDealerId, dealersDirFeat.enabled]);

  // Responsive 2-tab state (active on < lg; lg+ shows side-by-side)
  const [mobileTab, setMobileTab] = useState<'products' | 'cart'>('products');
  // Lifted catalog mode so '+' Add opens Phones drawer on Phones tab & Accessory drawer on Accessories tab
  const [catalogMode, setCatalogMode] = useState<'phones' | 'accessories'>(
    mobilesFeat.enabled ? 'phones' : 'accessories'
  );

  useEffect(() => {
    if (catalogMode === 'phones' && !mobilesFeat.enabled && productsFeat.enabled) {
      setCatalogMode('accessories');
    } else if (catalogMode === 'accessories' && !productsFeat.enabled && mobilesFeat.enabled) {
      setCatalogMode('phones');
    }
  }, [catalogMode, mobilesFeat.enabled, productsFeat.enabled]);

  const [showAdminAnalytics, setShowAdminAnalytics] = useState(false);

  // Active Bill State
  const [walkInCustomerName, setWalkInCustomerName] = useState('');
  const [walkInCustomerPhone, setWalkInCustomerPhone] = useState('');
  const [cart, setCart] = useState<CartItemDraft[]>([]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [initialCashPaid, setInitialCashPaid] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<Sale['paymentMethod']>('Cash');
  const [splitRows, setSplitRows] = useState<SplitPaymentRowDraft[]>(() => buildDefaultSplitRows());
  const [notes, setNotes] = useState('');
  const [closedShiftMode, setClosedShiftMode] = useState<ClosedShiftPostingMode | null>(null);
  const checkoutIdempotencyKeyRef = useRef<string | null>(null);
  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));

  // Reset checkout idempotency key whenever bill composition or payment changes
  useEffect(() => {
    checkoutIdempotencyKeyRef.current = null;
  }, [cart, selectedDealerId, discountAmount, initialCashPaid, paymentMethod, splitRows, walkInCustomerName, walkInCustomerPhone, notes]);

  // Parked Bills
  const [parkedBills, setParkedBills] = useState<ParkedBill[]>(() => {
    try {
      const raw = localStorage.getItem(posParkedKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(posParkedKey, JSON.stringify(parkedBills));
    } catch { }
  }, [parkedBills, posParkedKey]);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [mobileSearchResults, setMobileSearchResults] = useState<MobileUnit[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);

  // Auto-save & Draft State
  const [hasLoadedDraft, setHasLoadedDraft] = useState(false);
  const loadedDraftKeyRef = useRef<string | null>(null);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const [isAutoSaving, setIsAutoSaving] = useState(false);

  // Drawers & Modals
  const [isQuickDealerOpen, setIsQuickDealerOpen] = useState(false);
  const [isQuickProductOpen, setIsQuickProductOpen] = useState(false);
  const [isAddPhoneOpen, setIsAddPhoneOpen] = useState(false);
  const [quickProductBarcode, setQuickProductBarcode] = useState('');
  const [quickProductSearchQuery, setQuickProductSearchQuery] = useState('');
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isVoidModalOpen, setIsVoidModalOpen] = useState(false);
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [savedSaleForPrint, setSavedSaleForPrint] = useState<Sale | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [autoTriggerPrint, setAutoTriggerPrint] = useState(false);
  const [autoTriggerThermal, setAutoTriggerThermal] = useState(false);
  const [cartPulseFlash, setCartPulseFlash] = useState(false);
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [lastScannedInfo, setLastScannedInfo] = useState<{
    name: string;
    sku: string;
    sellingPrice: number;
    unitCount: number;
    cartonPackSize?: number;
  } | null>(null);
  const { isLocked: isSubmitting, runLocked: runSubmitLocked } = useSubmitLock(550);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);

  const cartUnitIds = React.useMemo(() => {
    const s = new Set<string>();
    cart.forEach((c) => (c.mobileUnitIds || []).forEach((id) => s.add(id)));
    return s;
  }, [cart]);

  const parkedUnitIds = React.useMemo(() => {
    const s = new Set<string>();
    parkedBills.forEach((bill) =>
      bill.cart.forEach((c) => (c.mobileUnitIds || []).forEach((id) => s.add(id)))
    );
    return s;
  }, [parkedBills]);

  // Restore Draft (only once per posDraftKey so changing dealer mid-sale never wipes the active cart)
  useEffect(() => {
    const isInitialDraftForKey = loadedDraftKeyRef.current !== posDraftKey;
    loadedDraftKeyRef.current = posDraftKey;

    let targetFromStorage: string | null = null;
    try {
      targetFromStorage = localStorage.getItem(posTargetDealerKey);
    } catch { }
    const explicitDealer = contextDealerId || targetFromStorage;

    if (!isInitialDraftForKey) {
      if (explicitDealer) {
        setSelectedDealerId(explicitDealer);
      }
      return;
    }

    try {
      const rawDraft = localStorage.getItem(posDraftKey);

      if (rawDraft) {
        const parsed = JSON.parse(rawDraft) as SaleFormDraft;
        const hasActiveContent =
          (parsed.cart && parsed.cart.length > 0) ||
          (parsed.selectedDealerId && parsed.selectedDealerId.length > 0) ||
          (parsed.walkInCustomerName && parsed.walkInCustomerName.trim().length > 0) ||
          (parsed.walkInCustomerPhone && parsed.walkInCustomerPhone.trim().length > 0) ||
          (parsed.notes && parsed.notes.trim().length > 0);

        if (hasActiveContent) {
          if (explicitDealer) setSelectedDealerId(explicitDealer);
          else if (parsed.selectedDealerId) setSelectedDealerId(parsed.selectedDealerId);

          if (parsed.walkInCustomerName) setWalkInCustomerName(parsed.walkInCustomerName);
          if (parsed.walkInCustomerPhone) setWalkInCustomerPhone(parsed.walkInCustomerPhone);
          if (parsed.cart && Array.isArray(parsed.cart)) setCart(parsed.cart);
          if (typeof parsed.discountAmount === 'number') setDiscountAmount(parsed.discountAmount);
          if (typeof parsed.initialCashPaid === 'number') setInitialCashPaid(parsed.initialCashPaid);
          if (parsed.paymentMethod) setPaymentMethod(parsed.paymentMethod);
          if (Array.isArray(parsed.paymentBreakdown) && parsed.paymentBreakdown.length > 0) {
            setSplitRows(breakdownPartsToSplitRows(parsed.paymentBreakdown));
          }
          if (parsed.notes) setNotes(parsed.notes);

          const timeFormatted = parsed.savedAt
            ? new Date(parsed.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'earlier';

          setLastAutoSavedAt(timeFormatted);
        } else if (explicitDealer) {
          setSelectedDealerId(explicitDealer);
        }
      } else if (explicitDealer) {
        setSelectedDealerId(explicitDealer);
      }
    } catch (err) {
      console.error('Error reading draft:', err);
    } finally {
      setHasLoadedDraft(true);
    }
  }, [contextDealerId, posDraftKey, posTargetDealerKey]);

  // Auto-save Draft
  useEffect(() => {
    if (!hasLoadedDraft) return;
    const timer = setTimeout(() => {
      const hasContent =
        cart.length > 0 ||
        walkInCustomerName.trim().length > 0 ||
        walkInCustomerPhone.trim().length > 0 ||
        (notes && notes.trim().length > 0);
      if (!hasContent) {
        localStorage.removeItem(posDraftKey);
        setLastAutoSavedAt(null);
        return;
      }

      setIsAutoSaving(true);
      const now = new Date();
      const splitPartsForDraft =
        paymentMethod === 'Split' ? splitRowsToBreakdownParts(splitRows) : undefined;
      const draft: SaleFormDraft = {
        selectedDealerId,
        walkInCustomerName: walkInCustomerName.trim() || undefined,
        walkInCustomerPhone: walkInCustomerPhone.trim() || undefined,
        cart,
        discountAmount,
        initialCashPaid,
        paymentMethod,
        ...(splitPartsForDraft && splitPartsForDraft.length > 0
          ? { paymentBreakdown: splitPartsForDraft }
          : {}),
        notes,
        savedAt: now.toISOString(),
      };

      try {
        localStorage.setItem(posDraftKey, JSON.stringify(draft));
        setLastAutoSavedAt(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch { }
      finally {
        setTimeout(() => setIsAutoSaving(false), 200);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [
    hasLoadedDraft,
    posDraftKey,
    selectedDealerId,
    walkInCustomerName,
    walkInCustomerPhone,
    cart,
    discountAmount,
    initialCashPaid,
    paymentMethod,
    splitRows,
    notes,
  ]);

  // Tab-close protection
  useEffect(() => {
    if (cart.length === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = 'Unsaved bill in progress.';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [cart.length]);

  const handleAddMobileUnitToCart = useCallback(
    (unit: MobileUnit): boolean => {
      if (unit.status !== 'available') {
        showToast({
          type: 'error',
          title: 'Not Available',
          description: `${unit.modelName} (${unit.imei}) is ${unit.status}.`,
        });
        return false;
      }

      const holdingBill = parkedBills.find((b) =>
        b.cart.some((c) => c.mobileUnitIds?.includes(unit.id))
      );
      if (holdingBill) {
        showToast({
          type: 'warning',
          title: 'In Parked Bill',
          description: `Held in "${holdingBill.label}".`,
        });
        return false;
      }

      if (cartUnitIds.has(unit.id)) {
        showToast({
          type: 'warning',
          title: 'Already in Cart',
          description: `${unit.modelName} (${unit.imei})`,
        });
        return false;
      }

      setCart((prevCart) => {
        if (prevCart.some((c) => c.mobileUnitIds?.includes(unit.id))) {
          return prevCart;
        }

        const matchedProduct = products.find((p) => p.id === unit.productId);
        const newItem: CartItemDraft = {
          productId: unit.productId,
          productName: unit.modelName,
          sku: matchedProduct?.sku || `IMEI-${unit.imei.slice(-6)}`,
          shelfId: unit.shelfId,
          shelfNumber: unit.shelfNumber,
          unit: 'piece',
          unitCount: 1,
          multiplier: 1,
          quantity: 1,
          maxAvailable: 1,
          unitPrice: unit.sellingPrice,
          discount: 0,
          subtotal: unit.sellingPrice,
          mobileUnitIds: [unit.id],
          imeis: [
            {
              unitId: unit.id,
              imei: unit.imei,
              phoneType: unit.phoneType,
              brandName: unit.brandName,
              ram: unit.ram,
              storage: unit.storage,
              color: unit.color,
              batteryHealth: unit.batteryHealth ?? null,
              ptaStatus: unit.ptaStatus,
              lotNumber: unit.lotNumber,
            },
          ],
        };
        return [newItem, ...prevCart];
      });

      playAppleSound('add');
      setCartPulseFlash(true);
      setTimeout(() => setCartPulseFlash(false), 380);
      const toastSpecs = formatMobileSpecs(unit, { includePhoneType: false, includePta: false });
      showToast({
        type: 'success',
        title: 'Added to Cart',
        description: `${unit.modelName}${toastSpecs ? ` · ${toastSpecs}` : ''} · ${unit.imei}${unit.sellingPrice <= 0 ? ' · Set selling rate in cart' : ''
          }`,
      });
      return true;
    },
    [cartUnitIds, products, parkedBills, showToast]
  );

  const handleAddProductToCart = useCallback(
    (product: Product, unit: ProductPackagingUnit = 'piece', count: number = 1) => {
      if (product.trackingType === 'serialized') {
        const inCartUnitIds = new Set(cart.flatMap((c) => c.mobileUnitIds || []));
        const nextUnit = mobileUnits.find(
          (u) =>
            u.productId === product.id &&
            u.status === 'available' &&
            !inCartUnitIds.has(u.id) &&
            !parkedUnitIds.has(u.id)
        );
        if (!nextUnit) {
          showToast({
            type: 'warning',
            title: 'Out of Stock',
            description: `No available IMEIs left for ${product.name}.`,
          });
          return;
        }
        handleAddMobileUnitToCart(nextUnit);
        return;
      }

      const shelvesWithStock = getProductShelves(product.id).filter((s) => s.quantity > 0);
      const targetShelf =
        shelvesWithStock.length > 0
          ? shelvesWithStock[0]
          : { shelfId: 'default', shelfNumber: 'General', quantity: getProductStock(product.id) };

      const multiplier = unit === 'dozen' ? 12 : unit === 'carton' ? product.cartonPackSize || 50 : 1;
      const baseQty = count * multiplier;
      const unitPrice =
        unit === 'dozen' && product.dozenPrice
          ? product.dozenPrice
          : unit === 'carton' && product.cartonPrice
            ? product.cartonPrice
            : product.sellingPrice * multiplier;

      playAppleSound('add');
      setCartPulseFlash(true);
      setTimeout(() => setCartPulseFlash(false), 380);

      setCart((prevCart) => {
        const existingIndex = prevCart.findIndex(
          (c) => c.productId === product.id && c.shelfId === targetShelf.shelfId && c.unit === unit
        );

        if (existingIndex > -1) {
          const existing = prevCart[existingIndex];
          const newUnitCount = existing.unitCount + count;
          const updated = [...prevCart];
          updated[existingIndex] = {
            ...existing,
            unitCount: newUnitCount,
            quantity: newUnitCount * multiplier,
            subtotal: newUnitCount * existing.unitPrice - existing.discount,
          };
          return updated;
        }

        const newItem: CartItemDraft = {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          shelfId: targetShelf.shelfId,
          shelfNumber: targetShelf.shelfNumber,
          unit,
          unitCount: count,
          multiplier,
          quantity: baseQty,
          maxAvailable: targetShelf.quantity,
          unitPrice,
          discount: 0,
          subtotal: count * unitPrice,
        };

        return [newItem, ...prevCart];
      });
    },
    [
      cart,
      mobileUnits,
      parkedUnitIds,
      handleAddMobileUnitToCart,
      getProductShelves,
      getProductStock,
      showToast,
    ]
  );

  // Pick up quick-sell IMEI queued from MobileInventoryPage
  useEffect(() => {
    try {
      const queuedImei = sessionStorage.getItem('munshi_pos_preselect_imei');
      if (queuedImei) {
        sessionStorage.removeItem('munshi_pos_preselect_imei');
        const unit = findMobileUnitByImei(queuedImei);
        if (unit) handleAddMobileUnitToCart(unit);
      }
    } catch { }
  }, [findMobileUnitByImei, handleAddMobileUnitToCart]);

  const handleCameraCodeScan = useCallback(
    (scannedCode: string) => {
      const matchedMobile = findMobileUnitByImei(scannedCode);
      if (matchedMobile) {
        const added = handleAddMobileUnitToCart(matchedMobile);
        if (added) {
          const camSpecs = formatMobileSpecs(matchedMobile, { includePhoneType: false, includePta: false });
          setLastScannedInfo({
            name: camSpecs ? `${matchedMobile.modelName} (${camSpecs})` : matchedMobile.modelName,
            sku: `IMEI ${matchedMobile.imei}`,
            sellingPrice: matchedMobile.sellingPrice,
            unitCount: 1,
          });
        }
        return;
      }

      const clean = scannedCode.trim().toLowerCase();
      const matchedProduct = products.find(
        (p) =>
          p.status === 'active' &&
          p.trackingType !== 'serialized' &&
          (p.barcode.toLowerCase() === clean ||
            p.sku.toLowerCase() === clean ||
            p.id.toLowerCase() === clean)
      );

      if (matchedProduct) {
        handleAddProductToCart(matchedProduct, 'piece', 1);
        setCart((currentCart) => {
          const item = currentCart.find((c) => c.productId === matchedProduct.id);
          setLastScannedInfo({
            name: matchedProduct.name,
            sku: matchedProduct.sku,
            sellingPrice: matchedProduct.sellingPrice,
            unitCount: item ? item.unitCount : 1,
            cartonPackSize: matchedProduct.cartonPackSize,
          });
          return currentCart;
        });

        showToast({
          type: 'success',
          title: 'Added to Cart',
          description: matchedProduct.name,
        });
      } else {
        setQuickProductBarcode(scannedCode);
        showToast({
          type: 'warning',
          title: 'Not Found',
          description: `"${scannedCode.slice(0, 28)}" not found in stock.`,
        });
      }
    },
    [products, findMobileUnitByImei, handleAddMobileUnitToCart, handleAddProductToCart, showToast]
  );

  const selectedDealer = dealers.find((d) => d.id === selectedDealerId) || walkInDealer;

  const handleParkCurrentBill = useCallback(() => {
    if (cart.length === 0) {
      showToast({ type: 'info', title: 'Empty Cart', description: 'Add an item first.' });
      return;
    }

    if (parkedBills.length >= 6) {
      showToast({ type: 'warning', title: 'Queue Full', description: 'Resume or discard a parked bill first.' });
      return;
    }

    const isNamedDealer = selectedDealer && !isWalkInDealer(selectedDealer);
    const walkInCount = parkedBills.filter((b) => b.dealerId === walkInDealerId || b.dealerId === 'dlr-cash').length + 1;
    const cleanWalkInName = walkInCustomerName.trim();
    const cleanWalkInPhone = walkInCustomerPhone.trim();
    const label = isNamedDealer
      ? selectedDealer.businessName
      : cleanWalkInName || `Cash Customer #${walkInCount}`;

    const newParked: ParkedBill = {
      id: `park-${Date.now()}`,
      label,
      dealerId: selectedDealer?.id || walkInDealerId,
      dealerName: selectedDealer?.businessName || 'Cash Customer',
      walkInCustomerName: !isNamedDealer && cleanWalkInName ? cleanWalkInName : undefined,
      walkInCustomerPhone: !isNamedDealer && cleanWalkInPhone ? cleanWalkInPhone : undefined,
      cart,
      discountAmount,
      initialCashPaid,
      paymentMethod,
      paymentBreakdown:
        paymentMethod === 'Split' ? splitRowsToBreakdownParts(splitRows) : undefined,
      notes,
      parkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setParkedBills((prev) => [...prev, newParked]);

    localStorage.removeItem(posDraftKey);
    setCart([]);
    setSelectedDealerId(walkInDealerId);
    setContextDealerId(null);
    setWalkInCustomerName('');
    setWalkInCustomerPhone('');
    setDiscountAmount(0);
    setInitialCashPaid(0);
    setPaymentMethod('Cash');
    setSplitRows(buildDefaultSplitRows());
    setNotes('');
    setClosedShiftMode(null);
    setLastAutoSavedAt(null);

    showToast({ type: 'success', title: `Parked (${label})`, description: `${newParked.cart.length} item(s) saved.` });
    setTimeout(() => searchInputRef.current?.focus(), 60);
  }, [
    cart,
    parkedBills,
    selectedDealer,
    walkInDealerId,
    walkInCustomerName,
    walkInCustomerPhone,
    discountAmount,
    initialCashPaid,
    paymentMethod,
    splitRows,
    notes,
    posDraftKey,
    setContextDealerId,
    showToast,
  ]);

  const handleResumeParkedBill = useCallback(
    (billId: string) => {
      const target = parkedBills.find((b) => b.id === billId);
      if (!target) return;

      const remaining = parkedBills.filter((b) => b.id !== billId);

      if (cart.length > 0) {
        const isNamed = selectedDealer && !isWalkInDealer(selectedDealer);
        const walkInCount = remaining.filter((b) => b.dealerId === walkInDealerId || b.dealerId === 'dlr-cash').length + 1;
        const cleanWalkInName = walkInCustomerName.trim();
        const cleanWalkInPhone = walkInCustomerPhone.trim();
        const swapBill: ParkedBill = {
          id: `park-${Date.now()}`,
          label: isNamed ? selectedDealer.businessName : cleanWalkInName || `Walk-in #${walkInCount}`,
          dealerId: selectedDealer?.id || walkInDealerId,
          dealerName: selectedDealer?.businessName || 'Cash Customer',
          walkInCustomerName: !isNamed && cleanWalkInName ? cleanWalkInName : undefined,
          walkInCustomerPhone: !isNamed && cleanWalkInPhone ? cleanWalkInPhone : undefined,
          cart,
          discountAmount,
          initialCashPaid,
          paymentMethod,
          paymentBreakdown:
            paymentMethod === 'Split' ? splitRowsToBreakdownParts(splitRows) : undefined,
          notes,
          parkedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setParkedBills([...remaining, swapBill]);
      } else {
        setParkedBills(remaining);
      }

      const resolvedDealerId = dealers.some((d) => d.id === target.dealerId)
        ? target.dealerId
        : walkInDealerId;
      setSelectedDealerId(resolvedDealerId);
      setContextDealerId(resolvedDealerId);
      setWalkInCustomerName(target.walkInCustomerName || '');
      setWalkInCustomerPhone(target.walkInCustomerPhone || '');
      setCart(target.cart);
      setDiscountAmount(target.discountAmount);
      setInitialCashPaid(target.initialCashPaid);
      setPaymentMethod(target.paymentMethod);
      setSplitRows(breakdownPartsToSplitRows(target.paymentBreakdown));
      setNotes(target.notes);
      setMobileTab('cart');

      showToast({ type: 'info', title: `Resumed ${target.label}`, description: `${target.cart.length} item(s)` });
    },
    [
      parkedBills,
      cart,
      dealers,
      selectedDealer,
      walkInDealerId,
      walkInCustomerName,
      walkInCustomerPhone,
      discountAmount,
      initialCashPaid,
      paymentMethod,
      splitRows,
      notes,
      setContextDealerId,
      showToast,
    ]
  );

  const handleDiscardParkedBill = useCallback(
    (billId: string) => {
      const target = parkedBills.find((b) => b.id === billId);
      setParkedBills((prev) => prev.filter((b) => b.id !== billId));
      if (target) {
        showToast({ type: 'info', title: `Discarded ${target.label}`, description: 'Reserved items released.' });
      }
    },
    [parkedBills, showToast]
  );


  // Search Filter (supports English, Urdu names, and Urdu/Arabic IMEI numerals)
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setMobileSearchResults([]);
      return;
    }
    const matchedMobiles = mobilesFeat.enabled
      ? mobileUnits
        .filter(
          (u) =>
            u.status === 'available' &&
            !cartUnitIds.has(u.id) &&
            !parkedUnitIds.has(u.id) &&
            matchesSearch(searchQuery, u.imei, u.modelName, u.brandName, u.lotNumber, u.ram, u.storage, u.color)
        )
        .slice(0, 6)
      : [];
    setMobileSearchResults(matchedMobiles);

    const matches = productsFeat.enabled
      ? products.filter(
        (p) =>
          p.status === 'active' &&
          p.trackingType !== 'serialized' &&
          matchesSearch(searchQuery, p.name, p.sku, p.barcode, p.brandName, p.categoryName)
      )
      : [];
    setSearchResults(matches.slice(0, 8));
  }, [searchQuery, products, mobileUnits, cartUnitIds, parkedUnitIds, mobilesFeat.enabled, productsFeat.enabled]);

  const handleUpdateUnit = (index: number, newUnit: ProductPackagingUnit) => {
    const item = cart[index];
    const product = products.find((p) => p.id === item.productId);
    if (!product) return;

    const multiplier = newUnit === 'dozen' ? 12 : newUnit === 'carton' ? product.cartonPackSize || 50 : 1;
    const unitPrice =
      newUnit === 'dozen' && product.dozenPrice
        ? product.dozenPrice
        : newUnit === 'carton' && product.cartonPrice
          ? product.cartonPrice
          : product.sellingPrice * multiplier;

    const updated = [...cart];
    updated[index] = {
      ...item,
      unit: newUnit,
      multiplier,
      unitPrice,
      quantity: item.unitCount * multiplier,
      subtotal: item.unitCount * unitPrice - item.discount,
    };
    setCart(updated);
  };

  const handleUpdateUnitCount = (index: number, newCount: number) => {
    const safeCount = sanitizeQuantityInput(newCount, 1);
    const item = cart[index];
    if (!item) return;
    const lineGross = safeCount * item.unitPrice;
    const safeDisc = clampDiscount(item.discount, lineGross);
    const updated = [...cart];
    updated[index] = {
      ...item,
      unitCount: safeCount,
      quantity: safeCount * item.multiplier,
      discount: safeDisc,
      subtotal: Math.max(0, lineGross - safeDisc),
    };
    setCart(updated);
  };

  const handleUpdateUnitPrice = (index: number, newPrice: number) => {
    const safePrice = sanitizeMoneyInput(newPrice);
    const item = cart[index];
    if (!item) return;
    const lineGross = item.unitCount * safePrice;
    const safeDisc = clampDiscount(item.discount, lineGross);
    const updated = [...cart];
    updated[index] = {
      ...item,
      unitPrice: safePrice,
      discount: safeDisc,
      subtotal: Math.max(0, lineGross - safeDisc),
    };
    setCart(updated);
  };

  const handleUpdateDiscount = (index: number, newDiscount: number) => {
    const item = cart[index];
    if (!item) return;
    const lineGross = item.unitCount * item.unitPrice;
    const safeDisc = clampDiscount(newDiscount, lineGross);
    const updated = [...cart];
    updated[index] = {
      ...item,
      discount: safeDisc,
      subtotal: Math.max(0, lineGross - safeDisc),
    };
    setCart(updated);
  };

  const handleRemoveFromCart = (index: number) => {
    playAppleSound('remove');
    const removedItem = cart[index];
    setCart(cart.filter((_, i) => i !== index));
    showToast({ type: 'info', title: 'Removed', description: removedItem.productName });
  };

  const handleRemoveMobileUnitFromCart = useCallback(
    (unit: MobileUnit) => {
      playAppleSound('remove');
      setCart((prevCart) =>
        prevCart.flatMap((item) => {
          if (!item.mobileUnitIds?.includes(unit.id)) return [item];
          const remainingIds = item.mobileUnitIds.filter((id) => id !== unit.id);
          if (remainingIds.length === 0) return [];
          const remainingImeis = (item.imeis || []).filter((i) => i.unitId !== unit.id);
          const nextCount = remainingIds.length;
          return [
            {
              ...item,
              mobileUnitIds: remainingIds,
              imeis: remainingImeis,
              unitCount: nextCount,
              quantity: nextCount,
              subtotal: Math.max(0, nextCount * item.unitPrice - item.discount),
            },
          ];
        })
      );
      showToast({
        type: 'info',
        title: 'Removed',
        description: `${unit.modelName} · ···${unit.imei.slice(-6)}`,
      });
    },
    [showToast]
  );

  const handleRemoveAccessoryFromCart = useCallback(
    (product: Product) => {
      playAppleSound('remove');
      setCart((prevCart) =>
        prevCart.filter(
          (item) => !(item.productId === product.id && (!item.mobileUnitIds || item.mobileUnitIds.length === 0))
        )
      );
      showToast({
        type: 'info',
        title: 'Removed',
        description: product.name,
      });
    },
    [showToast]
  );

  const handleConfirmVoid = (reason: string) => {
    const totalAmount = cart.reduce((sum, item) => sum + item.subtotal, 0);
    logAudit(
      'Deleted',
      'Sale',
      `VOID-${Date.now().toString().slice(-4)}`,
      `Voided bill (${cart.length} items, Rs. ${totalAmount.toLocaleString()}). Reason: ${reason}`
    );

    setCart([]);
    setSelectedDealerId(walkInDealerId);
    setContextDealerId(null);
    setWalkInCustomerName('');
    setWalkInCustomerPhone('');
    setDiscountAmount(0);
    setInitialCashPaid(0);
    setPaymentMethod('Cash');
    setSplitRows(buildDefaultSplitRows());
    setNotes('');
    localStorage.removeItem(posDraftKey);
    setLastAutoSavedAt(null);
    showToast({ type: 'info', title: 'Bill Cleared', description: 'Active cart cleared.' });
  };

  // Context-aware '+' Add handler
  const handleContextAddClick = () => {
    if (catalogMode === 'phones') {
      if (lotIntakeFeat.enabled) setIsAddPhoneOpen(true);
      else if (lotIntakeFeat.locked) lotIntakeFeat.openUpgrade();
    } else if (productsFeat.enabled) {
      setQuickProductSearchQuery(searchQuery);
      setIsQuickProductOpen(true);
    } else if (productsFeat.locked) {
      productsFeat.openUpgrade();
    }
  };

  // Calculations
  const dealerBalance = dealerCreditFeat.enabled && selectedDealer ? getDealerBalance(selectedDealer.id) : 0;
  const subtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const effectiveDiscount = discountsFeat.enabled ? clampDiscount(discountAmount, subtotal) : 0;
  const finalTotal = Math.max(0, subtotal - effectiveDiscount);
  const rawSplitParts = splitRowsToBreakdownParts(splitRows);
  const effectiveTenderedInput =
    paymentMethod === 'Split'
      ? sumPaymentBreakdown(rawSplitParts)
      : sanitizeMoneyInput(initialCashPaid);
  const safeInitialCashPaid = effectiveTenderedInput;
  const checkoutMode = resolvePosCheckoutMode({
    paymentMethod,
    initialCashPaid: safeInitialCashPaid,
    finalTotal,
    creditEnabled: dealerCreditFeat.enabled,
  });
  const appliedCashPaid = checkoutMode.appliedCash;
  const adjustedSplitBreakdown =
    paymentMethod === 'Split' && appliedCashPaid > 0
      ? adjustPaymentBreakdownToAppliedAmount(rawSplitParts, appliedCashPaid)
      : [];
  const saleCashPortion =
    appliedCashPaid <= 0
      ? 0
      : paymentMethod === 'Split'
        ? getCashPortionFromPayment('Split', appliedCashPaid, adjustedSplitBreakdown)
        : checkoutMode.effectivePaymentMethod === 'Cash'
          ? appliedCashPaid
          : 0;
  const changeDue = Math.max(0, safeInitialCashPaid - finalTotal);
  const netCreditAddition = checkoutMode.balanceDue;
  const projectedBalance = dealerBalance + netCreditAddition;
  const isCreditExceeded =
    dealerCreditFeat.enabled && selectedDealer
      ? selectedDealer.creditLimit > 0 && projectedBalance > selectedDealer.creditLimit
      : false;
  const requiresOverride = isCreditExceeded && currentUser.role === 'sales_worker';

  const isPrivilegedRole = currentUser.role === 'owner' || currentUser.role === 'manager';
  const totalCost = cart.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.productId);
    return sum + (prod ? prod.purchaseCost * item.quantity : 0);
  }, 0);
  const grossProfit = finalTotal - totalCost;
  const marginPercent = finalTotal > 0 ? ((grossProfit / finalTotal) * 100).toFixed(1) : '0.0';

  const cartProductIds = React.useMemo(() => {
    const map: Record<string, number> = {};
    cart.forEach((item) => {
      map[item.productId] = (map[item.productId] || 0) + item.unitCount;
    });
    return map;
  }, [cart]);

  const ensureCartPhonePricesEntered = () => {
    const unpricedPhone = findUnpricedMobileCartItem(cart);
    if (!unpricedPhone) return true;
    showToast({
      type: 'warning',
      title: 'Enter Phone Selling Price',
      description: `Set selling Rate (PKR) in the cart for ${unpricedPhone.productName} before completing the bill.`,
    });
    setMobileTab('cart');
    return false;
  };

  const resetActiveBillAfterSubmit = () => {
    checkoutIdempotencyKeyRef.current = null;
    localStorage.removeItem(posDraftKey);
    setCart([]);
    setSelectedDealerId(walkInDealerId);
    setContextDealerId(null);
    setWalkInCustomerName('');
    setWalkInCustomerPhone('');
    setDiscountAmount(0);
    setInitialCashPaid(0);
    setPaymentMethod('Cash');
    setSplitRows(buildDefaultSplitRows());
    setNotes('');
    setClosedShiftMode(null);
    setLastAutoSavedAt(null);
    setMobileTab('products');
  };

  const executeSaleWithOverride = (
    overrideApproved: boolean,
    afterSavePrintMode: 'none' | 'letter' | 'thermal' = 'none'
  ) => {
    const targetDealer = dealersDirFeat.enabled ? selectedDealer : walkInDealer || selectedDealer;
    if (!targetDealer) {
      showToast({ type: 'error', title: 'Select Customer', description: 'Choose a customer or dealer.' });
      return;
    }
    if (cart.length === 0) {
      showToast({ type: 'error', title: 'Empty Cart', description: 'Add at least one item.' });
      return;
    }
    if (!ensureCartPhonePricesEntered()) {
      return;
    }
    if (paymentMethod === 'Split' && rawSplitParts.length === 0) {
      showToast({
        type: 'warning',
        title: 'Enter Split Amounts',
        description: 'Enter Cash and/or Online transfer amounts before saving a Split payment bill.',
      });
      setMobileTab('cart');
      return;
    }
    if (!dealerCreditFeat.enabled && (paymentMethod === 'Credit' || appliedCashPaid < finalTotal)) {
      showToast({
        type: 'warning',
        title: 'Full Payment Required',
        description: 'Dealer Credit / Baqi is not active on this shop. Collect full payment or use Cash & Print (F10).',
      });
      return;
    }
    if (requiresOverride && overrideApproved !== true) {
      setIsOverrideModalOpen(true);
      return;
    }
    if (!isOnline && !offlineSyncFeat.enabled) {
      showToast({
        type: 'error',
        title: 'Offline Queue Unavailable',
        description: 'Offline mode is not active for this shop. Reconnect to internet to complete checkout.',
      });
      return;
    }
    if (closedTodayRegister && saleCashPortion > 0 && !closedShiftMode) {
      showToast({
        type: 'warning',
        title: 'Daily Register Is Closed',
        description: 'Choose Post to Next Day or Reopen Today above the tender panel before taking Cash.',
      });
      setMobileTab('cart');
      return;
    }

    void runSubmitLocked(() => {

      const saleItems: SaleItem[] = cart.map((c, idx) => ({
        id: `item-${Date.now()}-${idx}`,
        productId: c.productId,
        productName: c.productName,
        sku: c.sku,
        shelfId: c.shelfId,
        shelfNumber: c.shelfNumber,
        quantity: c.quantity,
        unit: wholesalePackagingFeat.enabled ? c.unit : 'piece',
        unitCount: c.unitCount,
        unitPrice: c.unitPrice,
        discount: discountsFeat.enabled ? c.discount : 0,
        lineTotal: discountsFeat.enabled ? c.subtotal : Math.max(0, c.unitCount * c.unitPrice),
        mobileUnitIds: c.mobileUnitIds,
        imeis: c.imeis,
      }));

      const isWalkInTarget = isWalkInDealer(targetDealer);
      const cleanCustomerName =
        walkinCaptureFeat.enabled && isWalkInTarget ? walkInCustomerName.trim() || undefined : undefined;
      const cleanCustomerPhone =
        walkinCaptureFeat.enabled && isWalkInTarget ? walkInCustomerPhone.trim() || undefined : undefined;

      if (!checkoutIdempotencyKeyRef.current) {
        checkoutIdempotencyKeyRef.current = generateIdempotencyKey('sale');
      }

      const salePayload = {
        dealerId: targetDealer.id,
        dealerName: targetDealer.businessName,
        customerName: cleanCustomerName,
        customerPhone: cleanCustomerPhone,
        items: saleItems,
        subtotal,
        discount: effectiveDiscount,
        total: finalTotal,
        amountPaid: appliedCashPaid,
        outstandingAmount: netCreditAddition,
        paymentMethod: checkoutMode.effectivePaymentMethod,
        paymentBreakdown:
          paymentMethod === 'Split' && adjustedSplitBreakdown.length > 0
            ? adjustedSplitBreakdown
            : undefined,
        status: checkoutMode.saleStatus,
        notes: notes.trim() ? notes.trim() : undefined,
        idempotencyKey: checkoutIdempotencyKeyRef.current,
        closedShiftMode:
          closedTodayRegister && saleCashPortion > 0 && closedShiftMode
            ? closedShiftMode
            : undefined,
      };

      let resultSale: Sale | undefined;
      if (!isOnline) {
        const offlineRes = queueOfflineSale(salePayload);
        if (!offlineRes.success || !offlineRes.sale) {
          showToast({ type: 'error', title: 'Bill Failed', description: offlineRes.error || 'Unable to queue.' });
          return;
        }
        resultSale = offlineRes.sale;
      } else {
        const res = createSale(salePayload);
        if (!res.success || !res.sale) {
          showToast({ type: 'error', title: 'Bill Failed', description: res.error || 'Unable to save.' });
          return;
        }
        resultSale = res.sale;
      }

      resetActiveBillAfterSubmit();

      if (invoicePrintingFeat.enabled) {
        setAutoTriggerPrint(afterSavePrintMode === 'letter');
        setAutoTriggerThermal(afterSavePrintMode === 'thermal');
        setSavedSaleForPrint(resultSale);
        setIsReceiptModalOpen(true);
      } else if (afterSavePrintMode === 'letter') {
        window.print();
      }

      showToast({
        type: 'success',
        title: 'Bill Saved',
        description: `${resultSale.invoiceNumber} · ${resultSale.customerName || resultSale.dealerName}${changeDue > 0 ? ` · Return Change: Rs. ${changeDue.toLocaleString()}` : ''
          }`,
      });
    });
  };

  const handleExecuteSale = () => executeSaleWithOverride(false);

  const handleInstantCashSale = () => {
    void runSubmitLocked(() => {
      if (cart.length === 0) {
        showToast({ type: 'error', title: 'Empty Cart', description: 'Add at least one item.' });
        return;
      }
      if (!ensureCartPhonePricesEntered()) {
        return;
      }
      if (!isOnline && !offlineSyncFeat.enabled) {
        showToast({
          type: 'error',
          title: 'Offline Queue Unavailable',
          description: 'Offline mode is not active for this shop. Reconnect to internet to complete checkout.',
        });
        return;
      }

      const currentDealer = dealersDirFeat.enabled
        ? selectedDealer || walkInDealer || dealers[0]
        : walkInDealer || dealers[0];
      if (!currentDealer) {
        showToast({ type: 'error', title: 'Select Customer', description: 'Choose a customer or dealer.' });
        return;
      }
      const isWalkInSale = isWalkInDealer(currentDealer);
      const cleanCustomerName =
        walkinCaptureFeat.enabled && isWalkInSale ? walkInCustomerName.trim() || undefined : undefined;
      const cleanCustomerPhone =
        walkinCaptureFeat.enabled && isWalkInSale ? walkInCustomerPhone.trim() || undefined : undefined;

      const saleSubtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
      const safeDiscount = discountsFeat.enabled ? clampDiscount(discountAmount, saleSubtotal) : 0;
      const saleTotal = Math.max(0, saleSubtotal - safeDiscount);
      if (closedTodayRegister && saleTotal > 0 && !closedShiftMode) {
        showToast({
          type: 'warning',
          title: 'Daily Register Is Closed',
          description: 'Choose Post to Next Day or Reopen Today above the tender panel before Cash Checkout.',
        });
        setMobileTab('cart');
        return;
      }

      const saleItems: SaleItem[] = cart.map((c, idx) => ({
        id: `item-${Date.now()}-${idx}`,
        productId: c.productId,
        productName: c.productName,
        sku: c.sku,
        shelfId: c.shelfId,
        shelfNumber: c.shelfNumber,
        quantity: c.quantity,
        unit: wholesalePackagingFeat.enabled ? c.unit : 'piece',
        unitCount: c.unitCount,
        unitPrice: c.unitPrice,
        discount: discountsFeat.enabled ? c.discount : 0,
        lineTotal: discountsFeat.enabled ? c.subtotal : Math.max(0, c.unitCount * c.unitPrice),
        mobileUnitIds: c.mobileUnitIds,
        imeis: c.imeis,
      }));

      if (!checkoutIdempotencyKeyRef.current) {
        checkoutIdempotencyKeyRef.current = generateIdempotencyKey('sale');
      }

      const salePayload = {
        dealerId: currentDealer.id,
        dealerName: currentDealer.businessName,
        customerName: cleanCustomerName,
        customerPhone: cleanCustomerPhone,
        items: saleItems,
        subtotal: saleSubtotal,
        discount: safeDiscount,
        total: saleTotal,
        amountPaid: saleTotal,
        outstandingAmount: 0,
        paymentMethod: 'Cash' as Sale['paymentMethod'],
        status: 'paid' as Sale['status'],
        notes: notes.trim() ? notes.trim() : undefined,
        idempotencyKey: checkoutIdempotencyKeyRef.current,
        closedShiftMode:
          closedTodayRegister && saleTotal > 0 && closedShiftMode ? closedShiftMode : undefined,
      };

      let resultSale: Sale | undefined;
      if (!isOnline) {
        const offlineRes = queueOfflineSale(salePayload);
        if (!offlineRes.success || !offlineRes.sale) {
          showToast({ type: 'error', title: 'Bill Failed', description: offlineRes.error || 'Unable to queue.' });
          return;
        }
        resultSale = offlineRes.sale;
      } else {
        const res = createSale(salePayload);
        if (!res.success || !res.sale) {
          showToast({ type: 'error', title: 'Bill Failed', description: res.error || 'Unable to save.' });
          return;
        }
        resultSale = res.sale;
      }

      resetActiveBillAfterSubmit();

      if (invoicePrintingFeat.enabled) {
        setAutoTriggerPrint(false);
        setAutoTriggerThermal(false);
        setSavedSaleForPrint(resultSale);
        setIsReceiptModalOpen(true);
      } else {
        showToast({
          type: 'success',
          title: 'Cash Bill Saved',
          description: `${resultSale.invoiceNumber} · Rs. ${resultSale.total.toLocaleString()}`,
        });
      }
    });
  };

  const switchMobileTab = (next: 'products' | 'cart') => {
    setMobileTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  usePosKeyboardShortcuts({
    products,
    cartLength: cart.length,
    findMobileUnitByImei,
    onAddMobileUnit: handleAddMobileUnitToCart,
    onAddProduct: handleAddProductToCart,
    barcodeScannerEnabled: barcodeScannerFeat.enabled,
    parkedBillsEnabled: parkedBillsFeat.enabled,
    mobilesEnabled: mobilesFeat.enabled,
    productsEnabled: productsFeat.enabled,
    searchInputRef,
    cashInputRef,
    onSearchQueryChange: setSearchQuery,
    onSwitchMobileTab: setMobileTab,
    onOpenCameraScanner: () => setIsCameraScannerOpen(true),
    onOpenVoidModal: () => setIsVoidModalOpen(true),
    onParkCurrentBill: handleParkCurrentBill,
    onF10Action: () => {
      if (checkoutMode.preserveTenderOnF10) {
        handleExecuteSale();
      } else {
        handleInstantCashSale();
      }
    },
    onExecuteSale: handleExecuteSale,
  });

  const globalPrintShortcutRef = useRef<(e: KeyboardEvent) => void>(() => { });
  globalPrintShortcutRef.current = (e: KeyboardEvent) => {
    if (isReceiptModalOpen) return;
    const keyLower = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && keyLower === 'p') {
      e.preventDefault();
      e.stopPropagation();
      if (cart.length === 0) {
        showToast({
          type: 'info',
          title: 'Empty Cart',
          description: 'Add at least one item before printing an invoice.',
        });
        return;
      }
      executeSaleWithOverride(false, 'letter');
      return;
    }
    if ((e.ctrlKey || e.metaKey || e.altKey) && keyLower === 't' && thermalFeat.enabled) {
      e.preventDefault();
      e.stopPropagation();
      if (cart.length === 0) {
        showToast({
          type: 'info',
          title: 'Empty Cart',
          description: 'Add at least one item before printing a thermal receipt.',
        });
        return;
      }
      executeSaleWithOverride(false, 'thermal');
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => globalPrintShortcutRef.current(e);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  return (
    <div className="flex flex-col gap-3.5 pb-20 lg:pb-0 lg:h-full lg:min-h-0">
      <PosHeaderBar
        lastAutoSavedAt={lastAutoSavedAt}
        isAutoSaving={isAutoSaving}
        onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
      />

      {/* Side-by-side on large desktop (lg+): Left pane sticky/fixed (only product grid scrolls), Right pane fully scrollable */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden">
        {/* PRODUCTS TAB / LEFT PANE (Sticky container, only product grid scrolls internally) */}
        <div
          className={`lg:col-span-7 flex-col gap-3.5 lg:h-full lg:min-h-0 lg:overflow-hidden ${mobileTab === 'products' ? 'flex' : 'hidden lg:flex'
            }`}
        >
          {/* Clean Search, Camera & Context-Aware Add Toolbar */}
          <PosSearchToolbar
            searchInputRef={searchInputRef}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            isSearchFocused={isSearchFocused}
            onSearchFocusChange={setIsSearchFocused}
            mobileSearchResults={mobileSearchResults}
            searchResults={searchResults}
            products={products}
            findMobileUnitByImei={findMobileUnitByImei}
            getProductStock={getProductStock}
            onAddMobileUnit={handleAddMobileUnitToCart}
            onAddProduct={handleAddProductToCart}
            catalogMode={catalogMode}
            barcodeScannerEnabled={barcodeScannerFeat.enabled}
            barcodeScannerLocked={barcodeScannerFeat.locked}
            onOpenCameraScanner={() => setIsCameraScannerOpen(true)}
            onOpenBarcodeUpgrade={barcodeScannerFeat.openUpgrade}
            canContextAdd={
              (catalogMode === 'phones' && lotIntakeFeat.enabled) ||
              (catalogMode === 'accessories' && productsFeat.enabled)
            }
            onContextAdd={handleContextAddClick}
            wholesalePackagingEnabled={wholesalePackagingFeat.enabled}
          />

          <SplitPosPicker
            mode={catalogMode}
            onModeChange={setCatalogMode}
            onAddAccessory={(p, u, count) => handleAddProductToCart(p, u, count)}
            onRemoveAccessory={handleRemoveAccessoryFromCart}
            onAddMobileUnit={(u) => handleAddMobileUnitToCart(u)}
            onRemoveMobileUnit={handleRemoveMobileUnitFromCart}
            cartProductIds={cartProductIds}
            cartUnitIds={cartUnitIds}
            parkedUnitIds={parkedUnitIds}
          />
        </div>

        {/* CART TAB / RIGHT PANE (Entire right side scrolls independently on desktop) */}
        <div
          className={`lg:col-span-5 space-y-3.5 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1 ${mobileTab === 'cart' ? 'block' : 'hidden lg:block'
            }`}
        >
          {parkedBillsFeat.enabled ? (
            <ParkedBillsBar
              parkedBills={parkedBills}
              hasActiveItems={cart.length > 0}
              onParkCurrent={handleParkCurrentBill}
              onResumeBill={handleResumeParkedBill}
              onDiscardBill={handleDiscardParkedBill}
            />
          ) : parkedBillsFeat.locked ? (
            <div className="bg-amber-50/70 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-900">Hold / Parked Bills (F6)</span>
              <button
                type="button"
                onClick={parkedBillsFeat.openUpgrade}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
              >
                <span>Unlock</span>
                <LockBadge compact />
              </button>
            </div>
          ) : null}

          <DealerCreditCard
            selectedDealerId={selectedDealerId}
            onSelectDealer={(id) => {
              setSelectedDealerId(id);
              setContextDealerId(id);
            }}
            onOpenQuickAdd={() => setIsQuickDealerOpen(true)}
            currentSaleTotal={finalTotal}
            initialCashPaid={initialCashPaid}
            walkInCustomerName={walkInCustomerName}
            walkInCustomerPhone={walkInCustomerPhone}
            onWalkInCustomerNameChange={setWalkInCustomerName}
            onWalkInCustomerPhoneChange={setWalkInCustomerPhone}
          />

          <PosCartItemsPanel
            cart={cart}
            products={products}
            cartPulseFlash={cartPulseFlash}
            onBrowseProducts={() => switchMobileTab('products')}
            onUpdateUnit={handleUpdateUnit}
            onUpdateUnitCount={handleUpdateUnitCount}
            onUpdateUnitPrice={handleUpdateUnitPrice}
            onUpdateDiscount={handleUpdateDiscount}
            onRemoveItem={handleRemoveFromCart}
          />

          {closedTodayRegister &&
            cart.length > 0 &&
            (saleCashPortion > 0 ||
              (paymentMethod === 'Cash' && finalTotal > 0) ||
              (paymentMethod === 'Split' &&
                getCashPortionFromPayment('Split', 0, rawSplitParts) > 0)) && (
              <ClosedShiftGuardBanner
                closedRegister={closedTodayRegister}
                selectedMode={closedShiftMode}
                onSelectMode={setClosedShiftMode}
                canReopen={canUserReopenClosedShift(currentUser)}
                entryLabel="cash sale"
              />
            )}

          <QuickTenderPanel
            subtotal={subtotal}
            discountAmount={discountAmount}
            onDiscountChange={setDiscountAmount}
            finalTotal={finalTotal}
            initialCashPaid={initialCashPaid}
            onCashPaidChange={setInitialCashPaid}
            paymentMethod={paymentMethod}
            onPaymentMethodChange={setPaymentMethod}
            splitRows={splitRows}
            onSplitRowsChange={setSplitRows}
            notes={notes}
            onNotesChange={setNotes}
            isCreditExceeded={isCreditExceeded}
            requiresManagerOverride={requiresOverride}
            isSubmitting={isSubmitting}
            onCompleteSale={handleExecuteSale}
            onInstantCashSale={handleInstantCashSale}
            isOnline={isOnline}
            cashInputRef={cashInputRef}
          />

          {isPrivilegedRole && liveProfitFeat.enabled && cart.length > 0 && (
            <PosProfitPreviewCard
              showAnalytics={showAdminAnalytics}
              onToggleAnalytics={() => setShowAdminAnalytics(!showAdminAnalytics)}
              totalCost={totalCost}
              grossProfit={grossProfit}
              marginPercent={marginPercent}
            />
          )}
        </div>
      </div>

      <PosMobileTabBar
        mobileTab={mobileTab}
        onSwitchTab={switchMobileTab}
        cartLength={cart.length}
        finalTotal={finalTotal}
      />

      {/* Drawers & Modals */}
      {dealersDirFeat.enabled && (
        <QuickAddDealerModal
          isOpen={isQuickDealerOpen}
          onClose={() => setIsQuickDealerOpen(false)}
          onDealerCreated={(d) => {
            if (d?.id) {
              setSelectedDealerId(d.id);
              setContextDealerId(d.id);
            }
          }}
        />
      )}

      <KeyboardShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />

      <VoidCartConfirmModal
        isOpen={isVoidModalOpen}
        onClose={() => setIsVoidModalOpen(false)}
        onConfirmVoid={handleConfirmVoid}
        itemCount={cart.length}
        totalAmount={finalTotal}
      />

      {barcodeScannerFeat.enabled && (
        <CameraBarcodeScannerModal
          isOpen={isCameraScannerOpen}
          onClose={() => {
            setIsCameraScannerOpen(false);
            setLastScannedInfo(null);
          }}
          onScan={handleCameraCodeScan}
          lastScannedItem={lastScannedInfo}
        />
      )}

      {invoicePrintingFeat.enabled && savedSaleForPrint && (
        <ReceiptModal
          isOpen={isReceiptModalOpen}
          autoPrint={autoTriggerPrint}
          autoThermalPrint={autoTriggerThermal}
          onClose={() => {
            setIsReceiptModalOpen(false);
            setSavedSaleForPrint(null);
            setAutoTriggerPrint(false);
            setAutoTriggerThermal(false);
          }}
          sale={savedSaleForPrint}
        />
      )}

      <ConfirmDialog
        isOpen={isOverrideModalOpen}
        onClose={() => setIsOverrideModalOpen(false)}
        onConfirm={(reason) => {
          setIsOverrideModalOpen(false);
          if (reason) {
            logAudit(
              'Updated',
              'Sale',
              selectedDealerId,
              `Credit limit override for ${selectedDealer?.businessName}. Reason: ${reason}`
            );
          }
          executeSaleWithOverride(true);
        }}
        title="Credit Limit Override"
        message={
          selectedDealer
            ? `Balance will reach Rs. ${(projectedBalance ?? 0).toLocaleString()} (Limit Rs. ${(selectedDealer.creditLimit ?? 0).toLocaleString()}).`
            : ''
        }
        confirmLabel="Approve & Save"
        confirmVariant="primary"
        requireReason={true}
        reasonPlaceholder="Approval note..."
      />

      {/* Context-aware Add Drawer: Accessories */}
      {productsFeat.enabled && (
        <AddEditProductDrawer
          isOpen={isQuickProductOpen}
          onClose={() => {
            setIsQuickProductOpen(false);
            setQuickProductBarcode('');
            setQuickProductSearchQuery('');
          }}
          initialBarcode={quickProductBarcode}
          initialSearchQuery={quickProductSearchQuery}
          onProductCreated={(newProd) => {
            setIsQuickProductOpen(false);
            setQuickProductBarcode('');
            setQuickProductSearchQuery('');
            handleAddProductToCart(newProd, 'piece', 1);
            showToast({
              type: 'success',
              title: 'Added to Cart',
              description: newProd.name,
            });
          }}
        />
      )}

      {/* Context-aware Add Drawer: Phones (IMEI) */}
      {lotIntakeFeat.enabled && (
        <MobileLotScanModal isOpen={isAddPhoneOpen} onClose={() => setIsAddPhoneOpen(false)} />
      )}
    </div>
  );
};
