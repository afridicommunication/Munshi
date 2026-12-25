import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { PackagePlus } from '../icons';
import { useApp } from '../../context/AppContext';
import { useFeature } from '../../hooks/useFeature';
import { canUserViewBranchFinancials } from '../../config/ownerPortal';
import { SupplierPayableLinkBox } from '../shared/SupplierPayableLinkBox';
import { formatLocalDate } from '../../lib/dateUtils';
import {
  computeWeightedAverageCost,
  evaluateSupplierUpfrontPayment,
} from '../../lib/financialEngine';
import {
  CashOutflowSource,
  ClosedShiftPostingMode,
  PaymentBreakdownPart,
  Product,
  SupplierPurchase,
} from '../../types';

export interface RestockProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
}

export const RestockProductModal: React.FC<RestockProductModalProps> = ({
  isOpen,
  onClose,
  product,
}) => {
  const {
    shelves,
    getProductStock,
    getProductShelves,
    restockProduct,
    recordSupplierPurchase,
    getClosedRegisterForDate,
    currentUser,
  } = useApp();

  const wholesalePackaging = useFeature('inventory.wholesale_packaging');
  const racksShelves = useFeature('inventory.racks_shelves');
  const dealersDirFeat = useFeature('dealers.directory');

  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const canViewCost =
    canViewFinancials &&
    (currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit);

  const [restockQty, setRestockQty] = useState<number>(0);
  const [restockShelfId, setRestockShelfId] = useState<string>('');
  const [restockNote, setRestockNote] = useState<string>('');
  const [restockUnitCost, setRestockUnitCost] = useState<string>('');
  const [restockSellingPrice, setRestockSellingPrice] = useState<string>('');
  const [restockDealerId, setRestockDealerId] = useState<string>('');
  const [restockBillTotal, setRestockBillTotal] = useState<string>('');
  const [restockIsCustomTotal, setRestockIsCustomTotal] = useState<boolean>(false);
  const [restockPaidNow, setRestockPaidNow] = useState<string>('');
  const [restockPaymentMethod, setRestockPaymentMethod] =
    useState<SupplierPurchase['paymentMethod']>('Cash');
  const [restockPaymentBreakdown, setRestockPaymentBreakdown] = useState<PaymentBreakdownPart[]>([]);
  const [restockCashSource, setRestockCashSource] = useState<CashOutflowSource>('drawer');
  const [restockClosedShiftMode, setRestockClosedShiftMode] =
    useState<ClosedShiftPostingMode | null>(null);
  const [restockError, setRestockError] = useState<string>('');

  const closedTodayRegister = getClosedRegisterForDate(formatLocalDate(new Date()));

  useEffect(() => {
    if (!isOpen || !product) return;
    const productShelves = getProductShelves(product.id);
    setRestockQty(0);
    setRestockShelfId(productShelves[0]?.shelfId || shelves[0]?.id || '');
    setRestockNote('');
    setRestockUnitCost(String(product.purchaseCost || 0));
    setRestockSellingPrice(String(product.sellingPrice || 0));
    setRestockDealerId('');
    setRestockBillTotal('');
    setRestockIsCustomTotal(false);
    setRestockPaidNow('');
    setRestockPaymentMethod('Cash');
    setRestockPaymentBreakdown([]);
    setRestockCashSource('drawer');
    setRestockClosedShiftMode(null);
    setRestockError('');
  }, [isOpen, product, getProductShelves, shelves]);

  const parsedRestockUnitCost = Math.max(0, Math.round(Number(restockUnitCost) || 0));
  const parsedRestockSellingPrice = Math.max(0, Math.round(Number(restockSellingPrice) || 0));
  const existingRestockQty = product ? getProductStock(product.id) : 0;

  const previewAvgCost =
    product && restockQty > 0
      ? computeWeightedAverageCost({
          existingQuantity: existingRestockQty,
          existingUnitCost: product.purchaseCost || 0,
          addedQuantity: restockQty,
          newUnitCost: parsedRestockUnitCost,
        })
      : product?.purchaseCost || 0;

  const suggestedRestockCost = product
    ? Math.max(0, Math.round(restockQty * parsedRestockUnitCost))
    : 0;
  const effectiveRestockTotal = restockIsCustomTotal
    ? Math.max(0, Math.round(Number(restockBillTotal) || 0))
    : suggestedRestockCost;

  const handleConfirmRestock = (e: React.FormEvent) => {
    e.preventDefault();
    setRestockError('');
    if (!product || restockQty <= 0) return;

    if (canViewCost && Number(restockUnitCost) < 0) {
      setRestockError('New lot buy cost cannot be negative.');
      return;
    }
    if (Number(restockSellingPrice) < 0) {
      setRestockError('Selling price cannot be negative.');
      return;
    }

    if (restockDealerId && effectiveRestockTotal <= 0) {
      setRestockError(
        'Enter Bill Total (PKR) to record on Shop Payable Khata, or clear the supplier link.'
      );
      return;
    }

    const restockEval = evaluateSupplierUpfrontPayment({
      totalAmount: effectiveRestockTotal,
      paidInput: restockPaidNow,
      paymentMethod: restockPaymentMethod,
      paymentBreakdown: restockPaymentBreakdown,
      cashSource: restockCashSource,
      hasClosedRegister: Boolean(closedTodayRegister),
      closedShiftMode: restockClosedShiftMode,
    });
    if (restockDealerId && effectiveRestockTotal > 0 && restockEval.validationError) {
      setRestockError(restockEval.validationError);
      return;
    }

    const res = restockProduct({
      productId: product.id,
      shelfId: restockShelfId,
      addedQuantity: restockQty,
      unitCost: canViewCost ? parsedRestockUnitCost : undefined,
      sellingPrice: parsedRestockSellingPrice,
      notes: restockNote.trim() || undefined,
    });
    if (res.success) {
      if (restockDealerId && effectiveRestockTotal > 0) {
        const purRes = recordSupplierPurchase({
          dealerId: restockDealerId,
          totalAmount: effectiveRestockTotal,
          initialPaid: restockEval.paidNum,
          paymentMethod: restockEval.effectiveMethod,
          paymentBreakdown:
            restockEval.paidNum > 0 && restockEval.effectiveMethod === 'Split'
              ? restockEval.splitParts
              : undefined,
          cashSource: restockEval.cashPortion > 0 ? restockCashSource : undefined,
          itemsSummary: `+${restockQty}x ${product.name}`,
          notes: restockNote.trim() || undefined,
          closedShiftMode:
            restockEval.affectsDrawerCash && closedTodayRegister
              ? restockClosedShiftMode || undefined
              : undefined,
        });
        if (!purRes.success) {
          setRestockError(
            purRes.error || 'Stock added, but could not record supplier payable balance.'
          );
          return;
        }
      }
      onClose();
    } else if (res.error) {
      setRestockError(res.error);
    }
  };

  return (
    <Modal
      isOpen={isOpen && !!product}
      onClose={onClose}
      title={product ? `Update Stock — ${product.name}` : 'Update Stock'}
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleConfirmRestock}
            disabled={!product || restockQty <= 0}
            leftIcon={<PackagePlus className="w-4 h-4" />}
          >
            Add +{restockQty}
          </Button>
        </>
      }
    >
      {product && (
        <form onSubmit={handleConfirmRestock} className="space-y-4">
          {restockError && (
            <div className="p-2.5 bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs rounded-lg font-medium">
              {restockError}
            </div>
          )}

          <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-xl flex items-center justify-between text-xs">
            <div>
              <div className="text-[#6b7280]">Current</div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#1b1f1c]">
                {existingRestockQty} pcs
              </div>
            </div>
            <div className="text-right">
              <div className="text-[#6b7280]">New Total</div>
              <div className="text-lg font-bold font-mono tabular-nums text-primary">
                {(existingRestockQty + (restockQty || 0)).toLocaleString()} pcs
              </div>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {(wholesalePackaging.enabled
              ? [10, 25, 50, 100, product.cartonPackSize || 50]
              : [5, 10, 25, 50, 100]
            )
              .filter((v, idx, arr) => arr.indexOf(v) === idx)
              .map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRestockQty(preset)}
                  className={`min-h-[40px] rounded-lg text-xs font-bold font-mono tabular-nums border transition-colors cursor-pointer ${
                    restockQty === preset
                      ? 'bg-primary text-white border-primary'
                      : 'bg-white text-[#1b1f1c] border-[#dde5dc] hover:bg-[#f2f5ef]'
                  }`}
                >
                  +{preset}
                </button>
              ))}
          </div>

          <div className={`grid grid-cols-1 ${racksShelves.enabled ? 'sm:grid-cols-2' : ''} gap-3`}>
            <div>
              <label className="block text-xs font-semibold text-[#4b5563] mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                value={restockQty || ''}
                onChange={(e) => setRestockQty(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="w-full h-10 px-3 text-sm font-bold font-mono tabular-nums bg-white border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {racksShelves.enabled && (
              <Select
                label="Rack"
                searchable
                searchPlaceholder="Search racks..."
                value={restockShelfId}
                onChange={(e) => setRestockShelfId(e.target.value)}
                options={shelves.map((s) => ({
                  label: `${s.shelfNumber} - ${s.name}`,
                  value: s.id,
                }))}
              />
            )}
          </div>

          <div className={`grid grid-cols-1 ${canViewCost ? 'sm:grid-cols-2' : ''} gap-3`}>
            {canViewCost && (
              <Input
                label="Buy Cost"
                type="number"
                min={0}
                value={restockUnitCost}
                onChange={(e) => setRestockUnitCost(e.target.value)}
                className="font-mono font-bold tabular-nums"
              />
            )}
            <Input
              label="Selling Price"
              type="number"
              min={0}
              value={restockSellingPrice}
              onChange={(e) => setRestockSellingPrice(e.target.value)}
              className="font-mono font-bold tabular-nums"
            />
          </div>

          {canViewCost &&
            restockQty > 0 &&
            parsedRestockUnitCost !== (product.purchaseCost || 0) && (
              <div className="p-2.5 bg-[#f2f5ef] border border-[#cde0cd] rounded-xl text-xs flex items-center justify-between font-semibold text-[#1b1f1c]">
                <span>New Average Cost</span>
                <span className="font-mono font-bold text-primary">
                  Rs. {previewAvgCost.toLocaleString()} / pc
                </span>
              </div>
            )}

          <div>
            <label className="block text-xs font-semibold text-[#4b5563] mb-1">Note</label>
            <input
              type="text"
              value={restockNote}
              onChange={(e) => setRestockNote(e.target.value)}
              placeholder="Optional note"
              className="w-full h-9 px-3 text-xs bg-white border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {dealersDirFeat.enabled && canViewFinancials && (
            <div className="pt-2 border-t border-[#dde5dc]">
              <SupplierPayableLinkBox
                dealerId={restockDealerId}
                onDealerIdChange={setRestockDealerId}
                totalAmount={restockBillTotal}
                onTotalAmountChange={(v) => {
                  setRestockIsCustomTotal(true);
                  setRestockBillTotal(v);
                }}
                isCustomTotal={restockIsCustomTotal}
                onResetCustomTotal={() => {
                  setRestockIsCustomTotal(false);
                  setRestockBillTotal('');
                }}
                suggestedTotal={suggestedRestockCost}
                paidNow={restockPaidNow}
                onPaidNowChange={setRestockPaidNow}
                paymentMethod={restockPaymentMethod}
                onPaymentMethodChange={setRestockPaymentMethod}
                paymentBreakdown={restockPaymentBreakdown}
                onPaymentBreakdownChange={setRestockPaymentBreakdown}
                cashSource={restockCashSource}
                onCashSourceChange={(val) => {
                  setRestockCashSource(val);
                  if (val === 'external') setRestockClosedShiftMode(null);
                }}
                closedShiftMode={restockClosedShiftMode}
                onClosedShiftModeChange={setRestockClosedShiftMode}
              />
            </div>
          )}
        </form>
      )}
    </Modal>
  );
};
