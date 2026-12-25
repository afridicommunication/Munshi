import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Trash2 } from '../icons';

export interface ConfirmDeleteButtonProps {
  onConfirm: () => void | Promise<void>;
  ariaLabel: string;
  label?: string;
  disabled?: boolean;
}

const BUBBLE_SPRING = {
  type: 'spring',
  stiffness: 460,
  damping: 24,
  mass: 0.72,
} as const;

const TAP_SPRING = {
  type: 'spring',
  stiffness: 480,
  damping: 20,
  mass: 0.68,
} as const;

export const ConfirmDeleteButton: React.FC<ConfirmDeleteButtonProps> = ({
  onConfirm,
  ariaLabel,
  label,
  disabled = false,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirming) return;

    const timer = window.setTimeout(() => setConfirming(false), 15_000);
    const onPointerDown = (e: PointerEvent) => {
      if (btnRef.current && !btnRef.current.contains(e.target as Node)) {
        setConfirming(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirming(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [confirming]);

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled || busy) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    try {
      setBusy(true);
      await onConfirm();
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  const buttonNode = (
    <motion.button
      ref={btnRef}
      type="button"
      aria-label={confirming ? `Confirm ${ariaLabel}` : ariaLabel}
      disabled={disabled || busy}
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.88 }}
      animate={label ? { scale: 1 } : { width: confirming ? 80 : 32, scale: 1 }}
      transition={{ width: BUBBLE_SPRING, scale: TAP_SPRING }}
      onClick={handleClick}
      className={`relative h-[32px] overflow-hidden inline-flex items-center justify-center rounded-full text-[11px] font-bold shrink-0 cursor-pointer border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        label ? 'px-3.5 min-w-[78px]' : ''
      } ${
        confirming
          ? 'bg-rose-600 border-rose-600 text-white shadow-[0_1px_2px_rgba(225,29,72,0.16)]'
          : 'bg-rose-50/80 border-rose-200/80 text-rose-600 hover:bg-rose-100 hover:text-rose-700 hover:border-rose-300'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {confirming ? (
          <motion.span
            key="confirm-text"
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.72 }}
            transition={{ duration: 0.14 }}
            className="whitespace-nowrap"
          >
            {busy ? '...' : 'Confirm?'}
          </motion.span>
        ) : (
          <motion.span
            key="idle-icon"
            initial={{ opacity: 0, scale: 0.65 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.55, rotate: -18 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {label && <span>{label}</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );

  if (label) return buttonNode;

  return (
    <span
      className="inline-flex items-center justify-end w-[80px] h-[32px] shrink-0 align-middle"
      onClick={(e) => e.stopPropagation()}
    >
      {buttonNode}
    </span>
  );
};
