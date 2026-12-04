import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Clock, Phone, Scissors, User, UserCheck, X } from 'lucide-react';
import type { Barber } from '../db/types';
import {
  filterCustomerSuggestions,
  getCustomerSuggestions,
} from '../services/customerLedgerService';
import { bookBarberQueueReservation } from '../services/timerBillingService';

interface QuickQueueModalProps {
  barbers: Barber[];
  onClose: () => void;
  onBooked: (message: string) => void;
}

const NOTE_PRESETS = ['مشوار وراجع', 'في القهوة', 'قريب وهيجي', 'حلاقة + دقن'] as const;

export function QuickQueueModal({
  barbers,
  onClose,
  onBooked,
}: QuickQueueModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [preferredBarberId, setPreferredBarberId] = useState<number | null>(
    null,
  );
  const [queueNote, setQueueNote] = useState('مشوار وراجع');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestions = useLiveQuery(() => getCustomerSuggestions(), []) ?? [];
  const filteredSuggestions = filterCustomerSuggestions(
    suggestions,
    customerPhone.trim() || customerName.trim(),
    5,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const selectedBarber = barbers.find((b) => b.id === preferredBarberId);
      const res = await bookBarberQueueReservation({
        customerName,
        customerPhone,
        preferredBarberId: selectedBarber?.id ?? null,
        preferredBarberName: selectedBarber?.name ?? null,
        queueNote,
      });

      onBooked(`تم حجز دور في طابور الحلاقة لـ ${res.customerName}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حجز الدور');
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
              <Scissors className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-primary">
                حجز دور حلاقة (بدون جهاز)
              </h3>
              <p className="text-xs text-muted">
                للزباين اللي بتحجز دورها وتمشي لحد ما تتصل بيها
              </p>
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
          {/* Customer Name & Phone */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-muted">
                  <User className="h-3.5 w-3.5 text-brand-orange" />
                  <span>اسم الزبون *</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="مثال: أحمد..."
                  className="w-full rounded-xl border border-border bg-elevated px-3.5 py-2.5 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-muted">
                  <Phone className="h-3.5 w-3.5 text-brand-gold" />
                  <span>رقم الموبايل (عشان تكلمه)</span>
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="01xxxxxxxxx أو آخر 4 أرقام"
                  className="font-mono tabular-nums w-full rounded-xl border border-border bg-elevated px-3.5 py-2.5 text-left text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
                />
              </div>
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

          {/* Preferred Barber */}
          {barbers.length > 0 && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
                <UserCheck className="h-3.5 w-3.5 text-brand-orange" />
                <span>الحلاق المطلوب</span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPreferredBarberId(null)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                    preferredBarberId === null
                      ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                      : 'border-border bg-elevated text-muted hover:text-primary'
                  }`}
                >
                  أي حلاق متاح
                </button>
                {barbers.map((barber) => {
                  const selected = preferredBarberId === barber.id;
                  return (
                    <button
                      key={barber.id}
                      type="button"
                      onClick={() => setPreferredBarberId(barber.id ?? null)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                        selected
                          ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                          : 'border-border bg-elevated text-primary hover:border-brand-orange/60'
                      }`}
                    >
                      {barber.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Note Presets */}
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-muted">
              <Clock className="h-3.5 w-3.5 text-brand-gold" />
              <span>ملاحظة سريعة</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {NOTE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQueueNote(preset)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    queueNote === preset
                      ? 'border-brand-gold bg-brand-gold/20 text-brand-gold'
                      : 'border-border bg-elevated text-muted hover:text-primary'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={queueNote}
              onChange={(e) => setQueueNote(e.target.value)}
              placeholder="ملاحظة إضافية (اختياري)..."
              className="w-full rounded-xl border border-border bg-elevated px-3 py-2 text-xs font-semibold text-primary focus:border-brand-orange focus:outline-none"
            />
          </div>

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
            {submitting ? 'جاري الحجز...' : 'تأكيد حجز الدور'}
          </button>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : modal;
}
