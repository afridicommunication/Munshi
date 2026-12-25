import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import {
  X,
  Camera,
  RefreshCw,
  Zap,
  ZapOff,
  CheckCircle2,
  AlertCircle,
  Barcode,
  ArrowRight,
} from '../icons';
import { Button } from '../ui/Button';

export interface CameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcodeText: string) => void;
  lastScannedItem?: {
    name: string;
    sku: string;
    sellingPrice: number;
    unitCount: number;
    cartonPackSize?: number;
  } | null;
}

const playScannerBeep = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.08);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Ignore if audio context is restricted
  }
};

export const CameraBarcodeScannerModal: React.FC<CameraBarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onScan,
  lastScannedItem,
}) => {
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string>('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorchCapability, setHasTorchCapability] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [recentScannedCode, setRecentScannedCode] = useState<string | null>(null);
  const [retryTrigger, setRetryTrigger] = useState(0);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<string>('');
  const lastScanTimestampRef = useRef<number>(0);
  const containerId = 'pos-camera-qr-scanner-viewport';

  const handleDetectedCode = useCallback(
    (decodedText: string) => {
      const cleanCode = decodedText.trim();
      if (!cleanCode) return;

      const now = Date.now();
      if (lastCodeRef.current === cleanCode && now - lastScanTimestampRef.current < 1500) {
        return;
      }

      lastCodeRef.current = cleanCode;
      lastScanTimestampRef.current = now;
      setRecentScannedCode(cleanCode);
      playScannerBeep();
      onScan(cleanCode);
    },
    [onScan]
  );

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setIsInitializing(true);
    setErrorMessage(null);
    setRecentScannedCode(null);

    const initScanner = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (isMounted) {
          setErrorMessage('Camera not available on this device.');
          setIsInitializing(false);
        }
        return;
      }

      try {
        const { Html5Qrcode: Html5QrcodeCls, Html5QrcodeSupportedFormats } = await import(
          'html5-qrcode'
        );
        if (!isMounted) return;

        const formatsToSupport = [
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.ITF,
        ];

        if (scannerRef.current) {
          try {
            if (scannerRef.current.isScanning) {
              await scannerRef.current.stop();
            }
            scannerRef.current.clear();
          } catch {}
        }

        const scanner = new Html5QrcodeCls(containerId, {
          formatsToSupport,
          verbose: false,
        });
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (isMounted) {
              handleDetectedCode(decodedText);
            }
          },
          () => {}
        );

        try {
          const devices = await Html5QrcodeCls.getCameras();
          if (isMounted && devices && devices.length > 0) {
            setCameras(devices);
            setActiveCameraId(devices[0].id);
          }
        } catch {}

        try {
          const track = (scanner as any).getRunningTrackCameraCapabilities?.();
          if (track && track.torchFeature && track.torchFeature().isSupported()) {
            setHasTorchCapability(true);
          }
        } catch {
          setHasTorchCapability(false);
        }

        if (isMounted) {
          setIsInitializing(false);
        }
      } catch (err: any) {
        if (!isMounted) return;
        const errStr = (err?.message || String(err)).toLowerCase();
        if (errStr.includes('notallowederror') || errStr.includes('permission') || errStr.includes('denied')) {
          setErrorMessage('Camera permission is blocked. Allow camera access in your browser bar.');
        } else if (errStr.includes('notfounderror') || errStr.includes('devicesnotfound')) {
          setErrorMessage('No camera found on this device.');
        } else {
          setErrorMessage('Unable to start camera.');
        }
        setIsInitializing(false);
      }
    };

    const timer = setTimeout(() => {
      initScanner();
    }, 120);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      if (scannerRef.current) {
        const scannerInstance = scannerRef.current;
        scannerRef.current = null;
        try {
          if (scannerInstance.isScanning) {
            scannerInstance
              .stop()
              .then(() => scannerInstance.clear())
              .catch(() => {});
          } else {
            scannerInstance.clear();
          }
        } catch {}
      }
    };
  }, [isOpen, handleDetectedCode, retryTrigger]);

  const handleSwitchCamera = async () => {
    if (!scannerRef.current || cameras.length <= 1) return;
    const currentIndex = cameras.findIndex((c) => c.id === activeCameraId);
    const nextCamera = cameras[(currentIndex + 1) % cameras.length];

    try {
      setIsInitializing(true);
      if (scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
      setActiveCameraId(nextCamera.id);
      await scannerRef.current.start(
        nextCamera.id,
        {
          fps: 15,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        },
        (decodedText) => handleDetectedCode(decodedText),
        () => {}
      );
      setIsInitializing(false);
    } catch {
      setIsInitializing(false);
    }
  };

  const handleToggleTorch = async () => {
    if (!scannerRef.current) return;
    try {
      const nextState = !torchOn;
      await (scannerRef.current as any).applyVideoConstraints({
        advanced: [{ torch: nextState }],
      });
      setTorchOn(nextState);
    } catch {}
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      handleDetectedCode(manualCode.trim());
      setManualCode('');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto no-print">
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl z-10 overflow-hidden border border-[#dde5dc] flex flex-col">
        {/* Clean Minimal Header */}
        <div className="px-4 py-3.5 bg-white border-b border-[#dde5dc] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-[#1b1f1c] font-heading truncate">
              Camera Scanner
            </h3>
          </div>

          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Close scanner"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>

        {/* Camera Viewport */}
        <div className="relative bg-[#0f172a] h-[270px] flex items-center justify-center overflow-hidden">
          <div id={containerId} className="w-full h-full overflow-hidden" />

          {/* Clean Scan Box Overlay */}
          {!errorMessage && !isInitializing && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-4">
              <div className="relative w-48 h-48 border-2 border-primary/80 rounded-xl">
                <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-primary" />
                <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-primary" />
                <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-primary" />
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-primary" />
              </div>
              <span className="mt-3 px-3 py-1 bg-black/60 rounded-lg text-white text-xs">
                Point at QR or barcode
              </span>
            </div>
          )}

          {/* Torch / Flip Camera */}
          {!errorMessage && (
            <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
              {hasTorchCapability && (
                <button
                  type="button"
                  onClick={handleToggleTorch}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    torchOn ? 'bg-amber-400 text-black' : 'bg-black/55 text-white hover:bg-black/75'
                  }`}
                  title={torchOn ? 'Flash Off' : 'Flash On'}
                >
                  {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                </button>
              )}

              {cameras.length > 1 && (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="w-9 h-9 rounded-lg bg-black/55 hover:bg-black/75 text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Switch Camera"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Loading State */}
          {isInitializing && !errorMessage && (
            <div className="absolute inset-0 bg-[#0f172a]/90 flex flex-col items-center justify-center gap-2 text-white z-20">
              <RefreshCw className="w-5 h-5 animate-spin text-primary" />
              <span className="text-xs font-medium">Opening camera...</span>
            </div>
          )}

          {/* Simple Camera Unavailable State */}
          {errorMessage && (
            <div className="absolute inset-0 bg-[#0f172a] p-6 flex flex-col items-center justify-center text-center text-white z-20 gap-3.5">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <AlertCircle className="w-5 h-5" />
              </div>
              <p className="text-xs text-slate-200 max-w-xs leading-relaxed">
                {errorMessage}
              </p>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => {
                  setErrorMessage(null);
                  setIsInitializing(true);
                  setRetryTrigger((prev) => prev + 1);
                }}
              >
                Retry Camera
              </Button>
            </div>
          )}
        </div>

        {/* Minimal Last Scanned Confirmation */}
        {recentScannedCode && (
          <div className="px-4 py-2.5 bg-[#f0fdf4] border-t border-[#bbf7d0] flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#16a34a] shrink-0" />
              <span className="font-bold text-[#14532d] truncate">
                {lastScannedItem ? lastScannedItem.name : recentScannedCode}
              </span>
            </div>
            {lastScannedItem && (
              <span className="font-mono tabular-nums font-bold text-primary shrink-0">
                Rs. {lastScannedItem.sellingPrice.toLocaleString()}
              </span>
            )}
          </div>
        )}

        {/* Simple Manual Entry Footer */}
        <div className="p-4 bg-white border-t border-[#dde5dc] space-y-3">
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Barcode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6b7280]" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Type IMEI or barcode..."
                className="w-full h-10 pl-9 pr-3 text-xs bg-[#fcfdfa] border border-[#dde5dc] rounded-xl focus:outline-none focus:ring-2 focus:ring-primary text-[#1b1f1c]"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!manualCode.trim()}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              Add
            </Button>
          </form>

          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
