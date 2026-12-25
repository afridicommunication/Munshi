import React from 'react';
import type {
  BusinessSettings,
  Dealer,
  MobileUnitSpecSnapshot,
  Sale,
  SaleItem,
} from '../../types';
import type { SaleCustomerDisplay } from '../../lib/customerHelpers';
import { formatMobileSpecs } from '../../lib/mobileHelpers';
import { formatPaymentBreakdownShort, normalizePaymentBreakdown } from '../../lib/financialEngine';
import { resolveSaleItemTotal } from '../../lib/invoiceExport';
import { PtaBadge } from './PtaBadge';

interface SaleDocumentBodyProps {
  sale: Sale;
  dealer?: Dealer;
  customerInfo: SaleCustomerDisplay;
  currentDealerBalance: number;
  racksEnabled: boolean;
  resolveItemPhoneSpecs: (item: SaleItem) => MobileUnitSpecSnapshot[];
  totalLabel: 'Invoice Total:' | 'Receipt Total:';
  balanceDueLabel: 'Balance Due on Invoice:' | 'Balance Due on Receipt:';
}

export const SaleDocumentBody: React.FC<SaleDocumentBodyProps> = ({
  sale,
  dealer,
  customerInfo,
  currentDealerBalance,
  racksEnabled,
  resolveItemPhoneSpecs,
  totalLabel,
  balanceDueLabel,
}) => {
  const splitParts = normalizePaymentBreakdown(sale.paymentBreakdown);

  return (
    <>
      {/* Customer & Billing Details */}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 p-2.5 sm:p-4 bg-gray-50/80 border border-gray-200 rounded-md">
        <div className="space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            Bill To (Customer)
          </div>
          <div className="font-bold text-xs sm:text-sm text-gray-900 truncate">
            {customerInfo.primaryName}
          </div>
          <div className="text-gray-600 text-[10px] sm:text-[11px] truncate">
            {customerInfo.isWalkIn ? (
              <>
                {customerInfo.phone ? (
                  <span className="font-mono font-medium text-gray-800">{customerInfo.phone}</span>
                ) : (
                  <span>Walk-in Counter</span>
                )}
                {customerInfo.subtitle && customerInfo.phone ? ` • ${customerInfo.subtitle}` : ''}
              </>
            ) : (
              <>
                {dealer?.contactPerson ? `${dealer.contactPerson} • ` : ''}
                <span className="font-mono">{customerInfo.phone || 'Registered Dealer'}</span>
              </>
            )}
          </div>
          {!customerInfo.isWalkIn && dealer?.address && (
            <div className="text-gray-600 text-[10px] sm:text-[11px] truncate">{dealer.address}</div>
          )}
        </div>

        <div className="text-right space-y-0.5 sm:space-y-1 min-w-0">
          <div className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-wider">
            Payment Method / Terms
          </div>
          <div className="font-semibold text-xs sm:text-sm text-gray-900 capitalize truncate">
            {formatPaymentBreakdownShort(sale.paymentMethod, sale.paymentBreakdown)}
          </div>
          {(!customerInfo.isWalkIn || currentDealerBalance > 0) && (
            <div className="text-[10px] sm:text-[11px] text-gray-600">
              Overall Account Balance:{' '}
              <span className="font-mono font-bold text-gray-900 whitespace-nowrap">
                Rs. {(currentDealerBalance ?? 0).toLocaleString()}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto w-full border border-gray-200 rounded-md">
        <table className="w-full text-left border-collapse min-w-[340px] sm:min-w-full">
          <thead>
            <tr className="border-b border-gray-200 text-[9px] sm:text-[10px] font-bold text-gray-700 uppercase tracking-wider bg-gray-100/80">
              <th className="py-1.5 px-2 sm:py-2.5 sm:px-3 w-6 sm:w-8 text-center text-gray-500 font-mono">
                #
              </th>
              <th className="py-1.5 px-2 sm:py-2.5 sm:px-3">Item Description</th>
              {racksEnabled && <th className="py-1.5 px-1.5 sm:py-2.5 sm:px-3">Rack</th>}
              <th className="py-1.5 px-1.5 sm:py-2.5 sm:px-3 text-right">Qty</th>
              <th className="py-1.5 px-2 sm:py-2.5 sm:px-3 text-right">Unit Price</th>
              <th className="py-1.5 px-2 sm:py-2.5 sm:px-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {sale.items.map((item, idx) => {
              const specs = resolveItemPhoneSpecs(item);
              return (
                <tr key={item.id} className="text-[10px] sm:text-xs hover:bg-gray-50/50">
                  <td className="py-1.5 px-2 sm:py-2.5 sm:px-3 text-center text-gray-500 font-mono">
                    {idx + 1}
                  </td>
                  <td className="py-1.5 px-2 sm:py-2.5 sm:px-3">
                    <div className="font-semibold text-gray-900">{item.productName}</div>
                    {specs.length > 0 ? (
                      <div className="mt-0.5 space-y-0.5">
                        {specs.map((spec) => {
                          const specStr = formatMobileSpecs(spec, { includePta: false });
                          return (
                            <div
                              key={spec.unitId}
                              className="text-[9px] sm:text-[10px] text-gray-700 font-mono tabular-nums flex flex-wrap items-center gap-1"
                            >
                              <span>
                                IMEI: <span className="font-bold text-gray-900">{spec.imei}</span>
                              </span>
                              <span className="font-sans text-gray-500">
                                ({specStr ? `${specStr} · ` : ''}
                              </span>
                              <PtaBadge status={spec.ptaStatus} imgClassName="h-3 w-auto" />
                              <span className="font-sans text-gray-500">
                                {spec.lotNumber ? ` · ${spec.lotNumber}` : ''})
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      item.sku && (
                        <div className="text-[9px] sm:text-[10px] text-gray-500 font-mono">
                          {item.sku}
                        </div>
                      )
                    )}
                  </td>
                  {racksEnabled && (
                    <td className="py-1.5 px-1.5 sm:py-2.5 sm:px-3 font-mono text-gray-600 text-[9px] sm:text-[11px] whitespace-nowrap">
                      {item.shelfNumber || '-'}
                    </td>
                  )}
                  <td className="py-1.5 px-1.5 sm:py-2.5 sm:px-3 text-right font-medium text-gray-900 whitespace-nowrap">
                    {item.quantity}
                  </td>
                  <td className="py-1.5 px-2 sm:py-2.5 sm:px-3 text-right text-gray-700 font-mono whitespace-nowrap">
                    Rs. {(item.unitPrice ?? 0).toLocaleString()}
                  </td>
                  <td className="py-1.5 px-2 sm:py-2.5 sm:px-3 text-right font-bold text-gray-900 font-mono whitespace-nowrap">
                    Rs. {resolveSaleItemTotal(item).toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Financial Summary */}
      <div className="flex justify-end pt-1 sm:pt-2 border-t border-gray-200">
        <div className="w-56 sm:w-72 space-y-1 sm:space-y-1.5 text-[11px] sm:text-xs">
          <div className="flex justify-between text-gray-600">
            <span>Subtotal:</span>
            <span className="font-semibold text-gray-900 font-mono">
              Rs. {(sale.subtotal ?? 0).toLocaleString()}
            </span>
          </div>
          {(sale.discount ?? 0) > 0 && (
            <div className="flex justify-between text-gray-600">
              <span>Discount Applied:</span>
              <span className="font-semibold text-gray-900 font-mono">
                -Rs. {(sale.discount ?? 0).toLocaleString()}
              </span>
            </div>
          )}
          <div className="flex justify-between text-xs sm:text-sm font-bold text-gray-900 pt-1.5 sm:pt-2 border-t border-gray-300">
            <span>{totalLabel}</span>
            <span className="font-mono text-sm sm:text-base font-extrabold text-gray-900">
              Rs. {(sale.total ?? 0).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between text-gray-700 text-[10px] sm:text-xs">
            <span>Paid ({formatPaymentBreakdownShort(sale.paymentMethod, sale.paymentBreakdown)}):</span>
            <span className="font-mono font-medium text-gray-900">
              Rs. {(sale.amountPaid ?? 0).toLocaleString()}
            </span>
          </div>
          {splitParts.length >= 2 && (
            <div className="pl-2 space-y-0.5 border-l-2 border-gray-200 text-[9px] sm:text-[11px] text-gray-600">
              {splitParts.map((part, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span>
                    {part.paymentMethod}
                    {part.referenceNumber ? ` (${part.referenceNumber})` : ''}:
                  </span>
                  <span className="font-mono font-medium text-gray-800 whitespace-nowrap">
                    Rs. {(part.amount ?? 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-between text-gray-900 font-bold text-[10px] sm:text-xs pt-1 sm:pt-1.5 border-t border-gray-200">
            <span>{balanceDueLabel}</span>
            <span className="font-mono font-bold text-gray-900">
              Rs. {(sale.outstandingAmount ?? 0).toLocaleString()}
            </span>
          </div>
        </div>
      </div>
    </>
  );
};

interface DocumentTermsFooterProps {
  businessSettings: BusinessSettings;
  signatureLabel?: string;
}

export const DocumentTermsFooter: React.FC<DocumentTermsFooterProps> = ({
  businessSettings,
  signatureLabel = 'Authorized Signature',
}) => {
  const termsLines = (businessSettings.termsConditions || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="pt-3 sm:pt-6 border-t border-gray-200 grid grid-cols-2 gap-2 sm:gap-6 text-[8px] sm:text-[10px] text-gray-600">
      <div className="space-y-0.5">
        {(termsLines.length > 0 || businessSettings.invoiceFooterText) && (
          <>
            {termsLines.length > 0 && (
              <>
                <div className="font-bold uppercase tracking-wider text-gray-800 mb-0.5 sm:mb-1">
                  Terms &amp; Conditions
                </div>
                {termsLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </>
            )}
            {businessSettings.invoiceFooterText && (
              <p className="pt-1 font-medium text-gray-500">{businessSettings.invoiceFooterText}</p>
            )}
          </>
        )}
      </div>
      <div className="text-right flex flex-col justify-end items-end">
        <div className="h-7 sm:h-10 border-b border-gray-400 w-28 sm:w-44 ml-auto" />
        <span className="mt-1 font-semibold uppercase tracking-wider text-[8px] sm:text-[9px] text-gray-700">
          {signatureLabel}
        </span>
      </div>
    </div>
  );
};
