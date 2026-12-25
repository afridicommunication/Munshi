import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Printer, CheckCircle2, MessageSquare, Download, Settings, RefreshCw } from '../icons';
import { Sale, Dealer, SaleItem, MobileUnitSpecSnapshot } from '../../types';
import { useApp } from '../../context/AppContext';
import { BRAND_CONFIG } from '../../config/brand';
import { useFeature } from '../../hooks/useFeature';
import { LockBadge } from '../shared/FeatureGate';
import {
  enqueueAndFireThermalReceipt,
  fetchThermalPrinters,
  flushPendingThermalPrintJobs,
  getDefaultThermalSettings,
  loadThermalPrinterSettings,
  LocalPrinterDevice,
  saveThermalPrinterSettings,
  ThermalPrinterSettings,
} from '../../lib/thermalPrinterBridge';
import { formatWhatsAppPhone, getSaleCustomerDisplay } from '../../lib/customerHelpers';
import { DocumentTermsFooter, SaleDocumentBody } from '../shared/SaleDocumentSections';
import { playAppleSound } from '../../lib/soundEngine';
import {
  buildSaleWhatsAppUrl,
  copyPngBlobToClipboard,
  renderSaleDocumentToBlob,
  renderStatementDocumentToBlob,
  triggerBlobDownload,
} from '../../lib/invoiceExport';

