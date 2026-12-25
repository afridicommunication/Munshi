import { MobilePhoneType, MobileUnit, MobileUnitSpecSnapshot, PtaStatus } from '../types';

export const MOBILE_PHONE_TYPE_OPTIONS: Array<{
  value: MobilePhoneType;
  label: string;
  shortLabel: string;
}> = [
  { value: 'iphone', label: 'iPhone', shortLabel: 'iPhone' },
  { value: 'android', label: 'Android', shortLabel: 'Android' },
  { value: 'keypad', label: 'Keypad Phone', shortLabel: 'Keypad' },
];

export const DEFAULT_PHONE_BRANDS = [
  'Apple',
  'Samsung',
  'Xiaomi',
  'Infinix',
  'Tecno',
  'Nokia',
  'Itel',
  'Oppo',
  'Vivo',
  'Realme',
  'Google',
  'OnePlus',
  'QMobile',
  'VGOTEL',
] as const;

export function normalizePhoneType(value?: string | null): MobilePhoneType {
  if (value === 'android' || value === 'keypad' || value === 'iphone') {
    return value;
  }
  return 'iphone';
}

export function getMobilePhoneTypeLabel(
  phoneType?: MobilePhoneType | string | null,
  short = false
): string {
  const norm = normalizePhoneType(phoneType);
  const found = MOBILE_PHONE_TYPE_OPTIONS.find((opt) => opt.value === norm);
  if (!found) return 'Phone';
  return short ? found.shortLabel : found.label;
}

export function hasBatteryHealth(value?: number | null): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function inferPhoneTypeFromModel(
  modelName?: string | null,
  brandName?: string | null
): MobilePhoneType {
  const text = `${brandName || ''} ${modelName || ''}`.toLowerCase();
  if (/iphone|apple/.test(text)) return 'iphone';
  if (
    /keypad|bar\s?phone|feature\s?phone|nokia\s?(105|106|108|110|130|150|215|216|225|3310)|itel\s?(2160|2171|2175|5026|5260|5606|5617|5626)|qmobile|vgotel/.test(
      text
    )
  ) {
    return 'keypad';
  }
  if (
    /samsung|galaxy|xiaomi|redmi|poco|pixel|google|oneplus|infinix|tecno|oppo|vivo|realme|honor|huawei|motorola/.test(
      text
    )
  ) {
    return 'android';
  }
  return 'android';
}

export function inferBrandNameFromText(text?: string | null): string {
  const lower = (text || '').toLowerCase();
  if (!lower) return '';
  if (lower.includes('iphone') || lower.includes('apple')) return 'Apple';
  if (lower.includes('samsung') || lower.includes('galaxy')) return 'Samsung';
  if (lower.includes('xiaomi') || lower.includes('redmi') || lower.includes('poco')) return 'Xiaomi';
  if (lower.includes('pixel') || lower.includes('google')) return 'Google';
  if (lower.includes('oneplus')) return 'OnePlus';
  if (lower.includes('infinix')) return 'Infinix';
  if (lower.includes('tecno')) return 'Tecno';
  if (lower.includes('nokia')) return 'Nokia';
  if (lower.includes('itel')) return 'Itel';
  if (lower.includes('oppo')) return 'Oppo';
  if (lower.includes('vivo')) return 'Vivo';
  if (lower.includes('realme')) return 'Realme';
  if (lower.includes('qmobile')) return 'QMobile';
  if (lower.includes('vgotel')) return 'VGOTEL';
  return '';
}

export function formatMobileSpecs(
  unit: {
    phoneType?: MobilePhoneType | string | null;
    ram?: string | null;
    storage?: string | null;
    color?: string | null;
    batteryHealth?: number | null;
    ptaStatus?: PtaStatus | string | null;
  },
  options?: {
    includePhoneType?: boolean;
    includePta?: boolean;
    separator?: string;
    includeBhSuffix?: boolean;
  }
): string {
  const {
    includePhoneType = false,
    includePta = true,
    separator = ' · ',
    includeBhSuffix = true,
  } = options || {};

  const parts: string[] = [];
  if (includePhoneType && unit.phoneType) {
    parts.push(getMobilePhoneTypeLabel(unit.phoneType, true));
  }
  const ram = (unit.ram || '').trim();
  const hasRam = Boolean(ram && ram !== 'N/A' && ram !== '-');
  const storage = (unit.storage || '').trim();
  const hasStorage = Boolean(storage && storage !== 'N/A' && storage !== '-');
  if (hasRam && hasStorage) {
    parts.push(`${ram} / ${storage}`);
  } else if (hasRam) {
    parts.push(`${ram} RAM`);
  } else if (hasStorage) {
    parts.push(storage);
  }
  const color = (unit.color || '').trim();
  if (color && color !== 'N/A' && color !== '-') {
    parts.push(color);
  }
  if (hasBatteryHealth(unit.batteryHealth)) {
    parts.push(includeBhSuffix ? `${unit.batteryHealth}% BH` : `${unit.batteryHealth}%`);
  }
  if (includePta && unit.ptaStatus) {
    parts.push(unit.ptaStatus);
  }
  return parts.join(separator);
}

export function formatImeiSnapshotLine(
  snap: Pick<
    MobileUnitSpecSnapshot,
    'imei' | 'phoneType' | 'brandName' | 'ram' | 'storage' | 'color' | 'batteryHealth' | 'ptaStatus'
  >
): string {
  const specText = formatMobileSpecs(snap, {
    includePhoneType: snap.phoneType === 'keypad',
    includePta: true,
    separator: ' · ',
    includeBhSuffix: true,
  });
  return specText ? `IMEI ${snap.imei} (${specText})` : `IMEI ${snap.imei}`;
}

export function formatMobileUnitTitle(
  unit: Pick<MobileUnit, 'brandName' | 'modelName'>
): string {
  const brand = (unit.brandName || '').trim();
  const model = (unit.modelName || '').trim();
  if (!brand) return model;
  if (!model) return brand;
  if (model.toLowerCase().startsWith(brand.toLowerCase())) {
    return model;
  }
  return `${brand} ${model}`;
}

/**
 * Defaults Payable Khata recording ON when copying a phone with a linked supplier,
 * and keeps it OFF in edit mode to prevent double-billing existing stock.
 */
export function shouldDefaultLotPayableRecording(params: {
  isEditMode: boolean;
  matchedSupplierDealerId?: string | null;
}): boolean {
  return !params.isEditMode && Boolean(params.matchedSupplierDealerId?.trim());
}
