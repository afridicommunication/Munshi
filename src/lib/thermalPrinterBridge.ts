import { BusinessSettings, MobileUnitSpecSnapshot, Sale, SaleItem } from '../types';
import { SaleCustomerDisplay } from './customerHelpers';
import {
  idbEnqueueThermalPrintJob,
  idbGetKey,
  idbListThermalPrintJobs,
  idbSetKey,
  idbUpdateThermalPrintJob,
  ThermalPrintQueueRecord,
} from './indexedDb';

export interface ThermalPrinterSettings {
  serviceUrl: string;
  printerName: string;
  paperWidthMm: 80 | 58;
  autoPrintOnSale: boolean;
}

export interface LocalPrinterDevice {
  name: string;
  driver?: string;
  portName?: string;
  isDefault?: boolean;
  isThermal?: boolean;
}

const DEFAULT_SERVICE_URL = 'http://127.0.0.1:8082';

export function getDefaultThermalSettings(): ThermalPrinterSettings {
  return {
    serviceUrl: DEFAULT_SERVICE_URL,
    printerName: '',
    paperWidthMm: 80,
    autoPrintOnSale: false,
  };
}

function getSettingsStorageKey(shopScope: string): string {
  return `munshi_thermal_printer_cfg_${shopScope || 'default'}`;
}

export async function loadThermalPrinterSettings(
  shopScope: string
): Promise<ThermalPrinterSettings> {
  const key = getSettingsStorageKey(shopScope);
  const fromIdb = await idbGetKey<Partial<ThermalPrinterSettings>>(key);
  if (fromIdb && typeof fromIdb === 'object') {
    return {
      ...getDefaultThermalSettings(),
      ...fromIdb,
      paperWidthMm: fromIdb.paperWidthMm === 58 ? 58 : 80,
      serviceUrl: (fromIdb.serviceUrl || DEFAULT_SERVICE_URL).trim().replace(/\/+$/, ''),
    };
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThermalPrinterSettings>;
      return {
        ...getDefaultThermalSettings(),
        ...parsed,
        paperWidthMm: parsed.paperWidthMm === 58 ? 58 : 80,
        serviceUrl: (parsed.serviceUrl || DEFAULT_SERVICE_URL).trim().replace(/\/+$/, ''),
      };
    }
  } catch {}
  return getDefaultThermalSettings();
}

export async function saveThermalPrinterSettings(
  shopScope: string,
  settings: ThermalPrinterSettings
): Promise<void> {
  const clean: ThermalPrinterSettings = {
    serviceUrl: (settings.serviceUrl || DEFAULT_SERVICE_URL).trim().replace(/\/+$/, ''),
    printerName: (settings.printerName || '').trim(),
    paperWidthMm: settings.paperWidthMm === 58 ? 58 : 80,
    autoPrintOnSale: Boolean(settings.autoPrintOnSale),
  };
  const key = getSettingsStorageKey(shopScope);
  await idbSetKey(key, clean);
  try {
    localStorage.setItem(key, JSON.stringify(clean));
  } catch {}
}

