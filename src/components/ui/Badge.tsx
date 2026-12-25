import React from 'react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', size = 'md', className = '', ...props }) => {
  const variants = {
    default: 'bg-[#f2f5ef] text-[#4b5563] border border-[#dde5dc]',
    success: 'bg-[#eef7f0] text-[#16a34a] border border-[#bbf7d0]',
    warning: 'bg-[#fff8e8] text-[#b45309] border border-[#fde68a]',
    danger: 'bg-[#fef2f2] text-[#dc2626] border border-[#fecaca]',
    info: 'bg-[#eff6ff] text-[#2563eb] border border-[#bfdbfe]',
    accent: 'bg-[#fff8e5] text-[#92400e] border border-[#fde68a]',
    outline: 'bg-transparent text-[#4b5563] border border-[#dde5dc]',
  };

  const sizes = {
    sm: 'text-[10px] px-2 py-0.5 font-semibold',
    md: 'text-xs px-2.5 py-1 font-semibold',
    lg: 'text-xs px-3 py-1.5 font-bold',
  };

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full uppercase tracking-wider whitespace-nowrap transition-colors ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
};
