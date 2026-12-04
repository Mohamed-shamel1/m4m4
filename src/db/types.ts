export type PlayMode = 'single' | 'multi';

export type ItemCategory = 'barber' | 'drink';

export type BarberPayModel = 'percent' | 'daily' | 'rent';

export type PaymentMethod = 'cash' | 'wallet' | 'credit';

export type ExpenseLogType =
  | 'drawer_expense'
  | 'pocket_expense'
  | 'barber_advance'
  | 'cashier_advance'
  | 'void_log';

export type SettingKey =
  | 'monthlyFixedCosts'
  | 'fixedRent'
  | 'fixedUtilities'
  | 'fixedInternet'
  | 'cashierSalary'
  | 'cashierName'
  | 'ownerPin'
  | 'shopName'
  | 'shopPhone';

export interface Device {
  id?: number;
  name: string;
  singleRate: number;
  multiRate: number;
  isActive: boolean;
}

export interface TabSegment {
  mode: PlayMode;
  startTime: number;
  endTime: number | null;
  hourlyRate: number;
  pausedMs?: number;
}

export interface TabItem {
  id: string;
  category: ItemCategory;
  catalogId: number;
  name: string;
  price: number;
  qty: number;
  barberId?: number;
  barberName?: string;
}

export interface ActiveTab {
  id?: number;
  customerName: string;
  customerPhone: string;
  deviceId: number | null;
  targetDurationMin: number | null;
  inBarberQueue: boolean;
  queueAddedAt: number | null;
  preferredBarberId?: number | null;
  preferredBarberName?: string | null;
  queueNote?: string;
  createdAt: number;
  pausedAt: number | null;
  totalPausedMs: number;
  segments: TabSegment[];
  items: TabItem[];
}

export interface Barber {
  id?: number;
  name: string;
  payModel: BarberPayModel;
  payValue: number;
  isActive: boolean;
}

export interface CatalogItem {
  id?: number;
  category: ItemCategory;
  name: string;
  price: number;
  stockCount: number | null;
  lowStockThreshold: number;
  isActive: boolean;
}

export interface OrderItemSnapshot extends TabItem {
  lineTotal: number;
}

export interface Order {
  id?: number;
  closedAt: number;
  customerName: string;
  customerPhone: string;
  psTotal: number;
  barberTotal: number;
  drinksTotal: number;
  roundingDiff: number;
  finalPaid: number;
  paymentMethod: PaymentMethod;
  itemsSnapshot: {
    segments: TabSegment[];
    items: OrderItemSnapshot[];
    psMinutes: number;
  };
}

export interface ExpenseAndLog {
  id?: number;
  type: ExpenseLogType;
  amount: number;
  barberId: number | null;
  note: string;
  createdAt: number;
}

export interface Setting {
  key: SettingKey | string;
  value: string | number;
}
