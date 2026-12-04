import { db, type M4m4Database } from '../db/database';
import type {
  ActiveTab,
  Barber,
  BarberPayModel,
  CatalogItem,
  ExpenseAndLog,
  ItemCategory,
  Order,
} from '../db/types';
import {
  getAvailableDrinkStock,
  getReservedStockMap,
  roundMoney,
} from './timerBillingService';

export interface CatalogSalesBreakdown {
  catalogId: number;
  name: string;
  category: ItemCategory;
  qtySold: number;
  totalAmount: number;
  remainingStock: number | null;
  reservedInOpenTabs: number;
  lowStockThreshold: number;
}

export interface BarberSettlement {
  barberId: number;
  barberName: string;
  payModel: BarberPayModel;
  payValue: number;
  servicesCount: number;
  servicesTotal: number;
  earnedAmount: number;
  advancesTotal: number;
  netPayableToBarber: number;
}

export interface DailyReport {
  dateString: string;
  shopName: string;
  shopPhone: string;
  cashierName: string;
  ordersCount: number;
  psRevenue: number;
  barberRevenue: number;
  drinksRevenue: number;
  roundingDiffTotal: number;
  totalRevenue: number;
  monthlyFixedCosts: number;
  dailyFixedCostTarget: number;
  netOperatingContribution: number;
  breakEvenPercent: number;
  isBreakEvenReached: boolean;
  remainingToBreakEven: number;
  openingCashFloat: number;
  cashOrdersTotal: number;
  walletTotal: number;
  creditTotal: number;
  drawerExpensesTotal: number;
  pocketExpensesTotal: number;
  barberAdvancesTotal: number;
  cashierAdvancesTotal: number;
  actualCashDrawer: number;
  barberSettlements: BarberSettlement[];
  totalBarberEarnedShares: number;
  totalExpenses: number;
  barberServicesCount: number;
  drinksSoldCount: number;
  psSessionsCount: number;
  psTotalMinutes: number;
  barberBreakdown: CatalogSalesBreakdown[];
  drinksBreakdown: CatalogSalesBreakdown[];
  trueNetProfit: number;
  partnerShareEach: number;
  surplusAboveBreakEven: number;
  voidLogs: ExpenseAndLog[];
  orders: Order[];
  expenses: ExpenseAndLog[];
}

export interface MonthlyReport {
  monthString: string;
  shopName: string;
  shopPhone: string;
  cashierName: string;
  ordersCount: number;
  activeDaysCount: number;
  psRevenue: number;
  barberRevenue: number;
  drinksRevenue: number;
  roundingDiffTotal: number;
  totalRevenue: number;
  fixedRent: number;
  fixedUtilities: number;
  fixedInternet: number;
  cashierSalary: number;
  cashierNetSalaryDue: number;
  monthlyFixedCosts: number;
  netOperatingContribution: number;
  breakEvenPercent: number;
  isBreakEvenReached: boolean;
  remainingToBreakEven: number;
  cashOrdersTotal: number;
  walletTotal: number;
  creditTotal: number;
  drawerExpensesTotal: number;
  pocketExpensesTotal: number;
  barberAdvancesTotal: number;
  cashierAdvancesTotal: number;
  barberSettlements: BarberSettlement[];
  totalBarberEarnedShares: number;
  totalExpenses: number;
  barberServicesCount: number;
  drinksSoldCount: number;
  psSessionsCount: number;
  psTotalMinutes: number;
  barberBreakdown: CatalogSalesBreakdown[];
  drinksBreakdown: CatalogSalesBreakdown[];
  trueNetProfit: number;
  partnerShareEach: number;
  voidLogs: ExpenseAndLog[];
}

