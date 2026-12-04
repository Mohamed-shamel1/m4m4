import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { M4m4Database } from '../../db/database';
import { seedDatabaseIfEmpty } from '../../db/seed';
import {
  adjustCatalogStock,
  deleteBarber,
  deleteCatalogItem,
  deleteDevice,
  saveDetailedShopSettings,
} from '../adminService';
import {
  buildBackupPayload,
  generateOrdersCSV,
  importDatabaseJSON,
} from '../backupService';
import {
  filterCustomerSuggestions,
  getCustomerSummaries,
  settleCustomerCredit,
} from '../customerLedgerService';
import { recordExpenseOrAdvance } from '../expenseService';
import {
  buildQueuePingWhatsAppUrl,
  buildWhatsAppShareUrl,
  formatMonthlyWhatsAppReport,
  formatWhatsAppPhone,
  formatWhatsAppReport,
  getDailyReport,
  getLocalDateString,
  getLocalMonthString,
  getMonthlyReport,
  setDailyOpeningFloat,
  settleBarberAccount,
} from '../shiftClosingService';
import {
  addItemToTab,
  assignBarberFromQueue,
  attachDeviceToTab,
  bookBarberQueueReservation,
  calculateLivePsCost,
  calculateMagicRounding,
  calculateSegmentBreakdowns,
  cancelQueueReservation,
  checkoutTab,
  createWalkInCashOrder,
  formatDurationHMS,
  getAvailableDrinkStock,
  getReservedStockMap,
  getTargetDurationStatus,
  getWaitMinutes,
  moveTabToBarberChair,
  openBarberChairTab,
  openTabWithItem,
  startPsSession,
  switchPlayMode,
  togglePauseSession,
  transferDevice,
  updateTabCustomerName,
  updateTabItemQty,
  voidActiveTab,
} from '../timerBillingService';

function createTestDb(name: string): M4m4Database {
  return new M4m4Database(name);
}

