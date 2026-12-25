import React from 'react';
import { cn } from '@/lib/utils';

export interface ActionLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: 'inline' | 'outline' | 'primary' | 'secondary';
  size?: 'xs' | 'sm' | 'md';
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  external?: boolean;
}

const LINK_VARIANTS = {
  inline: 'text-primary font-semibold hover:underline inline-flex items-center gap-1',
  outline:
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold border border-[#dde5dc] bg-white text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors',
  primary:
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold bg-primary text-white hover:bg-primary-hover transition-colors',
  secondary:
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold border border-[#dde5dc] bg-[#f2f5ef] text-[#1b1f1c] hover:bg-[#e5ebe1] transition-colors',
};

const LINK_SIZES = {
  xs: 'h-7 px-2.5 text-xs',
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
};

export const ActionLink: React.FC<ActionLinkProps> = ({
  variant = 'outline',
  size = 'sm',
  leftIcon,
  rightIcon,
  external = false,
  className,
  children,
  rel,
  target,
  ...props
}) => {
  return (
    <a
      target={external ? '_blank' : target}
      rel={external ? 'noopener noreferrer' : rel}
      className={cn(
        LINK_VARIANTS[variant],
        variant !== 'inline' && LINK_SIZES[size],
        className
      )}
      {...props}
    >
      {leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="shrink-0 inline-flex items-center">{rightIcon}</span>}
    </a>
  );
};
