import { type RefObject, useEffect, useRef } from 'react';
import { MobileUnit, Product } from '../types';

export function usePosKeyboardShortcuts(params: {
  products: Product[];
  cartLength: number;
  findMobileUnitByImei: (rawCodeOrImei: string) => MobileUnit | undefined;
  onAddMobileUnit: (unit: MobileUnit) => void;
  onAddProduct: (product: Product, unit: 'piece' | 'dozen', qty: number) => void;
  barcodeScannerEnabled: boolean;
  parkedBillsEnabled: boolean;
  mobilesEnabled: boolean;
  productsEnabled: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  cashInputRef: RefObject<HTMLInputElement | null>;
  onSearchQueryChange: (val: string) => void;
  onSwitchMobileTab: (tab: 'products' | 'cart') => void;
  onOpenCameraScanner: () => void;
  onOpenVoidModal: () => void;
  onParkCurrentBill: () => void;
  onF10Action: () => void;
  onExecuteSale: () => void;
}) {
  const {
    products,
    cartLength,
    findMobileUnitByImei,
    onAddMobileUnit,
    onAddProduct,
    barcodeScannerEnabled,
    parkedBillsEnabled,
    mobilesEnabled,
    productsEnabled,
    searchInputRef,
    cashInputRef,
    onSearchQueryChange,
    onSwitchMobileTab,
    onOpenCameraScanner,
    onOpenVoidModal,
    onParkCurrentBill,
    onF10Action,
    onExecuteSale,
  } = params;

  const barcodeBufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onParkRef = useRef(onParkCurrentBill);
  const onF10Ref = useRef(onF10Action);
  const onExecuteRef = useRef(onExecuteSale);

  useEffect(() => {
    onParkRef.current = onParkCurrentBill;
    onF10Ref.current = onF10Action;
    onExecuteRef.current = onExecuteSale;
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.tagName === 'TEXTAREA') return;
      const isNonSearchInput =
        targetEl?.tagName === 'INPUT' && targetEl !== searchInputRef.current;

      const now = Date.now();
      if (!isNonSearchInput && barcodeScannerEnabled) {
        if (e.key === 'Enter') {
          const scannedCode = barcodeBufferRef.current.trim();
          if (scannedCode.length >= 3) {
            if (mobilesEnabled) {
              const matchedMobile = findMobileUnitByImei(scannedCode);
              if (matchedMobile) {
                onAddMobileUnit(matchedMobile);
                barcodeBufferRef.current = '';
                onSearchQueryChange('');
                e.preventDefault();
                return;
              }
            }

            if (productsEnabled) {
              const matchedProduct = products.find(
                (p) =>
                  p.trackingType !== 'serialized' &&
                  (p.barcode.toLowerCase() === scannedCode.toLowerCase() ||
                    p.sku.toLowerCase() === scannedCode.toLowerCase())
              );

              if (matchedProduct) {
                onAddProduct(matchedProduct, 'piece', 1);
                barcodeBufferRef.current = '';
                onSearchQueryChange('');
                e.preventDefault();
                return;
              }
            }
          }
          barcodeBufferRef.current = '';
        } else if (e.key.length === 1) {
          if (now - lastKeyTimeRef.current < 60) barcodeBufferRef.current += e.key;
          else barcodeBufferRef.current = e.key;
          lastKeyTimeRef.current = now;
        }
      }

      if (e.key === 'F2' || (e.key === '/' && (e.target as HTMLElement)?.tagName !== 'INPUT')) {
        e.preventDefault();
        onSwitchMobileTab('products');
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.altKey && e.key.toLowerCase() === 'c') {
        if (barcodeScannerEnabled) {
          e.preventDefault();
          onOpenCameraScanner();
        }
      } else if (e.key === 'F4' || (e.altKey && e.key.toLowerCase() === 'p')) {
        e.preventDefault();
        onSwitchMobileTab('cart');
        setTimeout(() => {
          cashInputRef.current?.focus();
          cashInputRef.current?.select();
        }, 40);
      } else if (e.key === 'F6') {
        if (parkedBillsEnabled) {
          e.preventDefault();
          onParkRef.current();
        }
      } else if (e.key === 'F8' || (e.altKey && e.key.toLowerCase() === 'v')) {
        e.preventDefault();
        if (cartLength > 0) onOpenVoidModal();
      } else if (e.key === 'F10') {
        e.preventDefault();
        onF10Ref.current();
      } else if (e.ctrlKey && e.key === 'Enter') {
        e.preventDefault();
        onExecuteRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    products,
    cartLength,
    findMobileUnitByImei,
    onAddMobileUnit,
    onAddProduct,
    barcodeScannerEnabled,
    parkedBillsEnabled,
    mobilesEnabled,
    productsEnabled,
    searchInputRef,
    cashInputRef,
    onSearchQueryChange,
    onSwitchMobileTab,
    onOpenCameraScanner,
    onOpenVoidModal,
  ]);
}
