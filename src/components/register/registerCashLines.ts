export interface RegisterCashLine {
  label: string;
  amount: number;
  sign: '+' | '-' | '';
  toneClass: string;
  printDetail?: string;
  visible: boolean;
}

export function buildRegisterCashLines(params: {
  openingCash: number;
  cashSales: number;
  cashCollections: number;
  ownerCashAdded: number;
  cashLoans: number;
  cashSupplierPayments: number;
  cashExpenses: number;
  ownerDrawingsCash: number;
  expensesEnabled: boolean;
  ownerDrawingsEnabled: boolean;
  expenseLabelSuffix?: string;
  expensePrintDetail?: string;
}): RegisterCashLine[] {
  const lines: RegisterCashLine[] = [
    {
      label: 'Opening Cash',
      amount: params.openingCash,
      sign: '',
      toneClass: 'text-[#1b1f1c]',
      printDetail: 'Cash in drawer at counter open',
      visible: true,
    },
    {
      label: 'POS Cash Sales',
      amount: params.cashSales,
      sign: '+',
      toneClass: 'text-[#16a34a]',
      printDetail: 'Upfront cash received on bills',
      visible: true,
    },
    {
      label: 'Dealer Cash Collections',
      amount: params.cashCollections,
      sign: '+',
      toneClass: 'text-[#16a34a]',
      printDetail: 'Dealer credit collections',
      visible: true,
    },
    {
      label: 'Owner Cash Added',
      amount: params.ownerCashAdded,
      sign: '+',
      toneClass: 'text-[#16a34a]',
      printDetail: 'Cash deposited back into drawer by owner',
      visible: params.ownerDrawingsEnabled && params.ownerCashAdded > 0,
    },
    {
      label: 'Cash Loans Given',
      amount: params.cashLoans,
      sign: '-',
      toneClass: 'text-[#dc2626]',
      printDetail: 'Cash advanced to dealers',
      visible: true,
    },
    {
      label: 'Supplier Cash Payments',
      amount: params.cashSupplierPayments,
      sign: '-',
      toneClass: 'text-[#dc2626]',
      printDetail: 'Cash paid to shops from drawer',
      visible: true,
    },
    {
      label: `Cash Expenses${params.expenseLabelSuffix || ''}`,
      amount: params.cashExpenses,
      sign: '-',
      toneClass: 'text-[#dc2626]',
      printDetail: params.expensePrintDetail || 'Shop & miscellaneous expenses',
      visible: params.expensesEnabled,
    },
    {
      label: 'Owner Profit Drawings',
      amount: params.ownerDrawingsCash,
      sign: '-',
      toneClass: 'text-[#d97706]',
      printDetail: 'Profit withdrawn by owner from drawer',
      visible: params.ownerDrawingsEnabled && params.ownerDrawingsCash > 0,
    },
  ];
  return lines.filter((line) => line.visible);
}
