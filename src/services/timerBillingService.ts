import { db, type M4m4Database } from '../db/database';
import type {
  ActiveTab,
  Barber,
  CatalogItem,
  Order,
  OrderItemSnapshot,
  PaymentMethod,
  PlayMode,
  TabItem,
  TabSegment,
} from '../db/types';

export interface LivePsCostResult {
  totalMinutes: number;
  totalSeconds: number;
  elapsedMs: number;
  rawCost: number;
  currentMode: PlayMode | null;
}

export interface TabTotalsSummary {
  ps: LivePsCostResult;
  barberTotal: number;
  drinksTotal: number;
  rawTotal: number;
}

export interface MagicRoundingResult {
  roundedTotal: number;
  roundingDiff: number;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function getLineItemTotal(price: number, qty: number): number {
  return roundMoney(price * qty);
}

/**
 * Calculates exact elapsed PS time & cost across all segments minus paused durations.
 */
export function calculateLivePsCost(
  tab: Pick<ActiveTab, 'segments' | 'pausedAt' | 'totalPausedMs'>,
  nowTimestamp: number = Date.now(),
): LivePsCostResult {
  const segments = tab.segments ?? [];
  if (segments.length === 0) {
    return {
      totalMinutes: 0,
      totalSeconds: 0,
      elapsedMs: 0,
      rawCost: 0,
      currentMode: null,
    };
  }

  let totalRawMs = 0;
  const segmentDurations = segments.map((seg) => {
    const end = seg.endTime ?? nowTimestamp;
    const ms = Math.max(0, end - seg.startTime);
    totalRawMs += ms;
    return { seg, ms };
  });

  const activePauseMs =
    tab.pausedAt !== null && tab.pausedAt !== undefined
      ? Math.max(0, nowTimestamp - tab.pausedAt)
      : 0;
  const totalPausedMs = Math.max(0, (tab.totalPausedMs || 0) + activePauseMs);
  const elapsedMs = Math.max(0, totalRawMs - totalPausedMs);

  let rawCost = 0;
  if (totalRawMs > 0 && elapsedMs > 0) {
    const activeRatio = elapsedMs / totalRawMs;
    for (const { seg, ms } of segmentDurations) {
      const effectiveMs = ms * activeRatio;
      rawCost += (effectiveMs / 3_600_000) * seg.hourlyRate;
    }
  }

  const openSegment = [...segments].reverse().find((s) => s.endTime === null);
  const currentMode =
    openSegment?.mode ?? segments[segments.length - 1]?.mode ?? null;

  return {
    totalMinutes: Math.floor(elapsedMs / 60_000),
    totalSeconds: Math.floor(elapsedMs / 1_000),
    elapsedMs,
    rawCost: roundMoney(rawCost),
    currentMode,
  };
}

/**
 * Pure calculation for full tab breakdown (PS + Barber + Drinks) so UI contains zero billing math.
 */
export function calculateTabTotals(
  tab: ActiveTab,
  nowTimestamp: number = Date.now(),
): TabTotalsSummary {
  const ps = calculateLivePsCost(tab, nowTimestamp);
  let barberTotal = 0;
  let drinksTotal = 0;

  for (const item of tab.items ?? []) {
    const line = item.price * item.qty;
    if (item.category === 'barber') {
      barberTotal += line;
    } else if (item.category === 'drink') {
      drinksTotal += line;
    }
  }

  const roundedBarber = roundMoney(barberTotal);
  const roundedDrinks = roundMoney(drinksTotal);

  return {
    ps,
    barberTotal: roundedBarber,
    drinksTotal: roundedDrinks,
    rawTotal: roundMoney(ps.rawCost + roundedBarber + roundedDrinks),
  };
}

/**
 * Rounds a bill to the nearest 5 EGP (up or down) and returns { roundedTotal, roundingDiff }.
 */
export function calculateMagicRounding(rawTotal: number): MagicRoundingResult {
  if (rawTotal <= 0) {
    return { roundedTotal: 0, roundingDiff: 0 };
  }
  const roundedTotal = Math.round(rawTotal / 5) * 5;
  const roundingDiff = roundMoney(roundedTotal - rawTotal);
  return { roundedTotal, roundingDiff };
}

/**
 * Closes the current open PS segment and starts a new segment with the target mode & hourly rate.
 */
export async function switchPlayMode(
  tabId: number,
  newMode: PlayMode,
  newRate: number,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) {
      throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
    }

