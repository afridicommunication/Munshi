import React from 'react';
import { AlertCircle, RefreshCw, Zap, ZapOff } from '../../icons';
import { Button } from '../../ui/Button';

interface MobileQrCameraViewportProps {
  containerId: string;
  cameraError: string | null;
  isCameraLoading: boolean;
  hasTorch: boolean;
  torchOn: boolean;
  cameraCount: number;
  onToggleTorch: () => void;
  onSwitchCamera: () => void;
  onRetry: () => void;
}

export const MobileQrCameraViewport: React.FC<MobileQrCameraViewportProps> = ({
  containerId,
  cameraError,
  isCameraLoading,
  hasTorch,
  torchOn,
  cameraCount,
  onToggleTorch,
  onSwitchCamera,
  onRetry,
}) => {
  return (
    <div className="relative bg-[#0f172a] rounded-xl overflow-hidden h-[240px] flex items-center justify-center">
      <div id={containerId} className="w-full h-full overflow-hidden" />
      {!cameraError && !isCameraLoading && (
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-4">
          <div className="relative w-44 h-44 border-2 border-primary/80 rounded-xl">
            <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-primary" />
            <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-primary" />
            <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-primary" />
            <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-primary" />
          </div>
          <span className="mt-2.5 px-2.5 py-0.5 bg-black/60 rounded-lg text-white text-[11px]">
            Point at IMEI barcode or QR
          </span>
        </div>
      )}
      {!cameraError && (hasTorch || cameraCount > 1) && (
        <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
          {hasTorch && (
            <button
              type="button"
              onClick={onToggleTorch}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                torchOn ? 'bg-amber-400 text-black' : 'bg-black/60 text-white hover:bg-black/80'
              }`}
              title={torchOn ? 'Flash Off' : 'Flash On'}
            >
              {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
            </button>
          )}
          {cameraCount > 1 && (
            <button
              type="button"
              onClick={onSwitchCamera}
              className="w-8 h-8 rounded-lg bg-black/60 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              title="Switch Camera"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      )}
      {isCameraLoading && !cameraError && (
        <div className="absolute inset-0 bg-[#0f172a]/90 flex items-center justify-center gap-2 text-white text-xs z-20">
          <RefreshCw className="w-4 h-4 animate-spin text-primary" />
          <span>Starting camera...</span>
        </div>
      )}
      {cameraError && (
        <div className="absolute inset-0 bg-[#0f172a] p-4 flex flex-col items-center justify-center text-center text-xs text-slate-200 gap-3 z-20">
          <AlertCircle className="w-5 h-5 text-amber-400" />
          <p className="max-w-xs leading-relaxed">{cameraError}</p>
          <Button
            type="button"
            variant="primary"
            size="xs"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={onRetry}
          >
            Retry Camera
          </Button>
        </div>
      )}
    </div>
  );
};