export function getLocalDateString(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalMonthString(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getDayBounds(dateString: string): {
  startMs: number;
  endMs: number;
} {
  const [yearStr, monthStr, dayStr] = dateString.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!year || !month || !day) {
    throw new Error(`صيغة التاريخ غير صالحة: ${dateString}`);
  }

  const start = new Date(year, month - 1, day, 0, 0, 0, 0);
  const end = new Date(year, month - 1, day, 23, 59, 59, 999);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

export function getMonthBounds(monthString: string): {
  startMs: number;
  endMs: number;
} {
  const [yearStr, monthStr] = monthString.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);

  if (!year || !month || month < 1 || month > 12) {
    throw new Error(`صيغة الشهر غير صالحة: ${monthString}`);
  }

  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

function calculateBarberEarned(
  payModel: BarberPayModel,
  payValue: number,
  servicesTotal: number,
  isActive: boolean,
  daysMultiplier = 1,
): number {
  switch (payModel) {
    case 'percent':
      return roundMoney(servicesTotal * (payValue / 100));
    case 'daily':
      return isActive || servicesTotal > 0
        ? roundMoney(payValue * daysMultiplier)
        : 0;
    case 'rent':
      if (!isActive && servicesTotal === 0) return 0;
      return roundMoney(servicesTotal - payValue * daysMultiplier);
  }
}

interface PeriodAggregation {
  psRevenue: number;
  barberRevenue: number;
  drinksRevenue: number;
  roundingDiffTotal: number;
  totalRevenue: number;
  cashOrdersTotal: number;
  walletTotal: number;
  creditTotal: number;
  drawerExpensesTotal: number;
  pocketExpensesTotal: number;
  barberAdvancesTotal: number;
  cashierAdvancesTotal: number;
  totalExpenses: number;
  barberSettlements: BarberSettlement[];
  totalBarberEarnedShares: number;
  netOperatingContribution: number;
  barberServicesCount: number;
  drinksSoldCount: number;
  psSessionsCount: number;
  psTotalMinutes: number;
  barberBreakdown: CatalogSalesBreakdown[];
  drinksBreakdown: CatalogSalesBreakdown[];
  voidLogs: ExpenseAndLog[];
  activeDaysCount: number;
}

function aggregatePeriodData(
  orders: Order[],
  logs: ExpenseAndLog[],
  barbers: Barber[],
  usePerBarberActiveDays: boolean,
  catalog: CatalogItem[] = [],
  activeTabs: ActiveTab[] = [],
): PeriodAggregation {
  let psRevenue = 0;
  let barberRevenue = 0;
  let drinksRevenue = 0;
  let roundingDiffTotal = 0;
  let totalRevenue = 0;
  let cashOrdersTotal = 0;
  let walletTotal = 0;
  let creditTotal = 0;
  let barberServicesCount = 0;
  let drinksSoldCount = 0;
  let psSessionsCount = 0;
  let psTotalMinutes = 0;

  const activeDaysSet = new Set<string>();
  const barberDaysMap = new Map<number, Set<string>>();
  const barberServicesMap = new Map<
    number,
    { total: number; count: number; nameFallback?: string }
  >();
  const itemSalesMap = new Map<
    string,
    {
      catalogId: number;
      name: string;
      category: ItemCategory;
      qtySold: number;
      totalAmount: number;
    }
  >();

  for (const order of orders) {
    activeDaysSet.add(getLocalDateString(order.closedAt));
    psRevenue += order.psTotal;
    barberRevenue += order.barberTotal;
    drinksRevenue += order.drinksTotal;
    roundingDiffTotal += order.roundingDiff;
    totalRevenue += order.finalPaid;

    const orderPsMin = order.itemsSnapshot?.psMinutes ?? 0;
    if (orderPsMin > 0 || (order.itemsSnapshot?.segments?.length ?? 0) > 0 || order.psTotal > 0) {
      psSessionsCount += 1;
      psTotalMinutes += orderPsMin;
    }

    if (order.paymentMethod === 'cash') {
      cashOrdersTotal += order.finalPaid;
    } else if (order.paymentMethod === 'wallet') {
      walletTotal += order.finalPaid;
    } else if (order.paymentMethod === 'credit') {
      creditTotal += order.finalPaid;
    }

    for (const item of order.itemsSnapshot?.items ?? []) {
      const lineTotal = item.lineTotal ?? item.price * item.qty;
      const itemKey = `${item.category}:${item.catalogId}`;
      const prevItem = itemSalesMap.get(itemKey);
      if (prevItem) {
        prevItem.qtySold += item.qty;
        prevItem.totalAmount = roundMoney(prevItem.totalAmount + lineTotal);
      } else {
        itemSalesMap.set(itemKey, {
          catalogId: item.catalogId,
          name: item.name,
          category: item.category,
          qtySold: item.qty,
          totalAmount: roundMoney(lineTotal),
        });
      }

      if (item.category === 'barber') {
        barberServicesCount += item.qty;
      } else if (item.category === 'drink') {
        drinksSoldCount += item.qty;
      }

      if (item.category === 'barber' && item.barberId !== undefined) {
        const daySet = barberDaysMap.get(item.barberId) ?? new Set<string>();
        daySet.add(getLocalDateString(order.closedAt));
        barberDaysMap.set(item.barberId, daySet);

        const prev = barberServicesMap.get(item.barberId) ?? {
          total: 0,
          count: 0,
          nameFallback: item.barberName,
        };
        barberServicesMap.set(item.barberId, {
          total: prev.total + lineTotal,
          count: prev.count + item.qty,
          nameFallback: prev.nameFallback ?? item.barberName,
        });
      }
    }
  }

  let drawerExpensesTotal = 0;
  let pocketExpensesTotal = 0;
  let barberAdvancesTotal = 0;
  let cashierAdvancesTotal = 0;
  const advancesByBarber = new Map<number, number>();
  const voidLogs: ExpenseAndLog[] = [];

  for (const entry of logs) {
    if (entry.type === 'drawer_expense') {
      drawerExpensesTotal += entry.amount;
    } else if (entry.type === 'pocket_expense') {
      pocketExpensesTotal += entry.amount;
    } else if (entry.type === 'barber_advance') {
      barberAdvancesTotal += entry.amount;
      if (entry.barberId !== null && entry.barberId !== undefined) {
        advancesByBarber.set(
          entry.barberId,
          (advancesByBarber.get(entry.barberId) ?? 0) + entry.amount,
        );
        const daySet = barberDaysMap.get(entry.barberId) ?? new Set<string>();
        daySet.add(getLocalDateString(entry.createdAt));
        barberDaysMap.set(entry.barberId, daySet);
      }
    } else if (entry.type === 'cashier_advance') {
      cashierAdvancesTotal += entry.amount;
    } else if (entry.type === 'void_log') {
      voidLogs.push(entry);
    }
  }

  const barberSettlements: BarberSettlement[] = [];
  let totalBarberEarnedShares = 0;

  for (const barber of barbers) {
    if (barber.id === undefined) continue;
    const svc = barberServicesMap.get(barber.id) ?? { total: 0, count: 0 };
    const advances = roundMoney(advancesByBarber.get(barber.id) ?? 0);

    if (!barber.isActive && svc.total === 0 && advances === 0) {
      continue;
    }

    const servicesTotal = roundMoney(svc.total);
    const daysMultiplier = usePerBarberActiveDays
      ? (barberDaysMap.get(barber.id)?.size ?? 0)
      : 1;
    const earnedAmount = calculateBarberEarned(
      barber.payModel,
      barber.payValue,
      servicesTotal,
      barber.isActive,
      daysMultiplier,
    );
    const netPayableToBarber = roundMoney(earnedAmount - advances);

    totalBarberEarnedShares += earnedAmount;

    barberSettlements.push({
      barberId: barber.id,
      barberName: barber.name,
      payModel: barber.payModel,
      payValue: barber.payValue,
      servicesCount: svc.count,
      servicesTotal,
      earnedAmount,
      advancesTotal: advances,
      netPayableToBarber,
    });
  }

  totalRevenue = roundMoney(totalRevenue);
  psRevenue = roundMoney(psRevenue);
  barberRevenue = roundMoney(barberRevenue);
  drinksRevenue = roundMoney(drinksRevenue);
  roundingDiffTotal = roundMoney(roundingDiffTotal);
  cashOrdersTotal = roundMoney(cashOrdersTotal);
  walletTotal = roundMoney(walletTotal);
  creditTotal = roundMoney(creditTotal);
  drawerExpensesTotal = roundMoney(drawerExpensesTotal);
  pocketExpensesTotal = roundMoney(pocketExpensesTotal);
  barberAdvancesTotal = roundMoney(barberAdvancesTotal);
  cashierAdvancesTotal = roundMoney(cashierAdvancesTotal);
  totalBarberEarnedShares = roundMoney(totalBarberEarnedShares);

  const totalExpenses = roundMoney(drawerExpensesTotal + pocketExpensesTotal);
  const netOperatingContribution = roundMoney(
    totalRevenue - totalBarberEarnedShares - totalExpenses,
  );

  const reservedStockMap = getReservedStockMap(activeTabs);
  const catalogByKey = new Map<string, CatalogItem>();
  for (const cat of catalog) {
    if (cat.id !== undefined) {
      catalogByKey.set(`${cat.category}:${cat.id}`, cat);
    }
  }

  const barberBreakdown: CatalogSalesBreakdown[] = [];
  const drinksBreakdown: CatalogSalesBreakdown[] = [];
  const seenDrinkKeys = new Set<string>();

  for (const [key, entry] of itemSalesMap.entries()) {
    const cat = catalogByKey.get(key);
    const reserved =
      entry.category === 'drink'
        ? (reservedStockMap.get(entry.catalogId) ?? 0)
        : 0;
    const remaining =
      entry.category === 'drink' && cat
        ? getAvailableDrinkStock(cat, reservedStockMap)
        : null;
    const row: CatalogSalesBreakdown = {
      catalogId: entry.catalogId,
      name: entry.name,
      category: entry.category,
      qtySold: entry.qtySold,
      totalAmount: entry.totalAmount,
      remainingStock: remaining,
      reservedInOpenTabs: reserved,
      lowStockThreshold: cat?.lowStockThreshold ?? 0,
    };
    if (entry.category === 'barber') {
      barberBreakdown.push(row);
    } else {
      drinksBreakdown.push(row);
      seenDrinkKeys.add(key);
    }
  }

  // Include active stocked fridge drinks even if 0 sold today so inventory is complete
  for (const cat of catalog) {
    if (
      cat.id !== undefined &&
      cat.isActive &&
      cat.category === 'drink' &&
      cat.stockCount !== null
    ) {
      const key = `drink:${cat.id}`;
      if (!seenDrinkKeys.has(key)) {
        drinksBreakdown.push({
          catalogId: cat.id,
          name: cat.name,
          category: 'drink',
          qtySold: 0,
          totalAmount: 0,
          remainingStock: getAvailableDrinkStock(cat, reservedStockMap),
          reservedInOpenTabs: reservedStockMap.get(cat.id) ?? 0,
          lowStockThreshold: cat.lowStockThreshold,
        });
      }
    }
  }

  barberBreakdown.sort((a, b) => b.qtySold - a.qtySold || b.totalAmount - a.totalAmount);
  drinksBreakdown.sort((a, b) => b.qtySold - a.qtySold || a.name.localeCompare(b.name, 'ar'));

  return {
    psRevenue,
    barberRevenue,
    drinksRevenue,
    roundingDiffTotal,
    totalRevenue,
    cashOrdersTotal,
    walletTotal,
    creditTotal,
    drawerExpensesTotal,
    pocketExpensesTotal,
    barberAdvancesTotal,
    cashierAdvancesTotal,
    totalExpenses,
    barberSettlements,
    totalBarberEarnedShares,
    netOperatingContribution,
    barberServicesCount,
    drinksSoldCount,
    psSessionsCount,
    psTotalMinutes,
    barberBreakdown,
    drinksBreakdown,
    voidLogs,
    activeDaysCount: activeDaysSet.size,
  };
}

function computeBreakEven(
  netOperatingContribution: number,
  fixedCostTarget: number,
): {
  breakEvenPercent: number;
  isBreakEvenReached: boolean;
  remainingToBreakEven: number;
  trueNetProfit: number;
} {
  const trueNetProfit = roundMoney(netOperatingContribution - fixedCostTarget);
  const breakEvenPercent =
    fixedCostTarget > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round((netOperatingContribution / fixedCostTarget) * 1000) /
              10,
          ),
        )
      : netOperatingContribution >= 0
        ? 100
        : 0;

  return {
    breakEvenPercent,
    isBreakEvenReached: trueNetProfit >= 0,
    remainingToBreakEven: Math.max(
      0,
      roundMoney(fixedCostTarget - netOperatingContribution),
    ),
    trueNetProfit,
  };
}

