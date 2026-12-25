import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertCircle,
  Plus,
  User,
  Package,
} from '../icons';
import { useApp } from '../../context/AppContext';
import {
  CashOutflowSource,
  ClosedShiftPostingMode,
  MobilePhoneType,
  MobileUnit,
  PtaStatus,
  SupplierPurchase,
} from '../../types';
import {
  evaluateSupplierUpfrontPayment,
  findLinkedSupplierPurchaseForMobileUnit,
} from '../../lib/financialEngine';
import { parsePhoneQrPayload, playScanSuccessTone, playScanErrorTone } from '../../lib/qrParser';
import { formatLocalDate } from '../../lib/dateUtils';
import { formatCnic, normalizeImeiDigits, isValidImeiDigits } from '../../lib/hardening';
import {
  DEFAULT_PHONE_BRANDS,
  formatMobileSpecs,
  hasBatteryHealth,
  inferPhoneTypeFromModel,
  normalizePhoneType,
  shouldDefaultLotPayableRecording,
} from '../../lib/mobileHelpers';
import { isWalkInDealer } from '../../lib/customerHelpers';
import { AlertBanner, Button, Drawer } from '../ui';
import { QuickAddDealerModal } from './QuickAddDealerModal';
import { useFeature } from '../../hooks/useFeature';
import {
  KEYPAD_RAM_OPTIONS,
  KEYPAD_STORAGE_OPTIONS,
  SMARTPHONE_RAM_OPTIONS,
  SMARTPHONE_STORAGE_OPTIONS,
} from '../../constants';
import { canUserReopenClosedShift } from '../shared/ClosedShiftGuardBanner';
import {
  buildDefaultSplitRows,
  SplitPaymentRowDraft,
  splitRowsToBreakdownParts,
} from '../shared/SplitPaymentFields';
import { useMobileQrScanner } from '../../hooks/useMobileQrScanner';
import { ScannedBatchQueue, type ScannedBatchItem } from './mobile-lot/ScannedBatchQueue';
import { MobileQrCameraViewport } from './mobile-lot/MobileQrCameraViewport';
import { LotPayableKhataBox } from './mobile-lot/LotPayableKhataBox';
import { CustomerBuybackSellerFields } from './mobile-lot/CustomerBuybackSellerFields';
import { PhoneSpecsFields } from './mobile-lot/PhoneSpecsFields';
import { canUserViewBranchFinancials } from '../../config/ownerPortal';

export interface MobileLotScanModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'wholesale_lot' | 'customer_purchase';
  unitToEdit?: MobileUnit | null;
  unitToCopy?: MobileUnit | null;
}

