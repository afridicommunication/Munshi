import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from '../icons';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  const iconMap = {
    success: <CheckCircle2 animateOnMount variant="bold" className="w-4 h-4 sm:w-5 sm:h-5 text-[#16a34a] shrink-0 mt-0.5" />,
    error: <AlertCircle animateOnMount variant="bold" className="w-4 h-4 sm:w-5 sm:h-5 text-[#dc2626] shrink-0 mt-0.5" />,
    warning: <AlertTriangle animateOnMount variant="bold" className="w-4 h-4 sm:w-5 sm:h-5 text-[#d97706] shrink-0 mt-0.5" />,
    info: <Info animateOnMount variant="bold" className="w-4 h-4 sm:w-5 sm:h-5 text-[#2563eb] shrink-0 mt-0.5" />,
  };

  const bgMap = {
    success:
      'bg-white/95 backdrop-blur-md border-[#86efac] shadow-[0_10px_30px_-10px_rgba(22,163,74,0.22)] ring-1 ring-[#16a34a]/10',
    error:
      'bg-white/95 backdrop-blur-md border-[#fca5a5] shadow-[0_10px_30px_-10px_rgba(220,38,38,0.22)] ring-1 ring-[#dc2626]/10',
    warning:
      'bg-white/95 backdrop-blur-md border-[#fcd34d] shadow-[0_10px_30px_-10px_rgba(217,119,6,0.22)] ring-1 ring-[#d97706]/10',
    info:
      'bg-white/95 backdrop-blur-md border-[#93c5fd] shadow-[0_10px_30px_-10px_rgba(37,99,235,0.2)] ring-1 ring-[#2563eb]/10',
  };

  const pulseDotMap = {
    success: 'bg-[#16a34a]',
    error: 'bg-[#dc2626]',
    warning: 'bg-[#d97706]',
    info: 'bg-[#2563eb]',
  };

  return (
    <div className="toast-container fixed top-3 right-3 sm:top-4 sm:right-4 z-50 flex flex-col gap-1.5 sm:gap-2 w-[74vw] max-w-[310px] sm:w-full sm:max-w-sm pointer-events-none">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: -18, scale: 0.92, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.92, y: -8, filter: 'blur(2px)', transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.8 }}
            className={`pointer-events-auto flex items-start gap-2 sm:gap-3 px-3 py-2.5 sm:p-3.5 rounded-2xl border ${bgMap[toast.type]}`}
          >
            <div className="relative flex items-center justify-center shrink-0">
              {iconMap[toast.type]}
              <span
                className={`absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full animate-ping ${pulseDotMap[toast.type]}`}
                aria-hidden="true"
              />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-[11px] sm:text-xs font-bold text-[#1b1f1c] tracking-tight leading-tight break-words">
                {toast.title}
              </h4>
              {toast.description && (
                <p className="text-[11.5px] sm:text-[12.5px] text-[#4b5563] mt-0.5 leading-snug break-words">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#9ca3af] hover:text-[#1b1f1c] p-0.5 rounded-full hover:bg-black/5 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
