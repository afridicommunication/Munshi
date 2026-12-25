import { PtaStatus } from '../types';
import { MAX_SAFE_PKR, normalizeDigits } from './hardening';
import { inferBrandNameFromText } from './mobileHelpers';

export interface ParsedPhoneQrResult {
  raw: string;
  format: 'imei_only' | 'structured_json' | 'structured_delimited';
  imei: string | null;
  isValidImei: boolean;
  modelName?: string;
  brandName?: string;
  ram?: string;
  storage?: string;
  color?: string;
  batteryHealth?: number;
  ptaStatus?: PtaStatus;
  lotNumber?: string;
  purchaseCost?: number;
  sellingPrice?: number;
  notes?: string;
}

const MAX_PAYLOAD_LENGTH = 1024;

function sanitizeText(val: unknown, maxLen = 80): string | undefined {
  if (val === null || val === undefined) return undefined;
  const cleaned = String(val)
    .replace(/[<>"'`]/g, '')
    .trim();
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLen);
}

function normalizePtaStatus(raw: unknown): PtaStatus | undefined {
  if (!raw) return undefined;
  const s = String(raw).toLowerCase().trim();
  if (s.includes('jv') || s.includes('lock') || s.includes('carrier')) return 'JV / Locked';
  if (s.includes('non') || s.includes('unapproved') || s === 'no' || s === 'false') return 'Non-PTA';
  if (s.includes('pta') || s.includes('approved') || s.includes('official') || s === 'yes' || s === 'true') {
    return 'PTA Approved';
  }
  return undefined;
}

function normalizeStorage(raw: unknown): string | undefined {
  const s = sanitizeText(raw, 20);
  if (!s) return undefined;
  const match = normalizeDigits(s).match(/(\d+)\s*(mb|gb|tb)/i);
  if (match) {
    return `${match[1]}${match[2].toUpperCase()}`;
  }
  return s;
}

function normalizeBattery(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = parseInt(normalizeDigits(String(raw)).replace(/[^0-9]/g, ''), 10);
  if (Number.isNaN(num)) return undefined;
  return Math.max(0, Math.min(100, num));
}

function normalizeMoney(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = Number(normalizeDigits(String(raw)).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.min(MAX_SAFE_PKR, Math.round(num));
}

/**
 * Validates standard 15-digit IMEI (also accepts 14-16 digit IMEI/MEID strings from wholesale stickers).
 * Supports Urdu (۰-۹) and Eastern Arabic (٠-٩) numerals.
 */
export function extractCleanImei(input: string): { imei: string | null; isValidImei: boolean } {
  const normalized = normalizeDigits(input || '');
  const digits = normalized.replace(/[^0-9]/g, '');
  if (digits.length === 15) {
    return { imei: digits, isValidImei: true };
  }
  // Try finding a 15-digit sequence inside a longer string
  const match15 = normalized.match(/\b\d{15}\b/);
  if (match15) {
    return { imei: match15[0], isValidImei: true };
  }
  if (digits.length >= 14 && digits.length <= 16) {
    return { imei: digits, isValidImei: true };
  }
  return { imei: digits.length >= 8 ? digits : null, isValidImei: false };
}

/**
 * Smart QR / Barcode parser supporting BOTH:
 * 1. IMEI-only barcodes/QRs (e.g. "356789102345678" or "IMEI:356789102345678")
 * 2. Structured JSON QR labels (e.g. {"imei":"...","model":"iPhone 13","storage":"128GB","color":"Midnight","battery":92,"pta":"Non-PTA","lot":"DXB-01"})
 * 3. Delimited Key-Value or Pipe QR labels (e.g. "IMEI:3567...|MODEL:iPhone 13|STORAGE:128GB|COLOR:Midnight|BAT:92|PTA:Non-PTA|LOT:DXB-01")
 */
export function parsePhoneQrPayload(rawInput: string): ParsedPhoneQrResult {
  const raw = String(rawInput || '').trim().slice(0, MAX_PAYLOAD_LENGTH);

  // 1. Try JSON payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsedRaw = JSON.parse(raw) as unknown;
      if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
        throw new Error('Non-object JSON');
      }
      const parsed = parsedRaw as Record<string, unknown>;
      const imeiCandidate = String(
        parsed.imei || parsed.IMEI || parsed.imei1 || parsed.serial || parsed.sn || ''
      );
      const { imei, isValidImei } = extractCleanImei(imeiCandidate || raw);
      const modelName = sanitizeText(parsed.model || parsed.modelName || parsed.name || parsed.phone);
      const brandName = sanitizeText(parsed.brand || parsed.brandName) || inferBrandFromModel(modelName);

      return {
        raw,
        format: 'structured_json',
        imei,
        isValidImei,
        modelName,
        brandName,
        ram: normalizeStorage(parsed.ram || parsed.memory),
        storage: normalizeStorage(parsed.storage || parsed.rom || parsed.capacity),
        color: sanitizeText(parsed.color || parsed.colour, 30),
        batteryHealth: normalizeBattery(parsed.battery ?? parsed.batteryHealth ?? parsed.bh),
        ptaStatus: normalizePtaStatus(parsed.pta ?? parsed.ptaStatus),
        lotNumber: sanitizeText(parsed.lot || parsed.lotNumber || parsed.batch, 40),
        purchaseCost: normalizeMoney(parsed.cost ?? parsed.purchaseCost),
        sellingPrice: normalizeMoney(parsed.price ?? parsed.sellingPrice),
        notes: sanitizeText(parsed.notes, 160),
      };
    } catch {
      // Fall through to delimited/IMEI parsing
    }
  }

  // 2. Try structured delimited payload (pipe |, semicolon ;, newline, or multiple key:value pairs)
  if (raw.includes('|') || raw.includes(';') || raw.includes('\n') || raw.split(':').length > 2) {
    const tokens = raw
      .split(/[|;\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    let imeiCandidate = '';
    let modelName: string | undefined;
    let brandName: string | undefined;
    let ram: string | undefined;
    let storage: string | undefined;
    let color: string | undefined;
    let batteryHealth: number | undefined;
    let ptaStatus: PtaStatus | undefined;
    let lotNumber: string | undefined;
    let purchaseCost: number | undefined;
    let sellingPrice: number | undefined;

    for (const token of tokens) {
      const kvMatch = token.match(/^([a-zA-Z0-9_\-\s#]+)\s*[:=]\s*(.+)$/);
      if (kvMatch) {
        const key = kvMatch[1].toLowerCase().trim();
        const val = kvMatch[2].trim();

        if (key.includes('imei') || key === 'sn' || key.includes('serial')) {
          imeiCandidate = val;
        } else if (key.includes('model') || key === 'name' || key === 'phone' || key === 'device') {
          modelName = sanitizeText(val);
        } else if (key.includes('brand') || key === 'make') {
          brandName = sanitizeText(val, 40);
        } else if (key === 'ram' || key.includes('memory')) {
          ram = normalizeStorage(val);
        } else if (key.includes('stor') || key === 'rom' || key === 'gb' || key === 'cap') {
          storage = normalizeStorage(val);
        } else if (key.includes('col')) {
          color = sanitizeText(val, 30);
        } else if (key.includes('bat') || key === 'bh' || key === 'health') {
          batteryHealth = normalizeBattery(val);
        } else if (key.includes('pta') || key.includes('sim') || key.includes('lock')) {
          ptaStatus = normalizePtaStatus(val);
        } else if (key.includes('lot') || key.includes('batch') || key.includes('ship')) {
          lotNumber = sanitizeText(val, 40);
        } else if (key.includes('cost')) {
          purchaseCost = normalizeMoney(val);
        } else if (key.includes('price') || key.includes('sell') || key.includes('rate')) {
          sellingPrice = normalizeMoney(val);
        }
      } else {
        // Positional / heuristic token matching
        if (/^\d{14,16}$/.test(token.replace(/[^0-9]/g, '')) && !imeiCandidate) {
          imeiCandidate = token;
        } else if (/^\d+\s*(gb|tb)$/i.test(token) && !storage) {
          storage = normalizeStorage(token);
        } else if (/^\d{2,3}\s*%$/.test(token) && batteryHealth === undefined) {
          batteryHealth = normalizeBattery(token);
        } else if (/(pta|non-pta|jv|locked)/i.test(token) && !ptaStatus) {
          ptaStatus = normalizePtaStatus(token);
        } else if (/^(lot|dxb)/i.test(token) && !lotNumber) {
          lotNumber = sanitizeText(token, 40);
        } else if (/(iphone|samsung|galaxy|pixel|oneplus|xiaomi|redmi|oppo|vivo)/i.test(token) && !modelName) {
          modelName = sanitizeText(token);
        } else if (!color && token.length <= 24) {
          color = sanitizeText(token, 30);
        }
      }
    }

    const { imei, isValidImei } = extractCleanImei(imeiCandidate || raw);
    return {
      raw,
      format: 'structured_delimited',
      imei,
      isValidImei,
      modelName,
      brandName: brandName || inferBrandFromModel(modelName),
      ram,
      storage,
      color,
      batteryHealth,
      ptaStatus,
      lotNumber,
      purchaseCost,
      sellingPrice,
    };
  }

  // 3. Default: IMEI-only barcode/QR
  const { imei, isValidImei } = extractCleanImei(raw);
  return {
    raw,
    format: 'imei_only',
    imei,
    isValidImei,
  };
}

export function inferBrandFromModel(modelName?: string): string | undefined {
  const inferred = inferBrandNameFromText(modelName);
  return inferred || undefined;
}

/**
 * Procedural Web Audio tones (100% offline safe) for rapid warehouse lot scanning.
 */
export function playScanSuccessTone(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.08);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function playScanErrorTone(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.setValueAtTime(210, now + 0.1);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.24);
    osc.start(now);
    osc.stop(now + 0.25);
  } catch {
    // Ignore autoplay restrictions
  }
}
