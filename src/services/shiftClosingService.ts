import { db, type M4m4Database } from '../db/database';
import type { BarberPayModel, ExpenseAndLog, Order } from '../db/types';
import { roundMoney } from './timerBillingService';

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
  actualCashDrawer: number;
  barberSettlements: BarberSettlement[];
  totalBarberEarnedShares: number;
  totalExpenses: number;
  trueNetProfit: number;
  voidLogs: ExpenseAndLog[];
  orders: Order[];
  expenses: ExpenseAndLog[];
}

export function getLocalDateString(timestamp: number = Date.now()): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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

function calculateBarberEarned(
  payModel: BarberPayModel,
  payValue: number,
  servicesTotal: number,
  isActive: boolean,
): number {
  switch (payModel) {
    case 'percent':
      return roundMoney(servicesTotal * (payValue / 100));
    case 'daily':
      return isActive || servicesTotal > 0 ? roundMoney(payValue) : 0;
    case 'rent':
      // If shop did not activate inactive rent barber & no services, don't charge rent.
      if (!isActive && servicesTotal === 0) return 0;
      return roundMoney(servicesTotal - payValue);
  }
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
    fixedCostSetting,
    shopNameSetting,
    shopPhoneSetting,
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
    database.settings.get('monthlyFixedCosts'),
    database.settings.get('shopName'),
    database.settings.get('shopPhone'),
    database.settings.get(`openingFloat:${dateString}`),
  ]);

  const monthlyFixedCosts = Number(fixedCostSetting?.value ?? 6000);
  const dailyFixedCostTarget = roundMoney(monthlyFixedCosts / 30);
  const shopName = String(
    shopNameSetting?.value ?? 'm4m4 Barber Shop & Relax Zone',
  );
  const shopPhone = String(shopPhoneSetting?.value ?? '01149711453');
  const openingCashFloat = roundMoney(
    Math.max(0, Number(openingFloatSetting?.value ?? 0)),
  );

  let psRevenue = 0;
  let barberRevenue = 0;
  let drinksRevenue = 0;
  let roundingDiffTotal = 0;
  let totalRevenue = 0;
  let cashOrdersTotal = 0;
  let walletTotal = 0;
  let creditTotal = 0;

  const barberServicesMap = new Map<
    number,
    { total: number; count: number; nameFallback?: string }
  >();

  for (const order of orders) {
    psRevenue += order.psTotal;
    barberRevenue += order.barberTotal;
    drinksRevenue += order.drinksTotal;
    roundingDiffTotal += order.roundingDiff;
    totalRevenue += order.finalPaid;

    if (order.paymentMethod === 'cash') {
      cashOrdersTotal += order.finalPaid;
    } else if (order.paymentMethod === 'wallet') {
      walletTotal += order.finalPaid;
    } else if (order.paymentMethod === 'credit') {
      creditTotal += order.finalPaid;
    }

    for (const item of order.itemsSnapshot?.items ?? []) {
      if (item.category === 'barber' && item.barberId !== undefined) {
        const prev = barberServicesMap.get(item.barberId) ?? {
          total: 0,
          count: 0,
          nameFallback: item.barberName,
        };
        const lineTotal = item.lineTotal ?? item.price * item.qty;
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
      }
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
    const earnedAmount = calculateBarberEarned(
      barber.payModel,
      barber.payValue,
      servicesTotal,
      barber.isActive,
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
  totalBarberEarnedShares = roundMoney(totalBarberEarnedShares);

  const actualCashDrawer = roundMoney(
    openingCashFloat + cashOrdersTotal - (drawerExpensesTotal + barberAdvancesTotal),
  );
  const totalExpenses = roundMoney(drawerExpensesTotal + pocketExpensesTotal);
  const netOperatingContribution = roundMoney(
    totalRevenue - totalBarberEarnedShares - totalExpenses,
  );
  const trueNetProfit = roundMoney(
    netOperatingContribution - dailyFixedCostTarget,
  );

  const breakEvenPercent =
    dailyFixedCostTarget > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              (netOperatingContribution / dailyFixedCostTarget) * 1000,
            ) / 10,
          ),
        )
      : netOperatingContribution >= 0
        ? 100
        : 0;

  return {
    dateString,
    shopName,
    shopPhone,
    ordersCount: orders.length,
    psRevenue,
    barberRevenue,
    drinksRevenue,
    roundingDiffTotal,
    totalRevenue,
    monthlyFixedCosts,
    dailyFixedCostTarget,
    netOperatingContribution,
    breakEvenPercent,
    isBreakEvenReached: trueNetProfit >= 0,
    remainingToBreakEven: Math.max(
      0,
      roundMoney(dailyFixedCostTarget - netOperatingContribution),
    ),
    openingCashFloat,
    cashOrdersTotal,
    walletTotal,
    creditTotal,
    drawerExpensesTotal,
    pocketExpensesTotal,
    barberAdvancesTotal,
    actualCashDrawer,
    barberSettlements,
    totalBarberEarnedShares,
    totalExpenses,
    trueNetProfit,
    voidLogs,
    orders: [...orders].sort((a, b) => b.closedAt - a.closedAt),
    expenses: logs
      .filter((l) => l.type !== 'void_log')
      .sort((a, b) => b.createdAt - a.createdAt),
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
    `✅ *صافي الكاش الفعلي في الدرج: ${report.actualCashDrawer} ج.م*`,
  ];

  if (report.barberSettlements.length > 0) {
    lines.push(``, `✂️ *حساب الحلاقين:*`);
    for (const b of report.barberSettlements) {
      const netLabel =
        b.netPayableToBarber >= 0
          ? `صافي مستحق له: ${b.netPayableToBarber} ج.م`
          : `مطلوب منه للمحل: ${Math.abs(b.netPayableToBarber)} ج.م`;
      lines.push(
        `• ${b.barberName}: شغل ${b.servicesTotal} ج.م | نصيبه ${b.earnedAmount} ج.م | سُلف ${b.advancesTotal} ج.م ← ${netLabel}`,
      );
    }
  }

  lines.push(
    ``,
    `🎯 *هدف التعادل اليومي (صافي التشغيل):* ${report.netOperatingContribution} / ${report.dailyFixedCostTarget} ج.م (${report.breakEvenPercent}%)`,
    `📈 *صافي الربح الحقيقي: ${report.trueNetProfit} ج.م*`,
  );

  if (report.voidLogs.length > 0) {
    lines.push(`⚠️ تنبيه: يوجد ${report.voidLogs.length} جلسة ملغاة بعد 10 دقائق.`);
  }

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