    const now = Date.now();
    const updatedSegments: TabSegment[] = (tab.segments ?? []).map((seg) =>
      seg.endTime === null ? { ...seg, endTime: now } : seg,
    );

    updatedSegments.push({
      mode: newMode,
      startTime: now,
      endTime: null,
      hourlyRate: newRate,
    });

    await database.active_tabs.update(tabId, { segments: updatedSegments });
    return { ...tab, segments: updatedSegments };
  });
}

/**
 * Pauses an active PS session or resumes it by accumulating paused milliseconds.
 */
export async function togglePauseSession(
  tabId: number,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) {
      throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
    }

    const now = Date.now();
    if (tab.pausedAt === null || tab.pausedAt === undefined) {
      await database.active_tabs.update(tabId, { pausedAt: now });
      return { ...tab, pausedAt: now };
    }

    const addedPause = Math.max(0, now - tab.pausedAt);
    const totalPausedMs = (tab.totalPausedMs || 0) + addedPause;
    await database.active_tabs.update(tabId, {
      pausedAt: null,
      totalPausedMs,
    });
    return { ...tab, pausedAt: null, totalPausedMs };
  });
}

/**
 * Moves an active tab to another free PlayStation device without altering timers or items.
 */
export async function transferDevice(
  tabId: number,
  targetDeviceId: number,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.devices,
    async () => {
      const tab = await database.active_tabs.get(tabId);
      if (!tab) {
        throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
      }

      const targetDevice = await database.devices.get(targetDeviceId);
      if (!targetDevice || !targetDevice.isActive) {
        throw new Error('الجهاز المستهدف غير متاح أو غير مفعل');
      }

      const occupyingTab = await database.active_tabs
        .where('deviceId')
        .equals(targetDeviceId)
        .first();

      if (occupyingTab && occupyingTab.id !== tabId) {
        throw new Error(`الجهاز "${targetDevice.name}" مشغول حالياً`);
      }

      await database.active_tabs.update(tabId, { deviceId: targetDeviceId });
      return { ...tab, deviceId: targetDeviceId };
    },
  );
}

/**
 * Atomically closes an active tab: writes the Order, decrements tracked catalog stock, and deletes the active tab.
 */
export async function checkoutTab(
  tabId: number,
  paymentMethod: PaymentMethod,
  finalPaid: number,
  roundingDiff: number,
  database: M4m4Database = db,
  customerOverride?: { customerName?: string; customerPhone?: string },
): Promise<Order> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.orders,
    database.catalog,
    async () => {
      const tab = await database.active_tabs.get(tabId);
      if (!tab) {
        throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
      }

      const now = Date.now();
      const totals = calculateTabTotals(tab, now);

      const closedSegments: TabSegment[] = (tab.segments ?? []).map((seg) =>
        seg.endTime === null ? { ...seg, endTime: now } : seg,
      );

      const qtyByCatalogId = new Map<number, number>();
      const itemSnapshots: OrderItemSnapshot[] = (tab.items ?? []).map(
        (item) => {
          qtyByCatalogId.set(
            item.catalogId,
            (qtyByCatalogId.get(item.catalogId) ?? 0) + item.qty,
          );
          return {
            ...item,
            lineTotal: roundMoney(item.price * item.qty),
          };
        },
      );

      for (const [catalogId, qtyUsed] of qtyByCatalogId.entries()) {
        const catalogItem = await database.catalog.get(catalogId);
        if (catalogItem && catalogItem.stockCount !== null) {
          const nextStock = Math.max(0, catalogItem.stockCount - qtyUsed);
          await database.catalog.update(catalogId, { stockCount: nextStock });
        }
      }

      const resolvedName =
        customerOverride?.customerName?.trim() || tab.customerName;
      const resolvedPhone =
        customerOverride?.customerPhone?.trim() ?? tab.customerPhone;

      const orderRecord: Omit<Order, 'id'> = {
        closedAt: now,
        customerName: resolvedName,
        customerPhone: resolvedPhone,
        psTotal: totals.ps.rawCost,
        barberTotal: totals.barberTotal,
        drinksTotal: totals.drinksTotal,
        roundingDiff: roundMoney(roundingDiff),
        finalPaid: roundMoney(finalPaid),
        paymentMethod,
        itemsSnapshot: {
          segments: closedSegments,
          items: itemSnapshots,
          psMinutes: totals.ps.totalMinutes,
        },
      };

      const orderId = await database.orders.add(orderRecord);
      await database.active_tabs.delete(tabId);

      return { ...orderRecord, id: orderId };
    },
  );
}