/**
 * Computes full daily shift report, cash drawer balance, break-even progress,
 * barber settlements, and true net profit.
 */
export async function getDailyReport(
  dateString: string = getLocalDateString(),
  database: M4m4Database = db,
): Promise<DailyReport> {
  const { startMs, endMs } = getDayBounds(dateString);

  const [
    orders,
    logs,
    barbers,
    catalog,
    activeTabs,
    fixedCostSetting,
    shopNameSetting,
    shopPhoneSetting,
    cashierNameSetting,
    openingFloatSetting,
  ] = await Promise.all([
    database.orders
      .where('closedAt')
      .between(startMs, endMs, true, true)
      .toArray(),
    database.expenses_and_logs
      .where('createdAt')
      .between(startMs, endMs, true, true)
      .toArray(),
    database.barbers.toArray(),
    database.catalog.toArray(),
    database.active_tabs.toArray(),
    database.settings.get('monthlyFixedCosts'),
    database.settings.get('shopName'),
    database.settings.get('shopPhone'),
    database.settings.get('cashierName'),
    database.settings.get(`openingFloat:${dateString}`),
  ]);

  const monthlyFixedCosts = Number(fixedCostSetting?.value ?? 19000);
  const dailyFixedCostTarget = roundMoney(monthlyFixedCosts / 30);
  const shopName = String(
    shopNameSetting?.value ?? 'm4m4 Barber Shop & Relax Zone',
  );
  const shopPhone = String(shopPhoneSetting?.value ?? '01149711453');
  const cashierName = String(cashierNameSetting?.value ?? 'يوسف');
  const openingCashFloat = roundMoney(
    Math.max(0, Number(openingFloatSetting?.value ?? 0)),
  );

  const agg = aggregatePeriodData(orders, logs, barbers, false, catalog, activeTabs);
  const breakEven = computeBreakEven(
    agg.netOperatingContribution,
    dailyFixedCostTarget,
  );

  const actualCashDrawer = roundMoney(
    openingCashFloat +
      agg.cashOrdersTotal -
      (agg.drawerExpensesTotal +
        agg.barberAdvancesTotal +
        agg.cashierAdvancesTotal),
  );

  return {
    dateString,
    shopName,
    shopPhone,
    cashierName,
    ordersCount: orders.length,
    psRevenue: agg.psRevenue,
    barberRevenue: agg.barberRevenue,
    drinksRevenue: agg.drinksRevenue,
    roundingDiffTotal: agg.roundingDiffTotal,
    totalRevenue: agg.totalRevenue,
    monthlyFixedCosts,
    dailyFixedCostTarget,
    netOperatingContribution: agg.netOperatingContribution,
    breakEvenPercent: breakEven.breakEvenPercent,
    isBreakEvenReached: breakEven.isBreakEvenReached,
    remainingToBreakEven: breakEven.remainingToBreakEven,
    openingCashFloat,
    cashOrdersTotal: agg.cashOrdersTotal,
    walletTotal: agg.walletTotal,
    creditTotal: agg.creditTotal,
    drawerExpensesTotal: agg.drawerExpensesTotal,
    pocketExpensesTotal: agg.pocketExpensesTotal,
    barberAdvancesTotal: agg.barberAdvancesTotal,
    cashierAdvancesTotal: agg.cashierAdvancesTotal,
    actualCashDrawer,
    barberSettlements: agg.barberSettlements,
    totalBarberEarnedShares: agg.totalBarberEarnedShares,
    totalExpenses: agg.totalExpenses,
    barberServicesCount: agg.barberServicesCount,
    drinksSoldCount: agg.drinksSoldCount,
    psSessionsCount: agg.psSessionsCount,
    psTotalMinutes: agg.psTotalMinutes,
    barberBreakdown: agg.barberBreakdown,
    drinksBreakdown: agg.drinksBreakdown,
    trueNetProfit: breakEven.trueNetProfit,
    partnerShareEach: roundMoney(breakEven.trueNetProfit / 2),
    surplusAboveBreakEven: Math.max(0, breakEven.trueNetProfit),
    voidLogs: agg.voidLogs,
    orders: [...orders].sort((a, b) => b.closedAt - a.closedAt),
    expenses: logs
      .filter((l) => l.type !== 'void_log')
      .sort((a, b) => b.createdAt - a.createdAt),
  };
}

