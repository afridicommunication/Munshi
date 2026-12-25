import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X } from '../icons';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  bodyClassName?: string;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth,
  size,
  bodyClassName,
}) => {
  const resolvedMaxWidth = maxWidth || size || 'md';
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

  const maxStyles = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-2xl',
    '2xl': 'max-w-4xl',
    '3xl': 'max-w-5xl',
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 print:p-0">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs no-print"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className={`relative w-full ${maxStyles[resolvedMaxWidth]} bg-white border border-[#dde5dc] rounded-2xl shadow-xl z-10 overflow-hidden flex flex-col max-h-[96vh] sm:max-h-[90vh] print:max-h-none print:border-none print:shadow-none print:rounded-none`}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-[#dde5dc] shrink-0 no-print">
              <div className="min-w-0 pr-2">
                <h3 className="text-sm sm:text-lg font-bold text-[#1b1f1c] font-['IBM_Plex_Sans'] truncate">{title}</h3>
                {description && <p className="text-xs text-[#6b7280] mt-0.5 sm:mt-1">{description}</p>}
              </div>
              <button
                onClick={onClose}
                className="text-[#6b7280] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] p-1.5 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className={bodyClassName || 'p-4 sm:p-6 overflow-y-auto flex-1'}>{children}</div>

            {/* Footer */}
            {footer && <div className="p-3 sm:p-4 sm:px-6 bg-[#f2f5ef]/50 border-t border-[#dde5dc] flex items-center justify-end gap-3 shrink-0 no-print">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
