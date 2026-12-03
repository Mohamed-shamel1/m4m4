import Dexie, { type EntityTable } from 'dexie';
import type {
  ActiveTab,
  Barber,
  CatalogItem,
  Device,
  ExpenseAndLog,
  Order,
  Setting,
} from './types';

export class M4m4Database extends Dexie {
  devices!: EntityTable<Device, 'id'>;
  active_tabs!: EntityTable<ActiveTab, 'id'>;
  barbers!: EntityTable<Barber, 'id'>;
  catalog!: EntityTable<CatalogItem, 'id'>;
  orders!: EntityTable<Order, 'id'>;
  expenses_and_logs!: EntityTable<ExpenseAndLog, 'id'>;
  settings!: EntityTable<Setting, 'key'>;

  constructor(dbName = 'm4m4_pos_db') {
    super(dbName);

    this.version(1).stores({
      devices: '++id, name, singleRate, multiRate, isActive',
      active_tabs:
        '++id, customerName, customerPhone, deviceId, targetDurationMin, inBarberQueue, queueAddedAt, createdAt, pausedAt, totalPausedMs',
      barbers: '++id, name, payModel, payValue, isActive',
      catalog:
        '++id, category, name, price, stockCount, lowStockThreshold, isActive',
      orders:
        '++id, closedAt, customerName, customerPhone, psTotal, barberTotal, drinksTotal, roundingDiff, finalPaid, paymentMethod',
      expenses_and_logs: '++id, type, amount, barberId, note, createdAt',
      settings: 'key',
    });
  }
}

export const db = new M4m4Database();
