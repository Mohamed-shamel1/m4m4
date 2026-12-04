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
 * Sums reserved quantities per catalogId across all open tabs.
 */
export function getReservedStockMap(activeTabs: ActiveTab[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const t of activeTabs) {
    for (const item of t.items ?? []) {
      map.set(item.catalogId, (map.get(item.catalogId) ?? 0) + item.qty);
    }
  }
  return map;
}

/**
 * Returns remaining sellable stock for a catalog item after subtracting active-tab reservations.
 */
export function getAvailableDrinkStock(
  item: Pick<CatalogItem, 'id' | 'stockCount'>,
  reservedMap: Map<number, number>,
): number | null {
  if (item.stockCount === null) return null;
  const reserved = item.id !== undefined ? (reservedMap.get(item.id) ?? 0) : 0;
  return Math.max(0, item.stockCount - reserved);
}

async function getTotalReservedQty(
  catalogId: number,
  database: M4m4Database,
): Promise<number> {
  const allTabs = await database.active_tabs.toArray();
  let total = 0;
  for (const t of allTabs) {
    for (const item of t.items ?? []) {
      if (item.catalogId === catalogId) {
        total += item.qty;
      }
    }
  }
  return total;
}

interface ComputedSegmentTiming {
  seg: TabSegment;
  effectiveMs: number;
  isOpen: boolean;
}

/**
 * Shared pure timing helper: uses exact per-segment pausedMs when available,
 * and falls back cleanly to proportional totalPausedMs for legacy segments.
 */
function computeSegmentEffectiveTimes(
  tab: Pick<ActiveTab, 'segments' | 'pausedAt' | 'totalPausedMs'>,
  nowTimestamp: number,
): {
  timings: ComputedSegmentTiming[];
  totalEffectiveMs: number;
  currentMode: PlayMode | null;
} {
  const segments = tab.segments ?? [];
  if (segments.length === 0) {
    return { timings: [], totalEffectiveMs: 0, currentMode: null };
  }

  let totalRawMs = 0;
  let sumSegmentPausedMs = 0;
  let hasExplicitSegmentPauses = false;

  const rawList = segments.map((seg) => {
    const isOpen = seg.endTime === null;
    const end = isOpen ? nowTimestamp : (seg.endTime as number);
    const rawMs = Math.max(0, end - seg.startTime);
    totalRawMs += rawMs;
    if (seg.pausedMs !== undefined) {
      hasExplicitSegmentPauses = true;
      sumSegmentPausedMs += Math.max(0, seg.pausedMs);
    }
    return { seg, rawMs, isOpen };
  });

  const activePauseMs =
    tab.pausedAt !== null && tab.pausedAt !== undefined
      ? Math.max(0, nowTimestamp - tab.pausedAt)
      : 0;

  let timings: ComputedSegmentTiming[];
  let totalEffectiveMs = 0;

  if (hasExplicitSegmentPauses || segments.length === 1) {
    // Exact per-segment deduction (and if 1 segment has legacy totalPausedMs, use it)
    const legacySinglePause =
      !hasExplicitSegmentPauses && segments.length === 1
        ? Math.max(0, tab.totalPausedMs || 0)
        : 0;
    const lastOpenIdx = rawList.map((r) => r.isOpen).lastIndexOf(true);

    timings = rawList.map(({ seg, rawMs, isOpen }, idx) => {
      const segPaused =
        (seg.pausedMs !== undefined ? Math.max(0, seg.pausedMs) : legacySinglePause) +
        (idx === lastOpenIdx ? activePauseMs : 0);
      const effectiveMs = Math.max(0, rawMs - segPaused);
      totalEffectiveMs += effectiveMs;
      return { seg, effectiveMs, isOpen };
    });
  } else {
    // Legacy multi-segment fallback without per-segment pausedMs
    const totalPausedMs = Math.max(0, (tab.totalPausedMs || 0) + activePauseMs);
    totalEffectiveMs = Math.max(0, totalRawMs - totalPausedMs);
    const activeRatio =
      totalRawMs > 0 && totalEffectiveMs > 0 ? totalEffectiveMs / totalRawMs : 0;

    timings = rawList.map(({ seg, rawMs, isOpen }) => ({
      seg,
      effectiveMs: rawMs * activeRatio,
      isOpen,
    }));
  }

  // Note: if sumSegmentPausedMs is non-zero but tab.totalPausedMs is larger (rare mixed legacy),
  // per-segment tracking remains authoritative per segment.
  void sumSegmentPausedMs;

  const openSegment = [...segments].reverse().find((s) => s.endTime === null);
  const currentMode =
    openSegment?.mode ?? segments[segments.length - 1]?.mode ?? null;

  return { timings, totalEffectiveMs, currentMode };
}

