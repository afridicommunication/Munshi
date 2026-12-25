import React from 'react';
import { Card } from '../ui/card';
import { Button } from '../ui/Button';
import { Dealer } from '../../types';

interface DealerProfileCardProps {
  dealer: Dealer;
  onEdit: () => void;
}

export const DealerProfileCard: React.FC<DealerProfileCardProps> = ({ dealer, onEdit }) => {
  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-[#1b1f1c]">Profile</h3>
        <Button variant="outline" size="xs" onClick={onEdit}>
          Edit
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-lg space-y-1">
          <span className="font-semibold text-[#6b7280]">Business</span>
          <p className="font-semibold text-[#1b1f1c] text-sm">{dealer.businessName}</p>
        </div>
        <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-lg space-y-1">
          <span className="font-semibold text-[#6b7280]">Contact</span>
          <p className="font-semibold text-[#1b1f1c] text-sm">{dealer.contactPerson}</p>
        </div>
        <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-lg space-y-1">
          <span className="font-semibold text-[#6b7280]">Phone</span>
          <p className="font-semibold font-mono text-[#1b1f1c]">
            {dealer.phone} {dealer.whatsapp ? `· WA: ${dealer.whatsapp}` : ''}
          </p>
        </div>
        <div className="p-3 bg-[#f7f8f4] border border-[#dde5dc] rounded-lg space-y-1">
          <span className="font-semibold text-[#6b7280]">Address</span>
          <p className="font-semibold text-[#1b1f1c]">
            {dealer.address}, {dealer.city}
          </p>
        </div>
      </div>

      {dealer.notes && (
        <div className="p-3.5 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl text-xs text-[#1b1f1c]">
          {dealer.notes}
        </div>
      )}
    </Card>
  );
};
