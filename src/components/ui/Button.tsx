import React from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'outline'
  | 'secondary'
  | 'warning'
  | 'ghost'
  | 'destructive'
  | 'danger'
  | 'link';

export type ButtonSize =
  | 'xs'
  | 'sm'
  | 'md'
  | 'default'
  | 'lg'
  | 'icon'
  | 'icon-xs'
  | 'icon-sm'
  | 'icon-md'
  | 'icon-lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_STYLES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-white border border-transparent hover:bg-primary-hover active:bg-primary-dark shadow-2xs',
  outline:
    'bg-white text-[#1b1f1c] border border-[#dde5dc] hover:bg-[#f2f5ef] hover:border-[#c8d5c7] active:bg-[#e6ece2]',
  secondary:
    'bg-[#f2f5ef] text-[#1b1f1c] border border-[#dde5dc] hover:bg-[#e5ebe1] active:bg-[#d8e0d4]',
  warning:
    'bg-[#fff8e8] text-[#92400e] border border-[#fde68a] hover:bg-[#fef3c7] active:bg-[#fde68a]/60',
  ghost:
    'bg-transparent text-[#4b5563] border border-transparent hover:bg-[#f2f5ef] hover:text-[#1b1f1c]',
  destructive:
    'bg-[#dc2626] text-white border border-transparent hover:bg-[#b91c1c] active:bg-[#991b1b] shadow-2xs',
  danger:
    'bg-[#dc2626] text-white border border-transparent hover:bg-[#b91c1c] active:bg-[#991b1b] shadow-2xs',
  link: 'bg-transparent text-primary border-0 underline-offset-4 hover:underline p-0 h-auto font-semibold',
};

const SIZE_STYLES: Record<ButtonSize, string> = {
  xs: 'h-8 px-2.5 text-xs font-semibold gap-1.5 rounded-lg',
  sm: 'h-9 px-3.5 text-xs font-semibold gap-2 rounded-lg',
  md: 'h-10 px-4 text-sm font-semibold gap-2 rounded-xl',
  default: 'h-10 px-4 text-sm font-semibold gap-2 rounded-xl',
  lg: 'h-12 px-6 text-sm font-bold gap-2.5 rounded-xl',
  icon: 'h-10 w-10 p-0 rounded-xl',
  'icon-xs': 'h-7 w-7 p-0 rounded-lg',
  'icon-sm': 'h-9 w-9 p-0 rounded-lg',
  'icon-md': 'h-10 w-10 p-0 rounded-xl',
  'icon-lg': 'h-11 w-11 p-0 rounded-xl',
};

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  className = '',
  disabled,
  type = 'button',
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center transition-colors duration-150 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none cursor-pointer whitespace-nowrap leading-none shrink-0';

  const variantClasses = VARIANT_STYLES[variant] ?? VARIANT_STYLES.primary;
  const sizeClasses = SIZE_STYLES[size] ?? SIZE_STYLES.md;
  const widthClass = fullWidth ? 'w-full' : '';

  return (
    <button
      type={type}
      className={cn(baseStyles, variantClasses, sizeClasses, widthClass, className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <>
          <svg className="animate-spin h-4 w-4 text-current shrink-0" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span>Saving...</span>
        </>
      ) : (
        <>
          {leftIcon && <span className="inline-flex items-center justify-center shrink-0">{leftIcon}</span>}
          {children}
          {rightIcon && <span className="inline-flex items-center justify-center shrink-0">{rightIcon}</span>}
        </>
      )}
    </button>
  );
};