export interface ReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  sale?: Sale | null;
  dealer?: Dealer | null;
  type?: 'receipt' | 'statement' | string;
  autoPrint?: boolean;
  autoThermalPrint?: boolean;
  statementData?: {
    dealerName?: string;
    contactPerson?: string;
    phone?: string;
    address?: string;
    balance?: number;
    totalPurchases?: number;
    totalPaid?: number;
    dealer?: Dealer;
    mode?: 'receivable' | 'payable';
    entries?: Array<{
      date?: string;
      referenceNumber?: string;
      ref?: string;
      description?: string;
      desc?: string;
      debit?: number;
      credit?: number;
      balance?: number;
      balanceAfter?: number;
    }>;
  } | null;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  isOpen,
  onClose,
  sale,
  dealer,
  autoPrint = false,
  autoThermalPrint = false,
  statementData,
}) => {
  const { businessSettings, activeShop, dealers, mobileUnits = [], getDealerBalance, showToast } =
    useApp();
  const racksFeat = useFeature('inventory.racks_shelves');
  const thermalFeat = useFeature('pos.thermal_printer');
  const [isExporting, setIsExporting] = React.useState(false);
  const [isThermalPrinting, setIsThermalPrinting] = React.useState(false);
  const [showThermalSetup, setShowThermalSetup] = React.useState(false);
  const [thermalSettings, setThermalSettings] = React.useState<ThermalPrinterSettings>(
    getDefaultThermalSettings
  );
  const [localPrinters, setLocalPrinters] = React.useState<LocalPrinterDevice[]>([]);
  const hasAutoPrintedRef = React.useRef<string | null>(null);
  const hasAutoThermalRef = React.useRef<string | null>(null);
  const openedAtRef = React.useRef<number>(0);
  const shopScope = activeShop?.shopId || 'default';

  React.useEffect(() => {
    if (!isOpen || !thermalFeat.enabled) return;
    let cancelled = false;
    void loadThermalPrinterSettings(shopScope).then((cfg) => {
      if (!cancelled) setThermalSettings(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, thermalFeat.enabled, shopScope]);

  const refreshThermalDevices = React.useCallback(
    async (serviceUrl: string) => {
      const devices = await fetchThermalPrinters(serviceUrl);
      if (devices.ok) {
        setLocalPrinters(devices.printers);
      }
    },
    []
  );

  React.useEffect(() => {
    if (!showThermalSetup || !thermalFeat.enabled) return;
    void refreshThermalDevices(thermalSettings.serviceUrl);
  }, [showThermalSetup, thermalFeat.enabled, thermalSettings.serviceUrl, refreshThermalDevices]);

  React.useEffect(() => {
    if (!isOpen) {
      hasAutoPrintedRef.current = null;
      openedAtRef.current = 0;
      return;
    }
    openedAtRef.current = Date.now();
    if (autoPrint && sale && hasAutoPrintedRef.current !== sale.id) {
      hasAutoPrintedRef.current = sale.id;
      const timer = setTimeout(() => {
        playAppleSound('print');
        window.print();
      }, 140);
      return () => clearTimeout(timer);
    }
  }, [isOpen, autoPrint, sale]);

  const tenantLogoUrl = businessSettings.logoUrl || activeShop?.logoUrl || '';
  const targetDealer =
    dealer ||
    statementData?.dealer ||
    (sale ? dealers.find((d) => d.id === sale.dealerId) : null);
  const currentDealerBalance = targetDealer ? getDealerBalance(targetDealer.id) : 0;
  const saleCustomerInfo = sale ? getSaleCustomerDisplay(sale, targetDealer) : null;
  const saleWhatsAppPhone = saleCustomerInfo ? formatWhatsAppPhone(saleCustomerInfo.phone) : '';

  const resolveItemPhoneSpecs = (item: SaleItem, currentSale: Sale): MobileUnitSpecSnapshot[] => {
    if (item.imeis && item.imeis.length > 0) {
      return item.imeis.map((spec) => {
        const live = mobileUnits.find((u) => u.id === spec.unitId || u.imei === spec.imei);
        return {
          unitId: spec.unitId,
          imei: spec.imei,
          phoneType: spec.phoneType || live?.phoneType,
          brandName: spec.brandName || live?.brandName,
          storage: spec.storage || live?.storage || '',
          color: spec.color || live?.color || '',
          batteryHealth: spec.batteryHealth ?? live?.batteryHealth ?? null,
          ptaStatus: spec.ptaStatus || live?.ptaStatus || 'Non-PTA',
          lotNumber: spec.lotNumber || live?.lotNumber || '',
        };
      });
    }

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

    const linkedUnits = mobileUnits.filter(
      (u) => u.soldSaleId === currentSale.id && u.productId === item.productId
    );
    if (linkedUnits.length > 0) {
      return linkedUnits.map((u) => ({
        unitId: u.id,
        imei: u.imei,
        storage: u.storage,
        color: u.color,
        batteryHealth: u.batteryHealth,
        ptaStatus: u.ptaStatus,
        lotNumber: u.lotNumber,
      }));
    }

    return [];
  };

  const handleThermalPrint = React.useCallback(
    async (isAuto = false) => {
      if (!sale || !saleCustomerInfo || isThermalPrinting) return;
      setIsThermalPrinting(true);
      try {
        playAppleSound('print');
        const res = await enqueueAndFireThermalReceipt({
          shopScope,
          sale,
          businessSettings,
          customerInfo: saleCustomerInfo,
          currentDealerBalance,
          resolveItemPhoneSpecs: (it) => resolveItemPhoneSpecs(it, sale),
          isReprint: false,
        });
        if (res.ok) {
          showToast({
            type: 'success',
            title: 'Thermal Receipt Printed',
            description: `Sent ${sale.invoiceNumber} to ${res.printerName} (${thermalSettings.paperWidthMm}mm)`,
          });
          void flushPendingThermalPrintJobs(shopScope);
        } else if (!isAuto) {
          showToast({
            type: 'warning',
            title: 'Saved in IndexedDB Print Queue',
            description:
              res.error ||
              'Local Printer Service (127.0.0.1:8082) is offline. Start Printer Service and retry.',
          });
        }
      } finally {
        setIsThermalPrinting(false);
      }
    },
    [
      sale,
      saleCustomerInfo,
      isThermalPrinting,
      shopScope,
      businessSettings,
      currentDealerBalance,
      thermalSettings.paperWidthMm,
      showToast,
    ]
  );

  React.useEffect(() => {
    if (!isOpen) {
      hasAutoThermalRef.current = null;
      return;
    }
    if (
      thermalFeat.enabled &&
      (autoThermalPrint || thermalSettings.autoPrintOnSale) &&
      sale &&
      !statementData &&
      hasAutoThermalRef.current !== sale.id
    ) {
      hasAutoThermalRef.current = sale.id;
      void handleThermalPrint(!autoThermalPrint);
    }
  }, [isOpen, thermalFeat.enabled, autoThermalPrint, thermalSettings.autoPrintOnSale, sale, statementData, handleThermalPrint]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleModalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        e.stopPropagation();
        playAppleSound('print');
        window.print();
        onClose();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey || e.altKey) &&
        e.key.toLowerCase() === 't' &&
        thermalFeat.enabled &&
        !statementData &&
        sale
      ) {
        e.preventDefault();
        e.stopPropagation();
        void handleThermalPrint(false);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter' && !e.repeat) {
        if (Date.now() - openedAtRef.current < 450) {
          return;
        }
        e.preventDefault();
        playAppleSound('print');
        window.print();
        onClose();
      }
    };
    window.addEventListener('keydown', handleModalKey, true);
    return () => window.removeEventListener('keydown', handleModalKey, true);
  }, [isOpen, onClose, thermalFeat.enabled, statementData, sale, handleThermalPrint]);

  const handlePrintAndClose = () => {
    playAppleSound('print');
    window.print();
    onClose();
  };

  const isStatement = Boolean(statementData);

  const exportDocumentBlob = async (): Promise<{ blob: Blob | null; filename: string }> => {
    if (isStatement && statementData) {
      const name = statementData.dealerName || targetDealer?.businessName || 'Dealer';
      const blob = await renderStatementDocumentToBlob({
        businessSettings,
        tenantLogoUrl: tenantLogoUrl || BRAND_CONFIG.logoPrimaryBg,
        dealerName: name,
        contactPerson: statementData.contactPerson || targetDealer?.contactPerson,
        phone: statementData.phone || targetDealer?.phone,
        address: statementData.address || targetDealer?.address,
        totalPurchases: statementData.totalPurchases ?? 0,
        totalPaid: statementData.totalPaid ?? 0,
        balance: statementData.balance ?? 0,
        mode: statementData.mode,
        entries: statementData.entries || [],
      });
      return {
        blob,
        filename: `Statement-${name.replace(/[^a-zA-Z0-9_-]+/g, '-')}.png`,
      };
    }
    if (sale && saleCustomerInfo) {
      const blob = await renderSaleDocumentToBlob({
        sale,
        businessSettings,
        tenantLogoUrl: tenantLogoUrl || BRAND_CONFIG.logoPrimaryBg,
        customerInfo: saleCustomerInfo,
        currentDealerBalance,
        documentLabel: 'SALES RECEIPT',
        resolveItemPhoneSpecs: (it) => resolveItemPhoneSpecs(it, sale),
      });
      return { blob, filename: `Receipt-${sale.invoiceNumber}.png` };
    }
    return { blob: null, filename: 'Receipt.png' };
  };

  const handleDownloadReceipt = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { blob, filename } = await exportDocumentBlob();
      if (blob) {
        triggerBlobDownload(blob, filename);
        showToast({
          type: 'success',
          title: isStatement ? 'Statement Downloaded' : 'Receipt Downloaded',
          description: `Saved ${filename}`,
        });
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (isExporting) return;
    let waUrl = '';
    if (!isStatement && sale && saleCustomerInfo) {
      waUrl = buildSaleWhatsAppUrl({
        sale,
        businessSettings,
        customerInfo: saleCustomerInfo,
        whatsappPhone: saleWhatsAppPhone,
        currentDealerBalance,
        resolveItemPhoneSpecs: (it) => resolveItemPhoneSpecs(it, sale),
      });
    } else if (isStatement && statementData) {
      const dealerPhone = formatWhatsAppPhone(
        targetDealer?.whatsapp || targetDealer?.phone || statementData.phone
      );
      const name = statementData.dealerName || targetDealer?.businessName || 'Dealer';
      const isPayableStmt = statementData.mode === 'payable';
      const msg =
        `*${isPayableStmt ? 'PAYABLE ACCOUNT STATEMENT' : 'ACCOUNT STATEMENT'}*\n` +
        `From: ${businessSettings.businessName}\n` +
        `Account: ${name}\n` +
        `${isPayableStmt ? 'Total Stock Taken' : 'Total Billed & Loans'}: Rs. ${(statementData.totalPurchases ?? 0).toLocaleString()}\n` +
        `${isPayableStmt ? 'Total Paid to Shop' : 'Total Paid'}: Rs. ${(statementData.totalPaid ?? 0).toLocaleString()}\n` +
        `*${isPayableStmt ? 'Remaining Balance Owed' : 'Current Balance Due'}: Rs. ${(statementData.balance ?? 0).toLocaleString()}*\n\n` +
        `${businessSettings.invoiceFooterText || 'Thank you for your business!'}`;
      waUrl = dealerPhone
        ? `https://wa.me/${dealerPhone}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    }
    if (!waUrl) return;

    const waWin = window.open('about:blank', '_blank');
    if (waWin) {
      waWin.opener = null;
    }

    setIsExporting(true);
    try {
      const { blob, filename } = await exportDocumentBlob();
      let copied = false;
      if (blob) {
        triggerBlobDownload(blob, filename);
        copied = await copyPngBlobToClipboard(blob);
      }
      if (waWin && !waWin.closed) {
        waWin.location.href = waUrl;
      } else {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
      showToast({
        type: 'success',
        title: 'Downloaded & Opening WhatsApp',
        description: copied
          ? `Saved ${filename} & copied to clipboard — paste or attach in WhatsApp.`
          : `Saved ${filename} — attach it directly in the WhatsApp chat.`,
      });
    } finally {
      setIsExporting(false);
    }
  };
  const title = isStatement
    ? 'Account Statement (A4)'
    : `Sales Receipt — ${sale?.invoiceNumber || ''}`;
  const subtitle = isStatement
    ? 'Review and print the A4 dealer ledger statement.'
    : 'Review and print the A4 sales receipt.';

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:p-0 print:static print:block">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs no-print"
          onClick={onClose}
        />

        {/* Modal Window Container */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="relative w-full max-w-3xl bg-white border border-[#dde5dc] rounded-2xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-[94vh] print:max-h-none print:max-w-none print:border-none print:shadow-none print:rounded-none"
        >
          {/* Modal Header */}
          <div className="flex items-start justify-between p-4 sm:p-5 border-b border-[#e5e7eb] bg-white shrink-0 no-print">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full border border-primary text-primary flex items-center justify-center shrink-0 mt-0.5 bg-primary-light">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111827] font-['IBM_Plex_Sans'] leading-tight">
                  {title}
                </h3>
                <p className="text-xs text-[#6b7280] mt-0.5 font-['Inter']">{subtitle}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-[#6b7280] hover:text-[#111827] hover:bg-[#f3f4f6] p-1.5 rounded-lg transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* A4 Document Body */}
          <div className="p-2 sm:p-6 bg-gray-100/60 overflow-y-auto flex-1 print:p-0 print:bg-white print:overflow-visible">
            <div
              id="printable-receipt-card"
              className="p-3 sm:p-8 bg-white border border-gray-200 rounded-lg text-xs space-y-3.5 sm:space-y-6 text-gray-900 font-sans shadow-xs print:border-none print:shadow-none print:p-0 print:rounded-none"
            >
              {/* A4 Header (Matches Commercial Invoice Template) */}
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
                    {(businessSettings.taxNumber || businessSettings.ntn) && (
                      <span className="hidden sm:inline">
                        {' '}
                        • NTN / STRN:{' '}
                        <span className="font-mono text-gray-800">
                          {businessSettings.taxNumber || businessSettings.ntn}
                        </span>
                      </span>
                    )}
                  </p>
                </div>

                <div className="text-right space-y-0.5 sm:space-y-1 shrink-0">
                  <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider sm:tracking-widest text-gray-400 block">
                    {isStatement ? 'Statement of Account' : 'Sales Receipt'}
                  </span>
                  <div className="text-xs sm:text-lg font-bold font-mono text-gray-900 tracking-tight whitespace-nowrap">
                    {isStatement
                      ? `STMT-${new Date().toISOString().slice(0, 10)}`
                      : sale?.invoiceNumber}
                  </div>
                  <div className="text-gray-600 text-[10px] sm:text-[11px]">
                    Date:{' '}
                    <span className="font-semibold text-gray-800">
                      {isStatement ? new Date().toLocaleDateString('en-GB') : sale?.createdAt}
                    </span>
                  </div>
                  {!isStatement && sale && (
                    <div className="text-gray-600 text-[10px] sm:text-[11px]">
                      Cashier:{' '}
                      <span className="font-semibold text-gray-800">
                        {sale.employeeName || 'Staff'}
                      </span>
                    </div>
                  )}
                  {!isStatement && sale?.isReversed && (
                    <div className="inline-block px-1.5 py-0.5 bg-gray-100 text-gray-800 border border-gray-300 font-bold rounded text-[9px] tracking-wider uppercase mt-0.5">
                      VOID / REVERSED
                    </div>
                  )}
                </div>
              </div>

              {isStatement && statementData ? (
                <>
                  {/* Dealer Statement Info Box */}
                  <div className="grid grid-cols-2 gap-2 sm:gap-4 p-2.5 sm:p-4 bg-gray-50/80 border border-gray-200 rounded-md">
                    <div className="space-y-0.5 sm:space-y-1 min-w-0">
                      <div className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                        Account Holder (Dealer)
                      </div>
                      <div className="font-bold text-xs sm:text-sm text-gray-900 truncate">
                        {statementData.dealerName || statementData.dealer?.businessName || 'Dealer'}
                      </div>
                      <div className="text-gray-600 text-[10px] sm:text-[11px] truncate font-mono">
                        {statementData.phone || statementData.dealer?.phone || 'N/A'}
                      </div>
                      {(statementData.address || statementData.dealer?.address) && (
                        <div className="text-gray-600 text-[10px] sm:text-[11px] truncate">
                          {statementData.address || statementData.dealer?.address}
                        </div>
                      )}
                    </div>
                    <div className="text-right space-y-0.5 sm:space-y-1 min-w-0">
                      <div className="text-[9px] sm:text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                        {statementData.mode === 'payable'
                          ? 'Remaining Balance Owed'
                          : 'Current Net Balance Due'}
                      </div>
                      <div className="text-sm sm:text-lg font-extrabold font-mono text-gray-900">
                        Rs. {(statementData.balance ?? 0).toLocaleString()}
                      </div>
                      <div className="text-[10px] sm:text-[11px] text-gray-600">
                        {statementData.mode === 'payable' ? 'Total Taken:' : 'Total Billed:'}{' '}
                        <span className="font-mono font-semibold text-gray-900">
                          Rs. {(statementData.totalPurchases ?? 0).toLocaleString()}
                        </span>
                        {statementData.mode === 'payable' && (
                          <>
                            {' · Paid: '}
                            <span className="font-mono font-semibold text-emerald-700">
                              Rs. {(statementData.totalPaid ?? 0).toLocaleString()}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Statement Ledger Table */}
                  <div className="overflow-x-auto w-full border border-gray-200 rounded-md">
                    <table className="w-full text-left border-collapse min-w-[420px] sm:min-w-full">
                      <thead>
                        <tr className="border-b border-gray-200 text-[9px] sm:text-[10px] font-bold text-gray-700 uppercase tracking-wider bg-gray-100/80">
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Ref #</th>
                          <th className="py-2 px-3">Description</th>
                          <th className="py-2 px-3 text-right">Debit</th>
                          <th className="py-2 px-3 text-right">Credit</th>
                          <th className="py-2 px-3 text-right">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {(statementData.entries || []).map((entry, idx) => (
                          <tr key={idx} className="text-[10px] sm:text-xs">
                            <td className="py-2 px-3 font-mono text-gray-600 whitespace-nowrap">
                              {(entry.date || '').split(' ')[0]}
                            </td>
                            <td className="py-2 px-3 font-mono font-semibold text-gray-900 whitespace-nowrap">
                              {entry.ref || entry.referenceNumber || '-'}
                            </td>
                            <td className="py-2 px-3 text-gray-800">
                              {entry.desc || entry.description || '-'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-gray-900 whitespace-nowrap">
                              {(entry.debit ?? 0) > 0 ? `Rs. ${entry.debit!.toLocaleString()}` : '-'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-emerald-700 whitespace-nowrap">
                              {(entry.credit ?? 0) > 0 ? `Rs. ${entry.credit!.toLocaleString()}` : '-'}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-gray-900 whitespace-nowrap">
                              Rs. {(entry.balanceAfter ?? entry.balance ?? 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Statement Totals */}
                  <div className="flex justify-end pt-1 sm:pt-2 border-t border-gray-200">
                    <div className="w-60 sm:w-72 space-y-1.5 text-xs">
                      <div className="flex justify-between text-gray-600">
                        <span>Total Purchases & Loans:</span>
                        <span className="font-semibold text-gray-900 font-mono">
                          Rs. {(statementData.totalPurchases ?? 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>Total Payments Received:</span>
                        <span className="font-semibold text-gray-900 font-mono">
                          Rs. {(statementData.totalPaid ?? 0).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm font-bold text-gray-900 pt-2 border-t border-gray-300">
                        <span>Current Balance Due:</span>
                        <span className="font-mono text-base font-extrabold text-gray-900">
                          Rs. {(statementData.balance ?? 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              ) : sale ? (
                <SaleDocumentBody
                  sale={sale}
                  dealer={targetDealer || undefined}
                  customerInfo={
                    saleCustomerInfo || {
                      primaryName: sale.dealerName,
                      isWalkIn: false,
                    }
                  }
                  currentDealerBalance={currentDealerBalance}
                  racksEnabled={racksFeat.enabled}
                  resolveItemPhoneSpecs={(item) => resolveItemPhoneSpecs(item, sale)}
                  totalLabel="Receipt Total:"
                  balanceDueLabel="Balance Due on Receipt:"
                />
              ) : null}

              <DocumentTermsFooter
                businessSettings={businessSettings}
                signatureLabel="Authorized Signature & Stamp"
              />
            </div>
          </div>

          {/* Thermal Printer Setup Drawer (Feature-Flagged) */}
          {showThermalSetup && thermalFeat.enabled && !isStatement && sale && (
            <div className="px-5 py-3 bg-[#f7f8f4] border-t border-[#dde5dc] space-y-2.5 text-xs shrink-0 no-print">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-[#1b1f1c]">Thermal Printer Settings</span>
                <button
                  type="button"
                  onClick={() => void refreshThermalDevices(thermalSettings.serviceUrl)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh Printers
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-[#4b5563] uppercase mb-1">
                    Windows Printer
                  </label>
                  <select
                    value={thermalSettings.printerName}
                    onChange={(e) => {
                      const next = { ...thermalSettings, printerName: e.target.value };
                      setThermalSettings(next);
                      void saveThermalPrinterSettings(shopScope, next);
                    }}
                    className="w-full h-8 px-2 bg-white border border-[#dde5dc] rounded-lg text-xs font-medium"
                  >
                    <option value="">Auto-detect (Black Copper / Thermal)</option>
                    {localPrinters.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#4b5563] uppercase mb-1">
                    Paper Width
                  </label>
                  <select
                    value={thermalSettings.paperWidthMm}
                    onChange={(e) => {
                      const next: ThermalPrinterSettings = {
                        ...thermalSettings,
                        paperWidthMm: Number(e.target.value) === 58 ? 58 : 80,
                      };
                      setThermalSettings(next);
                      void saveThermalPrinterSettings(shopScope, next);
                    }}
                    className="w-full h-8 px-2 bg-white border border-[#dde5dc] rounded-lg text-xs font-medium"
                  >
                    <option value={80}>80mm (Black Copper 87AC)</option>
                    <option value={58}>58mm (Compact)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 h-8 px-2.5 bg-white border border-[#dde5dc] rounded-lg w-full cursor-pointer">
                    <input
                      type="checkbox"
                      checked={thermalSettings.autoPrintOnSale}
                      onChange={(e) => {
                        const next = { ...thermalSettings, autoPrintOnSale: e.target.checked };
                        setThermalSettings(next);
                        void saveThermalPrinterSettings(shopScope, next);
                      }}
                      className="w-3.5 h-3.5 text-primary rounded border-[#dde5dc]"
                    />
                    <span className="text-xs font-semibold text-[#1b1f1c]">Auto-print on Sale</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="p-4 px-5 bg-white border-t border-[#e5e7eb] flex flex-wrap items-center justify-between gap-2.5 shrink-0 no-print">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  void handleShareWhatsApp();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-emerald-300 bg-emerald-50 text-[#15803d] hover:bg-emerald-100 transition-colors cursor-pointer disabled:opacity-60"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{isExporting ? 'Preparing...' : 'WhatsApp'}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  void handleDownloadReceipt();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-[#d1d5db] text-[#374151] hover:bg-[#f3f4f6] transition-colors cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </button>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                onClick={handlePrintAndClose}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-primary hover:bg-primary-hover text-white flex items-center gap-2 transition-all shadow-md active:scale-98 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print (Enter)</span>
              </button>
              {!isStatement && sale && thermalFeat.enabled && (
                <>
                  <button
                    type="button"
                    disabled={isThermalPrinting}
                    onClick={() => void handleThermalPrint(false)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold border border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{isThermalPrinting ? 'Printing...' : 'Thermal'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowThermalSetup((prev) => !prev)}
                    title="Thermal Printer Settings"
                    aria-label="Thermal Printer Settings"
                    className="w-9 h-9 rounded-full inline-flex items-center justify-center border border-[#d1d5db] text-[#374151] hover:bg-[#f3f4f6] transition-colors cursor-pointer shrink-0"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </>
              )}
              {!isStatement && sale && thermalFeat.locked && (
                <button
                  type="button"
                  onClick={thermalFeat.openUpgrade}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Thermal</span>
                  <LockBadge compact />
                </button>
              )}
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-[#d1d5db] text-[#374151] hover:bg-[#f3f4f6] transition-colors cursor-pointer"
              >
                Close (Esc)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
