import { Dealer, Sale } from '../types';

export function isWalkInDealer(
  dealer?: Pick<Dealer, 'id' | 'isWalkIn'> | null
): boolean {
  if (!dealer) return false;
  return (
    Boolean(dealer.isWalkIn) ||
    dealer.id === 'dlr-cash' ||
    dealer.id.startsWith('dealer-walkin-')
  );
}

export function isWalkInDealerId(
  dealerId?: string | null,
  dealers?: Dealer[]
): boolean {
  if (!dealerId) return true;
  if (dealerId === 'dlr-cash' || dealerId.startsWith('dealer-walkin-')) {
    return true;
  }
  if (dealers) {
    const found = dealers.find((d) => d.id === dealerId);
    if (found) return isWalkInDealer(found);
  }
  return false;
}

export function findWalkInDealer(dealers: Dealer[]): Dealer | undefined {
  return dealers.find((d) => isWalkInDealer(d));
}

export function formatSaleBuyerLabel(
  dealerName: string,
  customerName?: string | null,
  customerPhone?: string | null
): string {
  const cleanName = customerName?.trim();
  const cleanPhone = customerPhone?.trim();
  if (cleanName && cleanPhone) return `${cleanName} (${cleanPhone})`;
  if (cleanName) return cleanName;
  if (cleanPhone) return `${dealerName} (${cleanPhone})`;
  return dealerName;
}

export interface SaleCustomerDisplay {
  primaryName: string;
  phone?: string;
  isWalkIn: boolean;
  hasCustomCustomer: boolean;
  subtitle?: string;
}

export function getSaleCustomerDisplay(
  sale: Pick<Sale, 'dealerId' | 'dealerName' | 'customerName' | 'customerPhone'>,
  dealer?: Dealer | null
): SaleCustomerDisplay {
  const walkIn =
    isWalkInDealer(dealer) ||
    sale.dealerId === 'dlr-cash' ||
    sale.dealerId.startsWith('dealer-walkin-');

  const cleanName = sale.customerName?.trim() || '';
  const cleanPhone = sale.customerPhone?.trim() || '';
  const dealerFallbackPhone = dealer?.whatsapp?.trim() || dealer?.phone?.trim() || '';
  const hasCustomCustomer = Boolean(cleanName || cleanPhone);

  if (cleanName) {
    return {
      primaryName: cleanName,
      phone: cleanPhone || (!walkIn ? dealerFallbackPhone || undefined : undefined),
      isWalkIn: walkIn,
      hasCustomCustomer: true,
      subtitle: walkIn ? 'Walk-in Cash' : sale.dealerName,
    };
  }

  return {
    primaryName: sale.dealerName,
    phone: cleanPhone || dealerFallbackPhone || undefined,
    isWalkIn: walkIn,
    hasCustomCustomer,
    subtitle: undefined,
  };
}

export function formatWhatsAppPhone(rawPhone?: string | null): string {
  if (!rawPhone) return '';
  const digits = rawPhone.replace(/[^0-9]/g, '');
  if (!digits || digits.length < 7) return '';
  if (/^(0300|92300)?0{7,}$/.test(digits) || /^0+$/.test(digits)) {
    return '';
  }
  // Normalize Pakistani local mobile format (03XXXXXXXXX -> 923XXXXXXXXX)
  if (digits.length === 11 && digits.startsWith('03')) {
    return `92${digits.slice(1)}`;
  }
  return digits;
}
