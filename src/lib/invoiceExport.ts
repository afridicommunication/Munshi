import { BusinessSettings, MobileUnitSpecSnapshot, Sale, SaleItem } from '../types';
import { SaleCustomerDisplay } from './customerHelpers';
import { formatMobileSpecs } from './mobileHelpers';
import { formatPaymentBreakdownShort, normalizePaymentBreakdown } from './financialEngine';

export interface SaleDocumentExportParams {
  sale: Sale;
  businessSettings: BusinessSettings;
  tenantLogoUrl?: string;
  customerInfo: SaleCustomerDisplay;
  currentDealerBalance: number;
  documentLabel: 'COMMERCIAL INVOICE' | 'SALES RECEIPT';
  resolveItemPhoneSpecs: (item: SaleItem) => MobileUnitSpecSnapshot[];
}

export interface StatementDocumentExportParams {
  businessSettings: BusinessSettings;
  tenantLogoUrl?: string;
  dealerName: string;
  contactPerson?: string;
  phone?: string;
  address?: string;
  totalPurchases: number;
  totalPaid: number;
  balance: number;
  mode?: 'receivable' | 'payable';
  entries: Array<{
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
}

function safeFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function resolveSaleItemTotal(item: SaleItem): number {
  const direct = safeFiniteNumber(item.lineTotal);
  if (direct !== null) return direct;
  const computed = Number(item.quantity) * Number(item.unitPrice);
  return Number.isFinite(computed) ? computed : 0;
}

function loadImageSafe(src?: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 2500);
    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break unusually long tokens such as IMEIs or URLs
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth) {
            if (chunk) lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    }
  } catch {
    // Clipboard image write is best-effort and not supported on all browsers
  }
  return false;
}

