import React, { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Sale, SaleItem, MobileUnitSpecSnapshot } from '../../types';
import { useApp } from '../../context/AppContext';
import { Printer, MessageSquare, Download } from '../icons';
import { BRAND_CONFIG } from '../../config/brand';
import { useFeature } from '../../hooks/useFeature';
import { formatWhatsAppPhone, getSaleCustomerDisplay } from '../../lib/customerHelpers';
import { DocumentTermsFooter, SaleDocumentBody } from '../shared/SaleDocumentSections';
import { playAppleSound } from '../../lib/soundEngine';
import {
  buildSaleWhatsAppUrl,
  copyPngBlobToClipboard,
  renderSaleDocumentToBlob,
  triggerBlobDownload,
} from '../../lib/invoiceExport';

export interface PrintInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  sale: Sale | null;
}

export const PrintInvoiceModal: React.FC<PrintInvoiceModalProps> = ({ isOpen, onClose, sale }) => {
  const { businessSettings, activeShop, dealers, mobileUnits = [], getDealerBalance, showToast } =
    useApp();
  const racksFeat = useFeature('inventory.racks_shelves');
  const [isExporting, setIsExporting] = useState(false);

  if (!sale) return null;

  const tenantLogoUrl = businessSettings.logoUrl || activeShop?.logoUrl || '';

  const dealer = dealers.find((d) => d.id === sale.dealerId);
  const customerInfo = getSaleCustomerDisplay(sale, dealer);
  const currentDealerBalance = dealer ? getDealerBalance(dealer.id) : 0;
  const whatsappPhone = formatWhatsAppPhone(customerInfo.phone);

  const resolveItemPhoneSpecs = (item: SaleItem): MobileUnitSpecSnapshot[] => {
    if (item.imeis && item.imeis.length > 0) return item.imeis;
    if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
      return item.mobileUnitIds
        .map((uid) => mobileUnits.find((u) => u.id === uid))
        .filter((u): u is NonNullable<typeof u> => Boolean(u))
        .map((u) => ({
          unitId: u.id,
          imei: u.imei,
          storage: u.storage,
          color: u.color,
          batteryHealth: u.batteryHealth,
          ptaStatus: u.ptaStatus,
          lotNumber: u.lotNumber,
        }));
    }
    return mobileUnits
      .filter((u) => u.soldSaleId === sale.id && u.productId === item.productId)
      .map((u) => ({
        unitId: u.id,
        imei: u.imei,
        storage: u.storage,
        color: u.color,
        batteryHealth: u.batteryHealth,
        ptaStatus: u.ptaStatus,
        lotNumber: u.lotNumber,
      }));
  };

  const handlePrint = () => {
    playAppleSound('print');
    window.print();
  };

  const handleDownloadInvoice = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const blob = await renderSaleDocumentToBlob({
        sale,
        businessSettings,
        tenantLogoUrl: tenantLogoUrl || BRAND_CONFIG.logoPrimaryBg,
        customerInfo,
        currentDealerBalance,
        documentLabel: 'COMMERCIAL INVOICE',
        resolveItemPhoneSpecs,
      });
      if (blob) {
        triggerBlobDownload(blob, `Invoice-${sale.invoiceNumber}.png`);
        showToast({
          type: 'success',
          title: 'Invoice Downloaded',
          description: `Saved Invoice-${sale.invoiceNumber}.png`,
        });
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (isExporting) return;
    const waUrl = buildSaleWhatsAppUrl({
      sale,
      businessSettings,
      customerInfo,
      whatsappPhone,
      currentDealerBalance,
      resolveItemPhoneSpecs,
    });
    const waWin = window.open('about:blank', '_blank');
    if (waWin) {
      waWin.opener = null;
    }

    setIsExporting(true);
    try {
      const blob = await renderSaleDocumentToBlob({
        sale,
        businessSettings,
        tenantLogoUrl: tenantLogoUrl || BRAND_CONFIG.logoPrimaryBg,
        customerInfo,
        currentDealerBalance,
        documentLabel: 'COMMERCIAL INVOICE',
        resolveItemPhoneSpecs,
      });
      let copied = false;
      if (blob) {
        triggerBlobDownload(blob, `Invoice-${sale.invoiceNumber}.png`);
        copied = await copyPngBlobToClipboard(blob);
      }
      if (waWin && !waWin.closed) {
        waWin.location.href = waUrl;
      } else {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
      showToast({
        type: 'success',
        title: whatsappPhone ? 'Opening Customer WhatsApp' : 'Invoice Downloaded',
        description: copied
          ? `Downloaded Invoice-${sale.invoiceNumber}.png & copied to clipboard — press Ctrl+V or attach in WhatsApp.`
          : `Downloaded Invoice-${sale.invoiceNumber}.png — attach it in the WhatsApp chat.`,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Sales Invoice — ${sale.invoiceNumber}`}
      maxWidth="2xl"
      bodyClassName="p-2 sm:p-6 overflow-y-auto flex-1 bg-gray-100/40"
      footer={
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between w-full gap-2 sm:gap-3">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                void handleShareWhatsApp();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors flex-1 sm:flex-none cursor-pointer disabled:opacity-60"
            >
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <span>{isExporting ? 'Preparing...' : 'Share on WhatsApp'}</span>
            </button>
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                void handleDownloadInvoice();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 bg-white text-gray-700 hover:text-gray-900 hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>Download</span>
            </button>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={onClose}
              className="border-gray-300 text-gray-700 flex-1 sm:flex-none justify-center"
            >
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handlePrint}
              leftIcon={<Printer className="w-4 h-4" />}
              className="flex-1 sm:flex-none justify-center"
            >
              Print Invoice
            </Button>
          </div>
        </div>
      }
    >
      <div
        id="printable-invoice"
        className="p-3 sm:p-8 bg-white border border-gray-200 rounded-lg text-xs space-y-3.5 sm:space-y-6 text-gray-900 font-sans shadow-xs"
      >
        {/* Invoice Header */}
        <div className="flex items-start justify-between gap-2 sm:gap-4 border-b border-gray-200 pb-3 sm:pb-5">
          <div className="space-y-0.5 sm:space-y-1 min-w-0 pr-2">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-md overflow-hidden shrink-0 flex items-center justify-center border border-gray-200 bg-white">
                <img
                  src={tenantLogoUrl || BRAND_CONFIG.logoPrimaryBg}
                  alt={businessSettings.businessName || BRAND_CONFIG.name}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${tenantLogoUrl ? 'object-contain p-0.5' : 'object-cover'}`}
                />
              </div>
              <h2 className="text-xs sm:text-base font-bold tracking-tight text-gray-900 uppercase truncate">
                {businessSettings.businessName}
              </h2>
            </div>
            <p className="text-gray-600 text-[10px] sm:text-[11px] leading-tight sm:leading-relaxed line-clamp-2 sm:line-clamp-none">
              {businessSettings.address}
            </p>
            <p className="text-gray-600 text-[10px] sm:text-[11px]">
              Phone: <span className="font-medium text-gray-800">{businessSettings.phone}</span>
              {businessSettings.taxNumber && (
                <span className="hidden sm:inline"> • NTN / STRN: <span className="font-mono text-gray-800">{businessSettings.taxNumber}</span></span>
              )}
            </p>
          </div>

          <div className="text-right space-y-0.5 sm:space-y-1 shrink-0">
            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider sm:tracking-widest text-gray-400 block">
              Commercial Invoice
            </span>
            <div className="text-xs sm:text-lg font-bold font-mono text-gray-900 tracking-tight whitespace-nowrap">
              {sale.invoiceNumber}
            </div>
            <div className="text-gray-600 text-[10px] sm:text-[11px]">
              Date: <span className="font-semibold text-gray-800">{sale.createdAt}</span>
            </div>
            <div className="text-gray-600 text-[10px] sm:text-[11px]">
              Cashier: <span className="font-semibold text-gray-800">{sale.employeeName || 'Staff'}</span>
            </div>
            {sale.isReversed && (
              <div className="inline-block px-1.5 py-0.5 bg-gray-100 text-gray-800 border border-gray-300 font-bold rounded text-[9px] tracking-wider uppercase mt-0.5">
                VOID / REVERSED
              </div>
            )}
          </div>
        </div>

        <SaleDocumentBody
          sale={sale}
          dealer={dealer}
          customerInfo={customerInfo}
          currentDealerBalance={currentDealerBalance}
          racksEnabled={racksFeat.enabled}
          resolveItemPhoneSpecs={resolveItemPhoneSpecs}
          totalLabel="Invoice Total:"
          balanceDueLabel="Balance Due on Invoice:"
        />

        <DocumentTermsFooter
          businessSettings={businessSettings}
          signatureLabel="Authorized Signature & Stamp"
        />
      </div>
    </Modal>
  );
};
