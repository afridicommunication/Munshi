import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
  useId,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X } from '../icons';
import { matchesSearch } from '../../lib/hardening';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  description?: string;
  trailing?: React.ReactNode;
  group?: string;
  keywords?: string;
}

export interface SelectChangeEvent {
  target: {
    value: string;
    name?: string;
  };
  currentTarget: {
    value: string;
    name?: string;
  };
}

export interface SelectProps {
  label?: string;
  error?: string;
  helperText?: string;
  requiredIndicator?: boolean;
  options?: SelectOption[];
  children?: React.ReactNode;
  selectSize?: 'xs' | 'sm' | 'md';
  inline?: boolean;
  containerClassName?: string;
  className?: string;
  menuClassName?: string;
  id?: string;
  name?: string;
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (e: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  /** Enable search bar inside the dropdown. If omitted, auto-enables when options > 10. */
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  align?: 'left' | 'right';
  'aria-label'?: string;
  'aria-labelledby'?: string;
  title?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'h-7 pl-2.5 pr-7 text-xs font-medium rounded-md',
  sm: 'h-9 pl-3 pr-8 text-xs font-medium rounded-lg',
  md: 'h-10 pl-3.5 pr-9 text-sm font-medium rounded-lg',
};

const ICON_POS_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'right-2 w-3.5 h-3.5',
  sm: 'right-2.5 w-4 h-4',
  md: 'right-3 w-4 h-4',
};

function extractText(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseChildrenOptions(children: React.ReactNode, groupName?: string): SelectOption[] {
  const result: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...parseChildrenOptions(fragProps.children, groupName));
      return;
    }
    if (child.type === 'optgroup') {
      const grpProps = child.props as { label?: string; children?: React.ReactNode };
      result.push(...parseChildrenOptions(grpProps.children, grpProps.label));
      return;
    }
    if (child.type === 'option') {
      const optProps = child.props as {
        value?: string | number;
        disabled?: boolean;
        children?: React.ReactNode;
      };
      const label = extractText(optProps.children).trim();
      const value =
        optProps.value !== undefined && optProps.value !== null ? String(optProps.value) : label;
      result.push({
        value,
        label,
        disabled: optProps.disabled,
        group: groupName,
      });
    }
  });
  return result;
}