export async function renderSaleDocumentToBlob(
  params: SaleDocumentExportParams
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const {
    sale,
    businessSettings,
    tenantLogoUrl,
    customerInfo,
    currentDealerBalance,
    documentLabel,
    resolveItemPhoneSpecs,
  } = params;

  const width = 1240;
  const padX = 64;
  const contentW = width - padX * 2;
  const probe = document.createElement('canvas');
  const pCtx = probe.getContext('2d');
  if (!pCtx) return null;

  // Prepare wrapped item blocks to compute exact height
  const itemLayouts = (sale.items || []).map((item, idx) => {
    pCtx.font = '600 22px system-ui, -apple-system, sans-serif';
    const titleLines = wrapTextLines(pCtx, item.productName || 'Item', 470);
    const specs = resolveItemPhoneSpecs(item);
    pCtx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    const detailLines: string[] = [];
    if (specs.length > 0) {
      for (const s of specs) {
        const specLine = formatMobileSpecs(s, { includePta: true });
        const line = `IMEI: ${s.imei}${specLine ? ` (${specLine}${s.lotNumber ? ` · ${s.lotNumber}` : ''})` : s.lotNumber ? ` (${s.lotNumber})` : ''}`;
        detailLines.push(...wrapTextLines(pCtx, line, 470));
      }
    } else if (item.sku) {
      detailLines.push(item.sku);
    }
    const rowHeight = Math.max(58, 22 + titleLines.length * 28 + detailLines.length * 22 + 12);
    return { index: idx + 1, item, titleLines, detailLines, rowHeight };
  });

  const rawTerms = (businessSettings.termsConditions || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  pCtx.font = '400 18px system-ui, -apple-system, sans-serif';
  const wrappedTerms: string[] = [];
  for (const t of rawTerms) {
    wrappedTerms.push(...wrapTextLines(pCtx, t, 640));
  }
  const footerGreetingLines = businessSettings.invoiceFooterText
    ? wrapTextLines(pCtx, businessSettings.invoiceFooterText, 640)
    : [];

  const splitParts = normalizePaymentBreakdown(sale.paymentBreakdown);
  const splitRowsCount = splitParts.length >= 2 ? splitParts.length : 0;

  const headerH = 160;
  const customerBoxH = 148;
  const tableHeaderH = 48;
  const itemsTotalH = itemLayouts.reduce((s, r) => s + r.rowHeight, 0) || 64;
  const summaryH = ((sale.discount ?? 0) > 0 ? 220 : 185) + splitRowsCount * 28;
  const termsH = Math.max(
    130,
    46 + wrappedTerms.length * 24 + footerGreetingLines.length * 24 + 32
  );
  const totalHeight = Math.max(
    1080,
    60 + headerH + 28 + customerBoxH + 28 + tableHeaderH + itemsTotalH + 28 + summaryH + 28 + termsH + 64
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Clean white sheet
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, totalHeight);

  const logoImg = await loadImageSafe(tenantLogoUrl);

  // --- Header ---
  let y = 56;
  const logoSize = 72;
  drawRoundedRect(ctx, padX, y, logoSize, logoSize, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, padX + 4, y + 4, logoSize - 8, logoSize - 8, 8);
    ctx.clip();
    const scale = Math.min(
      (logoSize - 8) / logoImg.width,
      (logoSize - 8) / logoImg.height
    );
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    ctx.drawImage(
      logoImg,
      padX + 4 + (logoSize - 8 - dw) / 2,
      y + 4 + (logoSize - 8 - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
  } else {
    ctx.fillStyle = '#0d9488';
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      (businessSettings.businessName || 'M').slice(0, 2).toUpperCase(),
      padX + logoSize / 2,
      y + 46
    );
    ctx.textAlign = 'left';
  }

  // Shop Info (left)
  const infoX = padX + logoSize + 20;
  ctx.fillStyle = '#111827';
  ctx.font = '800 30px system-ui, -apple-system, sans-serif';
  ctx.fillText((businessSettings.businessName || 'Wholesale Store').toUpperCase(), infoX, y + 30);

  ctx.fillStyle = '#4b5563';
  ctx.font = '400 20px system-ui, -apple-system, sans-serif';
  const addrLines = wrapTextLines(ctx, businessSettings.address || '', 540);
  addrLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, infoX, y + 62 + idx * 26);
  });
  const phoneLineY = y + 62 + Math.min(2, addrLines.length) * 26 + 4;
  const taxPart =
    businessSettings.ntn || businessSettings.taxNumber
      ? `  •  NTN/STRN: ${businessSettings.ntn || businessSettings.taxNumber}`
      : '';
  ctx.fillText(`Phone: ${businessSettings.phone || '-'}${taxPart}`, infoX, phoneLineY);

  // Invoice Metadata (right)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9ca3af';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(documentLabel, width - padX, y + 20);

  ctx.fillStyle = '#111827';
  ctx.font = '800 34px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(sale.invoiceNumber, width - padX, y + 60);

  ctx.fillStyle = '#4b5563';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Date: ${sale.createdAt}`, width - padX, y + 94);
  ctx.fillText(`Cashier: ${sale.employeeName || 'Staff'}`, width - padX, y + 122);
  ctx.textAlign = 'left';

  y += headerH;
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // --- Customer Box ---
  y += 26;
  drawRoundedRect(ctx, padX, y, contentW, customerBoxH, 12);
  ctx.fillStyle = '#f9fafb';
  ctx.fill();
  ctx.strokeStyle = '#e5e7eb';
  ctx.stroke();

  ctx.fillStyle = '#9ca3af';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('BILL TO (CUSTOMER)', padX + 24, y + 32);

  ctx.fillStyle = '#111827';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(customerInfo.primaryName, padX + 24, y + 68);

  ctx.fillStyle = '#4b5563';
  ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  if (customerInfo.phone) {
    ctx.fillText(customerInfo.phone, padX + 24, y + 98);
  }
  if (customerInfo.subtitle) {
    ctx.font = '400 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(customerInfo.subtitle, padX + 24, y + 126);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9ca3af';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('PAYMENT METHOD / TERMS', width - padX - 24, y + 32);

  ctx.fillStyle = '#111827';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    formatPaymentBreakdownShort(sale.paymentMethod, sale.paymentBreakdown),
    width - padX - 24,
    y + 68
  );

  if (!customerInfo.isWalkIn || currentDealerBalance > 0) {
    ctx.fillStyle = '#4b5563';
    ctx.font = '600 19px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Account Balance: Rs. ${(currentDealerBalance ?? 0).toLocaleString()}`,
      width - padX - 24,
      y + 102
    );
  }
  ctx.textAlign = 'left';

  // --- Items Table ---
  y += customerBoxH + 26;
  const colIdx = padX + 18;
  const colDesc = padX + 74;
  const colRack = padX + 610;
  const colQty = padX + 755;
  const colRate = padX + 925;
  const colTotal = width - padX - 20;

  const tableTop = y;
  const tableFullH = tableHeaderH + itemsTotalH;
  drawRoundedRect(ctx, padX, tableTop, contentW, tableFullH, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e5e7eb';
  ctx.stroke();

  // Header strip
  ctx.save();
  drawRoundedRect(ctx, padX, tableTop, contentW, tableHeaderH, 12);
  ctx.clip();
  ctx.fillStyle = '#f3f4f6';
  ctx.fillRect(padX, tableTop, contentW, tableHeaderH);
  ctx.restore();

  ctx.strokeStyle = '#e5e7eb';
  ctx.beginPath();
  ctx.moveTo(padX, tableTop + tableHeaderH);
  ctx.lineTo(width - padX, tableTop + tableHeaderH);
  ctx.stroke();

  ctx.fillStyle = '#374151';
  ctx.font = '700 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('#', colIdx, tableTop + 30);
  ctx.fillText('ITEM DESCRIPTION', colDesc, tableTop + 30);
  ctx.fillText('RACK', colRack, tableTop + 30);
  ctx.textAlign = 'right';
  ctx.fillText('QTY', colQty, tableTop + 30);
  ctx.fillText('UNIT PRICE', colRate, tableTop + 30);
  ctx.fillText('TOTAL', colTotal, tableTop + 30);
  ctx.textAlign = 'left';

  let rowY = tableTop + tableHeaderH;
  itemLayouts.forEach((layout, idx) => {
    if (idx > 0) {
      ctx.strokeStyle = '#f3f4f6';
      ctx.beginPath();
      ctx.moveTo(padX, rowY);
      ctx.lineTo(width - padX, rowY);
      ctx.stroke();
    }

    ctx.fillStyle = '#6b7280';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(layout.index), colIdx, rowY + 34);

    ctx.fillStyle = '#111827';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    layout.titleLines.forEach((line, lIdx) => {
      ctx.fillText(line, colDesc, rowY + 34 + lIdx * 28);
    });

    ctx.fillStyle = '#6b7280';
    ctx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    const detailStartY = rowY + 34 + layout.titleLines.length * 28;
    layout.detailLines.forEach((dLine, dIdx) => {
      ctx.fillText(dLine, colDesc, detailStartY + dIdx * 22);
    });

    ctx.fillStyle = '#4b5563';
    ctx.font = '500 19px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(layout.item.shelfNumber || '-', colRack, rowY + 34);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = '600 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(layout.item.quantity), colQty, rowY + 34);

    ctx.fillStyle = '#374151';
    ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`Rs. ${(layout.item.unitPrice ?? 0).toLocaleString()}`, colRate, rowY + 34);

    ctx.fillStyle = '#111827';
    ctx.font = '700 21px ui-monospace, SFMono-Regular, Menlo, monospace';
    const lineTotal = resolveSaleItemTotal(layout.item);
    ctx.fillText(`Rs. ${lineTotal.toLocaleString()}`, colTotal, rowY + 34);
    ctx.textAlign = 'left';

    rowY += layout.rowHeight;
  });

  // --- Financial Summary ---
  y = tableTop + tableFullH + 28;
  const sumLabelX = width - padX - 420;
  const sumValX = width - padX;
  let sy = y + 24;

  ctx.fillStyle = '#4b5563';
  ctx.font = '500 21px system-ui, -apple-system, sans-serif';
  ctx.fillText('Subtotal:', sumLabelX, sy);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#111827';
  ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Rs. ${(sale.subtotal ?? 0).toLocaleString()}`, sumValX, sy);
  ctx.textAlign = 'left';

  if ((sale.discount ?? 0) > 0) {
    sy += 34;
    ctx.fillStyle = '#4b5563';
    ctx.font = '500 21px system-ui, -apple-system, sans-serif';
    ctx.fillText('Discount Applied:', sumLabelX, sy);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`-Rs. ${(sale.discount ?? 0).toLocaleString()}`, sumValX, sy);
    ctx.textAlign = 'left';
  }

  sy += 24;
  ctx.strokeStyle = '#d1d5db';
  ctx.beginPath();
  ctx.moveTo(sumLabelX, sy);
  ctx.lineTo(sumValX, sy);
  ctx.stroke();

  sy += 36;
  ctx.fillStyle = '#111827';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(documentLabel === 'SALES RECEIPT' ? 'Receipt Total:' : 'Invoice Total:', sumLabelX, sy);
  ctx.textAlign = 'right';
  ctx.font = '800 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Rs. ${(sale.total ?? 0).toLocaleString()}`, sumValX, sy);
  ctx.textAlign = 'left';

  sy += 36;
  ctx.fillStyle = '#374151';
  ctx.font = '500 21px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Paid (${formatPaymentBreakdownShort(sale.paymentMethod, sale.paymentBreakdown)}):`,
    sumLabelX,
    sy
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#111827';
  ctx.font = '600 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Rs. ${(sale.amountPaid ?? 0).toLocaleString()}`, sumValX, sy);
  ctx.textAlign = 'left';

  if (splitRowsCount > 0) {
    for (const part of splitParts) {
      sy += 26;
      ctx.fillStyle = '#4b5563';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      const partLabel = `  ${part.paymentMethod}${part.referenceNumber ? ` (${part.referenceNumber})` : ''}:`;
      ctx.fillText(partLabel, sumLabelX, sy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#1f2937';
      ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`Rs. ${part.amount.toLocaleString()}`, sumValX, sy);
      ctx.textAlign = 'left';
    }
  }

  sy += 34;
  ctx.fillStyle = '#111827';
  ctx.font = '700 21px system-ui, -apple-system, sans-serif';
  ctx.fillText('Balance Due:', sumLabelX, sy);
  ctx.textAlign = 'right';
  ctx.font = '700 21px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`Rs. ${(sale.outstandingAmount ?? 0).toLocaleString()}`, sumValX, sy);
  ctx.textAlign = 'left';

  // --- Terms & Signature Footer ---
  y = sy + 36;
  ctx.strokeStyle = '#e5e7eb';
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  let ty = y + 34;
  if (wrappedTerms.length > 0) {
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 17px system-ui, -apple-system, sans-serif';
    ctx.fillText('TERMS & CONDITIONS', padX, ty);
    ty += 26;
    ctx.fillStyle = '#4b5563';
    ctx.font = '400 18px system-ui, -apple-system, sans-serif';
    for (const line of wrappedTerms) {
      ctx.fillText(line, padX, ty);
      ty += 24;
    }
  }
  if (footerGreetingLines.length > 0) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    for (const line of footerGreetingLines) {
      ctx.fillText(line, padX, ty + 4);
      ty += 24;
    }
  }

  // Signature block on bottom-right
  const sigLineY = Math.max(ty + 10, y + 108);
  ctx.strokeStyle = '#9ca3af';
  ctx.beginPath();
  ctx.moveTo(width - padX - 280, sigLineY);
  ctx.lineTo(width - padX, sigLineY);
  ctx.stroke();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#374151';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('AUTHORIZED SIGNATURE & STAMP', width - padX, sigLineY + 24);
  ctx.textAlign = 'left';

  return canvasToPngBlob(canvas);
}