/**
 * Calculates exact elapsed PS time & cost across all segments minus paused durations.
 */
export function calculateLivePsCost(
  tab: Pick<ActiveTab, 'segments' | 'pausedAt' | 'totalPausedMs'>,
  nowTimestamp: number = Date.now(),
): LivePsCostResult {
  const { timings, totalEffectiveMs, currentMode } =
    computeSegmentEffectiveTimes(tab, nowTimestamp);

  if (timings.length === 0) {
    return {
      totalMinutes: 0,
      totalSeconds: 0,
      elapsedMs: 0,
      rawCost: 0,
      currentMode: null,
    };
  }

  let rawCost = 0;
  for (const { seg, effectiveMs } of timings) {
    rawCost += (effectiveMs / 3_600_000) * seg.hourlyRate;
  }

  return {
    totalMinutes: Math.floor(totalEffectiveMs / 60_000),
    totalSeconds: Math.floor(totalEffectiveMs / 1_000),
    elapsedMs: totalEffectiveMs,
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

function settleActivePauseOnSegments(
  segments: TabSegment[],
  addedPauseMs: number,
): TabSegment[] {
  if (addedPauseMs <= 0 || segments.length === 0) return segments;
  const openIdx = [...segments].map((s) => s.endTime === null).lastIndexOf(true);
  const targetIdx = openIdx >= 0 ? openIdx : segments.length - 1;
  return segments.map((seg, idx) =>
    idx === targetIdx
      ? { ...seg, pausedMs: (seg.pausedMs ?? 0) + addedPauseMs }
      : seg,
  );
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
    let totalPausedMs = tab.totalPausedMs || 0;
    let segments = [...(tab.segments ?? [])];
    let nextPausedAt: number | null = tab.pausedAt ?? null;

    if (tab.pausedAt !== null && tab.pausedAt !== undefined) {
      const addedPause = Math.max(0, now - tab.pausedAt);
      totalPausedMs += addedPause;
      segments = settleActivePauseOnSegments(segments, addedPause);
      nextPausedAt = now;
    }

    const updatedSegments: TabSegment[] = segments.map((seg) =>
      seg.endTime === null
        ? { ...seg, endTime: now, pausedMs: seg.pausedMs ?? 0 }
        : seg,
    );

    updatedSegments.push({
      mode: newMode,
      startTime: now,
      endTime: null,
      hourlyRate: newRate,
      pausedMs: 0,
    });

    await database.active_tabs.update(tabId, {
      segments: updatedSegments,
      totalPausedMs,
      pausedAt: nextPausedAt,
    });
    return {
      ...tab,
      segments: updatedSegments,
      totalPausedMs,
      pausedAt: nextPausedAt,
    };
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
    const segments = settleActivePauseOnSegments(
      tab.segments ?? [],
      addedPause,
    );
    await database.active_tabs.update(tabId, {
      pausedAt: null,
      totalPausedMs,
      segments,
    });
    return { ...tab, pausedAt: null, totalPausedMs, segments };
  });
}

