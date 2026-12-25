import React from 'react';
import { PtaStatus } from '../../types';

export const PTA_LOGO_SRC = '/assets/pta-approved.png';

interface PtaBadgeProps {
  status: PtaStatus;
  className?: string;
  imgClassName?: string;
}

export const PtaBadge: React.FC<PtaBadgeProps> = ({
  status,
  className = '',
  imgClassName = 'h-4 w-auto',
}) => {
  if (status === 'PTA Approved') {
    return (
      <img
        src={PTA_LOGO_SRC}
        alt="PTA Approved"
        title="PTA Approved"
        className={`inline-block object-contain align-middle select-none shrink-0 ${imgClassName} ${className}`}
      />
    );
  }

  return (
    <span
      className={`font-sans font-semibold ${
        status === 'JV / Locked' ? 'text-[#b45309]' : 'text-[#4b5563]'
      } ${className}`}
    >
      {status}
    </span>
  );
};
