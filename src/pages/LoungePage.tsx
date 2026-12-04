import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Clock,
  Coffee,
  Flame,
  Gamepad2,
  Lightbulb,
  MessageCircle,
  Pause,
  Phone,
  Play,
  Plus,
  Receipt,
  Scissors,
  ShoppingBag,
  Target,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  QuickCatalogAssignModal,
  type QuickAssignMode,
} from '../components/QuickCatalogAssignModal';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { GuideTipsModal } from '../components/GuideTipsModal';
import { QuickQueueModal } from '../components/QuickQueueModal';
import { QuickStartModal } from '../components/QuickStartModal';
import { SessionModal } from '../components/SessionModal';
import { useOwnerPin } from '../context/OwnerPinContext';
import { db } from '../db/database';
import type { ActiveTab, CatalogItem, Device, PlayMode } from '../db/types';
import {
  buildQueuePingWhatsAppUrl,
  getDailyReport,
} from '../services/shiftClosingService';
import {
  calculateTabTotals,
  cancelQueueReservation,
  checkoutTab,
  createWalkInCashOrder,
  formatDurationHMS,
  getAvailableDrinkStock,
  getReservedStockMap,
  getTargetDurationStatus,
  getWaitMinutes,
  openBarberChairTab,
  startPsSession,
} from '../services/timerBillingService';
import { playWarningChime } from '../utils/soundAlert';

