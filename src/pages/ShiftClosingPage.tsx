import { useEffect, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Copy,
  ExternalLink,
  Gamepad2,
  Lock,
  PackageCheck,
  Receipt,
  Scissors,
  Send,
  Smartphone,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useOwnerPin } from '../context/OwnerPinContext';
import type { BarberPayModel, ExpenseLogType, Order } from '../db/types';
import { deleteClosedOrder } from '../services/expenseService';
import {
  buildMonthlyWhatsAppShareUrl,
  buildWhatsAppShareUrl,
  formatMonthlyWhatsAppReport,
  formatWhatsAppReport,
  getDailyReport,
  getLocalDateString,
  getLocalMonthString,
  getMonthlyReport,
  setDailyOpeningFloat,
  settleBarberAccount,
} from '../services/shiftClosingService';

const PAY_MODEL_LABEL: Record<BarberPayModel, string> = {
  percent: 'نسبة %',
  daily: 'يومية',
  rent: 'إيجار كرسي',
};

const EXPENSE_TYPE_LABEL: Record<ExpenseLogType, string> = {
  drawer_expense: 'مصروف درج',
  pocket_expense: 'من جيب المالك',
  barber_advance: 'سلفة صنايعي',
  cashier_advance: 'سلفة مسؤول الصالة',
  void_log: 'إلغاء جلسة',
};

const PAYMENT_LABEL: Record<Order['paymentMethod'], string> = {
  cash: 'كاش',
  wallet: 'محفظة / إنستا',
  credit: 'آجل',
};

