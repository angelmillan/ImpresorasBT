export interface TicketItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  total: number;
  category?: string;
  tax?: number;
}

export interface Ticket {
  id: string;
  date: Date;
  items: TicketItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: 'cash' | 'card' | 'transfer';
  customer?: string;
  notes?: string;
}

export interface TicketConfiguration {
  showLogo: boolean;
  showDate: boolean;
  showTime: boolean;
  showTax: boolean;
  logoPath?: string;
  footerMessage?: string;
  paperWidth: number;
  fontSize: number;
}