export function LoungePage() {
  const [now, setNow] = useState<number>(() => Date.now());
  const [quickStartDevice, setQuickStartDevice] = useState<Device | null>(null);
  const [selectedTabId, setSelectedTabId] = useState<number | null>(null);
  const [assignMode, setAssignMode] = useState<QuickAssignMode | null>(null);
  const [selectedBarberId, setSelectedBarberId] = useState<number | null>(null);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showQueueModal, setShowQueueModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [mobileCatalogTab, setMobileCatalogTab] = useState<'barber' | 'drink'>(
    'barber',
  );
  const [toast, setToast] = useState<string | null>(null);
  const warnedTabIdsRef = useRef<Set<number>>(new Set());

  const { isUnlocked } = useOwnerPin();
  const dailyReport = useLiveQuery(() => getDailyReport(), []);
  const shopNameSetting = useLiveQuery(() => db.settings.get('shopName'), []);
  const shopName = String(
    shopNameSetting?.value ?? 'm4m4 Barber Shop & Relax Zone',
  );

  const devices =
    useLiveQuery(
      () => db.devices.filter((d) => d.isActive).toArray(),
      [],
    ) ?? [];
  const activeTabs = useLiveQuery(() => db.active_tabs.toArray(), []) ?? [];
  const barbers =
    useLiveQuery(
      () => db.barbers.filter((b) => b.isActive).toArray(),
      [],
    ) ?? [];
  const catalog =
    useLiveQuery(
      () => db.catalog.filter((c) => c.isActive).toArray(),
      [],
    ) ?? [];

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Auto-select the first active barber when barbers load or selection disappears
  useEffect(() => {
    if (barbers.length === 0) return;
    const stillValid = barbers.some((b) => b.id === selectedBarberId);
    if (!stillValid && barbers[0].id !== undefined) {
      setSelectedBarberId(barbers[0].id);
    }
  }, [barbers, selectedBarberId]);

  const activeBarber = useMemo(
    () => barbers.find((b) => b.id === selectedBarberId) ?? barbers[0] ?? null,
    [barbers, selectedBarberId],
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleInstantStart = async (device: Device, mode: PlayMode) => {
    if (device.id === undefined) return;
    const hourlyRate = mode === 'single' ? device.singleRate : device.multiRate;
    try {
      await startPsSession({
        deviceId: device.id,
        mode,
        hourlyRate,
        targetDurationMin: null,
        customerName: '',
        customerPhone: '',
        inBarberQueue: false,
      });
      showToast(
        `تم تشغيل ${device.name} (${mode === 'single' ? 'سنجل' : 'مالتي'} - وقت مفتوح)`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر تشغيل الجهاز');
    }
  };

  const handleInstantWalkIn = async (item: CatalogItem) => {
    try {
      const barberForItem =
        item.category === 'barber' ? (activeBarber ?? undefined) : undefined;
      await createWalkInCashOrder({
        catalogItem: item,
        barber: barberForItem,
        qty: 1,
      });
      const barberLabel = barberForItem ? ` (${barberForItem.name})` : '';
      showToast(`تم البيع الفوري: ${item.name}${barberLabel} — ${item.price} ج.م`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر البيع الفوري');
    }
  };

  const tabByDeviceId = useMemo(() => {
    const map = new Map<number, ActiveTab>();
    for (const t of activeTabs) {
      if (t.deviceId !== null) {
        map.set(t.deviceId, t);
      }
    }
    return map;
  }, [activeTabs]);

  const deviceNameById = useMemo(
    () => new Map(devices.map((d) => [d.id, d.name])),
    [devices],
  );

  const queuedTabs = useMemo(
    () =>
      activeTabs
        .filter((t) => t.inBarberQueue)
        .sort((a, b) => (a.queueAddedAt ?? 0) - (b.queueAddedAt ?? 0)),
    [activeTabs],
  );

  const walkInChairTabs = useMemo(
    () =>
      activeTabs
        .filter((t) => t.deviceId === null && !t.inBarberQueue)
        .sort((a, b) => a.createdAt - b.createdAt),
    [activeTabs],
  );

  const barberServices = useMemo(
    () => catalog.filter((c) => c.category === 'barber'),
    [catalog],
  );
  const drinkItems = useMemo(
    () => catalog.filter((c) => c.category === 'drink'),
    [catalog],
  );

  const selectedTab = useMemo(
    () => activeTabs.find((t) => t.id === selectedTabId) ?? null,
    [activeTabs, selectedTabId],
  );

  // Trigger subtle chime when a timed session hits <= 5 minutes remaining or overtime
  useEffect(() => {
    for (const tab of activeTabs) {
      if (tab.id === undefined || tab.pausedAt !== null) continue;
      const totals = calculateTabTotals(tab, now);
      const status = getTargetDurationStatus(tab, totals.ps.elapsedMs);
      if (
        (status.isWarning || status.isOvertime) &&
        !warnedTabIdsRef.current.has(tab.id)
      ) {
        warnedTabIdsRef.current.add(tab.id);
        playWarningChime();
      }
    }
  }, [activeTabs, now]);

  return (
    <div className="space-y-4 pb-20 sm:space-y-6 md:pb-24">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed inset-x-3 top-16 z-40 rounded-2xl border border-status-success/50 bg-surface/95 px-4 py-3 text-center text-xs font-extrabold text-status-success shadow-neon-emerald backdrop-blur-md md:inset-x-auto md:bottom-6 md:left-6 md:top-auto md:text-right md:text-sm">
          {toast}
        </div>
      )}

      {/* Hero Big Daily Break-Even / Collection Target Card */}
      {dailyReport && (
        <section
          className={`rounded-3xl border-2 bg-surface p-5 transition sm:p-6 ${
            dailyReport.isBreakEvenReached
              ? 'border-status-success/60 shadow-neon-emerald'
              : 'border-brand-orange/45 shadow-neon-orange'
          }`}
        >
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                    dailyReport.isBreakEvenReached
                      ? 'bg-status-success/15 text-status-success'
                      : 'bg-brand-orange/15 text-brand-orange'
                  }`}
                >
                  {dailyReport.isBreakEvenReached ? (
                    <Flame className="h-4 w-4" />
                  ) : (
                    <Target className="h-4 w-4" />
                  )}
                  <span>الفلوس اللي المفروض تتلم النهارده (هدف التعادل)</span>
                </span>

                <span className="font-mono tabular-nums rounded-full border border-border bg-elevated px-3 py-1 text-xs font-extrabold text-primary">
                  {dailyReport.breakEvenPercent}%
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-2.5">
                {dailyReport.isBreakEvenReached ? (
                  <div className="flex flex-wrap items-center gap-2.5 text-2xl font-extrabold text-status-success sm:text-4xl">
                    <CheckCircle2 className="h-7 w-7 shrink-0 sm:h-9 sm:w-9" />
                    <span>تم لم مصاريف اليوم بالكامل!</span>
                    {isUnlocked && dailyReport.surplusAboveBreakEven > 0 && (
                      <span className="font-mono tabular-nums rounded-2xl bg-status-success/15 px-3 py-1 text-base font-extrabold text-status-success sm:text-lg">
                        +{dailyReport.surplusAboveBreakEven} ج.م صافي ربح
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <span className="text-sm font-bold text-muted sm:text-base">
                      متبقي لتقفيل مصاريف اليوم:
                    </span>
                    <span className="font-mono tabular-nums text-3xl font-extrabold text-brand-orange sm:text-5xl">
                      {dailyReport.remainingToBreakEven}
                    </span>
                    <span className="text-base font-extrabold text-brand-gold sm:text-xl">
                      ج.م
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* 3 Clear Summary Pills */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:min-w-[420px]">
              <div className="min-w-0 rounded-2xl border border-border bg-elevated p-2.5 text-center sm:p-3">
                <div className="truncate text-[10.5px] font-bold text-muted sm:text-[11px]">
                  الهدف اليومي
                </div>
                <div className="font-mono tabular-nums mt-1 text-sm font-extrabold text-primary sm:text-xl">
                  {dailyReport.dailyFixedCostTarget}
                </div>
                <div className="truncate text-[9.5px] text-muted sm:text-[10px]">
                  إيجار + فواتير
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-border bg-elevated p-2.5 text-center sm:p-3">
                <div className="truncate text-[10.5px] font-bold text-muted sm:text-[11px]">
                  المحقق صافي
                </div>
                <div
                  className={`font-mono tabular-nums mt-1 text-sm font-extrabold sm:text-xl ${
                    dailyReport.isBreakEvenReached
                      ? 'text-status-success'
                      : 'text-brand-gold'
                  }`}
                >
                  {dailyReport.netOperatingContribution}
                </div>
                <div className="truncate text-[9.5px] text-muted sm:text-[10px]">
                  بعد النسب
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-border bg-elevated p-2.5 text-center sm:p-3">
                <div className="truncate text-[10.5px] font-bold text-muted sm:text-[11px]">
                  إجمالي الشغل
                </div>
                <div className="font-mono tabular-nums mt-1 text-sm font-extrabold text-brand-orange sm:text-xl">
                  {dailyReport.totalRevenue}
                </div>
                <div className="truncate text-[9.5px] text-muted sm:text-[10px]">
                  {dailyReport.ordersCount} فاتورة
                </div>
              </div>
            </div>
          </div>

          {/* Thick Neon Progress Bar */}
          <div className="mt-4 space-y-1.5">
            <div className="relative h-4 w-full overflow-hidden rounded-full bg-elevated sm:h-5">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  dailyReport.isBreakEvenReached
                    ? 'bg-status-success shadow-neon-emerald'
                    : 'brand-gradient-bg shadow-neon-orange'
                }`}
                style={{ width: `${Math.max(3, dailyReport.breakEvenPercent)}%` }}
              />
            </div>
          </div>
        </section>
      )}

      {/* A. Smart Barber Queue Strip */}
      <section className="rounded-3xl border border-border bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-brand-orange" />
            <h2 className="text-sm font-extrabold text-primary sm:text-base">
              طابور انتظار الحلاقة
            </h2>
            <span className="font-mono tabular-nums rounded-full bg-brand-orange/15 px-2.5 py-0.5 text-xs font-bold text-brand-orange">
              {queuedTabs.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowQueueModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-3.5 py-2 text-xs font-extrabold text-white shadow-neon-orange transition hover:opacity-90 active:scale-95"
          >
            <UserPlus className="h-4 w-4" />
            <span>+ حجز دور (جه ومشي)</span>
          </button>
        </div>

        {queuedTabs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-elevated/50 px-4 py-3 text-center text-xs text-muted sm:text-sm">
            لا يوجد زبائن منتظرين في طابور الحلاقة حالياً — اضغط "+ حجز دور" لتسجيل زبون حجز ومشي
          </div>
        ) : (
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {queuedTabs.map((tab, idx) => {
              const devName =
                tab.deviceId !== null
                  ? deviceNameById.get(tab.deviceId)
                  : undefined;
              const waitMin = getWaitMinutes(tab.queueAddedAt, now);
              const pingUrl = tab.customerPhone
                ? buildQueuePingWhatsAppUrl(
                    tab.customerName,
                    tab.customerPhone,
                    shopName,
                  )
                : null;

              return (
                <div
                  key={tab.id}
                  className="flex w-[82vw] max-w-[310px] shrink-0 flex-col justify-between gap-3 rounded-2xl border border-brand-gold/40 bg-elevated p-3.5 sm:w-[300px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-primary">
                        <span className="font-mono tabular-nums rounded-lg bg-brand-gold/20 px-2 py-0.5 text-xs text-brand-gold">
                          #{idx + 1}
                        </span>
                        <span>{tab.customerName}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                        <span
                          className={`rounded-md px-2 py-0.5 font-bold ${
                            devName
                              ? 'bg-brand-orange/15 text-brand-orange'
                              : 'bg-surface text-brand-gold'
                          }`}
                        >
                          {devName ? `على ${devName}` : 'حجز خارجي 🚶'}
                        </span>
                        <span className="font-mono tabular-nums">
                          منذ {waitMin} د
                        </span>
                      </div>

                      {(tab.preferredBarberName || tab.queueNote) && (
                        <div className="text-[11px] font-semibold text-muted">
                          {tab.preferredBarberName && (
                            <span className="text-primary">
                              حلاق: {tab.preferredBarberName}
                            </span>
                          )}
                          {tab.preferredBarberName && tab.queueNote && ' • '}
                          {tab.queueNote && <span>{tab.queueNote}</span>}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      title="إلغاء الدور من الطابور"
                      onClick={() => {
                        if (!tab.id) return;
                        void cancelQueueReservation(tab.id).then((res) => {
                          showToast(
                            res.deletedTab
                              ? `تم إلغاء حجز دور ${tab.customerName}`
                              : `تمت إزالة ${tab.customerName} من الطابور`,
                          );
                        });
                      }}
                      className="rounded-lg border border-border bg-surface p-1.5 text-muted transition hover:border-status-danger/50 hover:text-status-danger"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setAssignMode({
                          kind: 'queue',
                          tab,
                          deviceName: devName,
                        })
                      }
                      className="flex-1 rounded-xl bg-brand-orange px-3.5 py-2 text-xs font-extrabold text-white shadow-neon-orange transition hover:opacity-90 active:scale-95"
                    >
                      دخّله الكرسي
                    </button>

                    {tab.customerPhone && (
                      <a
                        href={`tel:${tab.customerPhone}`}
                        title={`اتصال بـ ${tab.customerPhone}`}
                        className="rounded-xl border border-border bg-surface p-2 text-primary transition hover:border-brand-gold"
                      >
                        <Phone className="h-4 w-4 text-brand-gold" />
                      </a>
                    )}

                    {pingUrl && (
                      <a
                        href={pingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="إبلاغ العميل على واتساب أن دوره جه"
                        className="rounded-xl border border-status-success/40 bg-status-success/15 p-2 text-status-success transition hover:bg-status-success/25"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Open Unclosed Tabs ("فواتير مفتوحة لسه متقفلتش" — multi-service + barber chairs) */}
      <section className="rounded-3xl border border-brand-gold/35 bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-brand-gold" />
            <h2 className="text-sm font-extrabold text-primary sm:text-base">
              فواتير مفتوحة (لسه متقفلتش)
            </h2>
            <span className="font-mono tabular-nums rounded-full bg-brand-gold/15 px-2.5 py-0.5 text-xs font-bold text-brand-gold">
              {walkInChairTabs.length}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                void openBarberChairTab({
                  customerName: `فاتورة مفتوحة #${walkInChairTabs.length + 1}`,
                }).then((newTab) => {
                  if (newTab.id !== undefined) {
                    setSelectedTabId(newTab.id);
                    showToast('تم فتح فاتورة جديدة — ضيف فيها المشاريب أو الحلاقة أو PS');
                  }
                });
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-brand-gold px-3 py-1.5 text-xs font-extrabold text-[#121214] shadow-neon-gold transition hover:opacity-95 active:scale-95"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>فاتورة جديدة</span>
            </button>
            {barbers.map((barber) => (
              <button
                key={barber.id}
                type="button"
                onClick={() => {
                  void openBarberChairTab({ barber }).then((newTab) => {
                    if (newTab.id !== undefined) {
                      setSelectedTabId(newTab.id);
                    }
                  });
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-brand-gold/50 bg-brand-gold/10 px-3 py-1.5 text-xs font-extrabold text-brand-gold transition hover:bg-brand-gold hover:text-[#121214] active:scale-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>كرسي {barber.name}</span>
              </button>
            ))}
          </div>
        </div>

        {walkInChairTabs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-elevated/50 px-4 py-3 text-center text-xs text-muted sm:text-sm">
            لا توجد فواتير لسه متقفلتش — اضغط "+ فاتورة جديدة" لأي زبون بيعمل أكتر من حاجة، أو "+ كرسي حلاق"، أو حوّل لاعب من الـ PS
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {walkInChairTabs.map((tab) => {
              const totals = calculateTabTotals(tab, now);
              return (
                <div
                  key={tab.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-brand-gold/45 bg-elevated p-4 transition hover:border-brand-orange"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedTabId(tab.id ?? null)}
                    className="flex w-full items-start justify-between gap-2 text-right"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="truncate text-base font-extrabold text-primary">
                        {tab.customerName}
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                        {totals.ps.rawCost > 0 && (
                          <span className="font-mono tabular-nums rounded-md bg-brand-orange/15 px-2 py-0.5 text-brand-orange">
                            🎮 PS: {totals.ps.rawCost}
                          </span>
                        )}
                        {totals.drinksTotal > 0 && (
                          <span className="font-mono tabular-nums rounded-md bg-brand-gold/15 px-2 py-0.5 text-brand-gold">
                            ☕ بوفيه: {totals.drinksTotal}
                          </span>
                        )}
                        {totals.barberTotal > 0 && (
                          <span className="font-mono tabular-nums rounded-md bg-status-success/15 px-2 py-0.5 text-status-success">
                            ✂️ حلاقة: {totals.barberTotal}
                          </span>
                        )}
                        {totals.rawTotal === 0 && (
                          <span className="text-muted">اضغط لإضافة خدمة أو مشروب</span>
                        )}
                      </div>
                      {tab.items.length > 0 && (
                        <div className="truncate text-[11px] font-semibold text-muted">
                          {tab.items
                            .map((i) =>
                              i.qty > 1 ? `${i.qty}× ${i.name}` : i.name,
                            )
                            .join(' • ')}
                        </div>
                      )}
                    </div>

                    <div className="font-mono tabular-nums shrink-0 text-xl font-extrabold text-brand-gold">
                      {totals.rawTotal} ج.م
                    </div>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedTabId(tab.id ?? null)}
                      className="rounded-xl border border-border bg-surface py-2 text-xs font-extrabold text-primary transition hover:border-brand-orange"
                    >
                      + إضافة / تفاصيل
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!tab.id) return;
                        void checkoutTab(
                          tab.id,
                          'cash',
                          totals.rawTotal,
                          0,
                        ).then((order) => {
                          showToast(
                            `تم تقفيل فاتورة ${order.customerName} كاش (${order.finalPaid} ج.م)`,
                          );
                        });
                      }}
                      className="rounded-xl bg-status-success py-2 text-xs font-extrabold text-white shadow-neon-emerald transition hover:opacity-90 active:scale-95"
                    >
                      💵 كاش ({totals.rawTotal})
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* B. PlayStation Lounge Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gamepad2 className="h-5 w-5 text-brand-orange sm:h-6 sm:w-6" />
            <h2 className="text-base font-extrabold text-primary sm:text-lg">
              صالة البلايستيشن
            </h2>
          </div>
          <span className="font-mono tabular-nums rounded-xl border border-border bg-surface px-3 py-1 text-xs font-bold text-muted sm:text-sm">
            مشغول: {tabByDeviceId.size} / {devices.length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {devices.map((device) => {
            const activeTab =
              device.id !== undefined ? tabByDeviceId.get(device.id) : undefined;

            if (!activeTab) {
              return (
                <div
                  key={device.id}
                  className="flex min-h-[230px] flex-col justify-between rounded-3xl border border-border bg-surface p-5 transition hover:border-brand-orange/40 sm:min-h-[250px]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-num text-xl font-extrabold text-primary sm:text-2xl">
                        {device.name}
                      </span>
                      <span className="rounded-full bg-status-success/15 px-3 py-1 text-xs font-extrabold text-status-success">
                        متاح
                      </span>
                    </div>
                    <div className="mt-3 flex items-center gap-2.5 text-sm text-muted">
                      <span className="font-mono tabular-nums font-bold">
                        سنجل {device.singleRate} ج.م
                      </span>
                      <span>•</span>
                      <span className="font-mono tabular-nums font-bold text-brand-gold">
                        مالتي {device.multiRate} ج.م
                      </span>
                    </div>
                  </div>

                  {/* 1-Tap Instant Start Buttons + Optional Modal Trigger */}
                  <div className="mt-5 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleInstantStart(device, 'single')}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-brand-orange/60 bg-brand-orange/15 py-3.5 text-sm font-extrabold text-brand-orange transition hover:bg-brand-orange hover:text-white hover:shadow-neon-orange active:scale-95"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>سنجل</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleInstantStart(device, 'multi')}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-brand-gold/60 bg-brand-gold/15 py-3.5 text-sm font-extrabold text-brand-gold transition hover:bg-brand-gold hover:text-[#121214] hover:shadow-neon-gold active:scale-95"
                      >
                        <Play className="h-4 w-4 fill-current" />
                        <span>مالتي</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setQuickStartDevice(device)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-elevated py-2.5 text-xs font-bold text-muted transition hover:border-brand-orange/50 hover:text-primary"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>⏱️ / اسم / طابور</span>
                    </button>
                  </div>
                </div>
              );
            }

            const totals = calculateTabTotals(activeTab, now);
            const targetStatus = getTargetDurationStatus(
              activeTab,
              totals.ps.elapsedMs,
            );
            const isPaused = activeTab.pausedAt !== null;
            const itemsCount = activeTab.items.reduce(
              (sum, i) => sum + i.qty,
              0,
            );

            const borderStyle = targetStatus.isOvertime
              ? 'border-status-danger animate-pulse shadow-[0_0_20px_rgba(239,68,68,0.35)]'
              : targetStatus.isWarning
                ? 'border-status-warning animate-pulse shadow-neon-gold'
                : 'border-brand-orange shadow-neon-orange';

            return (
              <button
                key={device.id}
                type="button"
                onClick={() => setSelectedTabId(activeTab.id ?? null)}
                className={`flex min-h-[230px] flex-col justify-between rounded-3xl border-2 bg-surface p-5 text-right transition hover:scale-[1.01] sm:min-h-[250px] ${borderStyle}`}
              >
                <div className="w-full space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-num text-xl font-extrabold text-primary sm:text-2xl">
                      {device.name}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                        totals.ps.currentMode === 'multi'
                          ? 'bg-brand-gold/20 text-brand-gold'
                          : 'bg-brand-orange/20 text-brand-orange'
                      }`}
                    >
                      {totals.ps.currentMode === 'multi' ? 'مالتي' : 'سنجل'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="truncate font-bold text-primary">
                      {activeTab.customerName}
                    </span>
                    {isPaused && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-status-warning/20 px-2 py-0.5 text-[11px] font-extrabold text-status-warning">
                        <Pause className="h-3 w-3" />
                        موقوف
                      </span>
                    )}
                  </div>

                  {/* Live Ticking Timer */}
                  <div className="rounded-2xl border border-border bg-elevated px-3.5 py-3 text-center">
                    <div className="font-mono tabular-nums text-3xl font-extrabold tracking-wide text-primary">
                      {formatDurationHMS(totals.ps.totalSeconds)}
                    </div>
                    {targetStatus.hasTarget && (
                      <div
                        className={`font-mono tabular-nums mt-1 flex items-center justify-center gap-1 text-xs font-bold ${
                          targetStatus.isOvertime
                            ? 'text-status-danger'
                            : targetStatus.isWarning
                              ? 'text-status-warning'
                              : 'text-muted'
                        }`}
                      >
                        {(targetStatus.isWarning || targetStatus.isOvertime) && (
                          <AlertCircle className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {targetStatus.isOvertime
                            ? `انتهى الوقت (${Math.abs(targetStatus.remainingMin)}+ د)`
                            : `متبقي ${targetStatus.remainingMin} دقيقة`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live EGP Cost + Attached Items Count */}
                <div className="mt-4 flex w-full items-center justify-between border-t border-border pt-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-muted sm:text-sm">
                    <ShoppingBag className="h-4 w-4 text-brand-gold" />
                    <span className="font-mono tabular-nums font-extrabold">
                      {itemsCount}
                    </span>
                    <span>إضافات</span>
                  </div>
                  <div className="font-mono tabular-nums text-xl font-extrabold text-brand-orange">
                    {totals.rawTotal} ج.م
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* C. Quick-Tap Barber Services & Buffet Section */}
      <section className="space-y-3.5">
        {/* Mobile/Tablet Switch Tabs */}
        <div className="grid grid-cols-2 gap-2.5 xl:hidden">
          <button
            type="button"
            onClick={() => setMobileCatalogTab('barber')}
            className={`flex items-center justify-center gap-2 rounded-2xl border py-3.5 text-sm font-extrabold transition ${
              mobileCatalogTab === 'barber'
                ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                : 'border-border bg-surface text-muted'
            }`}
          >
            <Scissors className="h-4 w-4" />
            <span>خدمات الحلاقة</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileCatalogTab('drink')}
            className={`flex items-center justify-center gap-2 rounded-2xl border py-3.5 text-sm font-extrabold transition ${
              mobileCatalogTab === 'drink'
                ? 'border-brand-gold bg-brand-gold text-[#121214] shadow-neon-gold'
                : 'border-border bg-surface text-muted'
            }`}
          >
            <Coffee className="h-4 w-4" />
            <span>المشاريب والبوفيه</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* Barber Services Panel with Pre-Selected Barber Pill Bar */}
          <div
            className={`rounded-3xl border border-border bg-surface p-4 sm:p-5 ${
              mobileCatalogTab === 'barber' ? 'block' : 'hidden xl:block'
            }`}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Scissors className="h-5 w-5 text-brand-orange" />
                <h3 className="text-base font-extrabold text-primary">
                  الحلاقة السريعة
                </h3>
              </div>

              {/* Pre-Selected Active Barber Toggle Pills */}
              {barbers.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <UserCheck className="h-4 w-4 text-muted" />
                  {barbers.map((barber) => {
                    const isSelected = activeBarber?.id === barber.id;
                    return (
                      <button
                        key={barber.id}
                        type="button"
                        onClick={() => setSelectedBarberId(barber.id ?? null)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition ${
                          isSelected
                            ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                            : 'border-border bg-elevated text-muted hover:text-primary'
                        }`}
                      >
                        {barber.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
              {barberServices.map((svc) => (
                <div
                  key={svc.id}
                  className="flex min-h-[132px] flex-col justify-between rounded-2xl border border-border bg-elevated p-3.5 transition hover:border-brand-orange sm:min-h-[144px] sm:p-4"
                >
                  <button
                    type="button"
                    onClick={() => setAssignMode({ kind: 'catalog', item: svc })}
                    className="flex w-full flex-col text-right"
                  >
                    <div className="flex w-full items-start justify-between gap-2">
                      <span className="text-base font-extrabold text-primary">
                        {svc.name}
                      </span>
                      <Scissors className="h-4 w-4 shrink-0 text-brand-orange" />
                    </div>
                    <div className="font-mono tabular-nums mt-2.5 text-xl font-extrabold text-brand-orange">
                      {svc.price} ج.م
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleInstantWalkIn(svc)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-status-success/40 bg-status-success/10 py-2.5 text-xs font-extrabold text-status-success transition hover:bg-status-success hover:text-white active:scale-95"
                  >
                    <Banknote className="h-4 w-4" />
                    <span>💵 فوري</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Drinks & Buffet Panel with 1-Tap Instant Cash Button */}
          <div
            className={`rounded-3xl border border-border bg-surface p-4 sm:p-5 ${
              mobileCatalogTab === 'drink' ? 'block' : 'hidden xl:block'
            }`}
          >
            <div className="mb-4 flex items-center gap-2">
              <Coffee className="h-5 w-5 text-brand-gold" />
              <h3 className="text-base font-extrabold text-primary">
                المشاريب والبوفيه
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
              {(() => {
                const reservedStockMap = getReservedStockMap(activeTabs);
                return drinkItems.map((drink) => {
                const availableStock = getAvailableDrinkStock(
                  drink,
                  reservedStockMap,
                );
                const isOutOfStock =
                  availableStock !== null && availableStock <= 0;
                const isLowStock =
                  availableStock !== null &&
                  availableStock > 0 &&
                  availableStock <= drink.lowStockThreshold;

                return (
                  <div
                    key={drink.id}
                    className={`flex min-h-[132px] flex-col justify-between rounded-2xl border p-3.5 transition sm:min-h-[144px] sm:p-4 ${
                      isOutOfStock
                        ? 'border-border/50 bg-elevated/40 opacity-50'
                        : 'border-border bg-elevated hover:border-brand-gold'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() =>
                        setAssignMode({ kind: 'catalog', item: drink })
                      }
                      className="flex w-full flex-col text-right disabled:cursor-not-allowed"
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span className="text-base font-extrabold text-primary">
                          {drink.name}
                        </span>
                        {availableStock !== null && (
                          <span
                            className={`font-mono tabular-nums shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                              isOutOfStock
                                ? 'bg-status-danger/20 text-status-danger'
                                : isLowStock
                                  ? 'bg-status-warning/20 text-status-warning'
                                  : 'bg-surface text-muted'
                            }`}
                          >
                            {isOutOfStock ? 'نفذت الكمية' : availableStock}
                          </span>
                        )}
                      </div>
                      <div className="font-mono tabular-nums mt-2.5 text-xl font-extrabold text-brand-gold">
                        {drink.price} ج.م
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => void handleInstantWalkIn(drink)}
                      className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-status-success/40 bg-status-success/10 py-2.5 text-xs font-extrabold text-status-success transition hover:bg-status-success hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Banknote className="h-4 w-4" />
                      <span>💵 فوري</span>
                    </button>
                  </div>
                );
              });
              })()}
            </div>
          </div>
        </div>
      </section>

      {/* D. Quick Guide Tip Banner */}
      <button
        type="button"
        onClick={() => setShowGuideModal(true)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-brand-gold/35 bg-brand-gold/10 px-4 py-3 text-right transition hover:border-brand-gold hover:bg-brand-gold/15"
      >
        <div className="flex items-center gap-2.5">
          <Lightbulb className="h-5 w-5 shrink-0 text-brand-gold" />
          <div>
            <div className="text-xs font-extrabold text-primary sm:text-sm">
              💡 إزاي تسجل زبون (لعب بلايستيشن + شرب حاجة + قعد يحلق)؟
            </div>
            <div className="text-[11px] text-muted">
              اضغط هنا لمشاهدة الشرح المصوّر خطوة بخطوة
            </div>
          </div>
        </div>
        <span className="shrink-0 rounded-xl bg-brand-gold px-3 py-1.5 text-xs font-extrabold text-[#121214]">
          عرض الصور
        </span>
      </button>

      {/* E. Floating Quick Expense / Advance Button */}
      <button
        type="button"
        onClick={() => setShowExpenseModal(true)}
        className="fixed bottom-[76px] left-3.5 z-30 inline-flex items-center gap-2 rounded-full bg-brand-gold px-4 py-3 text-xs font-extrabold text-[#121214] shadow-neon-gold transition hover:scale-105 active:scale-95 sm:px-5 sm:py-3.5 sm:text-sm md:bottom-6 md:left-6 md:px-6 md:py-4 md:text-base"
      >
        <Plus className="h-4 w-4 stroke-[3] sm:h-5 sm:w-5" />
        <Receipt className="h-4 w-4 sm:h-5 sm:w-5" />
        <span>مصروف / سلفة</span>
      </button>

      {/* Modals */}
      {quickStartDevice && (
        <QuickStartModal
          device={quickStartDevice}
          onClose={() => setQuickStartDevice(null)}
          onStarted={showToast}
        />
      )}

      {selectedTab && (
        <SessionModal
          tab={selectedTab}
          devices={devices}
          activeTabs={activeTabs}
          onClose={() => setSelectedTabId(null)}
          onSuccess={showToast}
        />
      )}

      {assignMode && (
        <QuickCatalogAssignModal
          mode={assignMode}
          barbers={barbers}
          preselectedBarber={activeBarber}
          barberServices={barberServices}
          activeTabs={activeTabs}
          devices={devices}
          onClose={() => setAssignMode(null)}
          onSuccess={showToast}
          onOpenNewTab={(tabId) => setSelectedTabId(tabId)}
        />
      )}

      {showExpenseModal && (
        <QuickExpenseModal
          onClose={() => setShowExpenseModal(false)}
          onRecorded={showToast}
        />
      )}

      {showQueueModal && (
        <QuickQueueModal
          barbers={barbers}
          onClose={() => setShowQueueModal(false)}
          onBooked={showToast}
        />
      )}

      {showGuideModal && (
        <GuideTipsModal onClose={() => setShowGuideModal(false)} />
      )}
    </div>
  );
}