export async function renderStatementDocumentToBlob(
  params: StatementDocumentExportParams
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const {
    businessSettings,
    tenantLogoUrl,
    dealerName,
    contactPerson,
    phone,
    address,
    totalPurchases,
    totalPaid,
    balance,
    mode = 'receivable',
    entries,
  } = params;

  const width = 1240;
  const padX = 64;
  const contentW = width - padX * 2;
  const visibleEntries = entries.slice(-25);
  const totalHeight = Math.max(1040, 560 + visibleEntries.length * 46 + 180);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, totalHeight);
  const logoImg = await loadImageSafe(tenantLogoUrl);

  let y = 56;
  const logoSize = 68;
  drawRoundedRect(ctx, padX, y, logoSize, logoSize, 12);
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, padX + 4, y + 4, logoSize - 8, logoSize - 8, 8);
    ctx.clip();
    const scale = Math.min((logoSize - 8) / logoImg.width, (logoSize - 8) / logoImg.height);
    const dw = logoImg.width * scale;
    const dh = logoImg.height * scale;
    ctx.drawImage(logoImg, padX + 4 + (logoSize - 8 - dw) / 2, y + 4 + (logoSize - 8 - dh) / 2, dw, dh);
    ctx.restore();
  }

  ctx.fillStyle = '#111827';
  ctx.font = '800 28px system-ui, -apple-system, sans-serif';
  ctx.fillText((businessSettings.businessName || 'Wholesale Store').toUpperCase(), padX + 88, y + 28);
  ctx.fillStyle = '#4b5563';
  ctx.font = '400 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${businessSettings.address || ''} · ${businessSettings.phone || ''}`, padX + 88, y + 58);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9ca3af';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('STATEMENT OF ACCOUNT', width - padX, y + 24);
  ctx.fillStyle = '#111827';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(dealerName, width - padX, y + 56);
  ctx.textAlign = 'left';

  y += 116;
  drawRoundedRect(ctx, padX, y, contentW, 118, 12);
  ctx.fillStyle = '#f9fafb';
  ctx.fill();
  ctx.strokeStyle = '#e5e7eb';
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(dealerName, padX + 24, y + 42);
  ctx.fillStyle = '#4b5563';
  ctx.font = '400 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${contactPerson ? `${contactPerson} · ` : ''}${phone || ''}${address ? ` · ${address}` : ''}`,
    padX + 24,
    y + 74
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#111827';
  ctx.font = '800 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `${mode === 'payable' ? 'We Owe' : 'Balance Due'}: Rs. ${balance.toLocaleString()}`,
    width - padX - 24,
    y + 54
  );
  ctx.fillStyle = '#6b7280';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${mode === 'payable' ? 'Taken' : 'Billed'}: Rs. ${totalPurchases.toLocaleString()} · Paid: Rs. ${totalPaid.toLocaleString()}`,
    width - padX - 24,
    y + 88
  );
  ctx.textAlign = 'left';

  y += 146;
  const tableH = 44 + visibleEntries.length * 44;
  drawRoundedRect(ctx, padX, y, contentW, Math.max(120, tableH), 12);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e5e7eb';
  ctx.stroke();

  ctx.fillStyle = '#374151';
  ctx.font = '700 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('DATE', padX + 18, y + 28);
  ctx.fillText('REF #', padX + 165, y + 28);
  ctx.fillText('DESCRIPTION', padX + 340, y + 28);
  ctx.textAlign = 'right';
  ctx.fillText('DEBIT', padX + 805, y + 28);
  ctx.fillText('CREDIT', padX + 955, y + 28);
  ctx.fillText('BALANCE', width - padX - 18, y + 28);
  ctx.textAlign = 'left';

  let ry = y + 44;
  visibleEntries.forEach((entry) => {
    ctx.strokeStyle = '#f3f4f6';
    ctx.beginPath();
    ctx.moveTo(padX, ry);
    ctx.lineTo(width - padX, ry);
    ctx.stroke();

    ctx.fillStyle = '#4b5563';
    ctx.font = '400 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText((entry.date || '').split(' ')[0], padX + 18, ry + 28);
    ctx.fillStyle = '#111827';
    ctx.font = '600 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText((entry.ref || entry.referenceNumber || '-').slice(0, 16), padX + 165, ry + 28);
    ctx.font = '400 17px system-ui, -apple-system, sans-serif';
    ctx.fillText((entry.desc || entry.description || '-').slice(0, 36), padX + 340, ry + 28);

    ctx.textAlign = 'right';
    ctx.font = '500 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText((entry.debit ?? 0) > 0 ? `Rs. ${entry.debit!.toLocaleString()}` : '-', padX + 805, ry + 28);
    ctx.fillStyle = '#15803d';
    ctx.fillText((entry.credit ?? 0) > 0 ? `Rs. ${entry.credit!.toLocaleString()}` : '-', padX + 955, ry + 28);
    ctx.fillStyle = '#111827';
    ctx.font = '700 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`Rs. ${(entry.balanceAfter ?? entry.balance ?? 0).toLocaleString()}`, width - padX - 18, ry + 28);
    ctx.textAlign = 'left';

    ry += 44;
  });

  return canvasToPngBlob(canvas);
}

export function buildSaleWhatsAppUrl(params: {
  sale: Sale;
  businessSettings: BusinessSettings;
  customerInfo: SaleCustomerDisplay;
  whatsappPhone: string;
  currentDealerBalance: number;
  resolveItemPhoneSpecs: (item: SaleItem) => MobileUnitSpecSnapshot[];
}): string {
  const {
    sale,
    businessSettings,
    customerInfo,
    whatsappPhone,
    currentDealerBalance,
    resolveItemPhoneSpecs,
  } = params;

  const imeiLines = (sale.items || [])
    .flatMap((it) =>
      resolveItemPhoneSpecs(it).map((spec) => {
        const specLine = formatMobileSpecs(spec, { includePta: true });
        return `• ${it.productName}${specLine ? ` (${specLine})` : ''} IMEI: ${spec.imei}`;
      })
    )
    .join('\n');
  const itemLines = (sale.items || [])
    .map(
      (it) =>
        `• ${it.productName} x${it.quantity} = Rs. ${resolveSaleItemTotal(it).toLocaleString()}`
    )
    .join('\n');

  const imeiBlock = imeiLines ? `\n*Devices / IMEI:*\n${imeiLines}\n` : '';
  const balanceLine =
    !customerInfo.isWalkIn || currentDealerBalance > 0
      ? `Total Account Balance: Rs. ${(currentDealerBalance ?? 0).toLocaleString()}\n`
      : '';

  const splitParts = normalizePaymentBreakdown(sale.paymentBreakdown);
  const splitWhatsAppLines =
    splitParts.length >= 2
      ? splitParts
          .map(
            (part) =>
              `  - ${part.paymentMethod}: Rs. ${part.amount.toLocaleString()}${
                part.referenceNumber ? ` (Ref: ${part.referenceNumber})` : ''
              }`
          )
          .join('\n') + '\n'
      : '';

  const text =
    `*INVOICE: ${sale.invoiceNumber}*\n` +
    `From: ${businessSettings.businessName}\n` +
    `Customer: ${customerInfo.primaryName}\n` +
    `Date: ${sale.createdAt}\n` +
    (itemLines ? `\n*Items:*\n${itemLines}\n` : '') +
    imeiBlock +
    `\nTotal Amount: Rs. ${(sale.total ?? 0).toLocaleString()}\n` +
    `Paid (${formatPaymentBreakdownShort(sale.paymentMethod, sale.paymentBreakdown)}): Rs. ${(sale.amountPaid ?? 0).toLocaleString()}\n` +
    splitWhatsAppLines +
    ((sale.outstandingAmount ?? 0) > 0
      ? `Balance Due: Rs. ${(sale.outstandingAmount ?? 0).toLocaleString()}\n`
      : '') +
    balanceLine +
    `\n${businessSettings.invoiceFooterText || 'Thank you for doing business with us!'}`;

  const encoded = encodeURIComponent(text);
  return whatsappPhone
    ? `https://wa.me/${whatsappPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
