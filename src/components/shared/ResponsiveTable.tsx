import React from 'react';

export interface ResponsiveTableColumn<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  width?: string;
  className?: string;
  headerClassName?: string;
  noWrap?: boolean;
}

export interface ResponsiveTableProps<T> {
  columns: ResponsiveTableColumn<T>[];
  data: T[];
  keyExtractor: (item: T, index: number) => string;
  onRowClick?: (item: T) => void;
  minWidth?: string;
  emptyMessage?: string;
  className?: string;
  headerBg?: string;
  hoverable?: boolean;
  borderless?: boolean;
}

export function ResponsiveTable<T>({
  columns,
  data = [],
  keyExtractor,
  onRowClick,
  minWidth = 'min-w-[520px]',
  emptyMessage = 'No records available.',
  className = '',
  headerBg = 'bg-[#f2f5ef]',
  hoverable = true,
  borderless = false,
}: ResponsiveTableProps<T>) {
  if (!data || data.length === 0) {
    return (
      <div className={`p-8 text-center text-xs text-[#6b7280] bg-white ${borderless ? '' : 'rounded-xl border border-[#dde5dc]'}`}>
        {emptyMessage}
      </div>
    );
  }

  const containerClasses = borderless
    ? `w-full overflow-x-auto -mx-1 sm:mx-0 ${className}`
    : `w-full overflow-x-auto -mx-1 sm:mx-0 rounded-xl border border-[#dde5dc] bg-white ${className}`;

  return (
    <div className={containerClasses}>
      <table className={`w-full text-left border-collapse text-xs ${minWidth}`}>
        <thead>
          <tr className={`border-b border-[#dde5dc] text-[10px] font-bold text-[#4b5563] uppercase tracking-wider ${headerBg} select-none`}>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{ width: col.width }}
                className={`p-2.5 sm:p-3 font-bold ${
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                    ? 'text-center'
                    : 'text-left'
                } ${col.noWrap !== false ? 'whitespace-nowrap' : ''} ${col.headerClassName || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#dde5dc]/60 text-xs text-[#1b1f1c]">
          {data.map((row, idx) => (
            <tr
              key={keyExtractor(row, idx)}
              onClick={() => onRowClick && onRowClick(row)}
              className={`transition-colors ${
                hoverable ? 'hover:bg-[#eef7f0]/50' : ''
              } ${onRowClick ? 'cursor-pointer' : ''}`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  style={{ width: col.width }}
                  className={`p-2.5 sm:p-3 ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  } ${col.noWrap !== false ? 'whitespace-nowrap' : ''} ${col.className || ''}`}
                >
                  {col.render ? col.render(row, idx) : (row as any)[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