describe('Phase 1 DB & Business Logic Services', () => {
  let testDb: M4m4Database;

  beforeEach(async () => {
    vi.useRealTimers();
    testDb = createTestDb(`test_m4m4_${Math.random().toString(36).slice(2)}`);
    await seedDatabaseIfEmpty(testDb);
  });

  it('seeds initial master data idempotently', async () => {
    expect(await testDb.devices.count()).toBe(4);
    expect(await testDb.barbers.count()).toBe(2);
    expect((await testDb.barbers.toArray()).map((b) => b.name)).toEqual([
      'ضاحي',
      'مشمش',
    ]);
    expect(await testDb.catalog.count()).toBe(7);
    expect(await testDb.settings.count()).toBe(9);

    // Calling seed again should not duplicate records
    await seedDatabaseIfEmpty(testDb);
    expect(await testDb.devices.count()).toBe(4);
    expect(await testDb.barbers.count()).toBe(2);
  });

  it('calculates live PS cost across segments and paused durations', () => {
    const t0 = 1_700_000_000_000;
    const t30 = t0 + 30 * 60_000;
    const t60 = t0 + 60 * 60_000;

    // 30 min Single (60 EGP/hr = 30 EGP) + 30 min Multi (80 EGP/hr = 40 EGP) = 70 EGP
    const res = calculateLivePsCost(
      {
        segments: [
          { mode: 'single', startTime: t0, endTime: t30, hourlyRate: 60 },
          { mode: 'multi', startTime: t30, endTime: null, hourlyRate: 80 },
        ],
        pausedAt: null,
        totalPausedMs: 0,
      },
      t60,
    );

    expect(res.totalMinutes).toBe(60);
    expect(res.rawCost).toBe(70);
    expect(res.currentMode).toBe('multi');

    // Single segment of 45 min with 15 min active pause -> 30 min effective -> 25 EGP @ 50/hr
    const pausedRes = calculateLivePsCost(
      {
        segments: [
          { mode: 'single', startTime: t0, endTime: null, hourlyRate: 50 },
        ],
        pausedAt: t0 + 30 * 60_000,
        totalPausedMs: 0,
      },
      t0 + 45 * 60_000,
    );

    expect(pausedRes.totalMinutes).toBe(30);
    expect(pausedRes.rawCost).toBe(25);
  });

  it('switches play mode, toggles pause, and transfers device cleanly', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const base = new Date('2026-12-02T14:00:00Z').getTime();
    vi.setSystemTime(base);

    const devices = await testDb.devices.toArray();
    const dev1 = devices[0];
    const dev2 = devices[1];

    const tabId = (await testDb.active_tabs.add({
      customerName: 'محمد',
      customerPhone: '01000000000',
      deviceId: dev1.id!,
      targetDurationMin: null,
      inBarberQueue: false,
      queueAddedAt: null,
      createdAt: base,
      pausedAt: null,
      totalPausedMs: 0,
      segments: [
        {
          mode: 'single',
          startTime: base,
          endTime: null,
          hourlyRate: dev1.singleRate,
        },
      ],
      items: [],
    }))!;

    // Advance 10 min and switch to multi
    vi.setSystemTime(base + 10 * 60_000);
    const switched = await switchPlayMode(
      tabId,
      'multi',
      dev1.multiRate,
      testDb,
    );
    expect(switched.segments).toHaveLength(2);
    expect(switched.segments[0].endTime).toBe(base + 10 * 60_000);
    expect(switched.segments[1].mode).toBe('multi');
    expect(switched.segments[1].endTime).toBeNull();

    // Pause for 5 minutes then resume
    await togglePauseSession(tabId, testDb);
    vi.setSystemTime(base + 15 * 60_000);
    const resumed = await togglePauseSession(tabId, testDb);
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.totalPausedMs).toBe(5 * 60_000);

    // Transfer to dev2
    const transferred = await transferDevice(tabId, dev2.id!, testDb);
    expect(transferred.deviceId).toBe(dev2.id);

    // Create another tab on dev1 and verify transferring tabId back to dev1 fails
    await testDb.active_tabs.add({
      customerName: 'كريم',
      customerPhone: '',
      deviceId: dev1.id!,
      targetDurationMin: null,
      inBarberQueue: false,
      queueAddedAt: null,
      createdAt: base,
      pausedAt: null,
      totalPausedMs: 0,
      segments: [],
      items: [],
    });

    await expect(transferDevice(tabId, dev1.id!, testDb)).rejects.toThrow();
  });

  it('rounds bills to nearest 5 EGP accurately', () => {
    expect(calculateMagicRounding(72)).toEqual({
      roundedTotal: 70,
      roundingDiff: -2,
    });
    expect(calculateMagicRounding(73)).toEqual({
      roundedTotal: 75,
      roundingDiff: 2,
    });
    expect(calculateMagicRounding(100)).toEqual({
      roundedTotal: 100,
      roundingDiff: 0,
    });
  });

  it('checks out tab atomically, decrements tracked stock, and deletes active tab', async () => {
    const now = Date.now();
    const pepsi = (await testDb.catalog.toArray()).find(
      (c) => c.name === 'بيبسي كانز',
    )!;
    const initialStock = pepsi.stockCount!;

    const tabId = (await testDb.active_tabs.add({
      customerName: 'عمر',
      customerPhone: '01112223334',
      deviceId: null,
      targetDurationMin: null,
      inBarberQueue: false,
      queueAddedAt: null,
      createdAt: now - 30 * 60_000,
      pausedAt: null,
      totalPausedMs: 0,
      segments: [
        {
          mode: 'single',
          startTime: now - 30 * 60_000,
          endTime: null,
          hourlyRate: 50,
        },
      ],
      items: [
        {
          id: 'item-1',
          category: 'drink',
          catalogId: pepsi.id!,
          name: pepsi.name,
          price: pepsi.price,
          qty: 2,
        },
      ],
    }))!;

    const order = await checkoutTab(tabId, 'cash', 75, 0, testDb);
    expect(order.id).toBeDefined();
    expect(order.drinksTotal).toBe(50);
    expect(order.psTotal).toBeCloseTo(25, 1);

    const updatedPepsi = await testDb.catalog.get(pepsi.id!);
    expect(updatedPepsi?.stockCount).toBe(initialStock - 2);
    expect(await testDb.active_tabs.get(tabId)).toBeUndefined();
  });

  it('logs void_log only when elapsed PS time exceeds 10 minutes', async () => {
    const now = Date.now();
    const shortTabId = (await testDb.active_tabs.add({
      customerName: 'سريع',
      customerPhone: '',
      deviceId: null,
      targetDurationMin: null,
      inBarberQueue: false,
      queueAddedAt: null,
      createdAt: now - 5 * 60_000,
      pausedAt: null,
      totalPausedMs: 0,
      segments: [
        {
          mode: 'single',
          startTime: now - 5 * 60_000,
          endTime: null,
          hourlyRate: 50,
        },
      ],
      items: [],
    }))!;

    const shortRes = await voidActiveTab(shortTabId, 'خطأ إدخال', testDb);
    expect(shortRes.voidLogged).toBe(false);
    expect(await testDb.expenses_and_logs.count()).toBe(0);

    const longTabId = (await testDb.active_tabs.add({
      customerName: 'طويل',
      customerPhone: '',
      deviceId: null,
      targetDurationMin: null,
      inBarberQueue: false,
      queueAddedAt: null,
      createdAt: now - 15 * 60_000,
      pausedAt: null,
      totalPausedMs: 0,
      segments: [
        {
          mode: 'single',
          startTime: now - 15 * 60_000,
          endTime: null,
          hourlyRate: 60,
        },
      ],
      items: [],
    }))!;

    const longRes = await voidActiveTab(longTabId, 'انقطاع الكهرباء', testDb);
    expect(longRes.voidLogged).toBe(true);
    const logs = await testDb.expenses_and_logs.toArray();
    expect(logs).toHaveLength(1);
    expect(logs[0].type).toBe('void_log');
    expect(logs[0].note).toContain('انقطاع الكهرباء');
  });

  it('computes daily report, barber settlements across pay models, and WhatsApp text', async () => {
    const now = Date.now();
    const today = getLocalDateString(now);

    // Clear barbers to test all 3 pay models cleanly
    await testDb.barbers.clear();
    const bPercentId = (await testDb.barbers.add({
      name: 'حلاق نسبة',
      payModel: 'percent',
      payValue: 50,
      isActive: true,
    }))!;
    const bDailyId = (await testDb.barbers.add({
      name: 'حلاق يومية',
      payModel: 'daily',
      payValue: 150,
      isActive: true,
    }))!;
    const bRentId = (await testDb.barbers.add({
      name: 'حلاق إيجار',
      payModel: 'rent',
      payValue: 100,
      isActive: true,
    }))!;

    await testDb.orders.bulkAdd([
      {
        closedAt: now,
        customerName: 'عميل 1',
        customerPhone: '',
        psTotal: 100,
        barberTotal: 200,
        drinksTotal: 50,
        roundingDiff: 0,
        finalPaid: 350,
        paymentMethod: 'cash',
        itemsSnapshot: {
          psMinutes: 120,
          segments: [],
          items: [
            {
              id: '1',
              category: 'barber',
              catalogId: 1,
              name: 'قص شعر',
              price: 200,
              qty: 1,
              barberId: bPercentId,
              barberName: 'حلاق نسبة',
              lineTotal: 200,
            },
          ],
        },
      },
      {
        closedAt: now,
        customerName: 'عميل 2',
        customerPhone: '',
        psTotal: 0,
        barberTotal: 250,
        drinksTotal: 0,
        roundingDiff: 0,
        finalPaid: 250,
        paymentMethod: 'wallet',
        itemsSnapshot: {
          psMinutes: 0,
          segments: [],
          items: [
            {
              id: '2',
              category: 'barber',
              catalogId: 1,
              name: 'شغل',
              price: 250,
              qty: 1,
              barberId: bRentId,
              barberName: 'حلاق إيجار',
              lineTotal: 250,
            },
          ],
        },
      },
    ]);

    await testDb.expenses_and_logs.bulkAdd([
      {
        type: 'drawer_expense',
        amount: 50,
        barberId: null,
        note: 'شاي وسكر',
        createdAt: now,
      },
      {
        type: 'pocket_expense',
        amount: 30,
        barberId: null,
        note: 'مستلزمات',
        createdAt: now,
      },
      {
        type: 'barber_advance',
        amount: 40,
        barberId: bPercentId,
        note: 'سلفة',
        createdAt: now,
      },
    ]);

    await testDb.settings.put({ key: 'monthlyFixedCosts', value: 6000 });
    await setDailyOpeningFloat(today, 100, testDb);

    const report = await getDailyReport(today, testDb);
    expect(report.totalRevenue).toBe(600);
    expect(report.dailyFixedCostTarget).toBe(200);
    // Net Operating Contribution = 600 - (100+150+150) - (50+30) = 120 < 200
    expect(report.netOperatingContribution).toBe(120);
    expect(report.isBreakEvenReached).toBe(false);
    expect(report.breakEvenPercent).toBe(60);
    // Actual Cash Drawer = 100 (float) + 350 (cash) - (50 + 40) = 360
    expect(report.openingCashFloat).toBe(100);
    expect(report.actualCashDrawer).toBe(360);
    expect(report.walletTotal).toBe(250);

    const sPercent = report.barberSettlements.find(
      (b) => b.barberId === bPercentId,
    )!;
    expect(sPercent.earnedAmount).toBe(100);
    expect(sPercent.netPayableToBarber).toBe(60);

    // Settle remaining 60 EGP for sPercent -> net becomes 0, drawer drops by 60, net profit unchanged
    await settleBarberAccount(
      bPercentId,
      sPercent.barberName,
      sPercent.netPayableToBarber,
      today,
      testDb,
    );
    const settledReport = await getDailyReport(today, testDb);
    expect(
      settledReport.barberSettlements.find((b) => b.barberId === bPercentId)!
        .netPayableToBarber,
    ).toBe(0);
    expect(settledReport.actualCashDrawer).toBe(300);
    expect(settledReport.trueNetProfit).toBe(-80);

    const sDaily = report.barberSettlements.find(
      (b) => b.barberId === bDailyId,
    )!;
    expect(sDaily.earnedAmount).toBe(150);

    const sRent = report.barberSettlements.find(
      (b) => b.barberId === bRentId,
    )!;
    expect(sRent.earnedAmount).toBe(150); // 250 services - 100 rent

    // True Net Profit = 600 - ((100 + 150 + 150) + (50 + 30) + 200) = -80
    expect(report.trueNetProfit).toBe(-80);

    const waText = formatWhatsAppReport(report);
    expect(waText).toContain('تقفيلة اليوم');
    expect(waText).toContain('360 ج.م');
  });

  it('exports/imports JSON backup atomically and generates BOM CSV for Excel', async () => {
    const payload = await buildBackupPayload(testDb);
    const json = JSON.stringify(payload);

    await testDb.devices.clear();
    expect(await testDb.devices.count()).toBe(0);

    const restored = await importDatabaseJSON(json, testDb);
    expect(restored.restoredRecords).toBeGreaterThan(0);
    expect(await testDb.devices.count()).toBe(4);

    await expect(importDatabaseJSON('{"bad":true}', testDb)).rejects.toThrow();

    const csv = generateOrdersCSV([
      {
        id: 1,
        closedAt: Date.now(),
        customerName: 'أحمد علي',
        customerPhone: '01149711453',
        psTotal: 50,
        barberTotal: 80,
        drinksTotal: 20,
        roundingDiff: 0,
        finalPaid: 150,
        paymentMethod: 'cash',
        itemsSnapshot: { psMinutes: 60, segments: [], items: [] },
      },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('أحمد علي');
    expect(csv).toContain('كاش');
  });

  it('supports Phase 2 session start, queue assignment, walk-in cash, stock, and credit settlement', async () => {
    const devices = await testDb.devices.toArray();
    const barbers = await testDb.barbers.toArray();
    const catalog = await testDb.catalog.toArray();

    const ps5 = devices[0];
    const barber = barbers[0];
    const haircut = catalog.find((c) => c.category === 'barber')!;
    const pepsi = catalog.find((c) => c.name === 'بيبسي كانز')!;

    // Start PS session with barber queue enabled
    const tab = await startPsSession(
      {
        deviceId: ps5.id!,
        mode: 'single',
        hourlyRate: ps5.singleRate,
        targetDurationMin: 30,
        customerName: 'يوسف',
        customerPhone: '01099887766',
        inBarberQueue: true,
      },
      testDb,
    );
    expect(tab.id).toBeDefined();
    expect(tab.inBarberQueue).toBe(true);

    // Prevent double-starting occupied device
    await expect(
      startPsSession(
        {
          deviceId: ps5.id!,
          mode: 'single',
          hourlyRate: ps5.singleRate,
          targetDurationMin: null,
          customerName: 'آخر',
          customerPhone: '',
          inBarberQueue: false,
        },
        testDb,
      ),
    ).rejects.toThrow();

    // Assign from queue -> adds barber cut & clears queue flag
    const afterQueue = await assignBarberFromQueue(
      tab.id!,
      haircut,
      barber,
      testDb,
    );
    expect(afterQueue.inBarberQueue).toBe(false);
    expect(afterQueue.items).toHaveLength(1);

    // Add drink and increment qty
    await addItemToTab(tab.id!, pepsi, undefined, testDb);
    const updatedTab = await updateTabItemQty(
      tab.id!,
      (await testDb.active_tabs.get(tab.id!))!.items[1].id,
      1,
      testDb,
    );
    expect(updatedTab.items[1].qty).toBe(2);

    // Check segment breakdowns, duration formatting & target warning helper
    expect(formatDurationHMS(3661)).toBe('01:01:01');
    const breakdowns = calculateSegmentBreakdowns(updatedTab, Date.now());
    expect(breakdowns).toHaveLength(1);
    expect(getTargetDurationStatus(updatedTab, 26 * 60_000).isWarning).toBe(
      true,
    );
    expect(getTargetDurationStatus(updatedTab, 31 * 60_000).isOvertime).toBe(
      true,
    );

    // Walk-in cash sale decrements stock immediately and is excluded from customer directory
    const beforeStock = (await testDb.catalog.get(pepsi.id!))!.stockCount!;
    const walkInOrder = await createWalkInCashOrder(
      { catalogItem: pepsi, qty: 1 },
      testDb,
    );
    expect(walkInOrder.paymentMethod).toBe('cash');
    expect((await testDb.catalog.get(pepsi.id!))!.stockCount).toBe(
      beforeStock - 1,
    );

    const summariesBeforeCheckout = await getCustomerSummaries(testDb);
    expect(
      summariesBeforeCheckout.some(
        (s) => s.customerName === 'زبون نقدي طيار',
      ),
    ).toBe(false);

    // WhatsApp phone formatting & share URL
    expect(formatWhatsAppPhone('01149711453')).toBe('201149711453');
    expect(formatWhatsAppPhone('+201149711453')).toBe('201149711453');
    const todayReport = await getDailyReport(getLocalDateString(), testDb);
    expect(buildWhatsAppShareUrl(todayReport).startsWith('https://wa.me/201149711453?text=')).toBe(
      true,
    );

    // Checkout PS tab on credit, then verify customer ledger & credit settlement
    await checkoutTab(tab.id!, 'credit', 130, 0, testDb);
    const summaries = await getCustomerSummaries(testDb);
    const youssef = summaries.find((s) => s.customerPhone === '01099887766')!;
    expect(youssef.unpaidCreditTotal).toBe(130);
    expect(youssef.favoriteBarber).toBe(barber.name);

    const settled = await settleCustomerCredit(
      youssef.creditOrderIds,
      'wallet',
      testDb,
    );
    expect(settled.settledCount).toBe(1);
    expect(settled.settledAmount).toBe(130);
    const afterSettle = await getCustomerSummaries(testDb);
    expect(
      afterSettle.find((s) => s.customerPhone === '01099887766')!
        .unpaidCreditTotal,
    ).toBe(0);

    // Expense recording & stock adjustment
    await recordExpenseOrAdvance(
      { type: 'drawer_expense', amount: 25, note: 'خامات' },
      testDb,
    );
    const newStock = await adjustCatalogStock(pepsi.id!, 12, testDb);
    expect(newStock).toBe(beforeStock - 3 + 12);

    // Last-4-digits phone search & top-5 frequency sorting
    const matches = filterCustomerSuggestions(
      [
        { customerName: 'عميل أ', customerPhone: '01149711453', visitsCount: 2 },
        { customerName: 'عميل ب', customerPhone: '01099887766', visitsCount: 9 },
        { customerName: 'عميل ج', customerPhone: '01200001453', visitsCount: 5 },
      ],
      '1453',
      5,
    );
    expect(matches.map((m) => m.customerName)).toEqual(['عميل أ', 'عميل ج']);
    const topEmpty = filterCustomerSuggestions(
      [
        { customerName: '1', customerPhone: '', visitsCount: 10 },
        { customerName: '2', customerPhone: '', visitsCount: 9 },
        { customerName: '3', customerPhone: '', visitsCount: 8 },
        { customerName: '4', customerPhone: '', visitsCount: 7 },
        { customerName: '5', customerPhone: '', visitsCount: 6 },
        { customerName: '6', customerPhone: '', visitsCount: 5 },
      ],
      '',
      5,
    );
    expect(topEmpty).toHaveLength(5);
  });

  it('books, notifies, seats, and cancels walk-in barber queue reservations without a PS device', async () => {
    const barbers = await testDb.barbers.toArray();
    const barber = barbers[0];
    const haircut = (await testDb.catalog.toArray()).find(
      (c) => c.category === 'barber',
    )!;

    const reservation = await bookBarberQueueReservation(
      {
        customerName: 'كريم خالد',
        customerPhone: '01012345678',
        preferredBarberId: barber.id!,
        preferredBarberName: barber.name,
        queueNote: 'مشوار وراجع',
      },
      testDb,
    );

    expect(reservation.deviceId).toBeNull();
    expect(reservation.inBarberQueue).toBe(true);
    expect(reservation.preferredBarberId).toBe(barber.id);
    expect(getWaitMinutes(reservation.queueAddedAt, reservation.queueAddedAt! + 12 * 60_000)).toBe(12);

    const pingUrl = buildQueuePingWhatsAppUrl(
      reservation.customerName,
      reservation.customerPhone,
    );
    expect(pingUrl).toContain('https://wa.me/201012345678?text=');

    // Move customer to barber chair -> clears queue flag & adds barber service while staying open for checkout
    const seated = await assignBarberFromQueue(
      reservation.id!,
      haircut,
      barber,
      testDb,
    );
    expect(seated.inBarberQueue).toBe(false);
    expect(seated.items).toHaveLength(1);

    // Standalone empty reservation can be cancelled & deleted cleanly
    const noShow = await bookBarberQueueReservation(
      { customerName: 'عميل اعتذر' },
      testDb,
    );
    const cancelRes = await cancelQueueReservation(noShow.id!, testDb);
    expect(cancelRes.deletedTab).toBe(true);
    expect(await testDb.active_tabs.get(noShow.id!)).toBeUndefined();
  });

  it('computes detailed fixed costs, cashier advances, and 50/50 partner shares', async () => {
    const saved = await saveDetailedShopSettings(
      {
        fixedRent: 12000,
        fixedUtilities: 2500,
        fixedInternet: 500,
        cashierSalary: 4000,
        cashierName: 'يوسف',
        shopName: 'm4m4',
        shopPhone: '01149711453',
      },
      testDb,
    );
    expect(saved.monthlyFixedCosts).toBe(19000);

    await recordExpenseOrAdvance(
      { type: 'cashier_advance', amount: 200, note: 'سلفة يوسف' },
      testDb,
    );

    const report = await getDailyReport(getLocalDateString(), testDb);
    expect(report.cashierName).toBe('يوسف');
    expect(report.cashierAdvancesTotal).toBe(200);
    expect(report.actualCashDrawer).toBe(-200);
    expect(report.dailyFixedCostTarget).toBeCloseTo(633.33, 2);
    // Cashier advance must NOT double-count against trueNetProfit
    expect(report.totalExpenses).toBe(0);
    expect(report.partnerShareEach).toBe(
      Math.round((report.trueNetProfit / 2) * 100) / 100,
    );
  });

  it('deletes devices/barbers/catalog safely and builds monthly closing report', async () => {
    const devices = await testDb.devices.toArray();
    const barbers = await testDb.barbers.toArray();
    const catalog = await testDb.catalog.toArray();

    // Start a session on device 0 -> deleting it must fail while busy
    const activeTab = await startPsSession(
      {
        deviceId: devices[0].id!,
        mode: 'single',
        hourlyRate: devices[0].singleRate,
        targetDurationMin: null,
        customerName: 'عميل',
        customerPhone: '',
        inBarberQueue: false,
      },
      testDb,
    );
    await expect(deleteDevice(devices[0].id!, testDb)).rejects.toThrow();

    // Free device, barber, and catalog item delete cleanly
    await deleteDevice(devices[1].id!, testDb);
    expect(await testDb.devices.get(devices[1].id!)).toBeUndefined();

    await deleteCatalogItem(catalog[0].id!, testDb);
    expect(await testDb.catalog.get(catalog[0].id!)).toBeUndefined();

    await deleteBarber(barbers[1].id!, testDb);
    expect(await testDb.barbers.get(barbers[1].id!)).toBeUndefined();

    // Close active tab & record cashier advance, then verify monthly report
    await checkoutTab(activeTab.id!, 'cash', 1000, 0, testDb);
    await recordExpenseOrAdvance(
      { type: 'cashier_advance', amount: 500, note: 'سلفة يوسف' },
      testDb,
    );

    const monthStr = getLocalMonthString();
    const mReport = await getMonthlyReport(monthStr, testDb);
    expect(mReport.ordersCount).toBe(1);
    expect(mReport.activeDaysCount).toBe(1);
    expect(mReport.totalRevenue).toBe(1000);
    expect(mReport.cashierAdvancesTotal).toBe(500);
    expect(mReport.cashierNetSalaryDue).toBe(3500); // 4000 - 500
    expect(mReport.monthlyFixedCosts).toBe(19000);
    expect(mReport.trueNetProfit).toBe(1000 - 19000);
    expect(mReport.partnerShareEach).toBe(-9000);
    expect(formatMonthlyWhatsAppReport(mReport)).toContain('تقفيلة الشهر');
  });

  it('handles full unified customer flow: PS -> Drink -> Move to Barber Chair -> Haircut -> Checkout', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = new Date('2026-12-04T15:00:00Z').getTime();
    vi.setSystemTime(t0);

    const devices = await testDb.devices.toArray();
    const barbers = await testDb.barbers.toArray();
    const catalog = await testDb.catalog.toArray();

    const ps5 = devices[0]; // singleRate 50
    const barber = barbers[0]; // ضاحي
    const pepsi = catalog.find((c) => c.name === 'بيبسي كانز')!; // 25
    const haircut = catalog.find((c) => c.name === 'قص شعر')!; // 80

    // 1. Customer starts PS5 #1
    const tab = await startPsSession(
      {
        deviceId: ps5.id!,
        mode: 'single',
        hourlyRate: ps5.singleRate,
        targetDurationMin: null,
        customerName: 'حسن',
        customerPhone: '01055556666',
        inBarberQueue: false,
      },
      testDb,
    );

    // 2. After 30 min, drinks a Pepsi (25 EGP) on same tab
    vi.setSystemTime(t0 + 30 * 60_000);
    await addItemToTab(tab.id!, pepsi, undefined, testDb);

    // 3. After 60 min total, moves to barber chair -> PS5 #1 becomes free and PS timer freezes at 50 EGP
    vi.setSystemTime(t0 + 60 * 60_000);
    const moved = await moveTabToBarberChair(tab.id!, testDb);
    expect(moved.deviceId).toBeNull();
    expect(moved.segments[0].endTime).toBe(t0 + 60 * 60_000);

    // 4. Another player can immediately use PS5 #1
    const nextPlayer = await startPsSession(
      {
        deviceId: ps5.id!,
        mode: 'multi',
        hourlyRate: ps5.multiRate,
        targetDurationMin: null,
        customerName: 'لاعب جديد',
        customerPhone: '',
        inBarberQueue: false,
      },
      testDb,
    );
    expect(nextPlayer.id).toBeDefined();

    // 5. After 20 min on the barber chair, haircut is added & unified tab is checked out
    vi.setSystemTime(t0 + 80 * 60_000);
    await addItemToTab(tab.id!, haircut, barber, testDb);
    const order = await checkoutTab(tab.id!, 'cash', 155, 0, testDb);
    expect(order.psTotal).toBe(50); // Frozen at 60 min, NOT 80 min!
    expect(order.drinksTotal).toBe(25);
    expect(order.barberTotal).toBe(80);
    expect(order.finalPaid).toBe(155);

    // 6. Direct barber chair tab creation without PS device
    const chairTab = await openBarberChairTab({ barber }, testDb);
    expect(chairTab.deviceId).toBeNull();
    expect(chairTab.inBarberQueue).toBe(false);
    expect(chairTab.preferredBarberId).toBe(barber.id);
    expect(chairTab.customerName).toContain(barber.name);
  });

  it('tracks pause time per segment across mode switches and adapts hourly rate on device transfer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const t0 = new Date('2026-06-15T12:00:00').getTime();
      vi.setSystemTime(t0);

      const devices = await testDb.devices.toArray();
      const ps5 = devices.find((d) => d.singleRate === 50)!;
      const ps4 = devices.find((d) => d.singleRate === 35)!;

      // Start on PS5 Single (50/hr)
      const tab = await startPsSession(
        {
          deviceId: ps5.id!,
          mode: 'single',
          hourlyRate: ps5.singleRate,
          targetDurationMin: null,
          customerName: 'كريم',
          customerPhone: '',
          inBarberQueue: false,
        },
        testDb,
      );

      // Play 15 min, pause 15 min, resume, play 15 min (30 min active Single = 25 EGP)
      vi.setSystemTime(t0 + 15 * 60_000);
      await togglePauseSession(tab.id!, testDb);
      vi.setSystemTime(t0 + 30 * 60_000);
      await togglePauseSession(tab.id!, testDb);
      vi.setSystemTime(t0 + 45 * 60_000);

      // Switch to Multi (70/hr) -> settles segment 0 pausedMs = 15 min
      const switched = await switchPlayMode(
        tab.id!,
        'multi',
        ps5.multiRate,
        testDb,
      );
      expect(switched.segments).toHaveLength(2);
      expect(switched.segments[0].pausedMs).toBe(15 * 60_000);

      // Play 60 min Multi on PS5 (70 EGP -> cumulative 25 + 70 = 95 EGP)
      vi.setSystemTime(t0 + 105 * 60_000);
      const midTab = (await testDb.active_tabs.get(tab.id!))!;
      expect(calculateLivePsCost(midTab, t0 + 105 * 60_000).rawCost).toBe(95);

      // Transfer from PS5 Multi (70/hr) to PS4 Multi (50/hr) -> new segment uses PS4 multiRate (50)
      const transferred = await transferDevice(tab.id!, ps4.id!, testDb);
      expect(transferred.deviceId).toBe(ps4.id);
      expect(transferred.segments).toHaveLength(3);
      expect(transferred.segments[2].mode).toBe('multi');
      expect(transferred.segments[2].hourlyRate).toBe(ps4.multiRate);

      // Play 30 min on PS4 Multi (50/hr -> +25 EGP => 120 EGP total)
      const endTs = t0 + 135 * 60_000;
      const finalTab = (await testDb.active_tabs.get(tab.id!))!;
      expect(calculateLivePsCost(finalTab, endTs).rawCost).toBe(120);
    } finally {
      vi.useRealTimers();
    }
  });

  it('prevents overselling drink stock across multiple open tabs and walk-in cash orders', async () => {
    const devices = await testDb.devices.toArray();
    const drinks = await testDb.catalog
      .filter((c) => c.category === 'drink' && c.stockCount !== null)
      .toArray();
    const drink = drinks[0];
    await adjustCatalogStock(drink.id!, 3 - (drink.stockCount ?? 0), testDb);
    const stockedDrink = (await testDb.catalog.get(drink.id!))!;

    const tabA = await startPsSession(
      {
        deviceId: devices[0].id!,
        mode: 'single',
        hourlyRate: devices[0].singleRate,
        targetDurationMin: null,
        customerName: 'عميل ١',
        customerPhone: '',
        inBarberQueue: false,
      },
      testDb,
    );
    const tabB = await startPsSession(
      {
        deviceId: devices[1].id!,
        mode: 'single',
        hourlyRate: devices[1].singleRate,
        targetDurationMin: null,
        customerName: 'عميل ٢',
        customerPhone: '',
        inBarberQueue: false,
      },
      testDb,
    );

    const updatedTabA = await addItemToTab(tabA.id!, stockedDrink, undefined, testDb);
    await addItemToTab(tabA.id!, stockedDrink, undefined, testDb);
    const updatedTabB = await addItemToTab(tabB.id!, stockedDrink, undefined, testDb);
    const tabAItemId = updatedTabA.items[0].id;
    const tabBItemId = updatedTabB.items[0].id;

    // Check available stock helpers
    const allTabs = await testDb.active_tabs.toArray();
    const reservedMap = getReservedStockMap(allTabs);
    expect(reservedMap.get(stockedDrink.id!)).toBe(3);
    expect(getAvailableDrinkStock(stockedDrink, reservedMap)).toBe(0);

    // Next add, qty bump (+1), or walk-in instant sale must reject
    await expect(
      addItemToTab(tabB.id!, stockedDrink, undefined, testDb),
    ).rejects.toThrow();
    await expect(
      updateTabItemQty(tabB.id!, tabBItemId, 1, testDb),
    ).rejects.toThrow();
    await expect(
      createWalkInCashOrder(
        { catalogItem: stockedDrink, qty: 1, paymentMethod: 'cash' },
        testDb,
      ),
    ).rejects.toThrow();

    // Free 1 unit (-1) from Tab A -> walk-in instant sale of 1 succeeds
    await updateTabItemQty(tabA.id!, tabAItemId, -1, testDb);
    await createWalkInCashOrder(
      { catalogItem: stockedDrink, qty: 1, paymentMethod: 'cash' },
      testDb,
    );
    const updatedCatalogDrink = (await testDb.catalog.get(stockedDrink.id!))!;
    expect(updatedCatalogDrink.stockCount).toBe(2); // 1 reserved in Tab A, 1 reserved in Tab B
  });

  it('includes roundingDiffTotal in daily and monthly WhatsApp reports when non-zero', async () => {
    const barbers = await testDb.barbers.toArray();
    const catalog = await testDb.catalog.toArray();
    const haircut = catalog.find((c) => c.category === 'barber')!;

    const chairTab = await openBarberChairTab({ barber: barbers[0] }, testDb);
    await addItemToTab(chairTab.id!, haircut, barbers[0], testDb);
    await checkoutTab(chairTab.id!, 'cash', haircut.price - 3, -3, testDb);

    const today = getLocalDateString();
    const month = getLocalMonthString();
    const daily = await getDailyReport(today, testDb);
    const monthly = await getMonthlyReport(month, testDb);

    expect(daily.roundingDiffTotal).toBe(-3);
    expect(monthly.roundingDiffTotal).toBe(-3);
    expect(formatWhatsAppReport(daily)).toContain('فرق جبر الكسر: -3 ج.م');
    expect(formatMonthlyWhatsAppReport(monthly)).toContain(
      'فرق جبر الكسر: -3 ج.م',
    );
  });

  it('opens a general unclosed tab with an item, renames it, starts PS, adds haircut, and checks out', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const t0 = new Date('2026-06-16T15:00:00').getTime();
      vi.setSystemTime(t0);

      const barbers = await testDb.barbers.toArray();
      const barber = barbers[0];
      const devices = await testDb.devices.toArray();
      const ps5 = devices.find((d) => d.singleRate === 50)!;
      const catalog = await testDb.catalog.toArray();
      const pepsi = catalog.find((c) => c.category === 'drink' && c.price === 25)!;
      const haircut = catalog.find(
        (c) => c.category === 'barber' && c.price === 80,
      )!;

      // 1. Customer takes a Pepsi and wants an open unclosed tab
      const tab = await openTabWithItem({ catalogItem: pepsi }, testDb);
      expect(tab.deviceId).toBeNull();
      expect(tab.items).toHaveLength(1);

      // 2. Rename open tab with customer's name
      const renamed = await updateTabCustomerName(tab.id!, 'طارق', testDb);
      expect(renamed.customerName).toBe('طارق');

      // 3. Customer decides to play PS5 Single for 60 min on the same open tab
      await attachDeviceToTab(tab.id!, ps5.id!, 'single', testDb);
      vi.setSystemTime(t0 + 60 * 60_000);

      // 4. Adds haircut and closes unified tab
      await addItemToTab(tab.id!, haircut, barber, testDb);
      const order = await checkoutTab(tab.id!, 'cash', 155, 0, testDb);
      expect(order.customerName).toBe('طارق');
      expect(order.drinksTotal).toBe(25);
      expect(order.psTotal).toBe(50);
      expect(order.barberTotal).toBe(80);
      expect(order.finalPaid).toBe(155);
    } finally {
      vi.useRealTimers();
    }
  });

  it('computes detailed daily inventory breakdown for haircuts, drinks sold, remaining stock, and PS minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const t0 = new Date('2026-06-17T14:00:00').getTime();
      vi.setSystemTime(t0);

      const barbers = await testDb.barbers.toArray();
      const dahi = barbers[0];
      const devices = await testDb.devices.toArray();
      const ps5 = devices.find((d) => d.singleRate === 50)!;
      const catalog = await testDb.catalog.toArray();
      const haircut = catalog.find(
        (c) => c.category === 'barber' && c.name === 'قص شعر',
      )!;
      const beard = catalog.find(
        (c) => c.category === 'barber' && c.name === 'تدريج دقن',
      )!;
      const pepsi = catalog.find(
        (c) => c.category === 'drink' && c.name === 'بيبسي كانز',
      )!;

      // 1 closed PS + drink + haircut tab
      const tab = await startPsSession(
        {
          deviceId: ps5.id!,
          mode: 'single',
          hourlyRate: ps5.singleRate,
          targetDurationMin: null,
          customerName: 'سيف',
          customerPhone: '',
          inBarberQueue: false,
        },
        testDb,
      );
      vi.setSystemTime(t0 + 60 * 60_000);
      await addItemToTab(tab.id!, pepsi, undefined, testDb);
      await addItemToTab(tab.id!, haircut, dahi, testDb);
      await checkoutTab(tab.id!, 'cash', 155, 0, testDb);

      // 1 walk-in beard trim
      await createWalkInCashOrder(
        { catalogItem: beard, barber: dahi, qty: 1, paymentMethod: 'cash' },
        testDb,
      );

      // 1 open tab holding 1 reserved Pepsi (not checked out yet)
      const freshPepsi = (await testDb.catalog.get(pepsi.id!))!;
      await openTabWithItem({ catalogItem: freshPepsi }, testDb);

      const daily = await getDailyReport(getLocalDateString(t0 + 60 * 60_000), testDb);
      expect(daily.barberServicesCount).toBe(2);
      expect(daily.drinksSoldCount).toBe(1);
      expect(daily.psSessionsCount).toBe(1);
      expect(daily.psTotalMinutes).toBe(60);

      expect(daily.barberBreakdown).toHaveLength(2);
      expect(daily.barberBreakdown[0].qtySold).toBe(1);

      const pepsiAudit = daily.drinksBreakdown.find(
        (d) => d.catalogId === pepsi.id,
      )!;
      expect(pepsiAudit.qtySold).toBe(1);
      expect(pepsiAudit.reservedInOpenTabs).toBe(1);
      expect(pepsiAudit.remainingStock).toBe(22); // 24 initial - 1 sold - 1 open reserved

      const wa = formatWhatsAppReport(daily);
      expect(wa).toContain('إجمالي 2 حلاقة');
      expect(wa).toContain('جرد الشغل والمشاريب');
      expect(wa).toContain('باقي بالثلاجة: 22');
    } finally {
      vi.useRealTimers();
    }
  });
});
