export interface TransactionEntry {
  id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  status: 'Completed' | 'Pending' | 'Failed' | 'Scheduled';
  account: string;
  merchant: string;
  reference: string;
}

export interface NavItem {
  id: string;
  label: string;
  icon?: string;
  children?: NavItem[];
}
