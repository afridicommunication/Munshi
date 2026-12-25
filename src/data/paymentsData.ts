import { Payment } from '../types';
import { formatLocalDate, getOffsetTimestamp } from '../lib/dateUtils';

/**
 * Generates minimal payments for TODAY matching getDynamicTodaySales.
 */
export const getDynamicTodayPayments = (targetDate?: string): Payment[] => {
  const baseDate = targetDate ? new Date(`${targetDate}T12:00:00`) : new Date();
  const dateStr = formatLocalDate(baseDate);
  const invoicePrefix = `INV-${dateStr.replace(/-/g, '')}`;
  const payPrefix = `PAY-${dateStr.replace(/-/g, '')}`;

  return [
    {
      id: `pay-today-1`,
      paymentNumber: `${payPrefix}-01`,
      dealerId: 'dlr-cash',
      dealerName: 'Walk-in / Cash Customer',
      amount: 3800,
      paymentMethod: 'Cash',
      referenceNumber: `CSH-${dateStr}-01`,
      receivedAt: `${dateStr} 10:15`,
      receivedById: 'usr-3',
      receivedByName: 'Bilal Khan',
      notes: `Cash received for ${invoicePrefix}-01`,
      allocations: [{ saleId: `sal-today-1`, invoiceNumber: `${invoicePrefix}-01`, amount: 3800 }],
    },
    {
      id: `pay-today-2`,
      paymentNumber: `${payPrefix}-02`,
      dealerId: 'dlr-1',
      dealerName: 'Ahmed Mobile Wholesale',
      amount: 5000,
      paymentMethod: 'Cash',
      referenceNumber: `CSH-${dateStr}-02`,
      receivedAt: `${dateStr} 11:30`,
      receivedById: 'usr-3',
      receivedByName: 'Bilal Khan',
      notes: `Partial cash received for ${invoicePrefix}-02`,
      allocations: [{ saleId: `sal-today-2`, invoiceNumber: `${invoicePrefix}-02`, amount: 5000 }],
    },
  ];
};

/**
 * Generates minimal historical payments matching generateDynamicSales.
 */
export const generateDynamicPayments = (baseDate: Date = new Date()): Payment[] => {
  const todayPayments = getDynamicTodayPayments(formatLocalDate(baseDate));

  const historicalPayments: Payment[] = [
    {
      id: 'pay-hist-1',
      paymentNumber: 'PAY-2026-001',
      dealerId: 'dlr-2',
      dealerName: 'Bilal Traders',
      amount: 8400,
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'HBL-2026-001',
      receivedAt: getOffsetTimestamp(2, 14, 15, baseDate),
      receivedById: 'usr-2',
      receivedByName: 'Tariq Mehmood',
      notes: 'Full payment for INV-2026-001',
      allocations: [{ saleId: 'sal-hist-1', invoiceNumber: 'INV-2026-001', amount: 8400 }],
    },
    {
      id: 'pay-mob-1',
      paymentNumber: 'PAY-MOB-001',
      dealerId: 'dlr-1',
      dealerName: 'Ahmed Mobile Wholesale',
      amount: 100000,
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'MOB-TT-001',
      receivedAt: getOffsetTimestamp(2, 12, 0, baseDate),
      receivedById: 'usr-1',
      receivedByName: 'Hamza Malik (Owner)',
      notes: 'Upfront bank payment for INV-MOB-001',
      allocations: [{ saleId: 'sal-mob-1', invoiceNumber: 'INV-MOB-001', amount: 100000 }],
    },
  ];

  return [...todayPayments, ...historicalPayments];
};

export const initialPayments: Payment[] = generateDynamicPayments();