/**
 * Moves an active tab to another free PlayStation device, adapting the hourly rate
 * for future minutes if the target device has different Single/Multi rates.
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

      const now = Date.now();
      let totalPausedMs = tab.totalPausedMs || 0;
      let nextPausedAt: number | null = tab.pausedAt ?? null;
      let segments = [...(tab.segments ?? [])];

      const openSeg = [...segments].reverse().find((s) => s.endTime === null);
      if (openSeg) {
        const targetRate =
          openSeg.mode === 'multi'
            ? targetDevice.multiRate
            : targetDevice.singleRate;
        if (openSeg.hourlyRate !== targetRate) {
          if (tab.pausedAt !== null && tab.pausedAt !== undefined) {
            const addedPause = Math.max(0, now - tab.pausedAt);
            totalPausedMs += addedPause;
            segments = settleActivePauseOnSegments(segments, addedPause);
            nextPausedAt = now;
          }
          segments = segments.map((s) =>
            s.endTime === null
              ? { ...s, endTime: now, pausedMs: s.pausedMs ?? 0 }
              : s,
          );
          segments.push({
            mode: openSeg.mode,
            startTime: now,
            endTime: null,
            hourlyRate: targetRate,
            pausedMs: 0,
          });
        }
      }

      await database.active_tabs.update(tabId, {
        deviceId: targetDeviceId,
        segments,
        totalPausedMs,
        pausedAt: nextPausedAt,
      });
      return {
        ...tab,
        deviceId: targetDeviceId,
        segments,
        totalPausedMs,
        pausedAt: nextPausedAt,
      };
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

      let settledSegments = [...(tab.segments ?? [])];
      if (tab.pausedAt !== null && tab.pausedAt !== undefined) {
        settledSegments = settleActivePauseOnSegments(
          settledSegments,
          Math.max(0, now - tab.pausedAt),
        );
      }

      const closedSegments: TabSegment[] = settledSegments.map((seg) =>
        seg.endTime === null
          ? { ...seg, endTime: now, pausedMs: seg.pausedMs ?? 0 }
          : seg,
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
  const { timings } = computeSegmentEffectiveTimes(tab, nowTimestamp);
  return timings.map(({ seg, effectiveMs, isOpen }) => ({
    mode: seg.mode,
    startTime: seg.startTime,
    endTime: seg.endTime,
    hourlyRate: seg.hourlyRate,
    minutes: Math.floor(effectiveMs / 60_000),
    cost: roundMoney((effectiveMs / 3_600_000) * seg.hourlyRate),
    isOpen,
  }));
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
            pausedMs: 0,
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
 * Validates stock and appends (or increments) a catalog item inside an active transaction.
 */