/**
 * Computes full monthly shift closing report for YYYY-MM.
 */
export async function getMonthlyReport(
  monthString: string = getLocalMonthString(),
  database: M4m4Database = db,
): Promise<MonthlyReport> {
  const { startMs, endMs } = getMonthBounds(monthString);

  const [
    orders,
    logs,
    barbers,
    catalog,
    activeTabs,
    fixedCostSetting,
    rentSetting,
    utilitiesSetting,
    internetSetting,
    cashierSalarySetting,
    cashierNameSetting,
    shopNameSetting,
    shopPhoneSetting,
  ] = await Promise.all([
    database.orders
      .where('closedAt')
      .between(startMs, endMs, true, true)
      .toArray(),
    database.expenses_and_logs
      .where('createdAt')
      .between(startMs, endMs, true, true)
      .toArray(),
    database.barbers.toArray(),
    database.catalog.toArray(),
    database.active_tabs.toArray(),
    database.settings.get('monthlyFixedCosts'),
    database.settings.get('fixedRent'),
    database.settings.get('fixedUtilities'),
    database.settings.get('fixedInternet'),
    database.settings.get('cashierSalary'),
    database.settings.get('cashierName'),
    database.settings.get('shopName'),
    database.settings.get('shopPhone'),
  ]);

  const monthlyFixedCosts = Number(fixedCostSetting?.value ?? 19000);
  const fixedRent = Number(rentSetting?.value ?? 12000);
  const fixedUtilities = Number(utilitiesSetting?.value ?? 2500);
  const fixedInternet = Number(internetSetting?.value ?? 500);
  const cashierSalary = Number(cashierSalarySetting?.value ?? 4000);
  const cashierName = String(cashierNameSetting?.value ?? 'يوسف');
  const shopName = String(
    shopNameSetting?.value ?? 'm4m4 Barber Shop & Relax Zone',
  );
  const shopPhone = String(shopPhoneSetting?.value ?? '01149711453');

  const agg = aggregatePeriodData(orders, logs, barbers, true, catalog, activeTabs);
  const breakEven = computeBreakEven(
    agg.netOperatingContribution,
    monthlyFixedCosts,
  );
  const cashierNetSalaryDue = roundMoney(
    cashierSalary - agg.cashierAdvancesTotal,
  );

  return {
    monthString,
    shopName,
    shopPhone,
    cashierName,
    ordersCount: orders.length,
    activeDaysCount: agg.activeDaysCount,
    psRevenue: agg.psRevenue,
    barberRevenue: agg.barberRevenue,
    drinksRevenue: agg.drinksRevenue,
    roundingDiffTotal: agg.roundingDiffTotal,
    totalRevenue: agg.totalRevenue,
    fixedRent,
    fixedUtilities,
    fixedInternet,
    cashierSalary,
    cashierNetSalaryDue,
    monthlyFixedCosts,
    netOperatingContribution: agg.netOperatingContribution,
    breakEvenPercent: breakEven.breakEvenPercent,
    isBreakEvenReached: breakEven.isBreakEvenReached,
    remainingToBreakEven: breakEven.remainingToBreakEven,
    cashOrdersTotal: agg.cashOrdersTotal,
    walletTotal: agg.walletTotal,
    creditTotal: agg.creditTotal,
    drawerExpensesTotal: agg.drawerExpensesTotal,
    pocketExpensesTotal: agg.pocketExpensesTotal,
    barberAdvancesTotal: agg.barberAdvancesTotal,
    cashierAdvancesTotal: agg.cashierAdvancesTotal,
    barberSettlements: agg.barberSettlements,
    totalBarberEarnedShares: agg.totalBarberEarnedShares,
    totalExpenses: agg.totalExpenses,
    barberServicesCount: agg.barberServicesCount,
    drinksSoldCount: agg.drinksSoldCount,
    psSessionsCount: agg.psSessionsCount,
    psTotalMinutes: agg.psTotalMinutes,
    barberBreakdown: agg.barberBreakdown,
    drinksBreakdown: agg.drinksBreakdown,
    trueNetProfit: breakEven.trueNetProfit,
    partnerShareEach: roundMoney(breakEven.trueNetProfit / 2),
    voidLogs: agg.voidLogs,
  };
}

