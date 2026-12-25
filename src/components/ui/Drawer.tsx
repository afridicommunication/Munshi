import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from '../icons';

export interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  side?: 'right' | 'left';
}

function useIsDesktopDrawer(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 640px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 640px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  side = 'right',
}) => {
  const isDesktop = useIsDesktopDrawer();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const sizeStyles = {
    sm: 'sm:max-w-[400px]',
    md: 'sm:max-w-[560px]',
    lg: 'sm:max-w-[740px]',
    xl: 'sm:max-w-[920px]',
  };

  const slideOffsetX = side === 'left' ? '-100%' : '100%';
  const panelInitial = isDesktop ? { x: slideOffsetX, y: 0 } : { x: 0, y: '100%' };
  const panelAnimate = { x: 0, y: 0 };
  const panelExit = isDesktop ? { x: slideOffsetX, y: 0 } : { x: 0, y: '100%' };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className={`fixed inset-0 z-50 overflow-hidden flex items-end sm:items-stretch ${
            side === 'left' ? 'sm:justify-start' : 'sm:justify-end'
          }`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onClose}
          />
          {/* Mobile (< sm): bottom sheet sliding up | Desktop (sm+): horizontal side slide-over drawer */}
          <motion.div
            key={isDesktop ? `desktop-${side}` : 'mobile-sheet'}
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${sizeStyles[size]} bg-white border-t sm:border-t-0 ${
              side === 'left' ? 'sm:border-r' : 'sm:border-l'
            } border-[#dde5dc] shadow-2xl z-10 flex flex-col max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-2xl sm:rounded-none overflow-hidden`}
          >
            {/* Mobile Bottom-Sheet Handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#d1dbd0]" />
            </div>

            {/* Header */}
            <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#dde5dc] bg-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#1b1f1c] font-heading leading-tight truncate">
                  {title}
                </h2>
                {subtitle && <p className="text-xs text-[#6b7280] mt-0.5 truncate">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-[#6b7280] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] p-2 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label="Close panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">{children}</div>

            {/* Sticky Footer */}
            {footer && (
              <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-[#dde5dc] bg-[#f7f8f4] flex items-center justify-end gap-2.5 shrink-0">
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