async function appendCatalogItemWithStockCheck(
  existingItems: TabItem[],
  catalogItem: CatalogItem,
  barber: Pick<Barber, 'id' | 'name'> | undefined,
  database: M4m4Database,
): Promise<TabItem[]> {
  if (catalogItem.id === undefined) {
    throw new Error('الصنف غير صالح');
  }

  const freshCatalog = await database.catalog.get(catalogItem.id);
  if (!freshCatalog || !freshCatalog.isActive) {
    throw new Error('هذا الصنف غير متاح حالياً');
  }

  if (freshCatalog.stockCount !== null) {
    const reservedAcrossTabs = await getTotalReservedQty(
      freshCatalog.id!,
      database,
    );
    if (freshCatalog.stockCount <= reservedAcrossTabs) {
      throw new Error(`نفذت كمية "${freshCatalog.name}" المتاحة`);
    }
  }

  const updated = [...existingItems];
  const existingIdx = updated.findIndex(
    (i) =>
      i.catalogId === freshCatalog.id &&
      i.category === freshCatalog.category &&
      (i.barberId ?? undefined) === (barber?.id ?? undefined),
  );

  if (existingIdx >= 0) {
    const current = updated[existingIdx];
    updated[existingIdx] = { ...current, qty: current.qty + 1 };
  } else {
    updated.push({
      id: `${freshCatalog.id}-${barber?.id ?? 'none'}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: freshCatalog.category,
      catalogId: freshCatalog.id!,
      name: freshCatalog.name,
      price: freshCatalog.price,
      qty: 1,
      ...(barber?.id !== undefined
        ? { barberId: barber.id, barberName: barber.name }
        : {}),
    });
  }

  return updated;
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

      const existingItems = await appendCatalogItemWithStockCheck(
        tab.items ?? [],
        catalogItem,
        barber,
        database,
      );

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
          const reservedAcrossTabs = await getTotalReservedQty(
            target.catalogId,
            database,
          );
          if (reservedAcrossTabs + delta > cat.stockCount) {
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
    database.active_tabs,
    async () => {
      if (input.catalogItem.id === undefined) {
        throw new Error('الصنف غير صالح');
      }

      const freshCatalog = await database.catalog.get(input.catalogItem.id);
      if (!freshCatalog || !freshCatalog.isActive) {
        throw new Error('هذا الصنف غير متاح حالياً');
      }

      if (freshCatalog.stockCount !== null) {
        const reservedAcrossTabs = await getTotalReservedQty(
          freshCatalog.id!,
          database,
        );
        const availableStock = Math.max(
          0,
          freshCatalog.stockCount - reservedAcrossTabs,
        );
        if (availableStock < qty) {
          throw new Error(
            availableStock === 0
              ? `نفذت كمية "${freshCatalog.name}" المتاحة`
              : `المتاح من "${freshCatalog.name}" هو ${availableStock} فقط`,
          );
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

export interface BookQueueReservationInput {
  customerName: string;
  customerPhone?: string;
  preferredBarberId?: number | null;
  preferredBarberName?: string | null;
  queueNote?: string;
}

/**
 * Returns elapsed waiting minutes for a queued customer.
 */
export function getWaitMinutes(
  queueAddedAt: number | null,
  nowTimestamp: number = Date.now(),
): number {
  if (!queueAddedAt) return 0;
  return Math.max(0, Math.floor((nowTimestamp - queueAddedAt) / 60_000));
}

/**
 * Creates a standalone barber queue reservation without occupying a PlayStation device
 * (for customers who book a turn and leave until called).
 */
export async function bookBarberQueueReservation(
  input: BookQueueReservationInput,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  const customerName = input.customerName.trim();
  if (!customerName) {
    throw new Error('يرجى إدخال اسم العميل لحجز الدور');
  }

  const now = Date.now();
  const reservation: Omit<ActiveTab, 'id'> = {
    customerName,
    customerPhone: (input.customerPhone ?? '').trim(),
    deviceId: null,
    targetDurationMin: null,
    inBarberQueue: true,
    queueAddedAt: now,
    preferredBarberId: input.preferredBarberId ?? null,
    preferredBarberName: input.preferredBarberName ?? null,
    queueNote: (input.queueNote ?? '').trim(),
    createdAt: now,
    pausedAt: null,
    totalPausedMs: 0,
    segments: [],
    items: [],
  };

  const id = await database.active_tabs.add(reservation);
  return { ...reservation, id };
}

/**
 * Removes a customer from the barber queue.
 * Deletes standalone walk-in reservations with no items/segments; otherwise only clears the queue flag.
 */
export async function cancelQueueReservation(
  tabId: number,
  database: M4m4Database = db,
): Promise<{ deletedTab: boolean }> {
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) return { deletedTab: false };

    const isStandaloneEmpty =
      tab.deviceId === null &&
      (tab.segments?.length ?? 0) === 0 &&
      (tab.items?.length ?? 0) === 0;

    if (isStandaloneEmpty) {
      await database.active_tabs.delete(tabId);
      return { deletedTab: true };
    }

    await database.active_tabs.update(tabId, {
      inBarberQueue: false,
      queueAddedAt: null,
    });
    return { deletedTab: false };
  });
}

/**
 * Stops/freezes the PS timer, frees the PS device for the next player,
 * and moves the customer's unified tab (PS + drinks) to the barber chair open tabs.
 */
export async function moveTabToBarberChair(
  tabId: number,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) {
      throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
    }

    const now = Date.now();
    let totalPausedMs = tab.totalPausedMs || 0;
    let segments = [...(tab.segments ?? [])];
    if (tab.pausedAt !== null && tab.pausedAt !== undefined) {
      const addedPause = Math.max(0, now - tab.pausedAt);
      totalPausedMs += addedPause;
      segments = settleActivePauseOnSegments(segments, addedPause);
    }

    const closedSegments: TabSegment[] = segments.map((seg) =>
      seg.endTime === null
        ? { ...seg, endTime: now, pausedMs: seg.pausedMs ?? 0 }
        : seg,
    );

    const updates = {
      deviceId: null,
      inBarberQueue: false,
      queueAddedAt: null,
      pausedAt: null,
      totalPausedMs,
      segments: closedSegments,
    };

    await database.active_tabs.update(tabId, updates);
    return { ...tab, ...updates };
  });
}

function buildEmptyOpenTab(
  input: {
    customerName?: string;
    barber?: Pick<Barber, 'id' | 'name'> | null;
  } = {},
  now: number = Date.now(),
): Omit<ActiveTab, 'id'> {
  const resolvedName =
    input.customerName?.trim() ||
    (input.barber ? `زبون كرسي ${input.barber.name}` : 'فاتورة مفتوحة');

  return {
    customerName: resolvedName,
    customerPhone: '',
    deviceId: null,
    targetDurationMin: null,
    inBarberQueue: false,
    queueAddedAt: null,
    preferredBarberId: input.barber?.id ?? null,
    preferredBarberName: input.barber?.name ?? null,
    createdAt: now,
    pausedAt: null,
    totalPausedMs: 0,
    segments: [],
    items: [],
  };
}

/**
 * Opens a direct barber chair or general unclosed tab ("فاتورة لسه متقفلتش")
 * so the customer can combine drinks, haircuts, or even start PlayStation later.
 */
export async function openBarberChairTab(
  input: {
    customerName?: string;
    barber?: Pick<Barber, 'id' | 'name'> | null;
  } = {},
  database: M4m4Database = db,
): Promise<ActiveTab> {
  const tab = buildEmptyOpenTab(input);
  const id = await database.active_tabs.add(tab);
  return { ...tab, id };
}

/**
 * Atomically opens a brand-new unclosed tab ("فاتورة لسه متقفلتش") and attaches
 * its first drink or barber service inside one transaction.
 */
export async function openTabWithItem(
  input: {
    catalogItem: CatalogItem;
    barber?: Pick<Barber, 'id' | 'name'>;
    customerName?: string;
  },
  database: M4m4Database = db,
): Promise<ActiveTab> {
  return database.transaction(
    'rw',
    database.active_tabs,
    database.catalog,
    async () => {
      const items = await appendCatalogItemWithStockCheck(
        [],
        input.catalogItem,
        input.barber,
        database,
      );
      const tab: Omit<ActiveTab, 'id'> = {
        ...buildEmptyOpenTab({
          customerName: input.customerName?.trim() || `فاتورة ${input.catalogItem.name}`,
          barber: input.barber ?? null,
        }),
        items,
      };
      const id = await database.active_tabs.add(tab);
      return { ...tab, id };
    },
  );
}

/**
 * Renames an active tab so operators can label an open bill with the customer's name.
 */
export async function updateTabCustomerName(
  tabId: number,
  customerName: string,
  database: M4m4Database = db,
): Promise<ActiveTab> {
  const trimmed = customerName.trim();
  if (!trimmed) {
    throw new Error('يرجى كتابة اسم للفاتورة');
  }
  return database.transaction('rw', database.active_tabs, async () => {
    const tab = await database.active_tabs.get(tabId);
    if (!tab) {
      throw new Error(`الفاتورة غير موجودة (ID: ${tabId})`);
    }
    await database.active_tabs.update(tabId, { customerName: trimmed });
    return { ...tab, customerName: trimmed };
  });
}

/**
 * Starts a PlayStation segment on an already-open unclosed tab that currently has no device.
 */
export async function attachDeviceToTab(
  tabId: number,
  deviceId: number,
  mode: PlayMode,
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
      if (tab.deviceId !== null) {
        throw new Error('الفاتورة مرتبطة بجهاز بلايستيشن بالفعل');
      }

      const device = await database.devices.get(deviceId);
      if (!device || !device.isActive) {
        throw new Error('الجهاز غير موجود أو غير مفعل');
      }

      const occupied = await database.active_tabs
        .where('deviceId')
        .equals(deviceId)
        .first();
      if (occupied) {
        throw new Error(`الجهاز "${device.name}" مشغول بالفعل`);
      }

      const now = Date.now();
      const hourlyRate = mode === 'single' ? device.singleRate : device.multiRate;
      const segments: TabSegment[] = [
        ...(tab.segments ?? []),
        {
          mode,
          startTime: now,
          endTime: null,
          hourlyRate,
          pausedMs: 0,
        },
      ];

      await database.active_tabs.update(tabId, {
        deviceId,
        pausedAt: null,
        segments,
      });

      return {
        ...tab,
        deviceId,
        pausedAt: null,
        segments,
      };
    },
  );
}
