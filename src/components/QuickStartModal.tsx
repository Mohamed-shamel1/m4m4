import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Clock, Gamepad2, Scissors, User, X } from 'lucide-react';
import type { Device, PlayMode } from '../db/types';
import {
  filterCustomerSuggestions,
  getCustomerSuggestions,
} from '../services/customerLedgerService';
import { startPsSession } from '../services/timerBillingService';

interface QuickStartModalProps {
  device: Device;
  onClose: () => void;
  onStarted: (message: string) => void;
}

const DURATION_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: 'وقت مفتوح', value: null },
  { label: '30 د', value: 30 },
  { label: '60 د', value: 60 },
  { label: '90 د', value: 90 },
  { label: '120 د', value: 120 },
];

export function QuickStartModal({
  device,
  onClose,
  onStarted,
}: QuickStartModalProps) {
  const [mode, setMode] = useState<PlayMode>('single');
  const [targetDurationMin, setTargetDurationMin] = useState<number | null>(null);
  const [customMinutes, setCustomMinutes] = useState('');
  const [useCustomDuration, setUseCustomDuration] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [inBarberQueue, setInBarberQueue] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestions = useLiveQuery(() => getCustomerSuggestions(), []) ?? [];

  const searchQuery = customerPhone.trim() || customerName.trim();
  const filteredSuggestions = filterCustomerSuggestions(
    suggestions,
    searchQuery,
    5,
  );

  const hourlyRate = mode === 'single' ? device.singleRate : device.multiRate;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (device.id === undefined) return;
    setError(null);
    setSubmitting(true);

    try {
      const resolvedDuration = useCustomDuration
        ? Number(customMinutes) || null
        : targetDurationMin;

      await startPsSession({
        deviceId: device.id,
        mode,
        hourlyRate,
        targetDurationMin: resolvedDuration,
        customerName,
        customerPhone,
        inBarberQueue,
      });

      onStarted(`تم تشغيل ${device.name} (${mode === 'single' ? 'سنجل' : 'مالتي'})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر بدء الجلسة');
    } finally {
      setSubmitting(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange/15 text-brand-orange">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-num text-lg font-extrabold text-primary">
                بدء جلسة — {device.name}
              </h3>
              <p className="text-xs text-muted">اختر الوضع والمدة واضغط ابدأ</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border bg-elevated p-2 text-muted transition hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Play Mode Toggle */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('single')}
              className={`flex flex-col items-center rounded-2xl border p-3.5 transition ${
                mode === 'single'
                  ? 'border-brand-orange bg-brand-orange/15 text-primary shadow-neon-orange'
                  : 'border-border bg-elevated text-muted hover:text-primary'
              }`}
            >
              <span className="text-sm font-extrabold">سنجل (Single)</span>
              <span className="font-mono tabular-nums mt-1 text-xs font-bold text-brand-orange">
                {device.singleRate} ج.م / ساعة
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMode('multi')}
              className={`flex flex-col items-center rounded-2xl border p-3.5 transition ${
                mode === 'multi'
                  ? 'border-brand-gold bg-brand-gold/15 text-primary shadow-neon-gold'
                  : 'border-border bg-elevated text-muted hover:text-primary'
              }`}
            >
              <span className="text-sm font-extrabold">مالتي (Multi)</span>
              <span className="font-mono tabular-nums mt-1 text-xs font-bold text-brand-gold">
                {device.multiRate} ج.م / ساعة
              </span>
            </button>
          </div>

          {/* Duration Presets */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
              <Clock className="h-3.5 w-3.5 text-brand-orange" />
              <span>مدة الجلسة</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {DURATION_PRESETS.map((preset) => {
                const selected =
                  !useCustomDuration && targetDurationMin === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setUseCustomDuration(false);
                      setTargetDurationMin(preset.value);
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      selected
                        ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                        : 'border-border bg-elevated text-primary hover:border-brand-orange/50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setUseCustomDuration(true)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  useCustomDuration
                    ? 'border-brand-orange bg-brand-orange text-white'
                    : 'border-border bg-elevated text-primary hover:border-brand-orange/50'
                }`}
              >
                مدة مخصصة
              </button>
            </div>

            {useCustomDuration && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  placeholder="عدد الدقائق (مثال: 45)"
                  className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3 py-2 text-sm font-semibold text-primary focus:border-brand-orange focus:outline-none"
                />
                <span className="shrink-0 text-xs font-semibold text-muted">
                  دقيقة
                </span>
              </div>
            )}
          </div>

          {/* Optional Customer Info + Suggestions */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
              <User className="h-3.5 w-3.5 text-brand-gold" />
              <span>بيانات العميل (اختياري)</span>
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="اسم العميل..."
                className="rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-semibold text-primary focus:border-brand-orange focus:outline-none"
              />
              <input
                type="tel"
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="رقم الهاتف أو آخر 4 أرقام..."
                className="font-mono tabular-nums rounded-xl border border-border bg-elevated px-3 py-2.5 text-left text-sm font-semibold text-primary focus:border-brand-orange focus:outline-none"
              />
            </div>

            {filteredSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {filteredSuggestions.map((s) => (
                  <button
                    key={`${s.customerName}-${s.customerPhone}`}
                    type="button"
                    onClick={() => {
                      setCustomerName(s.customerName);
                      setCustomerPhone(s.customerPhone);
                    }}
                    className="rounded-lg border border-border bg-elevated px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-brand-gold hover:text-primary"
                  >
                    {s.customerName}
                    {s.customerPhone ? ` • ${s.customerPhone}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Barber Queue Toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-border bg-elevated px-3.5 py-3 transition hover:border-brand-orange/50">
            <span className="flex items-center gap-2 text-sm font-bold text-primary">
              <Scissors className="h-4 w-4 text-brand-orange" />
              <span>حجز دور في طابور الحلاقة</span>
            </span>
            <input
              type="checkbox"
              checked={inBarberQueue}
              onChange={(e) => setInBarberQueue(e.target.checked)}
              className="h-5 w-5 accent-[#FF5E1A]"
            />
          </label>

          {error && (
            <div className="rounded-xl border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs font-bold text-status-danger">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-brand-orange py-3.5 text-base font-extrabold text-white shadow-neon-orange transition hover:opacity-95 disabled:opacity-50"
          >
            {submitting
              ? 'جاري التشغيل...'
              : `ابدأ الجلسة الآن (${hourlyRate} ج.م/س)`}
          </button>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : modal;
}
