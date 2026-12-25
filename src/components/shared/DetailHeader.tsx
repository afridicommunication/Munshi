import React from 'react';
import { ArrowLeft } from '../icons';

export interface DetailHeaderProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  onBack?: () => void;
  actions?: React.ReactNode;
}

export const DetailHeader: React.FC<DetailHeaderProps> = ({
  title,
  subtitle,
  badge,
  onBack,
  actions,
}) => {
  return (
    <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#dde5dc] flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f2f5ef] hover:bg-[#e6ece2] text-[#4b5563] hover:text-[#1b1f1c] transition-colors shrink-0 cursor-pointer"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold text-[#1b1f1c] font-heading truncate">
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && (
            <p className="text-xs text-[#6b7280] mt-1 break-words">{subtitle}</p>
          )}
        </div>
      </div>

      {actions && (
        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center xl:justify-end sm:shrink-0 [&>*]:w-full sm:[&>*]:w-auto max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {actions}
        </div>
      )}
    </div>
  );
};