export function ShiftClosingPage() {
  const [periodMode, setPeriodMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getLocalDateString(),
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getLocalMonthString(),
  );
  const [copied, setCopied] = useState(false);
  const [logTab, setLogTab] = useState<'orders' | 'expenses'>('orders');
  const [logsExpanded, setLogsExpanded] = useState(true);
  const [orderToDelete, setOrderToDelete] = useState<Order | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [showProfitPinModal, setShowProfitPinModal] = useState(false);
  const [profitPinInput, setProfitPinInput] = useState('');
  const [profitPinError, setProfitPinError] = useState('');
  const [floatInput, setFloatInput] = useState('');

  const { isUnlocked, verifyPin } = useOwnerPin();

  const report = useLiveQuery(
    () => getDailyReport(selectedDate),
    [selectedDate],
  );
  const monthlyReport = useLiveQuery(
    () => getMonthlyReport(selectedMonth),
    [selectedMonth],
  );

  useEffect(() => {
    if (!report) return;
    setFloatInput(
      report.openingCashFloat > 0 ? String(report.openingCashFloat) : '',
    );
  }, [report?.openingCashFloat, selectedDate]);

  const handleCopyWhatsApp = async () => {
    if (periodMode === 'daily') {
      if (!report) return;
      await navigator.clipboard.writeText(formatWhatsAppReport(report));
    } else {
      if (!monthlyReport) return;
      await navigator.clipboard.writeText(
        formatMonthlyWhatsAppReport(monthlyReport),
      );
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const whatsappUrl =
    periodMode === 'daily'
      ? report
        ? buildWhatsAppShareUrl(report)
        : '#'
      : monthlyReport
        ? buildMonthlyWhatsAppShareUrl(monthlyReport)
        : '#';

  const handleRequestDeleteOrder = async (order: Order) => {
    if (!order.id) return;
    if (isUnlocked) {
      await deleteClosedOrder(order.id);
    } else {
      setOrderToDelete(order);
      setPinInput('');
      setPinError('');
    }
  };

  const handleConfirmDeleteWithPin = async (e: FormEvent) => {
    e.preventDefault();
    if (!orderToDelete?.id) return;
    if (!verifyPin(pinInput)) {
      setPinError('رمز المالك غير صحيح');
      return;
    }
    await deleteClosedOrder(orderToDelete.id);
    setOrderToDelete(null);
    setPinInput('');
    setPinError('');
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Top Bar: Daily / Monthly Mode + Selector + WhatsApp Summary */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange/15 text-brand-orange">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-primary">
              {periodMode === 'daily'
                ? 'تقفيلة اليوم وجرد الوردية'
                : 'تقفيلة الشهر وجرد الأرباح'}
            </h2>
            <p className="text-xs text-muted">
              عدد الفواتير المغلقة:{' '}
              <span className="font-mono tabular-nums font-bold text-primary">
                {periodMode === 'daily'
                  ? (report?.ordersCount ?? 0)
                  : (monthlyReport?.ordersCount ?? 0)}
              </span>
              {periodMode === 'monthly' && monthlyReport && (
                <span>
                  {' '}
                  • أيام العمل:{' '}
                  <strong className="font-mono tabular-nums text-primary">
                    {monthlyReport.activeDaysCount}
                  </strong>
                </span>
              )}
            </p>
          </div>

          <div className="grid w-full grid-cols-2 rounded-xl border border-border bg-elevated p-1 sm:flex sm:w-auto">
            <button
              type="button"
              onClick={() => setPeriodMode('daily')}
              className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                periodMode === 'daily'
                  ? 'bg-brand-orange text-white shadow-neon-orange'
                  : 'text-muted hover:text-primary'
              }`}
            >
              تقفيلة اليوم
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode('monthly')}
              className={`rounded-lg px-3 py-2 text-xs font-extrabold transition ${
                periodMode === 'monthly'
                  ? 'bg-brand-gold text-[#121214] shadow-neon-gold'
                  : 'text-muted hover:text-primary'
              }`}
            >
              تقفيلة الشهر
            </button>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {periodMode === 'daily' ? (
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="font-mono tabular-nums col-span-2 w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-xs font-bold text-primary focus:border-brand-orange focus:outline-none sm:w-auto sm:py-2"
            />
          ) : (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="font-mono tabular-nums col-span-2 w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-xs font-bold text-primary focus:border-brand-gold focus:outline-none sm:w-auto sm:py-2"
            />
          )}

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            disabled={periodMode === 'daily' ? !report : !monthlyReport}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-status-success px-3 py-2.5 text-xs font-extrabold text-white shadow-neon-emerald transition hover:opacity-90 disabled:opacity-50 sm:px-4"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" />
                <span>تم النسخ</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>نسخ واتساب</span>
              </>
            )}
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-status-success/50 bg-status-success/10 px-3 py-2.5 text-xs font-extrabold text-status-success transition hover:bg-status-success/20 sm:px-3.5"
          >
            <Send className="h-3.5 w-3.5" />
            <span>إرسال واتساب</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </section>

      {periodMode === 'daily' && report && (
        <>
          {/* 3 Hero Summary Cards */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* 1. Actual Cash Drawer */}
            <div className="rounded-2xl border-2 border-status-success/50 bg-surface p-5 shadow-neon-emerald">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-status-success">
                  جرد الدرج الفعلي (Actual Cash)
                </span>
                <Wallet className="h-5 w-5 text-status-success" />
              </div>
              <div className="font-mono tabular-nums mt-2 text-3xl font-extrabold text-status-success">
                {report.actualCashDrawer}{' '}
                <span className="font-sans text-sm font-bold">ج.م</span>
              </div>
              <div className="mt-3 space-y-1.5 border-t border-border pt-2.5 text-xs text-muted">
                <div className="flex items-center justify-between gap-2">
                  <span>فكة / رصيد بداية الدرج</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={floatInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFloatInput(val);
                      void setDailyOpeningFloat(
                        selectedDate,
                        val === '' ? 0 : Number(val),
                      );
                    }}
                    placeholder="0"
                    className="font-mono tabular-nums w-24 rounded-lg border border-border bg-elevated px-2 py-1 text-left text-xs font-extrabold text-primary focus:border-status-success focus:outline-none"
                  />
                </div>
                <div className="flex justify-between">
                  <span>مبيعات الكاش</span>
                  <span className="font-mono tabular-nums font-bold text-primary">
                    +{report.cashOrdersTotal} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>مصاريف الدرج</span>
                  <span className="font-mono tabular-nums font-bold text-status-danger">
                    -{report.drawerExpensesTotal} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>سُلف الصنايعية</span>
                  <span className="font-mono tabular-nums font-bold text-status-danger">
                    -{report.barberAdvancesTotal} ج.م
                  </span>
                </div>
                {report.cashierAdvancesTotal > 0 && (
                  <div className="flex justify-between">
                    <span>سُلف {report.cashierName} (كاشير)</span>
                    <span className="font-mono tabular-nums font-bold text-status-danger">
                      -{report.cashierAdvancesTotal} ج.م
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Wallet & Credit */}
            <div className="rounded-2xl border border-border bg-surface p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-brand-gold">
                  المحافظ والآجل
                </span>
                <Smartphone className="h-5 w-5 text-brand-gold" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-elevated p-3">
                  <div className="text-[11px] font-semibold text-muted">
                    محفظة / إنستاباي
                  </div>
                  <div className="font-mono tabular-nums mt-1 text-xl font-extrabold text-brand-gold">
                    {report.walletTotal} <span className="text-[11px]">ج.م</span>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-elevated p-3">
                  <div className="text-[11px] font-semibold text-muted">
                    آجل اليوم
                  </div>
                  <div className="font-mono tabular-nums mt-1 text-xl font-extrabold text-brand-orange">
                    {report.creditTotal} <span className="text-[11px]">ج.م</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. True Net Profit & Break-Even (Owner Privacy Gated) */}
            <div className="relative overflow-hidden rounded-2xl border border-border bg-surface p-5">
              <div
                className={
                  !isUnlocked ? 'pointer-events-none select-none blur-md' : ''
                }
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-primary">
                    صافي ربح اليوم الحقيقي
                  </span>
                  <TrendingUp
                    className={`h-5 w-5 ${
                      report.trueNetProfit >= 0
                        ? 'text-status-success'
                        : 'text-status-danger'
                    }`}
                  />
                </div>
                <div
                  className={`font-mono tabular-nums mt-2 text-3xl font-extrabold ${
                    report.trueNetProfit >= 0
                      ? 'text-status-success'
                      : 'text-status-danger'
                  }`}
                >
                  {report.trueNetProfit}{' '}
                  <span className="font-sans text-sm font-bold">ج.م</span>
                </div>
                <div className="mt-3 space-y-1 border-t border-border pt-2.5 text-xs text-muted">
                  <div className="flex justify-between">
                    <span>هدف التعادل اليومي</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        report.isBreakEvenReached
                          ? 'text-status-success'
                          : 'text-brand-gold'
                      }`}
                    >
                      {report.isBreakEvenReached
                        ? 'تم التحقيق ✓'
                        : `متبقي ${report.remainingToBreakEven} ج.م`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>نصيب الحلاقين + المصاريف</span>
                    <span className="font-mono tabular-nums font-bold text-primary">
                      {report.totalBarberEarnedShares} + {report.totalExpenses}{' '}
                      ج.م
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-[11px] font-bold text-brand-gold">
                    <span>حصة كل شريك (ضاحي / مشمش 50%)</span>
                    <span className="font-mono tabular-nums">
                      {report.partnerShareEach} ج.م
                    </span>
                  </div>
                </div>
              </div>

              {!isUnlocked && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/65 p-4 text-center backdrop-blur-[2px]">
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange/15 text-brand-orange">
                    <Lock className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-extrabold text-primary">
                    صافي الربح خاص بالمالك فقط
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setProfitPinInput('');
                      setProfitPinError('');
                      setShowProfitPinModal(true);
                    }}
                    className="mt-2.5 rounded-xl bg-brand-orange px-4 py-2 text-xs font-extrabold text-white shadow-neon-orange transition hover:opacity-90"
                  >
                    إدخال رمز المالك للعرض
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Dedicated Horizontal Revenue Category Breakdown Bar */}
          <section className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border bg-surface p-3.5 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-muted">
                إجمالي الإيرادات
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-primary">
                {report.totalRevenue} <span className="text-[11px]">ج.م</span>
              </div>
              {report.roundingDiffTotal !== 0 && (
                <div className="font-mono tabular-nums mt-1 text-[10px] font-bold text-brand-gold">
                  جبر كسر:{' '}
                  {report.roundingDiffTotal > 0
                    ? `+${report.roundingDiffTotal}`
                    : report.roundingDiffTotal}{' '}
                  ج.م
                </div>
              )}
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-muted">
                <Gamepad2 className="h-3.5 w-3.5 text-brand-orange" />
                <span>بلايستيشن (PS)</span>
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-brand-orange">
                {report.psRevenue} <span className="text-[11px]">ج.م</span>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-muted">
                <Scissors className="h-3.5 w-3.5 text-brand-gold" />
                <span>الحلاقة</span>
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-brand-gold">
                {report.barberRevenue} <span className="text-[11px]">ج.م</span>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-muted">
                <Coffee className="h-3.5 w-3.5 text-status-success" />
                <span>البوفيه والمشاريب</span>
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-status-success">
                {report.drinksRevenue} <span className="text-[11px]">ج.م</span>
              </div>
            </div>
          </section>

          {/* Barber Settlements Table */}
          <section className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex items-center gap-2 border-b border-border px-4 py-3.5 sm:px-5">
              <Scissors className="h-5 w-5 text-brand-orange" />
              <h3 className="text-base font-extrabold text-primary">
                تصفية حساب الحلاقين
              </h3>
            </div>

            {/* Mobile Card Layout */}
            <div className="grid grid-cols-1 gap-3 p-3.5 md:hidden">
              {report.barberSettlements.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted">
                  لا يوجد حلاقون مسجلون
                </p>
              ) : (
                report.barberSettlements.map((b) => {
                  const isSettled =
                    b.netPayableToBarber === 0 &&
                    (b.earnedAmount > 0 || b.advancesTotal > 0);
                  return (
                    <div
                      key={b.barberId}
                      className="space-y-3 rounded-2xl border border-border bg-elevated p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-base font-extrabold text-primary">
                            {b.barberName}
                          </span>
                          <span className="font-mono tabular-nums rounded-md bg-brand-orange/15 px-2 py-0.5 text-[11px] font-bold text-brand-orange">
                            {b.servicesCount} حلاقة
                          </span>
                        </div>
                        <span className="rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-bold text-brand-gold">
                          {PAY_MODEL_LABEL[b.payModel]} ({b.payValue}
                          {b.payModel === 'percent' ? '%' : ' ج.م'})
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface p-2.5 text-center text-xs">
                        <div>
                          <div className="text-[10px] text-muted">الشغل</div>
                          <div className="font-mono tabular-nums mt-0.5 font-extrabold text-primary">
                            {b.servicesTotal}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-muted">المستحق</div>
                          <div className="font-mono tabular-nums mt-0.5 font-extrabold text-primary">
                            {b.earnedAmount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-muted">السُلف</div>
                          <div className="font-mono tabular-nums mt-0.5 font-extrabold text-status-danger">
                            {b.advancesTotal}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span
                          className={`font-mono tabular-nums text-sm font-extrabold ${
                            b.netPayableToBarber >= 0
                              ? 'text-status-success'
                              : 'text-brand-orange'
                          }`}
                        >
                          {b.netPayableToBarber >= 0
                            ? `الصافي: ${b.netPayableToBarber} ج.م`
                            : `عليه: ${Math.abs(b.netPayableToBarber)} ج.م`}
                        </span>

                        {b.netPayableToBarber > 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              void settleBarberAccount(
                                b.barberId,
                                b.barberName,
                                b.netPayableToBarber,
                                selectedDate,
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-status-success px-4 py-2 text-xs font-extrabold text-white shadow-neon-emerald active:scale-95"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>تسليم الحساب ✅</span>
                          </button>
                        ) : isSettled ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-status-success/15 px-3 py-1.5 text-xs font-extrabold text-status-success">
                            <Check className="h-4 w-4" />
                            <span>تم التسليم</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table Layout */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-right text-sm">
                <thead className="bg-elevated text-muted">
                  <tr>
                    <th className="px-4 py-3 font-bold">الحلاق</th>
                    <th className="px-4 py-3 font-bold">النظام</th>
                    <th className="px-4 py-3 font-bold">إجمالي الشغل</th>
                    <th className="px-4 py-3 font-bold">المستحق</th>
                    <th className="px-4 py-3 font-bold">السُلف</th>
                    <th className="px-4 py-3 font-bold">الصافي للتسليم</th>
                    <th className="px-4 py-3 font-bold">الإجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.barberSettlements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-4 py-6 text-center text-muted"
                      >
                        لا يوجد حلاقون مسجلون
                      </td>
                    </tr>
                  ) : (
                    report.barberSettlements.map((b) => {
                      const isSettled =
                        b.netPayableToBarber === 0 &&
                        (b.earnedAmount > 0 || b.advancesTotal > 0);
                      return (
                        <tr key={b.barberId} className="hover:bg-elevated/50">
                          <td className="px-4 py-3 font-extrabold text-primary">
                            <div className="flex items-center gap-2">
                              <span>{b.barberName}</span>
                              <span className="font-mono tabular-nums rounded-md bg-brand-orange/15 px-2 py-0.5 text-[11px] font-bold text-brand-orange">
                                {b.servicesCount} حلاقة
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="rounded-lg border border-border bg-elevated px-2 py-0.5 text-[11px] font-bold text-brand-gold">
                              {PAY_MODEL_LABEL[b.payModel]} ({b.payValue}
                              {b.payModel === 'percent' ? '%' : ' ج.م'})
                            </span>
                          </td>
                          <td className="font-mono tabular-nums px-4 py-3 font-bold text-primary">
                            {b.servicesTotal} ج.م
                          </td>
                          <td className="font-mono tabular-nums px-4 py-3 font-bold text-primary">
                            {b.earnedAmount} ج.م
                          </td>
                          <td className="font-mono tabular-nums px-4 py-3 font-bold text-status-danger">
                            {b.advancesTotal} ج.م
                          </td>
                          <td className="font-mono tabular-nums px-4 py-3 font-extrabold">
                            <span
                              className={
                                b.netPayableToBarber >= 0
                                  ? 'text-status-success'
                                  : 'text-brand-orange'
                              }
                            >
                              {b.netPayableToBarber >= 0
                                ? `${b.netPayableToBarber} ج.م (له)`
                                : `${Math.abs(b.netPayableToBarber)} ج.م (عليه للمحل)`}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {b.netPayableToBarber > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void settleBarberAccount(
                                    b.barberId,
                                    b.barberName,
                                    b.netPayableToBarber,
                                    selectedDate,
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-xl bg-status-success px-3 py-1.5 text-[11px] font-extrabold text-white shadow-neon-emerald transition hover:opacity-90 active:scale-95"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>تسليم الحساب ✅</span>
                              </button>
                            ) : isSettled ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-status-success/15 px-2.5 py-1 text-[11px] font-extrabold text-status-success">
                                <Check className="h-3.5 w-3.5" />
                                <span>تم التسليم</span>
                              </span>
                            ) : (
                              <span className="text-[11px] text-muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Daily Inventory Audit (Haircuts Count, Buffet Sales & Fridge Stock, PS Summary) */}
          <section className="overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <div className="mb-3.5 flex items-center gap-2">
              <PackageCheck className="h-5 w-5 text-brand-gold" />
              <h3 className="text-base font-extrabold text-primary">
                الجرد اليومي التفصيلي (الحلاقات والمشاريب والبلايستيشن)
              </h3>
            </div>

            <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-xl border border-border bg-elevated px-3.5 py-2.5">
                <div>
                  <div className="text-[11px] font-bold text-muted">
                    عدد الحلاقات النهارده
                  </div>
                  <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-brand-gold">
                    {report.barberServicesCount}{' '}
                    <span className="text-xs font-bold">حلاقة</span>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-xs font-extrabold text-muted">
                  {report.barberRevenue} ج.م
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-elevated px-3.5 py-2.5">
                <div>
                  <div className="text-[11px] font-bold text-muted">
                    المشاريب المباعة النهارده
                  </div>
                  <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-status-success">
                    {report.drinksSoldCount}{' '}
                    <span className="text-xs font-bold">مشروب</span>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-xs font-extrabold text-muted">
                  {report.drinksRevenue} ج.م
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-elevated px-3.5 py-2.5">
                <div>
                  <div className="text-[11px] font-bold text-muted">
                    جلسات البلايستيشن
                  </div>
                  <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-brand-orange">
                    {report.psSessionsCount}{' '}
                    <span className="text-xs font-bold">
                      جلسة ({report.psTotalMinutes} د)
                    </span>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-xs font-extrabold text-muted">
                  {report.psRevenue} ج.م
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Haircuts Breakdown */}
              <div className="rounded-xl border border-border bg-elevated p-3.5">
                <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-primary">
                  <span className="flex items-center gap-1.5">
                    <Scissors className="h-4 w-4 text-brand-orange" />
                    <span>جرد الحلاقات حسب النوع</span>
                  </span>
                  <span className="font-mono tabular-nums text-brand-gold">
                    {report.barberServicesCount} إجمالي
                  </span>
                </div>
                {report.barberBreakdown.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-surface px-3 py-4 text-center text-xs text-muted">
                    لم تُغلق أي خدمات حلاقة في هذا اليوم بعد
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {report.barberBreakdown.map((item) => (
                      <div
                        key={item.catalogId}
                        className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 font-bold text-primary">
                          <span>{item.name}</span>
                          <span className="font-mono tabular-nums rounded-md bg-brand-orange/15 px-2 py-0.5 text-[11px] font-extrabold text-brand-orange">
                            {item.qtySold}×
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-extrabold text-brand-gold">
                          {item.totalAmount} ج.م
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Drinks & Fridge Stock Audit */}
              <div className="rounded-xl border border-border bg-elevated p-3.5">
                <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-primary">
                  <span className="flex items-center gap-1.5">
                    <Coffee className="h-4 w-4 text-status-success" />
                    <span>جرد البوفيه والثلاجة (المباع والمتبقي)</span>
                  </span>
                  <span className="font-mono tabular-nums text-status-success">
                    {report.drinksSoldCount} اتباع
                  </span>
                </div>
                {report.drinksBreakdown.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border bg-surface px-3 py-4 text-center text-xs text-muted">
                    لا توجد مبيعات مشروبات أو أصناف مخزون مسجلة بعد
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {report.drinksBreakdown.map((item) => {
                      const isOut =
                        item.remainingStock !== null && item.remainingStock <= 0;
                      const isLow =
                        item.remainingStock !== null &&
                        item.remainingStock > 0 &&
                        item.remainingStock <= item.lowStockThreshold;
                      return (
                        <div
                          key={item.catalogId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 font-bold text-primary">
                            <span>{item.name}</span>
                            <span className="font-mono tabular-nums rounded-md bg-status-success/15 px-2 py-0.5 text-[11px] font-extrabold text-status-success">
                              اتباع: {item.qtySold}
                            </span>
                            {item.reservedInOpenTabs > 0 && (
                              <span className="font-mono tabular-nums rounded-md bg-brand-gold/15 px-1.5 py-0.5 text-[10px] font-bold text-brand-gold">
                                محجوز مفتوح: {item.reservedInOpenTabs}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {item.remainingStock !== null && (
                              <span
                                className={`font-mono tabular-nums rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                                  isOut
                                    ? 'bg-status-danger/20 text-status-danger'
                                    : isLow
                                      ? 'bg-status-warning/20 text-status-warning'
                                      : 'bg-elevated text-primary'
                                }`}
                              >
                                باقي: {item.remainingStock}
                              </span>
                            )}
                            <span className="font-mono tabular-nums font-extrabold text-brand-gold">
                              {item.totalAmount} ج.م
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Today's Expenses & Closed Orders Collapsible Log */}
          <section className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-brand-gold" />
                <button
                  type="button"
                  onClick={() => setLogTab('orders')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    logTab === 'orders'
                      ? 'bg-brand-orange text-white'
                      : 'bg-elevated text-muted hover:text-primary'
                  }`}
                >
                  الفواتير المغلقة ({report.orders.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLogTab('expenses')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    logTab === 'expenses'
                      ? 'bg-brand-gold text-[#121214]'
                      : 'bg-elevated text-muted hover:text-primary'
                  }`}
                >
                  المصاريف والسلف ({report.expenses.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setLogsExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-elevated px-2.5 py-1.5 text-xs font-bold text-muted hover:text-primary"
              >
                <span>{logsExpanded ? 'طي' : 'عرض'}</span>
                {logsExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
            </div>

            {logsExpanded && (
              <div className="divide-y divide-border">
                {logTab === 'orders' ? (
                  report.orders.length === 0 ? (
                    <p className="p-6 text-center text-xs text-muted">
                      لا توجد فواتير مغلقة في هذا اليوم
                    </p>
                  ) : (
                    report.orders.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                      >
                        <div>
                          <div className="font-extrabold text-primary">
                            {order.customerName || 'عميل'}
                            <span className="mr-2 rounded-md bg-elevated px-2 py-0.5 text-[10px] font-bold text-brand-gold">
                              {PAYMENT_LABEL[order.paymentMethod]}
                            </span>
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-muted">
                            {new Date(order.closedAt).toLocaleTimeString(
                              'ar-EG',
                              { hour: '2-digit', minute: '2-digit' },
                            )}{' '}
                            • PS: {order.psTotal} | حلاقة: {order.barberTotal} |
                            مشروبات: {order.drinksTotal}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono tabular-nums text-sm font-extrabold text-primary">
                            {order.finalPaid} ج.م
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleRequestDeleteOrder(order)}
                            title="حذف الفاتورة (يتطلب رمز المالك)"
                            className="rounded-lg border border-status-danger/30 bg-status-danger/10 p-1.5 text-status-danger transition hover:bg-status-danger/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )
                ) : report.expenses.length === 0 ? (
                  <p className="p-6 text-center text-xs text-muted">
                    لا توجد مصاريف أو سلف مسجلة في هذا اليوم
                  </p>
                ) : (
                  report.expenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="flex items-center justify-between px-4 py-3 text-xs"
                    >
                      <div>
                        <div className="font-extrabold text-primary">
                          {exp.note}
                        </div>
                        <div className="text-[11px] text-muted">
                          {EXPENSE_TYPE_LABEL[exp.type]} •{' '}
                          <span className="font-mono tabular-nums">
                            {new Date(exp.createdAt).toLocaleTimeString(
                              'ar-EG',
                              { hour: '2-digit', minute: '2-digit' },
                            )}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-sm font-extrabold text-status-danger">
                        -{exp.amount} ج.م
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </section>
        </>
      )}

      {/* Monthly Closing View */}
      {periodMode === 'monthly' && monthlyReport && (
        <>
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* 1. Monthly Collections */}
            <div className="rounded-2xl border border-border bg-surface p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-brand-orange">
                  تحصيل الشهر بالكامل
                </span>
                <Wallet className="h-5 w-5 text-brand-orange" />
              </div>
              <div className="font-mono tabular-nums mt-2 text-3xl font-extrabold text-primary">
                {monthlyReport.totalRevenue}{' '}
                <span className="font-sans text-sm font-bold text-muted">
                  ج.م
                </span>
              </div>
              <div className="mt-3 space-y-1 border-t border-border pt-2.5 text-xs text-muted">
                <div className="flex justify-between">
                  <span>كاش</span>
                  <span className="font-mono tabular-nums font-bold text-primary">
                    {monthlyReport.cashOrdersTotal} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>محفظة / إنستاباي</span>
                  <span className="font-mono tabular-nums font-bold text-brand-gold">
                    {monthlyReport.walletTotal} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>آجل غير مسدد</span>
                  <span className="font-mono tabular-nums font-bold text-brand-orange">
                    {monthlyReport.creditTotal} ج.م
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Monthly Fixed Costs & Cashier Salary Settlement */}
            <div className="rounded-2xl border border-border bg-surface p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-brand-gold">
                  الثوابت وراتب {monthlyReport.cashierName}
                </span>
                <Smartphone className="h-5 w-5 text-brand-gold" />
              </div>
              <div className="font-mono tabular-nums mt-2 text-3xl font-extrabold text-brand-gold">
                {monthlyReport.monthlyFixedCosts}{' '}
                <span className="font-sans text-sm font-bold text-muted">
                  ج.م
                </span>
              </div>
              <div className="mt-3 space-y-1 border-t border-border pt-2.5 text-xs text-muted">
                <div className="flex justify-between">
                  <span>إيجار + كهرباء + نت</span>
                  <span className="font-mono tabular-nums font-bold text-primary">
                    {monthlyReport.fixedRent} + {monthlyReport.fixedUtilities} +{' '}
                    {monthlyReport.fixedInternet} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>راتب {monthlyReport.cashierName} (بعد السُلف)</span>
                  <span className="font-mono tabular-nums font-bold text-status-success">
                    {monthlyReport.cashierSalary} -{' '}
                    {monthlyReport.cashierAdvancesTotal} ={' '}
                    {monthlyReport.cashierNetSalaryDue} ج.م
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>مصاريف يومية طوال الشهر</span>
                  <span className="font-mono tabular-nums font-bold text-status-danger">
                    {monthlyReport.totalExpenses} ج.م
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Monthly True Net Profit & 50/50 Partner Split (Owner PIN Gated) */}
            <div className="relative overflow-hidden rounded-2xl border border-border bg-surface p-5">
              <div
                className={
                  !isUnlocked ? 'pointer-events-none select-none blur-md' : ''
                }
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-primary">
                    صافي ربح الشهر الحقيقي
                  </span>
                  <TrendingUp
                    className={`h-5 w-5 ${
                      monthlyReport.trueNetProfit >= 0
                        ? 'text-status-success'
                        : 'text-status-danger'
                    }`}
                  />
                </div>
                <div
                  className={`font-mono tabular-nums mt-2 text-3xl font-extrabold ${
                    monthlyReport.trueNetProfit >= 0
                      ? 'text-status-success'
                      : 'text-status-danger'
                  }`}
                >
                  {monthlyReport.trueNetProfit}{' '}
                  <span className="font-sans text-sm font-bold">ج.م</span>
                </div>
                <div className="mt-3 space-y-1 border-t border-border pt-2.5 text-xs text-muted">
                  <div className="flex justify-between">
                    <span>حالة تغطية الثوابت الشهرية</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        monthlyReport.isBreakEvenReached
                          ? 'text-status-success'
                          : 'text-brand-gold'
                      }`}
                    >
                      {monthlyReport.isBreakEvenReached
                        ? 'تمت التغطية ✓'
                        : `متبقي ${monthlyReport.remainingToBreakEven} ج.م`}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 text-[11px] font-bold text-brand-gold">
                    <span>حصة كل شريك (ضاحي / مشمش 50%)</span>
                    <span className="font-mono tabular-nums">
                      {monthlyReport.partnerShareEach} ج.م
                    </span>
                  </div>
                </div>
              </div>

              {!isUnlocked && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface/65 p-4 text-center backdrop-blur-[2px]">
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange/15 text-brand-orange">
                    <Lock className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-extrabold text-primary">
                    صافي ربح الشهر خاص بالمالك فقط
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setProfitPinInput('');
                      setProfitPinError('');
                      setShowProfitPinModal(true);
                    }}
                    className="mt-2.5 rounded-xl bg-brand-orange px-4 py-2 text-xs font-extrabold text-white shadow-neon-orange transition hover:opacity-90"
                  >
                    إدخال رمز المالك للعرض
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Monthly Category Breakdown Bar */}
          <section className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border bg-surface p-3.5 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-muted">
                إجمالي الشهر
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-primary">
                {monthlyReport.totalRevenue}{' '}
                <span className="text-[11px]">ج.م</span>
              </div>
              {monthlyReport.roundingDiffTotal !== 0 && (
                <div className="font-mono tabular-nums mt-1 text-[10px] font-bold text-brand-gold">
                  جبر كسر:{' '}
                  {monthlyReport.roundingDiffTotal > 0
                    ? `+${monthlyReport.roundingDiffTotal}`
                    : monthlyReport.roundingDiffTotal}{' '}
                  ج.م
                </div>
              )}
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-muted">
                <Gamepad2 className="h-3.5 w-3.5 text-brand-orange" />
                <span>بلايستيشن (PS)</span>
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-brand-orange">
                {monthlyReport.psRevenue}{' '}
                <span className="text-[11px]">ج.م</span>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-muted">
                <Scissors className="h-3.5 w-3.5 text-brand-gold" />
                <span>الحلاقة</span>
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-brand-gold">
                {monthlyReport.barberRevenue}{' '}
                <span className="text-[11px]">ج.م</span>
              </div>
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-muted">
                <Coffee className="h-3.5 w-3.5 text-status-success" />
                <span>البوفيه والمشاريب</span>
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-lg font-extrabold text-status-success">
                {monthlyReport.drinksRevenue}{' '}
                <span className="text-[11px]">ج.م</span>
              </div>
            </div>
          </section>

          {/* Monthly Inventory Quick Summary */}
          <section className="grid grid-cols-1 gap-2.5 rounded-2xl border border-border bg-surface p-3.5 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-muted">
                إجمالي الحلاقات في الشهر
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-base font-extrabold text-brand-gold">
                {monthlyReport.barberServicesCount} حلاقة
              </div>
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-muted">
                إجمالي المشاريب المباعة
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-base font-extrabold text-status-success">
                {monthlyReport.drinksSoldCount} مشروب
              </div>
            </div>
            <div className="rounded-xl border border-border bg-elevated px-3.5 py-2.5">
              <div className="text-[11px] font-bold text-muted">
                جلسات البلايستيشن بالشهر
              </div>
              <div className="font-mono tabular-nums mt-0.5 text-base font-extrabold text-brand-orange">
                {monthlyReport.psSessionsCount} جلسة ({monthlyReport.psTotalMinutes} د)
              </div>
            </div>
          </section>

          {/* Monthly Barber Summary */}
          <section className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex items-center gap-2 border-b border-border px-4 py-3.5 sm:px-5">
              <Scissors className="h-5 w-5 text-brand-orange" />
              <h3 className="text-base font-extrabold text-primary">
                ملخص شغل الحلاقين خلال الشهر ({monthlyReport.monthString})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-elevated text-xs text-muted">
                  <tr>
                    <th className="px-4 py-3 font-bold">الحلاق</th>
                    <th className="px-4 py-3 font-bold">إجمالي الشغل</th>
                    <th className="px-4 py-3 font-bold">إجمالي المستحق</th>
                    <th className="px-4 py-3 font-bold">المسلّم / السُلف</th>
                    <th className="px-4 py-3 font-bold">المتبقي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs sm:text-sm">
                  {monthlyReport.barberSettlements.map((b) => (
                    <tr key={b.barberId} className="hover:bg-elevated/50">
                      <td className="px-4 py-3 font-extrabold text-primary">
                        <div className="flex items-center gap-2">
                          <span>{b.barberName}</span>
                          <span className="font-mono tabular-nums rounded-md bg-brand-orange/15 px-2 py-0.5 text-[11px] font-bold text-brand-orange">
                            {b.servicesCount} حلاقة
                          </span>
                        </div>
                      </td>
                      <td className="font-mono tabular-nums px-4 py-3 font-bold text-primary">
                        {b.servicesTotal} ج.م
                      </td>
                      <td className="font-mono tabular-nums px-4 py-3 font-bold text-primary">
                        {b.earnedAmount} ج.م
                      </td>
                      <td className="font-mono tabular-nums px-4 py-3 font-bold text-status-danger">
                        {b.advancesTotal} ج.م
                      </td>
                      <td className="font-mono tabular-nums px-4 py-3 font-extrabold text-status-success">
                        {b.netPayableToBarber} ج.م
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Owner PIN Modal to unlock True Net Profit */}
      {showProfitPinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setShowProfitPinModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-border bg-surface p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-primary">
              <Lock className="h-4 w-4 text-brand-orange" />
              <span>عرض صافي ربح اليوم الحقيقي</span>
            </div>
            <p className="mb-3 text-xs text-muted">
              أدخل رمز المالك (PIN) لعرض صافي الربح والتفاصيل المالية الحساسة.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!verifyPin(profitPinInput)) {
                  setProfitPinError('رمز المالك غير صحيح');
                  return;
                }
                setShowProfitPinModal(false);
                setProfitPinInput('');
                setProfitPinError('');
              }}
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={profitPinInput}
                onChange={(e) => setProfitPinInput(e.target.value)}
                placeholder="رمز المالك..."
                className="font-mono w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-center text-base tracking-widest text-primary focus:border-brand-orange focus:outline-none"
              />
              {profitPinError && (
                <p className="text-xs font-bold text-status-danger">
                  {profitPinError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-brand-orange py-2.5 text-xs font-extrabold text-white"
                >
                  عرض صافي الربح
                </button>
                <button
                  type="button"
                  onClick={() => setShowProfitPinModal(false)}
                  className="rounded-xl border border-border bg-elevated px-4 py-2.5 text-xs font-bold text-muted"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner PIN Modal to delete a closed order */}
      {orderToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setOrderToDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-border bg-surface p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-primary">
              <Lock className="h-4 w-4 text-brand-orange" />
              <span>تأكيد حذف فاتورة مغلقة (رمز المالك)</span>
            </div>
            <p className="mb-3 text-xs text-muted">
              حذف فاتورة {orderToDelete.customerName} (
              {orderToDelete.finalPaid} ج.م) يتطلب رمز المالك.
            </p>
            <form onSubmit={handleConfirmDeleteWithPin} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="رمز المالك..."
                className="font-mono w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-center text-base tracking-widest text-primary focus:border-brand-orange focus:outline-none"
              />
              {pinError && (
                <p className="text-xs font-bold text-status-danger">
                  {pinError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-status-danger py-2.5 text-xs font-extrabold text-white"
                >
                  حذف الفاتورة
                </button>
                <button
                  type="button"
                  onClick={() => setOrderToDelete(null)}
                  className="rounded-xl border border-border bg-elevated px-4 py-2.5 text-xs font-bold text-muted"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