interface MenuPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  (
    {
      label,
      error,
      helperText,
      requiredIndicator,
      options,
      children,
      selectSize = 'md',
      inline = false,
      containerClassName = '',
      className = '',
      menuClassName = '',
      id,
      name,
      value,
      defaultValue,
      onChange,
      onValueChange,
      disabled = false,
      required = false,
      placeholder = 'Select an option',
      searchable,
      searchPlaceholder = 'Search...',
      emptyMessage = 'No matching options',
      align = 'left',
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      title,
    },
    forwardedRef
  ) => {
    const generatedId = useId();
    const selectId = id || (label ? `${label.toLowerCase().replace(/\s+/g, '-')}-${generatedId}` : generatedId);
    const listboxId = `${selectId}-listbox`;

    const allOptions = useMemo<SelectOption[]>(() => {
      if (options) return options;
      return parseChildrenOptions(children);
    }, [options, children]);

    const isControlled = value !== undefined;
    const [internalValue, setInternalValue] = useState<string>(() => {
      if (defaultValue !== undefined) return String(defaultValue);
      return allOptions[0]?.value ?? '';
    });

    const currentValue = isControlled ? String(value ?? '') : internalValue;
    const selectedOption = useMemo(
      () => allOptions.find((opt) => opt.value === currentValue),
      [allOptions, currentValue]
    );

    const isSearchable = searchable !== undefined ? searchable : allOptions.length > 10;

    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
    const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);

    const triggerRef = useRef<HTMLButtonElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const listRef = useRef<HTMLDivElement | null>(null);

    const setTriggerNode = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const filteredOptions = useMemo(() => {
      const q = searchQuery.trim();
      if (!isSearchable || !q) return allOptions;
      return allOptions.filter((opt) =>
        matchesSearch(q, opt.label, opt.description, opt.group, opt.keywords)
      );
    }, [allOptions, isSearchable, searchQuery]);

    // Group filtered options while preserving original order
    const groupedDisplay = useMemo(() => {
      const entries: Array<{ type: 'group'; label: string } | { type: 'option'; option: SelectOption; flatIndex: number }> = [];
      let lastGroup: string | undefined = undefined;
      filteredOptions.forEach((opt, idx) => {
        if (opt.group && opt.group !== lastGroup) {
          entries.push({ type: 'group', label: opt.group });
          lastGroup = opt.group;
        }
        entries.push({ type: 'option', option: opt, flatIndex: idx });
      });
      return entries;
    }, [filteredOptions]);

    const computePosition = useCallback(() => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const margin = 8;
      const gap = 6;

      // Ensure comfortable width for searchable menus even if trigger is compact
      const minDesiredWidth = isSearchable ? Math.max(rect.width, 232) : Math.max(rect.width, 140);
      const maxAllowedWidth = Math.max(140, viewportW - margin * 2);
      const width = Math.min(minDesiredWidth, maxAllowedWidth);

      let left = align === 'right' ? rect.right - width : rect.left;
      if (left + width > viewportW - margin) {
        left = viewportW - margin - width;
      }
      if (left < margin) {
        left = margin;
      }

      const spaceBelow = viewportH - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      const estimatedMenuHeight = isSearchable ? 316 : 264;
      const openAbove = spaceBelow < Math.min(estimatedMenuHeight, 220) && spaceAbove > spaceBelow;

      const availableSpace = openAbove ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(140, Math.min(320, availableSpace));
      const top = openAbove ? rect.top - gap : rect.bottom + gap;

      setMenuPos({
        top,
        left,
        width,
        maxHeight,
        placement: openAbove ? 'top' : 'bottom',
      });
    }, [align, isSearchable]);

    const closeMenu = useCallback((returnFocus = false) => {
      setIsOpen(false);
      setSearchQuery('');
      setHighlightedIndex(-1);
      if (returnFocus) {
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    }, []);

    const handleSelectOption = useCallback(
      (opt: SelectOption) => {
        if (opt.disabled) return;
        if (!isControlled) {
          setInternalValue(opt.value);
        }
        if (onChange) {
          const syntheticEvent: SelectChangeEvent = {
            target: { value: opt.value, name },
            currentTarget: { value: opt.value, name },
          };
          onChange(syntheticEvent);
        }
        onValueChange?.(opt.value);
        closeMenu(true);
      },
      [isControlled, onChange, onValueChange, name, closeMenu]
    );

    const openMenu = useCallback(() => {
      if (disabled) return;
      computePosition();
      setIsOpen(true);
      setSearchQuery('');
      const selectedIdx = allOptions.findIndex((o) => o.value === currentValue && !o.disabled);
      const firstEnabledIdx = allOptions.findIndex((o) => !o.disabled);
      setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : firstEnabledIdx);
    }, [disabled, computePosition, allOptions, currentValue]);

    // Sync position on open, resize, and external scroll
    useEffect(() => {
      if (!isOpen) return;
      computePosition();

      const handleResize = () => computePosition();
      const handleScroll = (e: Event) => {
        if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
          return;
        }
        computePosition();
      };

      window.addEventListener('resize', handleResize);
      window.addEventListener('scroll', handleScroll, true);
      return () => {
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('scroll', handleScroll, true);
      };
    }, [isOpen, computePosition]);

    // Focus search box on fine-pointer devices (desktop) without forcing mobile keyboard over the list
    useEffect(() => {
      if (!isOpen) return;
      if (isSearchable) {
        const isFinePointer =
          typeof window !== 'undefined' &&
          window.matchMedia &&
          window.matchMedia('(pointer: fine)').matches;
        if (isFinePointer) {
          requestAnimationFrame(() => searchInputRef.current?.focus());
        }
      }
    }, [isOpen, isSearchable]);

    // Reset highlighted item when search query changes
    useEffect(() => {
      if (!isOpen) return;
      const selectedIdx = filteredOptions.findIndex((o) => o.value === currentValue && !o.disabled);
      if (selectedIdx >= 0) {
        setHighlightedIndex(selectedIdx);
      } else {
        setHighlightedIndex(filteredOptions.findIndex((o) => !o.disabled));
      }
    }, [searchQuery, filteredOptions, isOpen, currentValue]);

    // Scroll highlighted option into view
    useEffect(() => {
      if (!isOpen || highlightedIndex < 0 || !listRef.current) return;
      const el = listRef.current.querySelector<HTMLElement>(`[data-option-index="${highlightedIndex}"]`);
      if (el) {
        el.scrollIntoView({ block: 'nearest' });
      }
    }, [highlightedIndex, isOpen]);

    // Close on outside click
    useEffect(() => {
      if (!isOpen) return;
      const handlePointerDown = (e: MouseEvent | TouchEvent) => {
        const target = e.target as Node | null;
        if (!target) return;
        if (triggerRef.current?.contains(target)) return;
        if (menuRef.current?.contains(target)) return;
        closeMenu(false);
      };
      document.addEventListener('mousedown', handlePointerDown);
      document.addEventListener('touchstart', handlePointerDown);
      return () => {
        document.removeEventListener('mousedown', handlePointerDown);
        document.removeEventListener('touchstart', handlePointerDown);
      };
    }, [isOpen, closeMenu]);

    const moveHighlight = (delta: 1 | -1) => {
      if (filteredOptions.length === 0) return;
      let idx = highlightedIndex;
      for (let i = 0; i < filteredOptions.length; i++) {
        idx = (idx + delta + filteredOptions.length) % filteredOptions.length;
        if (!filteredOptions[idx].disabled) {
          setHighlightedIndex(idx);
          return;
        }
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (disabled) return;
      if (!isOpen) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          openMenu();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if (e.key === 'Tab') {
        closeMenu(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveHighlight(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveHighlight(-1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        const first = filteredOptions.findIndex((o) => !o.disabled);
        if (first >= 0) setHighlightedIndex(first);
      } else if (e.key === 'End') {
        e.preventDefault();
        for (let i = filteredOptions.length - 1; i >= 0; i--) {
          if (!filteredOptions[i].disabled) {
            setHighlightedIndex(i);
            break;
          }
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
          handleSelectOption(filteredOptions[highlightedIndex]);
        }
      }
    };

    const displayLabel = selectedOption ? selectedOption.label : placeholder;
    const isPlaceholder = !selectedOption;

    const selectControl = (
      <div className={`relative ${inline ? 'inline-block' : 'w-full'} ${containerClassName}`}>
        {/* Hidden input preserves form serialization if used inside a native form */}
        {name && <input type="hidden" name={name} value={currentValue} required={required} />}

        <button
          id={selectId}
          ref={setTriggerNode}
          type="button"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={isOpen ? listboxId : undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          disabled={disabled}
          title={title || (selectedOption ? selectedOption.label : undefined)}
          onClick={() => (isOpen ? closeMenu(false) : openMenu())}
          onKeyDown={handleKeyDown}
          className={`w-full flex items-center justify-between gap-2 text-left bg-white text-[#1b1f1c] border transition-all cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:border-primary disabled:bg-[#f2f5ef] disabled:text-[#9ca3af] disabled:cursor-not-allowed ${
            SIZE_CLASSES[selectSize]
          } ${
            error
              ? 'border-[#dc2626] ring-1 ring-[#dc2626]'
              : isOpen
              ? 'border-primary ring-2 ring-primary/20 bg-white'
              : 'border-[#dde5dc] hover:border-[#b8c7b6]'
          } ${className}`}
        >
          <span
            dir="auto"
            className={`truncate block min-w-0 flex-1 ${isPlaceholder ? 'text-[#9ca3af] font-normal' : ''}`}
          >
            {displayLabel}
          </span>
          <ChevronDown
            className={`text-[#6b7280] absolute top-1/2 -translate-y-1/2 pointer-events-none transition-transform duration-150 ${
              ICON_POS_CLASSES[selectSize]
            } ${isOpen ? 'rotate-180 text-primary' : ''}`}
          />
        </button>

        {isOpen &&
          menuPos &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={menuRef}
              onKeyDown={handleKeyDown}
              style={{
                position: 'fixed',
                left: menuPos.left,
                top: menuPos.placement === 'bottom' ? menuPos.top : undefined,
                bottom:
                  menuPos.placement === 'top' ? window.innerHeight - menuPos.top : undefined,
                width: menuPos.width,
                zIndex: 130,
              }}
              className="bg-white border border-[#dde5dc] rounded-xl shadow-[0_14px_34px_-8px_rgba(27,31,28,0.16),0_2px_6px_-1px_rgba(27,31,28,0.06)] overflow-hidden flex flex-col animate-in fade-in duration-100"
            >
              {isSearchable && (
                <div className="p-2 border-b border-[#edf1ea] bg-[#fafbf9] shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      dir="auto"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      className="w-full h-8 pl-8 pr-7 bg-white text-base sm:text-xs text-[#1b1f1c] border border-[#dde5dc] rounded-lg focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-[#9ca3af] transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Clear search"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-[#9ca3af] hover:text-[#1b1f1c] rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                ref={listRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel || label || 'Options'}
                style={{ maxHeight: Math.max(110, menuPos.maxHeight - (isSearchable ? 50 : 8)) }}
                className="p-1.5 overflow-y-auto overscroll-contain space-y-0.5"
              >
                {filteredOptions.length === 0 ? (
                  <div className="py-6 px-3 text-center space-y-1.5">
                    <div className="text-xs font-medium text-[#6b7280]">{emptyMessage}</div>
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                ) : (
                  groupedDisplay.slice(0, 80).map((entry, idx) => {
                    if (entry.type === 'group') {
                      return (
                        <div
                          key={`grp-${entry.label}-${idx}`}
                          className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[#6b7280] select-none"
                        >
                          {entry.label}
                        </div>
                      );
                    }

                    const { option, flatIndex } = entry;
                    const isSelected = option.value === currentValue;
                    const isHighlighted = flatIndex === highlightedIndex;

                    return (
                      <button
                        key={`${option.value}-${flatIndex}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-option-index={flatIndex}
                        disabled={option.disabled}
                        onMouseEnter={() => {
                          if (!option.disabled) setHighlightedIndex(flatIndex);
                        }}
                        onClick={() => handleSelectOption(option)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                          option.disabled
                            ? 'text-[#9ca3af] cursor-not-allowed opacity-60'
                            : isSelected
                            ? 'bg-primary-subtle text-primary-dark font-semibold cursor-pointer'
                            : isHighlighted
                            ? 'bg-[#f2f5ef] text-[#1b1f1c] cursor-pointer'
                            : 'text-[#1b1f1c] hover:bg-[#f2f5ef] cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div dir="auto" className="text-xs sm:text-[13px] leading-snug truncate">
                            {option.label}
                          </div>
                          {option.description && (
                            <div
                              dir="auto"
                              className="text-[11px] text-[#6b7280] truncate mt-0.5 font-normal font-mono tabular-nums"
                            >
                              {option.description}
                            </div>
                          )}
                        </div>
                        {(option.trailing || isSelected) && (
                          <div className="flex items-center gap-2 shrink-0">
                            {option.trailing}
                            {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                          </div>
                        )}
                      </button>
                    );
                  })
                )}
                {groupedDisplay.length > 80 && (
                  <div className="px-2.5 py-2 text-[11px] text-center text-[#6b7280] border-t border-[#edf1ea] mt-1">
                    Showing first 80 of {groupedDisplay.length} items — type to narrow results
                  </div>
                )}
              </div>
            </div>,
            document.body
          )}
      </div>
    );

    if (inline && !label && !error && !helperText) {
      return selectControl;
    }

    return (
      <div className={`${inline ? 'inline-block' : 'w-full'} space-y-1.5`}>
        {label && (
          <label
            htmlFor={selectId}
            onClick={() => {
              if (!disabled) triggerRef.current?.focus();
            }}
            className="block text-xs font-semibold text-[#4b5563]"
          >
            {label}
            {requiredIndicator && <span className="text-[#dc2626] ml-1 font-bold">*</span>}
          </label>
        )}
        {selectControl}
        {error ? (
          <p className="text-xs font-medium text-[#dc2626]">{error}</p>
        ) : helperText ? (
          <p className="text-xs text-[#6b7280]">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = 'Select';