/**
 * Generates a clean Arabic WhatsApp daily closing summary.
 */
export function formatWhatsAppReport(report: DailyReport): string {
  const lines: string[] = [
    `📊 *تقفيلة اليوم - ${report.shopName}*`,
    `📅 التاريخ: ${report.dateString}`,
    `🧾 عدد الفواتير: ${report.ordersCount}`,
    ``,
    `💰 *تفاصيل الإيرادات (${report.totalRevenue} ج.م):*`,
    `🎮 بلايستيشن: ${report.psRevenue} ج.م`,
    `✂️ الحلاقة: ${report.barberRevenue} ج.م`,
    `☕ المشروبات: ${report.drinksRevenue} ج.م`,
    ...(report.roundingDiffTotal !== 0
      ? [
          `✨ فرق جبر الكسر: ${report.roundingDiffTotal > 0 ? `+${report.roundingDiffTotal}` : report.roundingDiffTotal} ج.م`,
        ]
      : []),
    ``,
    `💳 *طرق الدفع:*`,
    `💵 كاش: ${report.cashOrdersTotal} ج.م`,
    `📱 محفظة / إنستاباي: ${report.walletTotal} ج.م`,
    `📝 آجل: ${report.creditTotal} ج.م`,
    ``,
    `🗄️ *حركة الدرج والمصاريف:*`,
    ...(report.openingCashFloat > 0
      ? [`💵 فكة بداية الدرج: ${report.openingCashFloat} ج.م`]
      : []),
    `📤 مصاريف من الدرج: ${report.drawerExpensesTotal} ج.م`,
    `👛 مصاريف من جيب المالك: ${report.pocketExpensesTotal} ج.م`,
    `💸 سُلف الحلاقين: ${report.barberAdvancesTotal} ج.م`,
    ...(report.cashierAdvancesTotal > 0
      ? [`🧑‍💼 سُلف ${report.cashierName}: ${report.cashierAdvancesTotal} ج.م`]
      : []),
    `✅ *صافي الكاش الفعلي في الدرج: ${report.actualCashDrawer} ج.م*`,
  ];

  if (report.barberSettlements.length > 0) {
    lines.push(``, `✂️ *حساب الحلاقين (إجمالي ${report.barberServicesCount} حلاقة):*`);
    for (const b of report.barberSettlements) {
      const netLabel =
        b.netPayableToBarber >= 0
          ? `صافي مستحق له: ${b.netPayableToBarber} ج.م`
          : `مطلوب منه للمحل: ${Math.abs(b.netPayableToBarber)} ج.م`;
      lines.push(
        `• ${b.barberName} (${b.servicesCount} حلاقة): شغل ${b.servicesTotal} ج.م | نصيبه ${b.earnedAmount} ج.م | سُلف ${b.advancesTotal} ج.م ← ${netLabel}`,
      );
    }
  }

  if (report.barberBreakdown.length > 0 || report.drinksBreakdown.length > 0 || report.psSessionsCount > 0) {
    lines.push(``, `📦 *جرد الشغل والمشاريب:*`);
    if (report.psSessionsCount > 0) {
      lines.push(`• 🎮 بلايستيشن: ${report.psSessionsCount} جلسة (${report.psTotalMinutes} د)`);
    }
    for (const item of report.barberBreakdown) {
      lines.push(`• ✂️ ${item.name}: ${item.qtySold} (${item.totalAmount} ج.م)`);
    }
    for (const item of report.drinksBreakdown) {
      if (item.qtySold === 0 && item.remainingStock === null) continue;
      const stockText =
        item.remainingStock !== null ? ` — باقي بالثلاجة: ${item.remainingStock}` : '';
      lines.push(
        `• ☕ ${item.name}: اتباع ${item.qtySold} (${item.totalAmount} ج.م)${stockText}`,
      );
    }
  }

  lines.push(
    ``,
    `🎯 *هدف التعادل اليومي (صافي التشغيل):* ${report.netOperatingContribution} / ${report.dailyFixedCostTarget} ج.م (${report.breakEvenPercent}%)`,
    `📈 *صافي الربح الحقيقي: ${report.trueNetProfit} ج.م*`,
  );

  if (report.voidLogs.length > 0) {
    lines.push(
      `⚠️ تنبيه: يوجد ${report.voidLogs.length} جلسة ملغاة بعد 10 دقائق.`,
    );
  }

  return lines.join('\n');
}