export const MobileLotScanModal: React.FC<MobileLotScanModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'wholesale_lot',
  unitToEdit = null,
  unitToCopy = null,
}) => {
  const {
    products,
    brands,
    dealers,
    shelves,
    mobileUnits,
    supplierPurchases,
    currentUser,
    getDealerPayableBalance,
    getClosedRegisterForDate,
    addMobileUnitsBatch,
    updateMobileUnit,
    recordSupplierPurchase,
  } = useApp();
  const isEditMode = Boolean(unitToEdit);
  const existingLinkedPurchase = useMemo(
    () =>
      isEditMode && unitToEdit
        ? findLinkedSupplierPurchaseForMobileUnit(unitToEdit, supplierPurchases)
        : undefined,
    [isEditMode, unitToEdit, supplierPurchases]
  );
  const seedUnit = unitToEdit || unitToCopy;
  const isCopyMode = !isEditMode && Boolean(unitToCopy);
  const canViewCost = canUserViewBranchFinancials(currentUser.role);
  const racksShelves = useFeature('inventory.racks_shelves');
  const dealersDirFeat = useFeature('dealers.directory');

  const [intakeMode, setIntakeMode] = useState<'wholesale_lot' | 'customer_purchase'>(
    initialMode
  );

  // Customer Buyback fields (Pakistani / Karachi market legal compliance)
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerCnic, setSellerCnic] = useState('');
  const [isCplcClear, setIsCplcClear] = useState(true);
  const [conditionNotes, setConditionNotes] = useState('');
  const [customerImei, setCustomerImei] = useState('');

  const serializedProducts = useMemo(
    () => products.filter((p) => p.trackingType === 'serialized'),
    [products]
  );
  const defaultVaultShelf = useMemo(
    () =>
      shelves.find(
        (s) =>
          s.shelfNumber === 'VLT-01' ||
          s.name.toLowerCase().includes('vault') ||
          s.name.toLowerCase().includes('mobile')
      ) || shelves[0],
    [shelves]
  );

  const [lotNumber, setLotNumber] = useState('');
  const [supplier, setSupplier] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierDealerId, setSupplierDealerId] = useState('');
  const [recordLotOnPayable, setRecordLotOnPayable] = useState(false);
  const [lotPaidNow, setLotPaidNow] = useState('');
  const [lotBillTotal, setLotBillTotal] = useState('');
  const [isCustomLotBillTotal, setIsCustomLotBillTotal] = useState(false);
  const [lotPaymentMethod, setLotPaymentMethod] = useState<SupplierPurchase['paymentMethod']>('Cash');
  const [lotSplitRows, setLotSplitRows] = useState<SplitPaymentRowDraft[]>(() => buildDefaultSplitRows());
  const prevLotSplitSumRef = useRef(0);
  const [lotCashSource, setLotCashSource] = useState<CashOutflowSource>('drawer');
  const [lotClosedShiftMode, setLotClosedShiftMode] =
    useState<ClosedShiftPostingMode | null>(null);
  const [isQuickAddDealerOpen, setIsQuickAddDealerOpen] = useState(false);
  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));
  const [phoneType, setPhoneType] = useState<MobilePhoneType>('iphone');
  const [selectedModelKey, setSelectedModelKey] = useState<string>('__custom__');
  const [customModelName, setCustomModelName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [ram, setRam] = useState('');
  const [storage, setStorage] = useState('');
  const [color, setColor] = useState('');
  const [batteryHealth, setBatteryHealth] = useState('');
  const [ptaStatus, setPtaStatus] = useState<PtaStatus>('Non-PTA');
  const [shelfId, setShelfId] = useState<string>(defaultVaultShelf?.id || '');
  const [purchaseCost, setPurchaseCost] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');

  const [manualInput, setManualInput] = useState('');
  const [scannedItems, setScannedItems] = useState<ScannedBatchItem[]>([]);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [cameraActive, setCameraActive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const customerImeiRef = useRef<HTMLInputElement | null>(null);
  const containerId = 'mobile-lot-qr-scanner-viewport';

  const [isCustomBrandMode, setIsCustomBrandMode] = useState(false);

  const allBrandChoices = useMemo(() => {
    const map = new Map<string, string>();
    [
      ...brands.map((b) => b.name),
      ...DEFAULT_PHONE_BRANDS,
      unitToEdit?.brandName || '',
      unitToCopy?.brandName || '',
    ].forEach((b) => {
      const clean = b.trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [brands, unitToEdit?.brandName, unitToCopy?.brandName]);

  const supplierAccounts = useMemo(
    () =>
      dealers
        .filter((d) => !isWalkInDealer(d))
        .sort((a, b) => {
          const aSup = a.accountType === 'supplier' || a.accountType === 'both' ? 0 : 1;
          const bSup = b.accountType === 'supplier' || b.accountType === 'both' ? 0 : 1;
          if (aSup !== bSup) return aSup - bSup;
          return a.businessName.localeCompare(b.businessName);
        }),
    [dealers]
  );

  const handleModelSelect = useCallback(
    (nextKey: string) => {
      setSelectedModelKey(nextKey);
      if (nextKey && nextKey !== '__custom__') {
        const prod = serializedProducts.find((p) => p.id === nextKey);
        if (prod) {
          setBrandName(prod.brandName || '');
          setIsCustomBrandMode(false);
          setPhoneType(inferPhoneTypeFromModel(prod.name, prod.brandName));
          const nextCost = prod.purchaseCost ? String(prod.purchaseCost) : '';
          const nextPrice = prod.sellingPrice ? String(prod.sellingPrice) : '';
          setPurchaseCost(nextCost);
          setSellingPrice(nextPrice);
        }
      }
    },
    [serializedProducts]
  );

  const applyDealerSelection = useCallback(
    (id: string, explicitDealer?: { id: string; businessName: string; phone?: string; whatsapp?: string }) => {
      setSupplierDealerId(id);
      const found = explicitDealer || supplierAccounts.find((d) => d.id === id);
      if (found) {
        const nextPhone = found.phone || found.whatsapp || '';
        setSupplier(found.businessName);
        setSupplierPhone(nextPhone);
        if (!sellerName.trim()) {
          setSellerName(found.businessName);
        }
        if (!sellerPhone.trim() && nextPhone) {
          setSellerPhone(nextPhone);
        }
        if (!(isEditMode && existingLinkedPurchase)) {
          setRecordLotOnPayable(true);
        }
        setScannedItems((prev) =>
          prev.map((it) => ({
            ...it,
            supplierDealerId: found.id,
            supplier: found.businessName,
            supplierPhone: nextPhone || undefined,
          }))
        );
      } else {
        setRecordLotOnPayable(false);
        setScannedItems((prev) =>
          prev.map((it) => ({
            ...it,
            supplierDealerId: undefined,
          }))
        );
      }
    },
    [supplierAccounts, sellerName, sellerPhone]
  );

  const handleBatchCostChange = (val: string) => {
    // Only updates the default cost for the next phone to scan; never overwrites already-scanned units
    setPurchaseCost(val);
  };

  const handleBatchPriceChange = (val: string) => {
    // Only updates the default selling price for the next phone to scan; never overwrites already-scanned units
    setSellingPrice(val);
  };

  const handleBatchSupplierNameChange = (val: string) => {
    setSupplier(val);
    setScannedItems((prev) => prev.map((it) => ({ ...it, supplier: val.trim() })));
  };

  const handleBatchSupplierPhoneChange = (val: string) => {
    setSupplierPhone(val);
    setScannedItems((prev) =>
      prev.map((it) => ({ ...it, supplierPhone: val.trim() || undefined }))
    );
  };

  useEffect(() => {
    if (isOpen) {
      setScannedItems([]);
      setScanFeedback(null);
      setLotBillTotal('');
      setIsCustomLotBillTotal(false);
      setLotPaidNow('');
      setLotPaymentMethod('Cash');
      setLotSplitRows(buildDefaultSplitRows());
      prevLotSplitSumRef.current = 0;
      setLotCashSource('drawer');
      setLotClosedShiftMode(null);
      setIsQuickAddDealerOpen(false);
      setCameraActive(false);

      if (seedUnit) {
        const nextMode = seedUnit.sourceType === 'customer_purchase' ? 'customer_purchase' : 'wholesale_lot';
        setIntakeMode(nextMode);
        setManualInput(isEditMode ? seedUnit.imei : '');
        setCustomerImei(isEditMode ? seedUnit.imei : '');
        setSellerName(seedUnit.sellerName || '');
        setSellerPhone(seedUnit.sellerPhone || '');
        setSellerCnic(seedUnit.sellerCnic || '');
        setIsCplcClear(seedUnit.isCplcClear ?? seedUnit.sourceType !== 'customer_purchase');
        setConditionNotes(seedUnit.notes || '');
        setLotNumber(seedUnit.lotNumber || '');
        const matchedSupplier =
          seedUnit.supplierDealerId ||
          supplierAccounts.find(
            (d) =>
              d.businessName.trim().toLowerCase() === (seedUnit.supplier || '').trim().toLowerCase()
          )?.id ||
          '';
        setSupplierDealerId(matchedSupplier);
        setSupplier(seedUnit.supplier || '');
        setSupplierPhone(seedUnit.supplierPhone || '');
        setRecordLotOnPayable(
          shouldDefaultLotPayableRecording({
            isEditMode,
            matchedSupplierDealerId: matchedSupplier,
          })
        );
        const normType = normalizePhoneType(seedUnit.phoneType);
        setPhoneType(normType);
        setSelectedModelKey('__custom__');
        setCustomModelName(seedUnit.modelName || '');
        setBrandName(seedUnit.brandName || '');
        setIsCustomBrandMode(false);
        setRam(seedUnit.ram || '');
        setStorage(seedUnit.storage || '');
        setColor(seedUnit.color || '');
        setBatteryHealth(
          normType === 'keypad' || !hasBatteryHealth(seedUnit.batteryHealth)
            ? ''
            : String(seedUnit.batteryHealth)
        );
        setPtaStatus(seedUnit.ptaStatus || 'Non-PTA');
        setShelfId(seedUnit.shelfId || defaultVaultShelf?.id || '');
        setPurchaseCost(seedUnit.purchaseCost ? String(seedUnit.purchaseCost) : '');
        setSellingPrice(seedUnit.sellingPrice ? String(seedUnit.sellingPrice) : '');
        if (!isEditMode) {
          setTimeout(
            () => (nextMode === 'customer_purchase' ? customerImeiRef.current : inputRef.current)?.focus(),
            140
          );
        }
      } else {
        if (initialMode) setIntakeMode(initialMode);
        setManualInput('');
        setCustomerImei('');
        setSellerName('');
        setSellerPhone('');
        setSellerCnic('');
        setIsCplcClear(true);
        setConditionNotes('');
        setLotNumber('');
        setSupplier('');
        setSupplierPhone('');
        setSupplierDealerId('');
        setRecordLotOnPayable(false);
        setPhoneType('iphone');
        setSelectedModelKey('__custom__');
        setCustomModelName('');
        setBrandName('');
        setIsCustomBrandMode(false);
        setRam('');
        setStorage('');
        setColor('');
        setBatteryHealth('');
        setPtaStatus('Non-PTA');
        setPurchaseCost('');
        setSellingPrice('');
        if (!shelfId && defaultVaultShelf?.id) {
          setShelfId(defaultVaultShelf.id);
        }
        setTimeout(() => inputRef.current?.focus(), 140);
      }
    } else {
      setCameraActive(false);
    }
  }, [isOpen, initialMode, unitToEdit, unitToCopy]);

  const activeModelName =
    selectedModelKey === '__custom__'
      ? customModelName.trim()
      : serializedProducts.find((p) => p.id === selectedModelKey)?.name ||
      customModelName.trim();

  const buildBatchItemFromCode = useCallback(
    (
      rawCode: string,
      existingBatch: ScannedBatchItem[]
    ): { item?: ScannedBatchItem; error?: string } => {
      const trimmed = rawCode.trim();
      if (!trimmed) return { error: 'Enter or scan a valid 15-digit IMEI or QR sticker.' };

      const parsed = parsePhoneQrPayload(trimmed);
      if (!parsed.imei || !parsed.isValidImei) {
        return { error: 'Enter or scan a valid 15-digit IMEI or QR sticker.' };
      }

      const imei = parsed.imei;
      const existingInDb = mobileUnits.find((u) => u.imei === imei);
      if (existingInDb) {
        return { error: `IMEI ${imei} already exists (${existingInDb.modelName}).` };
      }

      if (existingBatch.some((item) => item.imei === imei)) {
        return { error: `IMEI ${imei} is already in this list.` };
      }

      const matchedProd = parsed.modelName
        ? serializedProducts.find((p) => p.name.toLowerCase() === parsed.modelName!.toLowerCase())
        : selectedModelKey !== '__custom__'
          ? serializedProducts.find((p) => p.id === selectedModelKey)
          : undefined;
      const resolvedModel = parsed.modelName || activeModelName;
      if (!resolvedModel) {
        return { error: 'Please enter the phone Model Name before scanning IMEIs.' };
      }

      const resolvedBrand = parsed.brandName || brandName.trim() || matchedProd?.brandName || '';
      const resolvedPhoneType: MobilePhoneType =
        parsed.modelName || parsed.brandName
          ? inferPhoneTypeFromModel(resolvedModel, resolvedBrand)
          : phoneType;
      const resolvedRam = parsed.ram ?? ram.trim();
      const resolvedStorage = parsed.storage ?? storage.trim();
      const resolvedColor = parsed.color ?? color.trim();
      const parsedInputBh = parseInt(batteryHealth, 10);
      const resolvedBattery: number | null =
        resolvedPhoneType === 'keypad'
          ? null
          : parsed.batteryHealth !== undefined
            ? parsed.batteryHealth
            : Number.isFinite(parsedInputBh) && parsedInputBh > 0
              ? Math.min(100, Math.max(1, parsedInputBh))
              : null;
      const resolvedPta = parsed.ptaStatus || ptaStatus;
      const resolvedLot =
        parsed.lotNumber || lotNumber.trim() || `LOT-${new Date().toISOString().slice(0, 10)}`;
      const resolvedCost =
        parsed.purchaseCost ?? (parseInt(purchaseCost, 10) || matchedProd?.purchaseCost || 0);
      const resolvedPrice =
        parsed.sellingPrice ?? Math.max(0, parseInt(sellingPrice, 10) || 0);

      return {
        item: {
          tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          imei,
          modelName: resolvedModel,
          brandName: resolvedBrand,
          phoneType: resolvedPhoneType,
          productId: matchedProd?.id,
          ram: resolvedRam,
          storage: resolvedStorage,
          color: resolvedColor,
          batteryHealth: resolvedBattery,
          ptaStatus: resolvedPta,
          lotNumber: resolvedLot,
          supplier: supplier.trim(),
          supplierPhone: supplierPhone.trim() || undefined,
          supplierDealerId: supplierDealerId || undefined,
          shelfId:
            racksShelves.enabled && shelfId
              ? shelfId
              : defaultVaultShelf?.id || shelves[0]?.id || '',
          purchaseCost: resolvedCost,
          sellingPrice: resolvedPrice,
          sourceFormat: parsed.format,
        },
      };
    },
    [
      mobileUnits,
      serializedProducts,
      selectedModelKey,
      activeModelName,
      brandName,
      phoneType,
      ram,
      storage,
      color,
      batteryHealth,
      ptaStatus,
      lotNumber,
      supplier,
      supplierPhone,
      supplierDealerId,
      shelfId,
      defaultVaultShelf,
      shelves,
      purchaseCost,
      sellingPrice,
      racksShelves.enabled,
    ]
  );

  const processScannedCode = useCallback(
    (rawCode: string) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      if (intakeMode === 'customer_purchase') {
        const parsed = parsePhoneQrPayload(trimmed);
        if (!parsed.imei || !parsed.isValidImei) {
          playScanErrorTone();
          setScanFeedback({
            type: 'error',
            message: 'Enter or scan a valid 15-digit IMEI or QR sticker.',
          });
          return;
        }
        const existingInDb = mobileUnits.find((u) => u.imei === parsed.imei);
        if (existingInDb) {
          playScanErrorTone();
          setScanFeedback({
            type: 'error',
            message: `IMEI ${parsed.imei} already exists (${existingInDb.modelName}).`,
          });
          return;
        }
        setCustomerImei(parsed.imei);
        setCameraActive(false);
        playScanSuccessTone();
        setScanFeedback({
          type: 'success',
          message: `Scanned IMEI: ${parsed.imei}`,
        });
        return;
      }

      setScannedItems((prev) => {
        const built = buildBatchItemFromCode(trimmed, prev);
        if (!built.item) {
          playScanErrorTone();
          setScanFeedback({
            type: 'error',
            message: built.error || 'Could not add IMEI.',
          });
          return prev;
        }

        const nextItem = built.item;
        const specsPreview = formatMobileSpecs(nextItem, { includePta: false });
        playScanSuccessTone();
        setScanFeedback({
          type: 'success',
          message: `Added ${nextItem.brandName ? `${nextItem.brandName} ` : ''}${nextItem.modelName}${specsPreview ? ` · ${specsPreview}` : ''} · ${nextItem.imei}`,
        });
        return [nextItem, ...prev];
      });
    },
    [intakeMode, mobileUnits, buildBatchItemFromCode]
  );

  const scanner = useMobileQrScanner({
    isOpen,
    cameraActive,
    containerId,
    onScan: processScannedCode,
  });

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    processScannedCode(manualInput);
    setManualInput('');
    inputRef.current?.focus();
  };

  const handleUpdateQueuedItem = (tempId: string, patch: Partial<ScannedBatchItem>) => {
    setScannedItems((prev) => prev.map((it) => (it.tempId === tempId ? { ...it, ...patch } : it)));
  };

  const handleRemoveQueuedItem = (tempId: string) => {
    setScannedItems((prev) => prev.filter((it) => it.tempId !== tempId));
  };

  const validatePayableCashState = (totalPayable: number): string | null => {
    if (!recordLotOnPayable || !supplierDealerId) return null;
    if (totalPayable <= 0) {
      return 'Enter Cost (PKR) or Total Bill Amount to record on shop Payable Khata, or uncheck Payable Khata.';
    }
    return evaluateSupplierUpfrontPayment({
      totalAmount: totalPayable,
      paidInput: lotPaidNow,
      paymentMethod: lotPaymentMethod,
      paymentBreakdown: splitRowsToBreakdownParts(lotSplitRows),
      cashSource: lotCashSource,
      hasClosedRegister: Boolean(closedTodayRegister),
      closedShiftMode: lotClosedShiftMode,
    }).validationError;
  };

  const submitLinkedPayablePurchase = (
    totalPayable: number,
    lotLabel: string | undefined,
    summary: string,
    purchaseIdOverride?: string
  ) => {
    const evalRes = evaluateSupplierUpfrontPayment({
      totalAmount: totalPayable,
      paidInput: lotPaidNow,
      paymentMethod: lotPaymentMethod,
      paymentBreakdown: splitRowsToBreakdownParts(lotSplitRows),
      cashSource: lotCashSource,
      hasClosedRegister: Boolean(closedTodayRegister),
      closedShiftMode: lotClosedShiftMode,
    });
    return recordSupplierPurchase({
      ...(purchaseIdOverride ? { id: purchaseIdOverride } : {}),
      dealerId: supplierDealerId,
      totalAmount: totalPayable,
      initialPaid: evalRes.paidNum,
      paymentMethod: evalRes.effectiveMethod,
      paymentBreakdown:
        evalRes.paidNum > 0 && evalRes.effectiveMethod === 'Split'
          ? evalRes.splitParts
          : undefined,
      cashSource: evalRes.cashPortion > 0 ? lotCashSource : undefined,
      lotNumber: lotLabel,
      itemsSummary: summary,
      closedShiftMode:
        evalRes.affectsDrawerCash && closedTodayRegister
          ? lotClosedShiftMode || undefined
          : undefined,
    });
  };

  const handleCommitCustomerPurchase = () => {
    const rawImei = customerImei.trim() || manualInput.trim();
    const cleanImei = normalizeImeiDigits(rawImei);
    if (!cleanImei || !isValidImeiDigits(cleanImei)) {
      setScanFeedback({ type: 'error', message: 'Please enter a valid 14 to 16 digit IMEI.' });
      return;
    }
    const exists = mobileUnits.some((u) => normalizeImeiDigits(u.imei) === cleanImei);
    if (exists) {
      setScanFeedback({ type: 'error', message: `IMEI ${cleanImei} already exists in inventory.` });
      return;
    }
    if (!sellerName.trim()) {
      setScanFeedback({ type: 'error', message: 'Customer / Seller Name is required for resell purchase records.' });
      return;
    }

    if (!activeModelName) {
      setScanFeedback({ type: 'error', message: 'Please enter the phone Model Name.' });
      return;
    }

    const todayDate = new Date().toISOString().slice(0, 10);
    const cost = canViewCost ? Math.max(0, parseInt(purchaseCost, 10) || 0) : 0;
    const price = Math.max(0, parseInt(sellingPrice, 10) || 0);
    const effectivePurchaseTotal = isCustomLotBillTotal
      ? Math.max(0, Math.round(Number(lotBillTotal) || 0))
      : cost;
    const payableErr = validatePayableCashState(effectivePurchaseTotal);
    if (payableErr) {
      setScanFeedback({ type: 'error', message: payableErr });
      return;
    }

    const parsedInputBh = parseInt(batteryHealth, 10);
    const resolvedBh =
      phoneType === 'keypad'
        ? null
        : Number.isFinite(parsedInputBh) && parsedInputBh > 0
          ? Math.min(100, Math.max(1, parsedInputBh))
          : null;
    const buybackLotNumber = `CUST-${todayDate.replace(/-/g, '')}`;
    const shouldLinkPayable = recordLotOnPayable && Boolean(supplierDealerId) && effectivePurchaseTotal > 0;
    const linkedPurchaseId = shouldLinkPayable
      ? `spur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;

    const res = addMobileUnitsBatch({
      units: [
        {
          imei: cleanImei,
          modelName: activeModelName,
          brandName: brandName.trim(),
          phoneType,
          productId: selectedModelKey !== '__custom__' ? selectedModelKey : undefined,
          ram: ram.trim(),
          storage: storage.trim(),
          color: color.trim(),
          batteryHealth: resolvedBh,
          ptaStatus,
          lotNumber: buybackLotNumber,
          supplier: supplierDealerId ? supplier || sellerName.trim() : `Customer: ${sellerName.trim()}`,
          supplierPhone: (supplierPhone || sellerPhone).trim() || undefined,
          supplierDealerId: supplierDealerId || undefined,
          ...(linkedPurchaseId ? { supplierPurchaseId: linkedPurchaseId } : {}),
          shelfId: (racksShelves.enabled && shelfId) ? shelfId : defaultVaultShelf?.id || shelves[0]?.id || '',
          purchaseCost: cost || effectivePurchaseTotal,
          sellingPrice: price,
          notes: conditionNotes.trim() || undefined,
          sourceType: 'customer_purchase',
          sellerName: sellerName.trim(),
          sellerPhone: sellerPhone.trim() || undefined,
          sellerCnic: formatCnic(sellerCnic) || undefined,
          isCplcClear,
          cplcStatus: isCplcClear ? 'clear' : 'pending',
        },
      ],
    });

    if (res.success) {
      if (shouldLinkPayable) {
        const purRes = submitLinkedPayablePurchase(
          effectivePurchaseTotal,
          buybackLotNumber,
          `1x ${brandName.trim() ? `${brandName.trim()} ` : ''}${activeModelName} (${cleanImei})`,
          linkedPurchaseId
        );
        if (!purRes.success) {
          setScanFeedback({
            type: 'error',
            message: purRes.error || 'Phone added, but could not update dealer payable balance.',
          });
          return;
        }
      }
      onClose();
    } else {
      setScanFeedback({ type: 'error', message: res.error || 'Failed to record customer purchase.' });
    }
  };

  const hasPendingSingleImei =
    !isEditMode &&
    intakeMode === 'wholesale_lot' &&
    scannedItems.length === 0 &&
    manualInput.trim().length > 0;
  const effectiveBatchCount =
    scannedItems.length > 0 ? scannedItems.length : hasPendingSingleImei ? 1 : 0;
  const batchTotalValue = scannedItems.reduce((sum, i) => sum + (i.sellingPrice || 0), 0);
  const batchTotalCost = scannedItems.reduce((sum, i) => sum + (i.purchaseCost || 0), 0);
  const singleCostValue = Math.max(0, parseInt(purchaseCost, 10) || 0);
  const autoPayableTotal =
    intakeMode === 'customer_purchase' || isEditMode || hasPendingSingleImei
      ? singleCostValue
      : batchTotalCost;
  const effectivePayableTotal = isCustomLotBillTotal
    ? Math.max(0, Math.round(Number(lotBillTotal) || 0))
    : autoPayableTotal;
  const linkedDealerAccount = supplierDealerId
    ? supplierAccounts.find((d) => d.id === supplierDealerId) || null
    : null;
  const currentLinkedDealerOwed = linkedDealerAccount
    ? getDealerPayableBalance(linkedDealerAccount.id)
    : 0;

  const handleSaveEditUnit = () => {
    if (!unitToEdit) return;
    const rawImei =
      intakeMode === 'customer_purchase'
        ? customerImei.trim() || manualInput.trim()
        : manualInput.trim() || customerImei.trim();
    const cleanImei = normalizeImeiDigits(rawImei);
    if (!cleanImei || !isValidImeiDigits(cleanImei)) {
      setScanFeedback({ type: 'error', message: 'Please enter a valid 14 to 16 digit IMEI.' });
      return;
    }
    if (!activeModelName) {
      setScanFeedback({ type: 'error', message: 'Please enter the phone Model Name.' });
      return;
    }
    if (intakeMode === 'customer_purchase' && !sellerName.trim()) {
      setScanFeedback({
        type: 'error',
        message: 'Customer / Seller Name is required for buyback records.',
      });
      return;
    }
    const editPayableErr = validatePayableCashState(effectivePayableTotal);
    if (editPayableErr) {
      setScanFeedback({ type: 'error', message: editPayableErr });
      return;
    }

    const cost = canViewCost
      ? Math.max(0, parseInt(purchaseCost, 10) || 0)
      : unitToEdit.purchaseCost;
    const price = Math.max(0, parseInt(sellingPrice, 10) || 0);
    const parsedInputBh = parseInt(batteryHealth, 10);
    const resolvedBh =
      phoneType === 'keypad'
        ? null
        : Number.isFinite(parsedInputBh) && parsedInputBh > 0
          ? Math.min(100, Math.max(1, parsedInputBh))
          : null;

    const shouldLinkEditPayable =
      !existingLinkedPurchase &&
      recordLotOnPayable &&
      Boolean(supplierDealerId) &&
      effectivePayableTotal > 0;
    const linkedEditPurchaseId = shouldLinkEditPayable
      ? `spur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;

    const res = updateMobileUnit(unitToEdit.id, {
      imei: cleanImei,
      modelName: activeModelName,
      brandName: brandName.trim(),
      phoneType,
      ram: ram.trim(),
      storage: storage.trim(),
      color: color.trim(),
      batteryHealth: resolvedBh,
      ptaStatus,
      lotNumber: lotNumber.trim() || unitToEdit.lotNumber,
      supplier: supplier.trim() || (intakeMode === 'customer_purchase' && sellerName.trim() ? `Customer: ${sellerName.trim()}` : undefined),
      supplierPhone: (supplierPhone || (intakeMode === 'customer_purchase' ? sellerPhone : '')).trim() || undefined,
      supplierDealerId: supplierDealerId || undefined,
      ...(linkedEditPurchaseId ? { supplierPurchaseId: linkedEditPurchaseId } : {}),
      shelfId: (racksShelves.enabled && shelfId) ? shelfId : unitToEdit.shelfId,
      purchaseCost: cost,
      sellingPrice: price,
      notes: conditionNotes.trim() || undefined,
      sourceType: intakeMode,
      sellerName: sellerName.trim() || undefined,
      sellerPhone: sellerPhone.trim() || undefined,
      sellerCnic: formatCnic(sellerCnic) || undefined,
      isCplcClear,
      cplcStatus: isCplcClear ? 'clear' : 'pending',
    });

    if (res.success) {
      if (shouldLinkEditPayable) {
        const purRes = submitLinkedPayablePurchase(
          effectivePayableTotal,
          lotNumber.trim() || unitToEdit.lotNumber,
          `1x ${brandName.trim() ? `${brandName.trim()} ` : ''}${activeModelName} (${cleanImei})`,
          linkedEditPurchaseId
        );
        if (!purRes.success) {
          setScanFeedback({
            type: 'error',
            message: purRes.error || 'Phone updated, but could not update dealer payable balance.',
          });
          return;
        }
      }
      onClose();
    } else {
      setScanFeedback({ type: 'error', message: res.error || 'Could not update phone.' });
    }
  };

  const handleCommitBatch = () => {
    let itemsToSave = scannedItems;
    if (itemsToSave.length === 0 && manualInput.trim()) {
      const built = buildBatchItemFromCode(manualInput, []);
      if (!built.item) {
        playScanErrorTone();
        setScanFeedback({
          type: 'error',
          message: built.error || 'Enter a valid 15-digit IMEI to save.',
        });
        return;
      }
      itemsToSave = [built.item];
    }
    if (itemsToSave.length === 0) return;

    const effectiveCostSum = itemsToSave.reduce((sum, it) => sum + (it.purchaseCost || 0), 0);
    const commitPayableTotal = isCustomLotBillTotal
      ? Math.max(0, Math.round(Number(lotBillTotal) || 0))
      : effectiveCostSum;

    const batchPayableErr = validatePayableCashState(commitPayableTotal);
    if (batchPayableErr) {
      setScanFeedback({ type: 'error', message: batchPayableErr });
      return;
    }

    const shouldLinkBatchPayable =
      recordLotOnPayable && Boolean(supplierDealerId) && commitPayableTotal > 0;
    const linkedBatchPurchaseId = shouldLinkBatchPayable
      ? `spur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;

    const res = addMobileUnitsBatch({
      units: itemsToSave.map((it) => ({
        imei: it.imei,
        modelName: it.modelName,
        brandName: it.brandName,
        phoneType: it.phoneType,
        productId: it.productId,
        ram: it.ram,
        storage: it.storage,
        color: it.color,
        batteryHealth: it.batteryHealth,
        ptaStatus: it.ptaStatus,
        lotNumber: it.lotNumber,
        supplier: (it.supplier || supplier).trim() || undefined,
        supplierPhone: (it.supplierPhone || supplierPhone).trim() || undefined,
        supplierDealerId: it.supplierDealerId || supplierDealerId || undefined,
        ...(linkedBatchPurchaseId ? { supplierPurchaseId: linkedBatchPurchaseId } : {}),
        shelfId: it.shelfId,
        purchaseCost: it.purchaseCost,
        sellingPrice: it.sellingPrice,
        notes: conditionNotes.trim() || undefined,
        sourceType: 'wholesale_lot',
        isCplcClear: true,
        cplcStatus: 'clear',
      })),
    });

    if (res.success) {
      if (shouldLinkBatchPayable) {
        const purRes = submitLinkedPayablePurchase(
          commitPayableTotal,
          itemsToSave[0]?.lotNumber,
          `${itemsToSave.length}x ${itemsToSave[0]?.brandName ? `${itemsToSave[0].brandName} ` : ''}${itemsToSave[0]?.modelName}`,
          linkedBatchPurchaseId
        );
        if (!purRes.success) {
          setScanFeedback({
            type: 'error',
            message: purRes.error || 'Phones added, but could not update dealer payable balance.',
          });
          return;
        }
      }
      onClose();
    } else {
      setScanFeedback({ type: 'error', message: res.error || 'Could not save phones.' });
    }
  };

  const baseRamChoices =
    phoneType === 'keypad' ? KEYPAD_RAM_OPTIONS : SMARTPHONE_RAM_OPTIONS;
  const ramChoiceOptions =
    ram && !baseRamChoices.includes(ram) ? [ram, ...baseRamChoices] : baseRamChoices;
  const baseStorageChoices =
    phoneType === 'keypad' ? KEYPAD_STORAGE_OPTIONS : SMARTPHONE_STORAGE_OPTIONS;
  const storageChoiceOptions =
    storage && !baseStorageChoices.includes(storage)
      ? [storage, ...baseStorageChoices]
      : baseStorageChoices;

  const payableKhataNode = !dealersDirFeat.enabled || !canViewCost ? null : isEditMode && existingLinkedPurchase ? (
    (() => {
      const editedCost = Math.max(0, parseInt(purchaseCost, 10) || 0);
      const oldCost = unitToEdit?.purchaseCost || 0;
      const costDelta = editedCost - oldCost;
      const nextBillTotal = Math.max(0, existingLinkedPurchase.totalAmount + costDelta);
      return (
        <div className="p-3 rounded-xl bg-[#f7f9f5] border border-[#dde5dc] flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <span className="font-bold text-[#1b1f1c]">
              Linked Bill: {existingLinkedPurchase.purchaseNumber}
            </span>
            <span className="text-[#6b7280] ml-2">
              {costDelta === 0
                ? 'Payable unchanged'
                : `Bill total will update (${costDelta > 0 ? '+' : ''}Rs. ${costDelta.toLocaleString()})`}
            </span>
          </div>
          <span className="font-mono font-bold text-[#1b1f1c] shrink-0">
            Rs. {nextBillTotal.toLocaleString()}
          </span>
        </div>
      );
    })()
  ) : (
    <LotPayableKhataBox
      supplierDealerId={supplierDealerId}
      dealerLabel={linkedDealerAccount?.businessName || supplier || 'Shop'}
      currentLinkedDealerOwed={currentLinkedDealerOwed}
      autoPayableTotal={autoPayableTotal}
      effectivePayableTotal={effectivePayableTotal}
      recordLotOnPayable={recordLotOnPayable}
      onRecordLotOnPayableChange={setRecordLotOnPayable}
      isCustomLotBillTotal={isCustomLotBillTotal}
      onCustomLotBillTotalChange={setIsCustomLotBillTotal}
      lotBillTotal={lotBillTotal}
      onLotBillTotalChange={setLotBillTotal}
      lotPaidNow={lotPaidNow}
      onLotPaidNowChange={setLotPaidNow}
      lotPaymentMethod={lotPaymentMethod}
      onLotPaymentMethodChange={setLotPaymentMethod}
      lotSplitRows={lotSplitRows}
      onLotSplitRowsChange={setLotSplitRows}
      prevLotSplitSumRef={prevLotSplitSumRef}
      lotCashSource={lotCashSource}
      onLotCashSourceChange={setLotCashSource}
      lotClosedShiftMode={lotClosedShiftMode}
      onLotClosedShiftModeChange={setLotClosedShiftMode}
      closedTodayRegister={closedTodayRegister}
      canReopenClosedShift={canUserReopenClosedShift(currentUser)}
    />
  );

  const sharedSpecsProps = {
    isEditMode,
    phoneType,
    onPhoneTypeChange: (next: MobilePhoneType) => {
      setPhoneType(next);
      if (next === 'keypad') setBatteryHealth('');
    },
    allBrandChoices,
    brandName,
    onBrandNameChange: setBrandName,
    isCustomBrandMode,
    onCustomBrandModeChange: setIsCustomBrandMode,
    selectedModelKey,
    onModelSelect: handleModelSelect,
    serializedProducts,
    customModelName,
    onCustomModelNameChange: setCustomModelName,
    lotNumber,
    onLotNumberChange: setLotNumber,
    ram,
    onRamChange: setRam,
    ramChoiceOptions,
    storage,
    onStorageChange: setStorage,
    storageChoiceOptions,
    color,
    onColorChange: setColor,
    batteryHealth,
    onBatteryHealthChange: setBatteryHealth,
    ptaStatus,
    onPtaStatusChange: setPtaStatus,
    racksEnabled: racksShelves.enabled,
    shelfId,
    onShelfIdChange: setShelfId,
    shelves,
    supplierAccounts,
    supplierDealerId,
    onSelectDealer: (id: string) => applyDealerSelection(id),
    onOpenQuickAddDealer: () => setIsQuickAddDealerOpen(true),
    supplier,
    onSupplierChange: handleBatchSupplierNameChange,
    supplierPhone,
    onSupplierPhoneChange: handleBatchSupplierPhoneChange,
    conditionNotes,
    onConditionNotesChange: setConditionNotes,
    hidePurchaseCost: !canViewCost,
    payableKhataSlot: payableKhataNode,
  };

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title={
          unitToEdit
            ? `Edit Phone · ${unitToEdit.modelName}`
            : isCopyMode && unitToCopy
              ? `Copy Phone · ${unitToCopy.modelName}`
              : 'Add Phones (IMEI)'
        }
        subtitle={
          unitToEdit
            ? `IMEI ${unitToEdit.imei}`
            : isCopyMode && unitToCopy
              ? `Details prefilled from IMEI ${unitToCopy.imei} — enter new IMEI(s)`
              : undefined
        }
        size="lg"
        footer={
          isEditMode ? (
            <>
              <Button variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleSaveEditUnit}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Save Changes
              </Button>
            </>
          ) : intakeMode === 'customer_purchase' ? (
            <>
              <Button variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleCommitCustomerPurchase}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                Save Phone
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={effectiveBatchCount === 0}
                onClick={handleCommitBatch}
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
              >
                {effectiveBatchCount === 1
                  ? 'Save Phone'
                  : `Save ${effectiveBatchCount} Phones`}
              </Button>
            </>
          )
        }
      >
        {/* Intake Mode Switcher */}
        <div className="flex p-1 bg-[#f4f6f4] rounded-lg gap-1 mb-4 border border-[#dde5dc]">
          <button
            type="button"
            onClick={() => {
              setIntakeMode('wholesale_lot');
              setScanFeedback(null);
            }}
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${intakeMode === 'wholesale_lot'
              ? 'bg-white text-[#1b1f1c] shadow-xs'
              : 'text-[#6b7280] hover:text-[#1b1f1c]'
              }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Wholesale Lot</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIntakeMode('customer_purchase');
              setScanFeedback(null);
            }}
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${intakeMode === 'customer_purchase'
              ? 'bg-white text-primary shadow-xs'
              : 'text-[#6b7280] hover:text-[#1b1f1c]'
              }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Customer Buyback</span>
          </button>
        </div>

        {scanFeedback && (
          <AlertBanner
            variant={scanFeedback.type === 'success' ? 'success' : 'error'}
            className="mb-4"
            icon={
              scanFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )
            }
          >
            <span className="font-medium">{scanFeedback.message}</span>
          </AlertBanner>
        )}

        {intakeMode === 'customer_purchase' ? (
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1b1f1c]">Scan or Enter IMEI</span>
                <Button
                  type="button"
                  variant={cameraActive ? 'destructive' : 'secondary'}
                  size="xs"
                  onClick={() => setCameraActive((prev) => !prev)}
                  leftIcon={cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                >
                  {cameraActive ? 'Stop Camera' : 'Camera'}
                </Button>
              </div>

              <input
                ref={customerImeiRef}
                type="text"
                value={customerImei}
                onChange={(e) => setCustomerImei(e.target.value)}
                placeholder="Scan or type 15-digit IMEI..."
                className="w-full h-10 px-3 text-sm font-mono bg-[#fcfdfa] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
              />

              {cameraActive && (
                <MobileQrCameraViewport
                  containerId={containerId}
                  cameraError={scanner.cameraError}
                  isCameraLoading={scanner.isCameraLoading}
                  hasTorch={scanner.hasTorch}
                  torchOn={scanner.torchOn}
                  cameraCount={scanner.cameraCount}
                  onToggleTorch={scanner.handleToggleTorch}
                  onSwitchCamera={scanner.handleSwitchCamera}
                  onRetry={scanner.retryCamera}
                />
              )}
            </div>

            <CustomerBuybackSellerFields
              supplierDealerId={supplierDealerId}
              onSelectDealer={(id) => applyDealerSelection(id)}
              supplierAccounts={supplierAccounts}
              sellerName={sellerName}
              onSellerNameChange={setSellerName}
              sellerCnic={sellerCnic}
              onSellerCnicChange={setSellerCnic}
              sellerPhone={sellerPhone}
              onSellerPhoneChange={setSellerPhone}
              isCplcClear={isCplcClear}
              onIsCplcClearChange={setIsCplcClear}
              onOpenQuickAddDealer={() => setIsQuickAddDealerOpen(true)}
            />

            <PhoneSpecsFields
              {...sharedSpecsProps}
              mode="customer_purchase"
              sectionTitle="Phone Details"
              purchaseCost={purchaseCost}
              onPurchaseCostChange={setPurchaseCost}
              sellingPrice={sellingPrice}
              onSellingPriceChange={setSellingPrice}
            />
          </div>
        ) : (
          /* WHOLESALE LOT MODE (Batch Scanning or Single Unit Edit) */
          <>
            <div className="space-y-3">
              {isEditMode ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1b1f1c]">IMEI *</span>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-[#4b5563]">
                      <input
                        type="checkbox"
                        checked={isCplcClear}
                        onChange={(e) => setIsCplcClear(e.target.checked)}
                        className="w-4 h-4 text-primary rounded border-[#dde5dc] focus:ring-primary/30 cursor-pointer"
                      />
                      <span>CPLC Check</span>
                    </label>
                  </div>
                  <input
                    ref={inputRef}
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="15-digit IMEI"
                    className="w-full h-10 px-3 text-sm font-mono bg-[#fcfdfa] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1b1f1c]">Scan or Enter IMEI</span>
                    <Button
                      type="button"
                      variant={cameraActive ? 'destructive' : 'secondary'}
                      size="xs"
                      onClick={() => setCameraActive((prev) => !prev)}
                      leftIcon={cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                    >
                      {cameraActive ? 'Stop Camera' : 'Camera'}
                    </Button>
                  </div>

                  <form onSubmit={handleManualSubmit} className="flex gap-2">
                    <input
                      ref={inputRef}
                      type="text"
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Scan or type 15-digit IMEI / QR..."
                      className="flex-1 h-10 px-3 text-sm font-mono bg-[#fcfdfa] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                    <Button type="submit" variant="primary" size="md" leftIcon={<Plus className="w-4 h-4" />}>
                      Add
                    </Button>
                  </form>
                </>
              )}

              {cameraActive && (
                <MobileQrCameraViewport
                  containerId={containerId}
                  cameraError={scanner.cameraError}
                  isCameraLoading={scanner.isCameraLoading}
                  hasTorch={scanner.hasTorch}
                  torchOn={scanner.torchOn}
                  cameraCount={scanner.cameraCount}
                  onToggleTorch={scanner.handleToggleTorch}
                  onSwitchCamera={scanner.handleSwitchCamera}
                  onRetry={scanner.retryCamera}
                />
              )}
            </div>

            <PhoneSpecsFields
              {...sharedSpecsProps}
              mode="wholesale_lot"
              sectionTitle="Phone Defaults"
              purchaseCost={purchaseCost}
              onPurchaseCostChange={handleBatchCostChange}
              sellingPrice={sellingPrice}
              onSellingPriceChange={handleBatchPriceChange}
            />

            {/* Queued List */}
            {!isEditMode && (
              <ScannedBatchQueue
                scannedItems={scannedItems}
                batchTotalValue={batchTotalValue}
                hidePurchaseCost={!canViewCost}
                onRemoveItem={handleRemoveQueuedItem}
                onUpdateItem={handleUpdateQueuedItem}
              />
            )}
          </>
        )}
      </Drawer>

      {dealersDirFeat.enabled && (
        <QuickAddDealerModal
          isOpen={isQuickAddDealerOpen}
          onClose={() => setIsQuickAddDealerOpen(false)}
          defaultAccountType="supplier"
          onDealerCreated={(created) => applyDealerSelection(created.id, created)}
        />
      )}
    </>
  );
};

