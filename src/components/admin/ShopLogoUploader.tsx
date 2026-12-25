import React, { useRef, useState } from 'react';
import { Upload, X, Link2, ImageIcon, CheckCircle2, AlertCircle, Store } from '../icons';

interface ShopLogoUploaderProps {
  value: string | null;
  shopName: string;
  onChange: (nextLogoUrl: string | null) => void;
}

const ACCEPTED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_SOURCE_BYTES = 5 * 1024 * 1024; // 5MB pre-resize cap
const MAX_DIMENSION = 512;

async function resizeImageToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Preserve transparency for PNG/WebP, compress JPEG otherwise
  const preferPng = file.type === 'image/png';
  let result = canvas.toDataURL(preferPng ? 'image/png' : 'image/webp', 0.88);
  if (result.length > 480_000) {
    result = canvas.toDataURL('image/jpeg', 0.82);
  }
  if (result.length > 620_000) {
    result = canvas.toDataURL('image/jpeg', 0.68);
  }
  return result;
}

export const ShopLogoUploader: React.FC<ShopLogoUploaderProps> = ({
  value,
  shopName,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [urlDraft, setUrlDraft] = useState(
    value && value.startsWith('https://') ? value : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (!ACCEPTED_TYPES.has(file.type)) {
      setError('Please upload a PNG, JPG, or WEBP image file.');
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setError('Image file is too large. Please choose an image under 5MB.');
      return;
    }

    setIsProcessing(true);
    try {
      const optimized = await resizeImageToDataUrl(file);
      setImgBroken(false);
      onChange(optimized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    setError(null);
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      onChange(null);
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setError('Only secure HTTPS image URLs are allowed.');
        return;
      }
      setImgBroken(false);
      onChange(trimmed);
    } catch {
      setError('Please enter a valid HTTPS image URL.');
    }
  };

  const hasValidImage = Boolean(value && !imgBroken);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <label className="block text-sm font-semibold text-slate-900">
            Branch Logo &amp; Brand Mark
          </label>
          <p className="text-xs text-slate-500 mt-0.5">
            Displayed on the branch POS sidebar, header, and printed customer invoices.
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setMode('upload');
              setError(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'upload'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upload File
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('url');
              setError(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'url'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            HTTPS URL
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        {/* Live Preview Panel */}
        <div className="md:col-span-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
              {hasValidImage ? (
                <img
                  src={value!}
                  alt={`${shopName || 'Shop'} logo`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgBroken(true)}
                  className="w-full h-full object-contain p-1"
                />
              ) : (
                <Store className="w-6 h-6 text-primary" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">
                {shopName.trim() || 'New Branch'}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {hasValidImage ? 'Custom logo active' : 'Default store icon active'}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200/80 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              {hasValidImage ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-medium">Ready for POS &amp; Invoices</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>PNG, JPG, or WEBP</span>
                </>
              )}
            </span>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setUrlDraft('');
                  setImgBroken(false);
                  setError(null);
                }}
                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700 font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>

        {/* Upload Dropzone or URL Input */}
        <div className="md:col-span-7">
          {mode === 'upload' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`h-full min-h-[116px] rounded-xl border border-dashed px-4 py-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#20a386] bg-[#e8f7f3]/60'
                  : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleFile(e.target.files?.[0])}
                className="hidden"
              />
              <Upload className="w-5 h-5 text-slate-500 mb-2" />
              <div className="text-sm font-medium text-slate-800">
                {isProcessing
                  ? 'Optimizing logo...'
                  : value
                    ? 'Click or drop to replace logo'
                    : 'Click to upload or drag logo here'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                PNG, JPG, or WEBP · Auto-resized to 512×512px
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[116px] rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-center gap-2.5">
              <label className="text-xs font-medium text-slate-700">
                Direct HTTPS Logo Image URL
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    placeholder="https://example.com/shop-logo.png"
                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#20a386]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleApplyUrl}
                  className="h-10 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Apply URL
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Must start with https:// and point directly to a PNG, JPG, or WEBP image.
              </p>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