/**
 * Generates a clean Arabic WhatsApp monthly closing summary.
 */
export function formatMonthlyWhatsAppReport(report: MonthlyReport): string {
  const lines: string[] = [
    `🗓️ *تقفيلة الشهر - ${report.shopName}*`,
    `📅 الشهر: ${report.monthString} (${report.activeDaysCount} يوم عمل)`,
    `🧾 عدد الفواتير: ${report.ordersCount} | ✂️ ${report.barberServicesCount} حلاقة | ☕ ${report.drinksSoldCount} مشروب`,
    ``,
    `💰 *إجمالي الإيرادات (${report.totalRevenue} ج.م):*`,
    `🎮 بلايستيشن: ${report.psRevenue} ج.م`,
    `✂️ الحلاقة: ${report.barberRevenue} ج.م`,
    `☕ المشروبات: ${report.drinksRevenue} ج.م`,
    ...(report.roundingDiffTotal !== 0
      ? [
          `✨ فرق جبر الكسر: ${report.roundingDiffTotal > 0 ? `+${report.roundingDiffTotal}` : report.roundingDiffTotal} ج.م`,
        ]
      : []),
    ``,
    `💳 *التحصيل:*`,
    `💵 كاش: ${report.cashOrdersTotal} ج.م | 📱 محفظة: ${report.walletTotal} ج.م | 📝 آجل: ${report.creditTotal} ج.م`,
    ``,
    `💸 *المصاريف والثوابت:*`,
    `• إجمالي المصاريف اليومية: ${report.totalExpenses} ج.م`,
    `• الثوابت الشهرية (إيجار + فواتير + راتب ${report.cashierName}): ${report.monthlyFixedCosts} ج.م`,
    `• مستحق ${report.cashierName} بعد السُلف (${report.cashierAdvancesTotal}): ${report.cashierNetSalaryDue} ج.م`,
    ``,
    `📈 *صافي ربح الشهر الحقيقي: ${report.trueNetProfit} ج.م*`,
    `🤝 *حصة كل شريك (50% / 50%): ${report.partnerShareEach} ج.م*`,
  ];

  return lines.join('\n');
}

