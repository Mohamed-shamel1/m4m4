import { db, type M4m4Database } from '../db/database';
import type {
  ActiveTab,
  Barber,
  CatalogItem,
  Device,
  ExpenseAndLog,
  Order,
  Setting,
} from '../db/types';
import { getLocalDateString } from './shiftClosingService';

export interface DatabaseBackupPayload {
  app: 'm4m4-pos';
  version: 1;
  exportedAt: string;
  tables: {
    devices: Device[];
    active_tabs: ActiveTab[];
    barbers: Barber[];
    catalog: CatalogItem[];
    orders: Order[];
    expenses_and_logs: ExpenseAndLog[];
    settings: Setting[];
  };
}

const REQUIRED_TABLES = [
  'devices',
  'active_tabs',
  'barbers',
  'catalog',
  'orders',
  'expenses_and_logs',
  'settings',
] as const;

export async function buildBackupPayload(
  database: M4m4Database = db,
): Promise<DatabaseBackupPayload> {
  const [
    devices,
    active_tabs,
    barbers,
    catalog,
    orders,
    expenses_and_logs,
    settings,
  ] = await Promise.all([
    database.devices.toArray(),
    database.active_tabs.toArray(),
    database.barbers.toArray(),
    database.catalog.toArray(),
    database.orders.toArray(),
    database.expenses_and_logs.toArray(),
    database.settings.toArray(),
  ]);

  return {
    app: 'm4m4-pos',
    version: 1,
    exportedAt: new Date().toISOString(),
    tables: {
      devices,
      active_tabs,
      barbers,
      catalog,
      orders,
      expenses_and_logs,
      settings,
    },
  };
}

function triggerDownload(
  content: string,
  mimeType: string,
  filename: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/**
 * Exports all 7 Dexie tables into a downloadable JSON backup file.
 */
export async function exportDatabaseJSON(
  database: M4m4Database = db,
): Promise<DatabaseBackupPayload> {
  const payload = await buildBackupPayload(database);
  const json = JSON.stringify(payload, null, 2);
  const filename = `m4m4-backup-${getLocalDateString()}.json`;
  if (typeof document !== 'undefined') {
    triggerDownload(json, 'application/json;charset=utf-8', filename);
  }
  return payload;
}

export function validateBackupPayload(
  raw: unknown,
): asserts raw is DatabaseBackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'm4m4-pos' || !obj.tables || typeof obj.tables !== 'object') {
    throw new Error('تنسيق النسخة الاحتياطية لا يطابق نظام m4m4 POS');
  }

  const tables = obj.tables as Record<string, unknown>;
  for (const key of REQUIRED_TABLES) {
    if (!Array.isArray(tables[key])) {
      throw new Error(`الجدول "${key}" مفقود أو تالف في النسخة الاحتياطية`);
    }
  }
}

/**
 * Validates and restores all 7 Dexie tables atomically from a File or JSON string.
 */
export async function importDatabaseJSON(
  fileOrJson: File | string,
  database: M4m4Database = db,
): Promise<{ restoredRecords: number }> {
  const text =
    typeof fileOrJson === 'string' ? fileOrJson : await fileOrJson.text();

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('تعذر قراءة ملف JSON: الصيغة غير صحيحة');
  }

  validateBackupPayload(parsed);
  const { tables } = parsed;

  await database.transaction(
    'rw',
    [
      database.devices,
      database.active_tabs,
      database.barbers,
      database.catalog,
      database.orders,
      database.expenses_and_logs,
      database.settings,
    ],
    async () => {
      await Promise.all([
        database.devices.clear(),
        database.active_tabs.clear(),
        database.barbers.clear(),
        database.catalog.clear(),
        database.orders.clear(),
        database.expenses_and_logs.clear(),
        database.settings.clear(),
      ]);

      if (tables.devices.length > 0) {
        await database.devices.bulkAdd(tables.devices);
      }
      if (tables.active_tabs.length > 0) {
        await database.active_tabs.bulkAdd(tables.active_tabs);
      }
      if (tables.barbers.length > 0) {
        await database.barbers.bulkAdd(tables.barbers);
      }
      if (tables.catalog.length > 0) {
        await database.catalog.bulkAdd(tables.catalog);
      }
      if (tables.orders.length > 0) {
        await database.orders.bulkAdd(tables.orders);
      }
      if (tables.expenses_and_logs.length > 0) {
        await database.expenses_and_logs.bulkAdd(tables.expenses_and_logs);
      }
      if (tables.settings.length > 0) {
        await database.settings.bulkPut(tables.settings);
      }
    },
  );

  const restoredRecords = REQUIRED_TABLES.reduce(
    (sum, tableName) => sum + tables[tableName].length,
    0,
  );

  return { restoredRecords };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const PAYMENT_METHOD_AR: Record<Order['paymentMethod'], string> = {
  cash: 'كاش',
  wallet: 'محفظة / إنستاباي',
  credit: 'آجل',
};

/**
 * Generates UTF-8 CSV with BOM (\uFEFF) so Arabic characters open cleanly in Excel.
 */
export function generateOrdersCSV(orders: Order[]): string {
  const headers = [
    'رقم الفاتورة',
    'التاريخ والوقت',
    'اسم العميل',
    'رقم الهاتف',
    'دقائق البلايستيشن',
    'حساب البلايستيشن',
    'حساب الحلاقة',
    'حساب المشروبات',
    'فرق التقريب',
    'الإجمالي المدفوع',
    'طريقة الدفع',
    'تفاصيل البنود',
  ];

  const rows = [...orders]
    .sort((a, b) => a.closedAt - b.closedAt)
    .map((order) => {
      const itemSummary = (order.itemsSnapshot?.items ?? [])
        .map(
          (i) =>
            `${i.name} × ${i.qty}${i.barberName ? ` (${i.barberName})` : ''}`,
        )
        .join(' | ');

      return [
        order.id ?? '',
        new Date(order.closedAt).toLocaleString('ar-EG'),
        order.customerName,
        order.customerPhone,
        order.itemsSnapshot?.psMinutes ?? 0,
        order.psTotal,
        order.barberTotal,
        order.drinksTotal,
        order.roundingDiff,
        order.finalPaid,
        PAYMENT_METHOD_AR[order.paymentMethod] ?? order.paymentMethod,
        itemSummary,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

/**
 * Exports all closed orders to a UTF-8 BOM CSV file.
 */
export async function exportOrdersCSV(
  database: M4m4Database = db,
): Promise<string> {
  const orders = await database.orders.toArray();
  const csv = generateOrdersCSV(orders);
  const filename = `m4m4-orders-${getLocalDateString()}.csv`;
  if (typeof document !== 'undefined') {
    triggerDownload(csv, 'text/csv;charset=utf-8', filename);
  }
  return csv;
}
