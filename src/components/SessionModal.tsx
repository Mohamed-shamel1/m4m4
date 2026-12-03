import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRightLeft,
  Banknote,
  BookOpen,
  CheckCircle2,
  Coffee,
  Minus,
  Pause,
  Play,
  Plus,
  Scissors,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ActiveTab, Device, PaymentMethod } from '../db/types';
import {
  filterCustomerSuggestions,
  getCustomerSuggestions,
} from '../services/customerLedgerService';
import {
  calculateMagicRounding,
  calculateSegmentBreakdowns,
  calculateTabTotals,
  checkoutTab,
  formatDurationHMS,
  getLineItemTotal,
  removeTabItem,
  switchPlayMode,
  toggleBarberQueue,
  togglePauseSession,
  transferDevice,
  updateTabItemQty,
  voidActiveTab,
} from '../services/timerBillingService';

interface SessionModalProps {
  tab: ActiveTab;
  devices: Device[];
  activeTabs: ActiveTab[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function SessionModal({
  tab,
  devices,
  activeTabs,
  onClose,
  onSuccess,
}: SessionModalProps) {
  const [now, setNow] = useState<number>(() => Date.now());
  const [showTransfer, setShowTransfer] = useState(false);
  const [showVoidConfirm, setShowVoidConfirm] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [useMagicRounding, setUseMagicRounding] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const isGenericPsName =
    tab.customerName?.startsWith('زبون ') && !tab.customerPhone;
  const [creditName, setCreditName] = useState(
    isGenericPsName ? '' : tab.customerName || '',
  );
  const [creditPhone, setCreditPhone] = useState(tab.customerPhone || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestions = useLiveQuery(() => getCustomerSuggestions(), []) ?? [];
  const filteredCreditSuggestions = filterCustomerSuggestions(
    suggestions,
    creditPhone.trim() || creditName.trim(),
    5,
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (tab.id === undefined) return null;
  const tabId = tab.id;

  const currentDevice = devices.find((d) => d.id === tab.deviceId);
  const occupiedDeviceIds = new Set(
    activeTabs.filter((t) => t.id !== tabId && t.deviceId !== null).map((t) => t.deviceId),
  );
  const freeDevices = devices.filter(
    (d) => d.isActive && d.id !== undefined && !occupiedDeviceIds.has(d.id) && d.id !== tab.deviceId,
  );

  const totals = calculateTabTotals(tab, now);
  const segments = calculateSegmentBreakdowns(tab, now);
  const rounding = calculateMagicRounding(totals.rawTotal);
  const finalPaid = useMagicRounding ? rounding.roundedTotal : totals.rawTotal;
  const roundingDiff = useMagicRounding ? rounding.roundingDiff : 0;

  const isPaused = tab.pausedAt !== null && tab.pausedAt !== undefined;
  const currentMode = totals.ps.currentMode;

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchMode = () => {
    if (!currentDevice || !currentMode) return;
    const nextMode = currentMode === 'single' ? 'multi' : 'single';
    const nextRate =
      nextMode === 'single' ? currentDevice.singleRate : currentDevice.multiRate;
    void runAction(async () => {
      await switchPlayMode(tabId, nextMode, nextRate);
    });
  };

  const handleTogglePause = () => {
    void runAction(async () => {
      await togglePauseSession(tabId);
    });
  };

  const handleTransfer = (targetDevice: Device) => {
    if (targetDevice.id === undefined) return;
    void runAction(async () => {
      await transferDevice(tabId, targetDevice.id!);
      setShowTransfer(false);
      onSuccess(`تم نقل الجلسة إلى ${targetDevice.name}`);
    });
  };

  const handleToggleQueue = () => {
    void runAction(async () => {
      await toggleBarberQueue(tabId, !tab.inBarberQueue);
    });
  };

  const handleVoid = () => {
    void runAction(async () => {
      const res = await voidActiveTab(tabId, voidReason);
      onSuccess(
        res.voidLogged
          ? 'تم إلغاء الجلسة وتسجيلها في سجل مراقبة المالك (> 10 دقائق)'
          : 'تم إلغاء الجلسة بنجاح',
      );
      onClose();
    });
  };

  const handleCheckout = () => {
    if (paymentMethod === 'credit') {
      if (!creditName.trim() || !creditPhone.trim()) {
        setError('يرجى إدخال اسم العميل ورقم الهاتف لحفظ الفاتورة الآجل');
        return;
      }
    }

    void runAction(async () => {
      const order = await checkoutTab(
        tabId,
        paymentMethod,
        finalPaid,
        roundingDiff,
        undefined,
        paymentMethod === 'credit'
          ? {
              customerName: creditName.trim(),
              customerPhone: creditPhone.trim(),
            }
          : undefined,
      );
      onSuccess(
        `تم تقفيل فاتورة ${order.customerName} بإجمالي ${order.finalPaid} ج.م`,
      );
      onClose();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-num text-lg font-extrabold text-primary">
                {currentDevice ? currentDevice.name : 'فاتورة مفتوحة'} —{' '}
                {tab.customerName}
              </h3>
              {isPaused && (
                <span className="rounded-full bg-status-warning/20 px-2.5 py-0.5 text-[11px] font-extrabold text-status-warning">
                  متوقف مؤقتاً
                </span>
              )}
            </div>
            <p className="font-mono tabular-nums text-xs text-muted">
              {formatDurationHMS(totals.ps.totalSeconds)} •{' '}
              {totals.ps.totalMinutes} دقيقة لعب
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border bg-elevated p-2 text-muted transition hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {isPaused && (
            <div className="flex items-center justify-between rounded-2xl border border-status-warning/50 bg-status-warning/15 px-4 py-2.5 text-xs font-bold text-status-warning">
              <span>العداد متوقف مؤقتاً ولا يتم احتساب وقت حالياً</span>
              <button
                type="button"
                onClick={handleTogglePause}
                className="rounded-lg bg-status-warning px-3 py-1 text-[#121214]"
              >
                استكمال الآن
              </button>
            </div>
          )}

          {/* Session Command Center */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {currentDevice && currentMode && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSwitchMode}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-elevated p-2.5 text-xs font-bold text-primary transition hover:border-brand-orange"
              >
                <ArrowRightLeft className="h-4 w-4 text-brand-orange" />
                <span>
                  {currentMode === 'single' ? 'تحويل لمالتي' : 'تحويل لسنجل'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleTogglePause}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-bold transition ${
                isPaused
                  ? 'border-status-success/60 bg-status-success/15 text-status-success'
                  : 'border-border bg-elevated text-primary hover:border-brand-gold'
              }`}
            >
              {isPaused ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4 text-brand-gold" />
              )}
              <span>{isPaused ? 'استكمال' : 'إيقاف مؤقت'}</span>
            </button>

            <button
              type="button"
              disabled={busy || freeDevices.length === 0}
              onClick={() => setShowTransfer((v) => !v)}
              className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-elevated p-2.5 text-xs font-bold text-primary transition hover:border-brand-orange disabled:opacity-40"
            >
              <ArrowRightLeft className="h-4 w-4 text-brand-gold" />
              <span>نقل جهاز</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleToggleQueue}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-xs font-bold transition ${
                tab.inBarberQueue
                  ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                  : 'border-border bg-elevated text-primary hover:border-brand-orange'
              }`}
            >
              <Scissors className="h-4 w-4" />
              <span>{tab.inBarberQueue ? 'في الطابور' : 'طابور الحلاقة'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => setShowVoidConfirm((v) => !v)}
              className="col-span-2 flex flex-col items-center justify-center gap-1 rounded-2xl border border-status-danger/40 bg-status-danger/10 p-2.5 text-xs font-bold text-status-danger transition hover:bg-status-danger/20 sm:col-span-1"
            >
              <Trash2 className="h-4 w-4" />
              <span>إلغاء الجلسة</span>
            </button>
          </div>

          {/* Transfer Device Picker */}
          {showTransfer && (
            <div className="rounded-2xl border border-brand-gold/40 bg-elevated p-3">
              <div className="mb-2 text-xs font-bold text-brand-gold">
                اختر الجهاز المتاح للنقل فوراً:
              </div>
              <div className="flex flex-wrap gap-2">
                {freeDevices.map((dev) => (
                  <button
                    key={dev.id}
                    type="button"
                    onClick={() => handleTransfer(dev)}
                    className="font-num rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-bold text-primary hover:border-brand-orange"
                  >
                    {dev.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Void Confirmation */}
          {showVoidConfirm && (
            <div className="space-y-2.5 rounded-2xl border border-status-danger/50 bg-status-danger/10 p-3.5">
              <div className="flex items-start gap-2 text-xs font-bold text-status-danger">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {totals.ps.totalMinutes >= 10
                    ? `تنبيه: الجلسة تجاوزت 10 دقائق (${totals.ps.totalMinutes} د) وسيتم تسجيلها في سجل مراقبة المالك.`
                    : 'تأكيد إلغاء الجلسة بدون تحصيل؟'}
                </span>
              </div>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="سبب الإلغاء (مثال: تجربة / مشكلة فنية)..."
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-primary focus:border-status-danger focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleVoid}
                  className="rounded-xl bg-status-danger px-4 py-2 text-xs font-bold text-white"
                >
                  تأكيد الإلغاء النهائي
                </button>
                <button
                  type="button"
                  onClick={() => setShowVoidConfirm(false)}
                  className="rounded-xl border border-border bg-surface px-4 py-2 text-xs font-bold text-muted"
                >
                  تراجع
                </button>
              </div>
            </div>
          )}

          {/* Itemized Live Receipt */}
          <div className="space-y-3 rounded-2xl border border-border bg-elevated p-4">
            <h4 className="text-xs font-extrabold text-muted">
              تفاصيل الفاتورة المباشرة
            </h4>

            {/* PS Segments */}
            {segments.length > 0 && (
              <div className="space-y-1.5 border-b border-border pb-3">
                {segments.map((seg, idx) => (
                  <div
                    key={`${seg.startTime}-${idx}`}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="text-primary">
                      بلايستيشن ({seg.mode === 'single' ? 'سنجل' : 'مالتي'} •{' '}
                      <span className="font-mono tabular-nums">
                        {seg.hourlyRate}
                      </span>{' '}
                      ج.م/س) —{' '}
                      <span className="font-mono tabular-nums font-bold">
                        {seg.minutes}
                      </span>{' '}
                      دقيقة
                    </span>
                    <span className="font-mono tabular-nums font-bold text-primary">
                      {seg.cost} ج.م
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1 text-xs font-extrabold text-brand-orange">
                  <span>إجمالي اللعب</span>
                  <span className="font-mono tabular-nums">
                    {totals.ps.rawCost} ج.م
                  </span>
                </div>
              </div>
            )}

            {/* Barber & Drink Items */}
            {tab.items.length === 0 ? (
              <p className="text-xs text-muted">
                لا توجد خدمات حلاقة أو مشروبات مضافة بعد.
              </p>
            ) : (
              <div className="space-y-2">
                {tab.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      {item.category === 'barber' ? (
                        <Scissors className="h-3.5 w-3.5 text-brand-orange" />
                      ) : (
                        <Coffee className="h-3.5 w-3.5 text-brand-gold" />
                      )}
                      <div>
                        <div className="text-xs font-bold text-primary">
                          {item.name}
                        </div>
                        {item.barberName && (
                          <div className="text-[11px] text-muted">
                            الحلاق: {item.barberName}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 rounded-lg border border-border bg-elevated px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              updateTabItemQty(tabId, item.id, -1).then(
                                () => undefined,
                              ),
                            )
                          }
                          className="p-1 text-muted hover:text-primary"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="font-mono tabular-nums min-w-[1.25rem] text-center text-xs font-bold text-primary">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(() =>
                              updateTabItemQty(tabId, item.id, 1).then(
                                () => undefined,
                              ),
                            )
                          }
                          className="p-1 text-muted hover:text-primary"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <span className="font-mono tabular-nums min-w-[3.5rem] text-left text-xs font-extrabold text-primary">
                        {getLineItemTotal(item.price, item.qty)} ج.م
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          void runAction(() =>
                            removeTabItem(tabId, item.id).then(() => undefined),
                          )
                        }
                        className="p-1 text-status-danger/80 hover:text-status-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Magic Rounding & Payment Method */}
          <div className="space-y-3 rounded-2xl border border-brand-orange/30 bg-elevated p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-muted">
                  الإجمالي الفعلي:{' '}
                  <span className="font-mono tabular-nums font-bold text-primary">
                    {totals.rawTotal} ج.م
                  </span>
                </div>
                {useMagicRounding && (
                  <div className="text-[11px] font-bold text-brand-gold">
                    فرق التقريب:{' '}
                    <span className="font-mono tabular-nums" dir="ltr">
                      {roundingDiff >= 0 ? `+${roundingDiff}` : roundingDiff}
                    </span>{' '}
                    ج.م
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setUseMagicRounding((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                  useMagicRounding
                    ? 'border-brand-gold bg-brand-gold text-[#121214] shadow-neon-gold'
                    : 'border-brand-gold/50 bg-surface text-brand-gold hover:bg-brand-gold/10'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {useMagicRounding
                    ? 'إلغاء جبر الكسر'
                    : `جبر الكسر ← ${rounding.roundedTotal} ج.م`}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  paymentMethod === 'cash'
                    ? 'border-status-success bg-status-success/15 text-status-success'
                    : 'border-border bg-surface text-muted hover:text-primary'
                }`}
              >
                <Banknote className="h-4 w-4" />
                <span>كاش</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('wallet')}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  paymentMethod === 'wallet'
                    ? 'border-brand-gold bg-brand-gold/15 text-brand-gold'
                    : 'border-border bg-surface text-muted hover:text-primary'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                <span>محفظة / إنستا</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('credit')}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs font-extrabold transition ${
                  paymentMethod === 'credit'
                    ? 'border-brand-orange bg-brand-orange/15 text-brand-orange'
                    : 'border-border bg-surface text-muted hover:text-primary'
                }`}
              >
                <BookOpen className="h-4 w-4" />
                <span>آجل</span>
              </button>
            </div>

            {paymentMethod === 'credit' && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={creditName}
                    onChange={(e) => setCreditName(e.target.value)}
                    placeholder="اسم العميل للآجل *"
                    className="rounded-xl border border-brand-orange/50 bg-surface px-3 py-2 text-xs font-bold text-primary focus:outline-none"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={creditPhone}
                    onChange={(e) => setCreditPhone(e.target.value)}
                    placeholder="رقم الهاتف أو آخر 4 أرقام *"
                    className="font-mono tabular-nums rounded-xl border border-brand-orange/50 bg-surface px-3 py-2 text-left text-xs font-bold text-primary focus:outline-none"
                  />
                </div>
                {filteredCreditSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {filteredCreditSuggestions.map((s) => (
                      <button
                        key={`${s.customerName}-${s.customerPhone}`}
                        type="button"
                        onClick={() => {
                          setCreditName(s.customerName);
                          setCreditPhone(s.customerPhone);
                        }}
                        className="rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-brand-gold hover:text-primary"
                      >
                        {s.customerName}
                        {s.customerPhone ? ` • ${s.customerPhone}` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs font-bold text-status-danger">
              {error}
            </div>
          )}
        </div>

        {/* Sticky Checkout Footer */}
        <div className="border-t border-border bg-surface px-5 py-4">
          <button
            type="button"
            disabled={busy}
            onClick={handleCheckout}
            className="flex w-full items-center justify-between rounded-2xl bg-brand-orange px-5 py-3.5 text-white shadow-neon-orange transition hover:opacity-95 disabled:opacity-50"
          >
            <span className="flex items-center gap-2 text-base font-extrabold">
              <CheckCircle2 className="h-5 w-5" />
              <span>تحصيل وتقفيل الفاتورة</span>
            </span>
            <span className="font-mono tabular-nums text-xl font-extrabold">
              {finalPaid} ج.م
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
