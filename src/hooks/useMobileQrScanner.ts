import { useCallback, useEffect, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';

export function useMobileQrScanner(params: {
  isOpen: boolean;
  cameraActive: boolean;
  containerId: string;
  onScan: (decodedText: string) => void;
}) {
  const { isOpen, cameraActive, containerId, onScan } = params;

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [cameras, setCameras] = useState<{ id: string; label: string }[]>([]);
  const [activeCameraId, setActiveCameraId] = useState('');
  const [retryTrigger, setRetryTrigger] = useState(0);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const stopPromiseRef = useRef<Promise<void>>(Promise.resolve());
  const lastCodeRef = useRef('');
  const lastScanTimeRef = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  const stopScannerInstance = useCallback(async (inst: Html5Qrcode) => {
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // Ignore transition errors if scanner already stopped
    }
    try {
      inst.clear();
    } catch {
      // Ignore if container was already unmounted
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !cameraActive) {
      setIsCameraLoading(false);
      setCameraError(null);
      setTorchOn(false);
      setHasTorch(false);
      setCameras([]);
      setActiveCameraId('');
      return;
    }

    let cancelled = false;
    setIsCameraLoading(true);
    setCameraError(null);
    setTorchOn(false);
    setHasTorch(false);

    const startCamera = async () => {
      await stopPromiseRef.current;
      if (cancelled) return;

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!cancelled) {
          setCameraError('Camera unavailable. Use USB scanner or type IMEI.');
          setIsCameraLoading(false);
        }
        return;
      }

      if (!document.getElementById(containerId)) return;

      const { Html5Qrcode: Html5QrcodeCls, Html5QrcodeSupportedFormats } = await import(
        'html5-qrcode'
      );
      if (cancelled || !document.getElementById(containerId)) return;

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

      const scanConfig = {
        fps: 15,
        qrbox: { width: 220, height: 220 },
        aspectRatio: 1.0,
      };

      const onDecodeSuccess = (decodedText: string) => {
        if (cancelled) return;
        const now = Date.now();
        if (lastCodeRef.current === decodedText && now - lastScanTimeRef.current < 1600) return;
        lastCodeRef.current = decodedText;
        lastScanTimeRef.current = now;
        onScanRef.current(decodedText);
      };

      let scanner: Html5Qrcode | null = null;
      try {
        scanner = new Html5QrcodeCls(containerId, {
          formatsToSupport,
          verbose: false,
        });
        scannerRef.current = scanner;

        try {
          await scanner.start({ facingMode: 'environment' }, scanConfig, onDecodeSuccess, () => {});
        } catch (envErr: any) {
          const envErrStr = (envErr?.message || String(envErr)).toLowerCase();
          const isPermissionDenied =
            envErrStr.includes('notallowederror') ||
            envErrStr.includes('permission') ||
            envErrStr.includes('denied');
          if (isPermissionDenied || cancelled) {
            throw envErr;
          }
          const fallbackDevices = await Html5QrcodeCls.getCameras();
          if (!fallbackDevices || fallbackDevices.length === 0) {
            throw envErr;
          }
          await scanner.start(fallbackDevices[0].id, scanConfig, onDecodeSuccess, () => {});
        }

        if (cancelled) {
          scannerRef.current = null;
          stopPromiseRef.current = stopScannerInstance(scanner);
          return;
        }

        try {
          const devices = await Html5QrcodeCls.getCameras();
          if (!cancelled && devices && devices.length > 0) {
            setCameras(devices);
            setActiveCameraId(devices[0].id);
          }
        } catch {}

        try {
          const caps = (scanner as any).getRunningTrackCameraCapabilities?.();
          if (!cancelled && caps?.torchFeature?.().isSupported()) {
            setHasTorch(true);
          }
        } catch {
          if (!cancelled) setHasTorch(false);
        }

        if (!cancelled) setIsCameraLoading(false);
      } catch (err: any) {
        if (scanner && scannerRef.current === scanner) {
          scannerRef.current = null;
          stopPromiseRef.current = stopScannerInstance(scanner);
        }
        if (cancelled) return;
        const errStr = (err?.message || String(err)).toLowerCase();
        if (
          errStr.includes('notallowederror') ||
          errStr.includes('permission') ||
          errStr.includes('denied')
        ) {
          setCameraError('Camera permission is blocked. Allow camera access in your browser bar.');
        } else if (errStr.includes('notfounderror') || errStr.includes('devicesnotfound')) {
          setCameraError('No camera found on this device.');
        } else {
          setCameraError('Unable to start camera. Retry or type IMEI.');
        }
        setIsCameraLoading(false);
      }
    };

    const timer = setTimeout(startCamera, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      const inst = scannerRef.current;
      scannerRef.current = null;
      if (inst) {
        stopPromiseRef.current = stopScannerInstance(inst);
      }
    };
  }, [isOpen, cameraActive, containerId, retryTrigger, stopScannerInstance]);

  const handleSwitchCamera = async () => {
    if (!scannerRef.current || cameras.length <= 1) return;
    const currentIndex = cameras.findIndex((c) => c.id === activeCameraId);
    const nextCamera = cameras[(currentIndex + 1) % cameras.length];

    try {
      setIsCameraLoading(true);
      if (scannerRef.current.isScanning) {
        await scannerRef.current.stop();
      }
      setActiveCameraId(nextCamera.id);
      await scannerRef.current.start(
        nextCamera.id,
        {
          fps: 15,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          const now = Date.now();
          if (lastCodeRef.current === decodedText && now - lastScanTimeRef.current < 1600) return;
          lastCodeRef.current = decodedText;
          lastScanTimeRef.current = now;
          onScanRef.current(decodedText);
        },
        () => {}
      );
      setIsCameraLoading(false);
    } catch {
      setIsCameraLoading(false);
    }
  };

  const handleToggleTorch = async () => {
    if (!scannerRef.current) return;
    try {
      const next = !torchOn;
      await (scannerRef.current as any).applyVideoConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {}
  };

  const retryCamera = () => {
    setCameraError(null);
    setIsCameraLoading(true);
    setRetryTrigger((prev) => prev + 1);
  };

  return {
    cameraError,
    isCameraLoading,
    torchOn,
    hasTorch,
    cameraCount: cameras.length,
    handleSwitchCamera,
    handleToggleTorch,
    retryCamera,
  };
}
