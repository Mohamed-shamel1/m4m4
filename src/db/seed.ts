import { db, type M4m4Database } from './database';
import type { Barber, CatalogItem, Device, Setting } from './types';

export const DEFAULT_DEVICES: Omit<Device, 'id'>[] = [
  { name: 'PS5 #1', singleRate: 50, multiRate: 70, isActive: true },
  { name: 'PS5 #2', singleRate: 50, multiRate: 70, isActive: true },
  { name: 'PS4 #3', singleRate: 35, multiRate: 50, isActive: true },
  { name: 'PS4 #4', singleRate: 35, multiRate: 50, isActive: true },
];

export const DEFAULT_BARBERS: Omit<Barber, 'id'>[] = [
  { name: 'أحمد (الأسطى)', payModel: 'percent', payValue: 50, isActive: true },
  { name: 'كريم', payModel: 'percent', payValue: 50, isActive: true },
];

export const DEFAULT_CATALOG: Omit<CatalogItem, 'id'>[] = [
  // خدمات الحلاقة
  {
    category: 'barber',
    name: 'قص شعر',
    price: 80,
    stockCount: null,
    lowStockThreshold: 0,
    isActive: true,
  },
  {
    category: 'barber',
    name: 'تدريج دقن',
    price: 50,
    stockCount: null,
    lowStockThreshold: 0,
    isActive: true,
  },
  {
    category: 'barber',
    name: 'تنظيف بشرة',
    price: 120,
    stockCount: null,
    lowStockThreshold: 0,
    isActive: true,
  },
  // المشروبات
  {
    category: 'drink',
    name: 'بيبسي كانز',
    price: 25,
    stockCount: 24,
    lowStockThreshold: 6,
    isActive: true,
  },
  {
    category: 'drink',
    name: 'مياه معدنية',
    price: 10,
    stockCount: 30,
    lowStockThreshold: 8,
    isActive: true,
  },
  {
    category: 'drink',
    name: 'قهوة',
    price: 20,
    stockCount: null,
    lowStockThreshold: 0,
    isActive: true,
  },
  {
    category: 'drink',
    name: 'شاي',
    price: 15,
    stockCount: null,
    lowStockThreshold: 0,
    isActive: true,
  },
];

export const DEFAULT_SETTINGS: Setting[] = [
  { key: 'monthlyFixedCosts', value: 6000 },
  { key: 'ownerPin', value: '1234' },
  { key: 'shopName', value: 'm4m4 Barber Shop & Relax Zone' },
  { key: 'shopPhone', value: '01149711453' },
];

let seedPromise: Promise<void> | null = null;

/**
 * Seeds initial master data on first launch (only when each table is empty).
 * Safe against concurrent calls from React StrictMode double-invocations.
 */
export async function seedDatabaseIfEmpty(
  database: M4m4Database = db,
): Promise<void> {
  if (database === db && seedPromise) {
    return seedPromise;
  }

  const runSeed = async () => {
    await database.transaction(
      'rw',
      database.devices,
      database.barbers,
      database.catalog,
      database.settings,
      async () => {
        if ((await database.devices.count()) === 0) {
          await database.devices.bulkAdd(DEFAULT_DEVICES);
        }
        if ((await database.barbers.count()) === 0) {
          await database.barbers.bulkAdd(DEFAULT_BARBERS);
        }
        if ((await database.catalog.count()) === 0) {
          await database.catalog.bulkAdd(DEFAULT_CATALOG);
        }
        if ((await database.settings.count()) === 0) {
          await database.settings.bulkPut(DEFAULT_SETTINGS);
        }
      },
    );
  };

  if (database === db) {
    seedPromise = runSeed().finally(() => {
      seedPromise = null;
    });
    return seedPromise;
  }

  return runSeed();
}
