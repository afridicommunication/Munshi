import { Sale } from '../types';
import { formatLocalDate, getOffsetTimestamp } from '../lib/dateUtils';

/**
 * Generates minimal, easy-to-follow sales for TODAY in Demo Sandbox.
 */
export const getDynamicTodaySales = (targetDate?: string): Sale[] => {
  const baseDate = targetDate ? new Date(`${targetDate}T12:00:00`) : new Date();
  const dateStr = formatLocalDate(baseDate);
  const dateFormatted = dateStr.replace(/-/g, '');

  return [
    {
      id: `sal-today-1`,
      invoiceNumber: `INV-${dateFormatted}-01`,
      dealerId: 'dlr-cash',
      dealerName: 'Walk-in / Cash Customer',
      employeeId: 'usr-3',
      employeeName: 'Bilal Khan',
      createdAt: `${dateStr} 10:15`,
      subtotal: 3800,
      discount: 0,
      total: 3800,
      amountPaid: 3800,
      outstandingAmount: 0,
      paymentMethod: 'Cash',
      status: 'paid',
      items: [
        {
          id: `si-t1-1`,
          productId: 'prd-1',
          sku: 'CAB-FST-001',
          productName: 'Faster Type-C Fast Cable',
          shelfId: 'shf-1',
          shelfNumber: 'SH-01',
          quantity: 10,
          unitPrice: 380,
          discount: 0,
          lineTotal: 3800,
        },
      ],
      notes: 'Walk-in counter cash sale',
    },
    {
      id: `sal-today-2`,
      invoiceNumber: `INV-${dateFormatted}-02`,
      dealerId: 'dlr-1',
      dealerName: 'Ahmed Mobile Wholesale',
      employeeId: 'usr-3',
      employeeName: 'Bilal Khan',
      createdAt: `${dateStr} 11:30`,
      subtotal: 10200,
      discount: 200,
      total: 10000,
      amountPaid: 5000,
      outstandingAmount: 5000,
      paymentMethod: 'Cash',
      status: 'partial',
      items: [
        {
          id: `si-t2-1`,
          productId: 'prd-5',
          sku: 'CHG-SAM-005',
          productName: 'Samsung 25W Original Charger',
          shelfId: 'shf-2',
          shelfNumber: 'SH-02',
          quantity: 4,
          unitPrice: 1850,
          discount: 0,
          lineTotal: 7400,
        },
        {
          id: `si-t2-2`,
          productId: 'prd-10',
          sku: 'HF-SAM-010',
          productName: 'Samsung AKG Type-C Handsfree',
          shelfId: 'shf-1',
          shelfNumber: 'SH-01',
          quantity: 4,
          unitPrice: 700,
          discount: 0,
          lineTotal: 2800,
        },
      ],
      notes: 'Partial cash received, Rs. 5,000 remaining on Khata',
    },
  ];
};

/**
 * Generates minimal historical sales for Demo Sandbox so totals remain clear.
 */
export const generateDynamicSales = (baseDate: Date = new Date()): Sale[] => {
  const todaySales = getDynamicTodaySales(formatLocalDate(baseDate));

  const historicalSales: Sale[] = [
    {
      id: 'sal-hist-1',
      invoiceNumber: 'INV-2026-001',
      dealerId: 'dlr-2',
      dealerName: 'Bilal Traders',
      employeeId: 'usr-2',
      employeeName: 'Tariq Mehmood',
      createdAt: getOffsetTimestamp(2, 14, 0, baseDate),
      subtotal: 8400,
      discount: 0,
      total: 8400,
      amountPaid: 8400,
      outstandingAmount: 0,
      paymentMethod: 'Bank Transfer',
      status: 'paid',
      items: [
        {
          id: 'si-h1-1',
          productId: 'prd-3',
          sku: 'PB-RON-003',
          productName: 'Ronin 20000mAh Power Bank',
          shelfId: 'shf-3',
          shelfNumber: 'SH-03',
          quantity: 2,
          unitPrice: 4200,
          discount: 0,
          lineTotal: 8400,
        },
      ],
      notes: 'Settled via bank transfer',
    },
    {
      id: 'sal-hist-2',
      invoiceNumber: 'INV-2026-002',
      dealerId: 'dlr-1',
      dealerName: 'Ahmed Mobile Wholesale',
      employeeId: 'usr-3',
      employeeName: 'Bilal Khan',
      createdAt: getOffsetTimestamp(4, 16, 15, baseDate),
      subtotal: 6800,
      discount: 0,
      total: 6800,
      amountPaid: 0,
      outstandingAmount: 6800,
      paymentMethod: 'Credit',
      status: 'outstanding',
      items: [
        {
          id: 'si-h2-1',
          productId: 'prd-11',
          sku: 'EAR-AUD-011',
          productName: 'Audionic Airbud 550',
          shelfId: 'shf-4',
          shelfNumber: 'SH-04',
          quantity: 2,
          unitPrice: 3400,
          discount: 0,
          lineTotal: 6800,
        },
      ],
      notes: 'Credit bill on Khata',
    },
  ];

  return [...todaySales, ...historicalSales];
};

export const initialSales: Sale[] = generateDynamicSales();
