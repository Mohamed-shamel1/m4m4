import { db, type M4m4Database } from '../db/database';
import type { Barber, CatalogItem, Device, SettingKey } from '../db/types';
import { roundMoney } from './timerBillingService';

export async function saveDevice(
  device: Omit<Device, 'id'> & { id?: number },
  database: M4m4Database = db,
): Promise<number> {
  const payload: Device = {
    name: device.name.trim(),
    singleRate: roundMoney(device.singleRate),
    multiRate: roundMoney(device.multiRate),
    isActive: device.isActive,
  };
  if (!payload.name) {
    throw new Error('يرجى إدخال اسم الجهاز');
  }
  if (device.id !== undefined) {
    await database.devices.update(device.id, payload);
    return device.id;
  }
  const id = await database.devices.add(payload);
  return id ?? 0;
}

export async function saveBarber(
  barber: Omit<Barber, 'id'> & { id?: number },
  database: M4m4Database = db,
): Promise<number> {
  const payload: Barber = {
    name: barber.name.trim(),
    payModel: barber.payModel,
    payValue: roundMoney(barber.payValue),
    isActive: barber.isActive,
  };
  if (!payload.name) {
    throw new Error('يرجى إدخال اسم الحلاق');
  }
  if (barber.id !== undefined) {
    await database.barbers.update(barber.id, payload);
    return barber.id;
  }
  const id = await database.barbers.add(payload);
  return id ?? 0;
}

export async function saveCatalogItem(
  item: Omit<CatalogItem, 'id'> & { id?: number },
  database: M4m4Database = db,
): Promise<number> {
  const payload: CatalogItem = {
    category: item.category,
    name: item.name.trim(),
    price: roundMoney(item.price),
    stockCount:
      item.stockCount === null ? null : Math.max(0, Math.floor(item.stockCount)),
    lowStockThreshold: Math.max(0, Math.floor(item.lowStockThreshold || 0)),
    isActive: item.isActive,
  };
  if (!payload.name) {
    throw new Error('يرجى إدخال اسم الصنف');
  }
  if (item.id !== undefined) {
    await database.catalog.update(item.id, payload);
    return item.id;
  }
  const id = await database.catalog.add(payload);
  return id ?? 0;
}

export async function adjustCatalogStock(
  catalogId: number,
  delta: number,
  database: M4m4Database = db,
): Promise<number | null> {
  return database.transaction('rw', database.catalog, async () => {
    const item = await database.catalog.get(catalogId);
    if (!item || item.stockCount === null) return null;
    const next = Math.max(0, item.stockCount + delta);
    await database.catalog.update(catalogId, { stockCount: next });
    return next;
  });
}

export async function updateShopSettings(
  updates: Partial<Record<SettingKey, string | number>>,
  database: M4m4Database = db,
): Promise<void> {
  const entries = Object.entries(updates)
    .filter(([, v]) => v !== undefined)
    .map(([key, value]) => ({ key, value: value as string | number }));

  if (entries.length > 0) {
    await database.settings.bulkPut(entries);
  }
}
