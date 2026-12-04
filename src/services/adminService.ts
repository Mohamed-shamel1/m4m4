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

export async function deleteDevice(
  deviceId: number,
  database: M4m4Database = db,
): Promise<void> {
  await database.transaction(
    'rw',
    database.devices,
    database.active_tabs,
    async () => {
      const occupyingTab = await database.active_tabs
        .where('deviceId')
        .equals(deviceId)
        .first();
      if (occupyingTab) {
        throw new Error('لا يمكن حذف جهاز عليه جلسة مفتوحة حالياً');
      }
      await database.devices.delete(deviceId);
    },
  );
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

export async function deleteBarber(
  barberId: number,
  database: M4m4Database = db,
): Promise<void> {
  await database.barbers.delete(barberId);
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

export async function deleteCatalogItem(
  catalogId: number,
  database: M4m4Database = db,
): Promise<void> {
  await database.catalog.delete(catalogId);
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

export interface DetailedFixedCostsInput {
  fixedRent: number;
  fixedUtilities: number;
  fixedInternet: number;
  cashierSalary: number;
  cashierName: string;
  shopName: string;
  shopPhone: string;
}

export function sumFixedCosts(
  fixedRent: number,
  fixedUtilities: number,
  fixedInternet: number,
  cashierSalary: number,
): { monthlyTotal: number; dailyTarget: number } {
  const monthlyTotal = roundMoney(
    Math.max(0, fixedRent) +
      Math.max(0, fixedUtilities) +
      Math.max(0, fixedInternet) +
      Math.max(0, cashierSalary),
  );
  return {
    monthlyTotal,
    dailyTarget: roundMoney(monthlyTotal / 30),
  };
}

/**
 * Persists itemized monthly fixed costs and computes total monthlyFixedCosts in the service layer.
 */
export async function saveDetailedShopSettings(
  input: DetailedFixedCostsInput,
  database: M4m4Database = db,
): Promise<{ monthlyFixedCosts: number }> {
  const fixedRent = Math.max(0, roundMoney(input.fixedRent));
  const fixedUtilities = Math.max(0, roundMoney(input.fixedUtilities));
  const fixedInternet = Math.max(0, roundMoney(input.fixedInternet));
  const cashierSalary = Math.max(0, roundMoney(input.cashierSalary));
  const monthlyFixedCosts = roundMoney(
    fixedRent + fixedUtilities + fixedInternet + cashierSalary,
  );

  await updateShopSettings(
    {
      fixedRent,
      fixedUtilities,
      fixedInternet,
      cashierSalary,
      monthlyFixedCosts,
      cashierName: input.cashierName.trim() || 'يوسف',
      shopName: input.shopName.trim() || 'm4m4 Barber Shop & Relax Zone',
      shopPhone: input.shopPhone.trim() || '01149711453',
    },
    database,
  );

  return { monthlyFixedCosts };
}
