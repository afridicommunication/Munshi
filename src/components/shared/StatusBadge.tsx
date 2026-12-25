import React from 'react';
import { Badge } from '../ui/Badge';
import { UserRole } from '../../types';

export const StatusBadge: React.FC<{ status: string; size?: 'sm' | 'md' | 'lg' }> = ({ status, size = 'sm' }) => {
  const norm = status?.toLowerCase() || '';

  // Friendly ELI5 label dictionary
  const labelMap: Record<string, string> = {
    paid: 'Fully Paid',
    partial: 'Partially Paid',
    outstanding: 'Not Paid (Due)',
    reversed: 'Cancelled',
    active: 'Active',
    inactive: 'Inactive',
    in_stock: 'In Stock',
    'in stock': 'In Stock',
    low_stock: 'Running Low',
    'low stock': 'Running Low',
    out_of_stock: 'Out of Stock',
    'out of stock': 'Out of Stock',
    approved: 'Approved',
    pending: 'Pending',
    pending_approval: 'Pending Approval',
  };

  const displayText = labelMap[norm] || status.replace('_', ' ');

  if (norm === 'active' || norm === 'paid' || norm === 'in stock' || norm === 'in_stock' || norm === 'approved') {
    return (
      <Badge variant="success" size={size}>
        {displayText}
      </Badge>
    );
  }

  if (norm === 'partial' || norm === 'low stock' || norm === 'low_stock' || norm === 'pending_approval' || norm === 'pending') {
    return (
      <Badge variant="warning" size={size}>
        {displayText}
      </Badge>
    );
  }

  if (norm === 'outstanding' || norm === 'out of stock' || norm === 'out_of_stock' || norm === 'danger' || norm === 'reversed' || norm === 'inactive') {
    return (
      <Badge variant="danger" size={size}>
        {displayText}
      </Badge>
    );
  }

  return (
    <Badge variant="default" size={size}>
      {displayText}
    </Badge>
  );
};

export const RoleBadge: React.FC<{ role: UserRole }> = ({ role }) => {
  const map: Record<UserRole, { label: string; variant: 'accent' | 'info' | 'default' }> = {
    owner: { label: 'Owner / Admin', variant: 'accent' },
    manager: { label: 'Store Manager', variant: 'info' },
    sales_worker: { label: 'Sales Associate', variant: 'default' },
  };

  const item = map[role] || { label: role, variant: 'default' };

  return <Badge variant={item.variant} size="sm">{item.label}</Badge>;
};

export const CreditLimitMeter: React.FC<{
  outstanding: number;
  creditLimit: number;
  showDetails?: boolean;
}> = ({ outstanding, creditLimit, showDetails = true }) => {
  if (creditLimit <= 0) {
    return (
      <div className="text-xs text-[#6b7280]">
        <span>Cash Basis (No Limit)</span>
      </div>
    );
  }

  const percentage = Math.min(100, Math.round((outstanding / creditLimit) * 100));
  const isOver = outstanding > creditLimit;
  const isNear = percentage >= 80 && !isOver;

  let barColor = 'bg-[#16a34a]';
  let textColor = 'text-[#16a34a]';
  if (isOver) {
    barColor = 'bg-[#dc2626] animate-pulse';
    textColor = 'text-[#dc2626] font-bold';
  } else if (isNear) {
    barColor = 'bg-[#d97706]';
    textColor = 'text-[#d97706] font-semibold';
  }

  return (
    <div className="w-full min-w-[120px] space-y-1">
      {showDetails ? (
        <div className="flex items-center justify-between text-xs gap-1.5 flex-wrap">
          <span className="text-[#4b5563] text-[11px] whitespace-nowrap">
            Used: <strong className="text-[#1b1f1c]">Rs. {outstanding.toLocaleString()}</strong> / Rs. {creditLimit.toLocaleString()}
          </span>
          <span className={`${textColor} text-[11px] whitespace-nowrap`}>
            {isOver ? `Over Limit by Rs. ${(outstanding - creditLimit).toLocaleString()}` : `${percentage}% Used`}
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between text-[11px]">
          <span className={`font-semibold ${textColor}`}>
            {isOver ? `Over Limit (${percentage}%)` : `${percentage}% used`}
          </span>
        </div>
      )}
      <div className="w-full h-2 bg-[#dde5dc] rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${barColor}`}
          style={{ width: `${Math.min(100, (outstanding / creditLimit) * 100)}%` }}
        />
      </div>
    </div>
  );
};