export async function checkThermalPrinterHealth(
  serviceUrl = DEFAULT_SERVICE_URL
): Promise<{ online: boolean; version?: string; error?: string }> {
  const base = serviceUrl.trim().replace(/\/+$/, '') || DEFAULT_SERVICE_URL;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(`${base}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { online: false, error: `HTTP ${res.status}` };
    const data = (await res.json().catch(() => ({}))) as { version?: string };
    return { online: true, version: data.version };
  } catch (err) {
    return {
      online: false,
      error: err instanceof Error ? err.message : 'Local Printer Service unreachable',
    };
  }
}

export async function fetchThermalPrinters(
  serviceUrl = DEFAULT_SERVICE_URL
): Promise<{ ok: boolean; printers: LocalPrinterDevice[]; error?: string }> {
  const base = serviceUrl.trim().replace(/\/+$/, '') || DEFAULT_SERVICE_URL;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`${base}/printers`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, printers: [], error: `HTTP ${res.status}` };
    }
    const data = (await res.json()) as {
      printers?: LocalPrinterDevice[];
      data?: LocalPrinterDevice[];
    };
    const list = Array.isArray(data.printers)
      ? data.printers
      : Array.isArray(data.data)
      ? data.data
      : [];
    return { ok: true, printers: list };
  } catch (err) {
    return {
      ok: false,
      printers: [],
      error: err instanceof Error ? err.message : 'Unable to fetch printers',
    };
  }
}

function pickBestThermalPrinter(printers: LocalPrinterDevice[]): string {
  if (printers.length === 0) return '';
  const preferred =
    printers.find((p) => /black\s*copper|87ac|bc-?87|pos-?80|pos-?58|thermal|xprinter|epson\s*tm/i.test(p.name)) ||
    printers.find((p) => p.isThermal) ||
    printers.find((p) => p.isDefault) ||
    printers[0];
  return preferred?.name || '';
}

export function buildMunshiThermalReceiptPayload(params: {
  sale: Sale;
  businessSettings: BusinessSettings;
  customerInfo: SaleCustomerDisplay;
  currentDealerBalance?: number;
  resolveItemPhoneSpecs?: (item: SaleItem, sale: Sale) => MobileUnitSpecSnapshot[];
  paperWidthMm?: 80 | 58;
  isReprint?: boolean;
}): Record<string, unknown> {
  const {
    sale,
    businessSettings,
    customerInfo,
    currentDealerBalance = 0,
    resolveItemPhoneSpecs,
    paperWidthMm = 80,
    isReprint = false,
  } = params;

  const items = sale.items.map((item) => {
    const specs = resolveItemPhoneSpecs ? resolveItemPhoneSpecs(item, sale) : item.imeis || [];
    return {
      productName: item.productName,
      sku: item.sku,
      quantity: item.quantity,
      unit: item.unit || 'piece',
      unitCount: item.unitCount ?? item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount || 0,
      lineTotal: item.lineTotal,
      imeis: specs.map((s) => ({
        imei: s.imei,
        storage: s.storage,
        color: s.color,
        ptaStatus: s.ptaStatus,
      })),
    };
  });

  const logoDataUrl =
    businessSettings.logoUrl && businessSettings.logoUrl.startsWith('data:image/')
      ? businessSettings.logoUrl
      : undefined;

  return {
    source: 'munshi',
    orderId: sale.id,
    invoiceNumber: sale.invoiceNumber,
    createdAt: sale.createdAt,
    businessName: businessSettings.businessName,
    tagline: businessSettings.tagline,
    address: businessSettings.address,
    phone: businessSettings.phone,
    ntn: businessSettings.ntn,
    taxNumber: businessSettings.taxNumber,
    currency: businessSettings.currency || 'Rs.',
    invoiceFooterText: businessSettings.invoiceFooterText,
    termsConditions: businessSettings.termsConditions,
    logoDataUrl,
    paperWidthMm,
    isReprint,
    cashierName: sale.employeeName || 'POS',
    customerName: customerInfo.primaryName,
    customerPhone: customerInfo.phone,
    dealerName: sale.dealerName,
    dealerTotalBalance: !customerInfo.isWalkIn ? currentDealerBalance : 0,
    items,
    subtotal: sale.subtotal,
    discount: sale.discount,
    total: sale.total,
    amountPaid: sale.amountPaid,
    outstandingAmount: sale.outstandingAmount,
    paymentMethod: sale.paymentMethod,
  };
}

async function dispatchJobToLocalService(
  job: ThermalPrintQueueRecord
): Promise<{ ok: boolean; printerName: string; error?: string }> {
  const base = (job.serviceUrl || DEFAULT_SERVICE_URL).trim().replace(/\/+$/, '');
  let targetPrinter = job.printerName.trim();

  if (!targetPrinter) {
    const listRes = await fetchThermalPrinters(base);
    if (listRes.ok && listRes.printers.length > 0) {
      targetPrinter = pickBestThermalPrinter(listRes.printers);
    }
  }

  if (!targetPrinter) {
    const errMsg = 'No printer selected and no local Windows printer detected.';
    await idbUpdateThermalPrintJob(job.id, {
      status: 'failed',
      attempts: job.attempts + 1,
      errorMessage: errMsg,
    });
    return { ok: false, printerName: '', error: errMsg };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${base}/print`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        printerName: targetPrinter,
        payload: job.payload,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const body = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      resolvedPrinter?: string;
    };

    if (!res.ok || body.success === false) {
      const errMsg = body.message || `Printer service returned HTTP ${res.status}`;
      await idbUpdateThermalPrintJob(job.id, {
        status: 'failed',
        printerName: targetPrinter,
        attempts: job.attempts + 1,
        errorMessage: errMsg,
      });
      return { ok: false, printerName: targetPrinter, error: errMsg };
    }

    const usedPrinter = body.resolvedPrinter || targetPrinter;
    await idbUpdateThermalPrintJob(job.id, {
      status: 'printed',
      printerName: usedPrinter,
      attempts: job.attempts + 1,
      errorMessage: undefined,
      printedAtMs: Date.now(),
    });
    return { ok: true, printerName: usedPrinter };
  } catch (err) {
    const errMsg =
      err instanceof Error
        ? err.message
        : 'Could not reach local Printer Service (http://127.0.0.1:8082)';
    await idbUpdateThermalPrintJob(job.id, {
      status: 'failed',
      printerName: targetPrinter,
      attempts: job.attempts + 1,
      errorMessage: errMsg,
    });
    return { ok: false, printerName: targetPrinter, error: errMsg };
  }
}

export async function enqueueAndFireThermalReceipt(params: {
  shopScope: string;
  sale: Sale;
  businessSettings: BusinessSettings;
  customerInfo: SaleCustomerDisplay;
  currentDealerBalance?: number;
  resolveItemPhoneSpecs?: (item: SaleItem, sale: Sale) => MobileUnitSpecSnapshot[];
  isReprint?: boolean;
}): Promise<{ ok: boolean; jobId: string; printerName: string; error?: string }> {
  const settings = await loadThermalPrinterSettings(params.shopScope);
  const payload = buildMunshiThermalReceiptPayload({
    sale: params.sale,
    businessSettings: params.businessSettings,
    customerInfo: params.customerInfo,
    currentDealerBalance: params.currentDealerBalance,
    resolveItemPhoneSpecs: params.resolveItemPhoneSpecs,
    paperWidthMm: settings.paperWidthMm,
    isReprint: params.isReprint,
  });

  const job: ThermalPrintQueueRecord = {
    id: `tpr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    shopScope: params.shopScope || 'default',
    invoiceNumber: params.sale.invoiceNumber,
    printerName: settings.printerName,
    serviceUrl: settings.serviceUrl || DEFAULT_SERVICE_URL,
    payload,
    status: 'pending',
    attempts: 0,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  await idbEnqueueThermalPrintJob(job);
  const res = await dispatchJobToLocalService(job);
  return { ...res, jobId: job.id };
}

export async function flushPendingThermalPrintJobs(
  shopScope: string
): Promise<{ attempted: number; printed: number }> {
  const jobs = await idbListThermalPrintJobs(shopScope || 'default');
  const pending = jobs.filter((j) => j.status === 'pending' || j.status === 'failed').slice(0, 10);
  let printed = 0;
  for (const job of pending) {
    const res = await dispatchJobToLocalService(job);
    if (res.ok) printed += 1;
  }
  return { attempted: pending.length, printed };
}