/**
 * Cancels an active tab. If elapsed PS time exceeds 10 minutes, logs a 'void_log' audit entry first.
 */
export async function voidActiveTab(
  tabId: number,
  reason: string,
  database: M4m4Database = db,
): Promise<{ voidLogged: boolean; elapsedMinutes: number }> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.expenses_and_logs,
    async () => {
      const tab = await database.active_tabs.get(tabId);
      if (!tab) {
        throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
      }

      const now = Date.now();
      const ps = calculateLivePsCost(tab, now);
      const exceededGrace = ps.elapsedMs > 10 * 60_000;

      if (exceededGrace) {
        const trimmedReason = reason.trim() || 'بدون سبب محدد';
        await database.expenses_and_logs.add({
          type: 'void_log',
          amount: ps.rawCost,
          barberId: null,
          note: `إلغاء جلسة (${tab.customerName || 'عميل'}) بعد ${ps.totalMinutes} دقيقة - السبب: ${trimmedReason}`,
          createdAt: now,
        });
      }

      await database.active_tabs.delete(tabId);
      return {
        voidLogged: exceededGrace,
        elapsedMinutes: ps.totalMinutes,
      };
    },
  );
}

export interface SegmentBreakdown {
  mode: PlayMode;
  startTime: number;
  endTime: number | null;
  hourlyRate: number;
  minutes: number;
  cost: number;
  isOpen: boolean;
}

export interface TargetDurationStatus {
  hasTarget: boolean;
  targetMin: number | null;
  remainingMs: number;
  remainingMin: number;
  isWarning: boolean;
  isOvertime: boolean;
}

/**
 * Formats seconds into HH:MM:SS for tabular-nums live timers.
 */
export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes per-segment minutes & cost proportional to effective active play time.
 */
export function calculateSegmentBreakdowns(
  tab: Pick<ActiveTab, 'segments' | 'pausedAt' | 'totalPausedMs'>,
  nowTimestamp: number = Date.now(),
): SegmentBreakdown[] {
  const segments = tab.segments ?? [];
  if (segments.length === 0) return [];

  let totalRawMs = 0;
  const durations = segments.map((seg) => {
    const end = seg.endTime ?? nowTimestamp;
    const ms = Math.max(0, end - seg.startTime);
    totalRawMs += ms;
    return { seg, ms };
  });

  const activePauseMs =
    tab.pausedAt !== null && tab.pausedAt !== undefined
      ? Math.max(0, nowTimestamp - tab.pausedAt)
      : 0;
  const totalPausedMs = Math.max(0, (tab.totalPausedMs || 0) + activePauseMs);
  const elapsedMs = Math.max(0, totalRawMs - totalPausedMs);
  const activeRatio =
    totalRawMs > 0 && elapsedMs > 0 ? elapsedMs / totalRawMs : 0;

  return durations.map(({ seg, ms }) => {
    const effectiveMs = ms * activeRatio;
    return {
      mode: seg.mode,
      startTime: seg.startTime,
      endTime: seg.endTime,
      hourlyRate: seg.hourlyRate,
      minutes: Math.floor(effectiveMs / 60_000),
      cost: roundMoney((effectiveMs / 3_600_000) * seg.hourlyRate),
      isOpen: seg.endTime === null,
    };
  });
}

/**
 * Checks remaining time vs targetDurationMin for 5-minute warning & overtime indicators.
 */
export function getTargetDurationStatus(
  tab: Pick<ActiveTab, 'targetDurationMin'>,
  elapsedMs: number,
): TargetDurationStatus {
  if (!tab.targetDurationMin || tab.targetDurationMin <= 0) {
    return {
      hasTarget: false,
      targetMin: null,
      remainingMs: 0,
      remainingMin: 0,
      isWarning: false,
      isOvertime: false,
    };
  }

  const targetMs = tab.targetDurationMin * 60_000;
  const remainingMs = targetMs - elapsedMs;
  const isOvertime = remainingMs <= 0;
  const isWarning = !isOvertime && remainingMs <= 5 * 60_000;

  return {
    hasTarget: true,
    targetMin: tab.targetDurationMin,
    remainingMs,
    remainingMin: Math.ceil(remainingMs / 60_000),
    isWarning,
    isOvertime,
  };
}