/**
 * Formats an Egyptian or international phone number into digits suitable for wa.me links (e.g., 01149711453 -> 201149711453).
 */
export function formatWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.startsWith('0')) {
    return `2${digits}`;
  }
  return digits;
}

/**
 * Builds the full WhatsApp share URL targeted to the configured shop phone.
 */
export function buildWhatsAppShareUrl(report: DailyReport): string {
  const formattedPhone = formatWhatsAppPhone(report.shopPhone);
  const encodedText = encodeURIComponent(formatWhatsAppReport(report));
  return formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export function buildMonthlyWhatsAppShareUrl(report: MonthlyReport): string {
  const formattedPhone = formatWhatsAppPhone(report.shopPhone);
  const encodedText = encodeURIComponent(formatMonthlyWhatsAppReport(report));
  return formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

/**
 * Builds a 1-tap WhatsApp URL to notify a waiting queue customer that their barber turn is ready.
 */
export function buildQueuePingWhatsAppUrl(
  customerName: string,
  customerPhone: string,
  shopName = 'm4m4 Barber Shop',
): string | null {
  const formattedPhone = formatWhatsAppPhone(customerPhone);
  if (!formattedPhone) return null;
  const msg = `أهلاً يا ${customerName} 💈\nدورك في الحلاقة جه دلوقتي في ${shopName}، مستنيينك على الكرسي!`;
  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(msg)}`;
}

/**
 * Persists the opening cash drawer float for a given date.
 */
export async function setDailyOpeningFloat(
  dateString: string,
  amount: number,
  database: M4m4Database = db,
): Promise<void> {
  const safeAmount = Number.isFinite(amount)
    ? Math.max(0, roundMoney(amount))
    : 0;
  await database.settings.put({
    key: `openingFloat:${dateString}`,
    value: safeAmount,
  });
}

/**
 * Records a full settlement advance for a barber's remaining net payable balance on a given date.
 */
export async function settleBarberAccount(
  barberId: number,
  barberName: string,
  amount: number,
  dateString: string = getLocalDateString(),
  database: M4m4Database = db,
): Promise<void> {
  const safeAmount = roundMoney(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) return;

  const isToday = dateString === getLocalDateString();
  const createdAt = isToday ? Date.now() : getDayBounds(dateString).endMs;

  await database.expenses_and_logs.add({
    type: 'barber_advance',
    amount: safeAmount,
    barberId,
    note: `تسليم وتصفية حساب: ${barberName}`,
    createdAt,
  });
}
