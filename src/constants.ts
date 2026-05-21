import { TransactionEntry, NavItem } from './types';

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'accounts',
    label: 'Accounts',
    icon: 'Wallet',
    children: [
      { id: 'checking', label: 'Checking Account' },
      { id: 'savings', label: 'Savings Account' },
      { id: 'credit-cards', label: 'Credit Cards' },
    ],
  },
  {
    id: 'payments',
    label: 'Payments & Transfers',
    icon: 'Send',
    children: [
      { id: 'transfer', label: 'Internal Transfer' },
      { id: 'bill-pay', label: 'Bill Pay' },
      { id: 'wire', label: 'Wire Transfer' },
    ],
  },
  {
    id: 'investments',
    label: 'Investments',
    icon: 'TrendingUp',
    children: [
      { id: 'portfolio', label: 'Portfolio Overview' },
      { id: 'trading', label: 'Trading' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'Settings',
  },
];

export const MOCK_TRANSACTIONS: TransactionEntry[] = [
  {
    id: '1',
    date: '3/21/2026, 10:15:00 AM',
    description: 'Starbucks Coffee',
    category: 'Food & Drink',
    amount: -5.75,
    currency: 'USD',
    status: 'Completed',
    account: 'Checking (...4421)',
    merchant: 'Starbucks #1234',
    reference: 'TXN-99283-A'
  },
  {
    id: '2',
    date: '3/21/2026, 09:30:00 AM',
    description: 'Salary Deposit',
    category: 'Income',
    amount: 4500.00,
    currency: 'USD',
    status: 'Completed',
    account: 'Checking (...4421)',
    merchant: 'Acme Corp Payroll',
    reference: 'TXN-99284-B'
  },
  {
    id: '3',
    date: '3/20/2026, 06:45:00 PM',
    description: 'Amazon.com Order',
    category: 'Shopping',
    amount: -124.99,
    currency: 'USD',
    status: 'Pending',
    account: 'Credit Card (...8821)',
    merchant: 'Amazon.com',
    reference: 'TXN-99285-C'
  },
  {
    id: '4',
    date: '3/20/2026, 12:00:00 PM',
    description: 'Monthly Rent',
    category: 'Housing',
    amount: -1800.00,
    currency: 'USD',
    status: 'Completed',
    account: 'Checking (...4421)',
    merchant: 'City Property Mgmt',
    reference: 'TXN-99286-D'
  },
  {
    id: '5',
    date: '3/19/2026, 02:15:00 PM',
    description: 'Netflix Subscription',
    category: 'Entertainment',
    amount: -15.99,
    currency: 'USD',
    status: 'Completed',
    account: 'Credit Card (...8821)',
    merchant: 'Netflix.com',
    reference: 'TXN-99287-E'
  },
  {
    id: '6',
    date: '3/19/2026, 08:00:00 AM',
    description: 'Internal Transfer to Savings',
    category: 'Transfer',
    amount: -500.00,
    currency: 'USD',
    status: 'Completed',
    account: 'Checking (...4421)',
    merchant: 'Self',
    reference: 'TXN-99288-F'
  }
];