export interface StartPsSessionInput {
  deviceId: number;
  mode: PlayMode;
  hourlyRate: number;
  targetDurationMin: number | null;
  customerName: string;
  customerPhone: string;
  inBarberQueue: boolean;
}

/**
 * Starts a new PlayStation session tab atomically if the device is free.
 */
export async function startPsSession(
  input: StartPsSessionInput,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.devices,
    async () => {
      const device = await database.devices.get(input.deviceId);
      if (!device || !device.isActive) {
        throw new Error('الجهاز غير موجود أو غير مفعل');
      }

      const existing = await database.active_tabs
        .where('deviceId')
        .equals(input.deviceId)
        .first();

      if (existing) {
        throw new Error(`الجهاز "${device.name}" مشغول بالفعل`);
      }

      const now = Date.now();
      const newTab: Omit<ActiveTab, 'id'> = {
        customerName: input.customerName.trim() || `زبون ${device.name}`,
        customerPhone: input.customerPhone.trim(),
        deviceId: input.deviceId,
        targetDurationMin:
          input.targetDurationMin && input.targetDurationMin > 0
            ? input.targetDurationMin
            : null,
        inBarberQueue: input.inBarberQueue,
        queueAddedAt: input.inBarberQueue ? now : null,
        createdAt: now,
        pausedAt: null,
        totalPausedMs: 0,
        segments: [
          {
            mode: input.mode,
            startTime: now,
            endTime: null,
            hourlyRate: input.hourlyRate,
          },
        ],
        items: [],
      };

      const id = await database.active_tabs.add(newTab);
      return { ...newTab, id };
    },
  );
}

/**
 * Adds a barber service or drink line item to an active tab.
 */
