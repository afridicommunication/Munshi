import React from 'react';
import { cn } from '@/lib/utils';

export interface FormFieldProps {
  label?: string;
  htmlFor?: string;
  requiredIndicator?: boolean;
  labelTone?: 'uppercase' | 'compact';
  error?: string;
  helperText?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  requiredIndicator,
  labelTone = 'compact',
  error,
  helperText,
  action,
  className,
  children,
}) => {
  return (
    <div className={cn('w-full space-y-1.5 min-w-0', className)}>
      {(label || action) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label
              htmlFor={htmlFor}
              className={
                labelTone === 'uppercase'
                  ? 'block text-xs font-semibold uppercase tracking-wider text-[#4b5563]'
                  : 'block text-xs font-semibold text-[#4b5563]'
              }
            >
              {label}
              {requiredIndicator && <span className="text-[#dc2626] ml-1 font-bold">*</span>}
            </label>
          )}
          {action}
        </div>
      )}
      {children}
      {error ? (
        <p className="text-xs font-medium text-[#dc2626] flex items-center gap-1 mt-1">
          <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p className="text-xs text-[#6b7280]">{helperText}</p>
      ) : null}
    </div>
  );
};

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  requiredIndicator?: boolean;
  leftElement?: React.ReactNode;
  rightElement?: React.ReactNode;
  inputSize?: 'sm' | 'md';
  variant?: 'default' | 'filled';
  labelTone?: 'uppercase' | 'compact';
  labelAction?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      requiredIndicator,
      leftElement,
      rightElement,
      inputSize = 'md',
      variant = 'default',
      labelTone = 'uppercase',
      labelAction,
      containerClassName,
      className = '',
      id,
      dir,
      type,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const resolvedDir = dir ?? (!type || type === 'text' || type === 'search' ? 'auto' : undefined);
    const sizeClasses =
      inputSize === 'sm' ? 'h-9 px-2.5 text-xs rounded-lg' : 'h-10 px-3.5 text-base sm:text-sm rounded-lg';
    const variantClasses =
      variant === 'filled'
        ? 'h-auto py-3.5 bg-surface-muted hover:bg-surface-hover focus:bg-surface-card rounded-xl border-transparent focus:border-brand focus:ring-2 focus:ring-brand/20 shadow-none font-medium'
        : 'bg-white border shadow-2xs focus:ring-2 focus:ring-primary focus:border-primary';

    return (
      <FormField
        label={label}
        htmlFor={inputId}
        requiredIndicator={requiredIndicator}
        labelTone={labelTone}
        error={error}
        helperText={helperText}
        action={labelAction}
        className={containerClassName}
      >
        <div className="relative flex items-center">
          {leftElement && (
            <div className="absolute left-3.5 flex items-center pointer-events-none text-[#6b7280]">
              {leftElement}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            type={type}
            dir={resolvedDir}
            className={cn(
              'w-full text-[#1b1f1c] border transition-colors placeholder:text-[#9ca3af] focus:outline-none disabled:bg-[#f2f5ef] disabled:text-[#9ca3af] disabled:cursor-not-allowed',
              sizeClasses,
              variantClasses,
              leftElement ? 'pl-10' : '',
              rightElement ? 'pr-10' : '',
              error ? 'border-[#dc2626] ring-1 ring-[#dc2626] focus:ring-[#dc2626]' : variant === 'filled' ? '' : 'border-[#dde5dc]',
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-3 flex items-center text-[#6b7280]">{rightElement}</div>
          )}
        </div>
      </FormField>
    );
  }
);

Input.displayName = 'Input';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
  requiredIndicator?: boolean;
  labelTone?: 'uppercase' | 'compact';
  containerClassName?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      error,
      helperText,
      requiredIndicator,
      labelTone = 'compact',
      containerClassName,
      className = '',
      id,
      rows = 3,
      ...props
    },
    ref
  ) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <FormField
        label={label}
        htmlFor={inputId}
        requiredIndicator={requiredIndicator}
        labelTone={labelTone}
        error={error}
        helperText={helperText}
        className={containerClassName}
      >
        <textarea
          id={inputId}
          ref={ref}
          rows={rows}
          className={cn(
            'w-full p-2.5 bg-white text-[#1b1f1c] text-sm border rounded-lg transition-colors placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary disabled:bg-[#f2f5ef] disabled:text-[#9ca3af] resize-none',
            error ? 'border-[#dc2626] ring-1 ring-[#dc2626] focus:ring-[#dc2626]' : 'border-[#dde5dc]',
            className
          )}
          {...props}
        />
      </FormField>
    );
  }
);

Textarea.displayName = 'Textarea';