export async function addItemToTab(
  tabId: number,
  catalogItem: CatalogItem,
  barber?: Pick<Barber, 'id' | 'name'>,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.catalog,
    async () => {
      const tab = await database.active_tabs.get(tabId);
      if (!tab) {
        throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
      }
      if (catalogItem.id === undefined) {
        throw new Error('الصنف غير صالح');
      }

      const freshCatalog = await database.catalog.get(catalogItem.id);
      if (!freshCatalog || !freshCatalog.isActive) {
        throw new Error('هذا الصنف غير متاح حالياً');
      }

      const existingItems = [...(tab.items ?? [])];
      const existingIdx = existingItems.findIndex(
        (i) =>
          i.catalogId === freshCatalog.id &&
          i.category === freshCatalog.category &&
          (i.barberId ?? undefined) === (barber?.id ?? undefined),
      );

      if (freshCatalog.stockCount !== null) {
        const currentTabQty = existingItems
          .filter((i) => i.catalogId === freshCatalog.id)
          .reduce((sum, i) => sum + i.qty, 0);
        if (freshCatalog.stockCount <= currentTabQty) {
          throw new Error(`نفذت كمية "${freshCatalog.name}"`);
        }
      }

      if (existingIdx >= 0) {
        const current = existingItems[existingIdx];
        existingItems[existingIdx] = { ...current, qty: current.qty + 1 };
      } else {
        const newItem: TabItem = {
          id: `${freshCatalog.id}-${barber?.id ?? 'none'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: freshCatalog.category,
          catalogId: freshCatalog.id!,
          name: freshCatalog.name,
          price: freshCatalog.price,
          qty: 1,
          ...(barber?.id !== undefined
            ? { barberId: barber.id, barberName: barber.name }
            : {}),
        };
        existingItems.push(newItem);
      }

      await database.active_tabs.update(tabId, { items: existingItems });
      return { ...tab, items: existingItems };
    },
  );
}

/**
 * Adjusts quantity (+1 / -1) of a line item on an active tab, removing it if qty <= 0.
 */
export async function updateTabItemQty(
  tabId: number,
  itemId: string,
  delta: number,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.catalog,
    async () => {
      const tab = await database.active_tabs.get(tabId);
      if (!tab) {
        throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
      }

      const items = [...(tab.items ?? [])];
      const idx = items.findIndex((i) => i.id === itemId);
      if (idx === -1) return tab;

      const target = items[idx];
      const nextQty = target.qty + delta;

      if (delta > 0) {
        const cat = await database.catalog.get(target.catalogId);
        if (cat && cat.stockCount !== null) {
          const totalInTab = items
            .filter((i) => i.catalogId === target.catalogId)
            .reduce((sum, i) => sum + i.qty, 0);
          if (totalInTab + delta > cat.stockCount) {
            throw new Error(`المخزون المتاح من "${cat.name}" لا يكفي`);
          }
        }
      }

      if (nextQty <= 0) {
        items.splice(idx, 1);
      } else {
        items[idx] = { ...target, qty: nextQty };
      }

      await database.active_tabs.update(tabId, { items });
      return { ...tab, items };
    },
  );
}

/**
 * Removes a line item completely from an active tab.
 */
export async function removeTabItem(
  tabId: number,
  itemId: string,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) {
      throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
    }
    const items = (tab.items ?? []).filter((i) => i.id !== itemId);
    await database.active_tabs.update(tabId, { items });
    return { ...tab, items };
  });
}

/**
 * Toggles whether an active tab is waiting in the barber queue.
 */
export async function toggleBarberQueue(
  tabId: number,
  inQueue: boolean,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) {
      throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
    }
    const queueAddedAt = inQueue ? (tab.queueAddedAt ?? Date.now()) : null;
    await database.active_tabs.update(tabId, {
      inBarberQueue: inQueue,
      queueAddedAt,
    });
    return { ...tab, inBarberQueue: inQueue, queueAddedAt };
  });
}

/**
 * Moves a queued customer into a barber chair by attaching the barber service and clearing queue status.
 */
export async function assignBarberFromQueue(
  tabId: number,
  serviceItem: CatalogItem,
  barber: Pick<Barber, 'id' | 'name'>,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.catalog,
    async () => {
      const updated = await addItemToTab(tabId, serviceItem, barber, database);
      await database.active_tabs.update(tabId, {
        inBarberQueue: false,
        queueAddedAt: null,
      });
      return { ...updated, inBarberQueue: false, queueAddedAt: null };
    },
  );
}

export interface WalkInOrderInput {
  catalogItem: CatalogItem;
  barber?: Pick<Barber, 'id' | 'name'>;
  customerName?: string;
  customerPhone?: string;
  qty?: number;
  paymentMethod?: PaymentMethod;
}

/**
 * 1-tap Walk-in cash/wallet sale for quick barber cuts or buffet drinks ("زبون نقدي طيار").
 */
export async function createWalkInCashOrder(
  input: WalkInOrderInput,
  database: M4m4Database = db,
): Promise<Order> {
  const qty = Math.max(1, input.qty ?? 1);
  const paymentMethod: PaymentMethod = input.paymentMethod ?? 'cash';

  return database.transaction(
    'rw',
    database.catalog,
    database.orders,
    async () => {
      if (input.catalogItem.id === undefined) {
        throw new Error('الصنف غير صالح');
      }

      const freshCatalog = await database.catalog.get(input.catalogItem.id);
      if (!freshCatalog || !freshCatalog.isActive) {
        throw new Error('هذا الصنف غير متاح حالياً');
      }

      if (freshCatalog.stockCount !== null) {
        if (freshCatalog.stockCount < qty) {
          throw new Error(`نفذت كمية "${freshCatalog.name}"`);
        }
        await database.catalog.update(freshCatalog.id!, {
          stockCount: freshCatalog.stockCount - qty,
        });
      }

      const now = Date.now();
      const lineTotal = roundMoney(freshCatalog.price * qty);
      const isBarber = freshCatalog.category === 'barber';

      const snapshotItem: OrderItemSnapshot = {
        id: `walkin-${freshCatalog.id}-${now}`,
        category: freshCatalog.category,
        catalogId: freshCatalog.id!,
        name: freshCatalog.name,
        price: freshCatalog.price,
        qty,
        lineTotal,
        ...(input.barber?.id !== undefined
          ? { barberId: input.barber.id, barberName: input.barber.name }
          : {}),
      };

      const orderRecord: Omit<Order, 'id'> = {
        closedAt: now,
        customerName: input.customerName?.trim() || 'زبون نقدي طيار',
        customerPhone: input.customerPhone?.trim() || '',
        psTotal: 0,
        barberTotal: isBarber ? lineTotal : 0,
        drinksTotal: isBarber ? 0 : lineTotal,
        roundingDiff: 0,
        finalPaid: lineTotal,
        paymentMethod,
        itemsSnapshot: {
          segments: [],
          items: [snapshotItem],
          psMinutes: 0,
        },
      };

      const id = await database.orders.add(orderRecord);
      return { ...orderRecord, id };
    },
  );
}
