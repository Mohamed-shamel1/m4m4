import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Receipt, UserCheck, Wallet, X } from 'lucide-react';
import { db } from '../db/database';
import type { ExpenseLogType } from '../db/types';
import { recordExpenseOrAdvance } from '../services/expenseService';

interface QuickExpenseModalProps {
  onClose: () => void;
  onRecorded: (message: string) => void;
}

const AMOUNT_PRESETS = [10, 20, 50, 100, 200] as const;

const PRESET_CATEGORIES: Array<{
  label: string;
  defaultType: Exclude<ExpenseLogType, 'void_log'>;
}> = [
  { label: 'طلبات وبوفيه', defaultType: 'drawer_expense' },
  { label: 'خامات حلاقة', defaultType: 'drawer_expense' },
  { label: 'شحن كهرباء', defaultType: 'drawer_expense' },
  { label: 'سلفة صنايعي', defaultType: 'barber_advance' },
  { label: 'سلفة مسؤول الصالة', defaultType: 'cashier_advance' },
  { label: 'صيانة / أخرى', defaultType: 'drawer_expense' },
];

export function QuickExpenseModal({
  onClose,
  onRecorded,
}: QuickExpenseModalProps) {
  const barbers = useLiveQuery(
    () => db.barbers.filter((b) => b.isActive).toArray(),
    [],
  );
  const cashierNameSetting = useLiveQuery(
    () => db.settings.get('cashierName'),
    [],
  );
  const cashierName = String(cashierNameSetting?.value ?? 'يوسف');

  const [categoryLabel, setCategoryLabel] = useState('طلبات وبوفيه');
  const [sourceType, setSourceType] = useState<
    Exclude<ExpenseLogType, 'void_log'>
  >('drawer_expense');
  const [amount, setAmount] = useState('');
  const [barberId, setBarberId] = useState<string>('');
  const [customNote, setCustomNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isBarberAdvance = sourceType === 'barber_advance';
  const isCashierAdvance = sourceType === 'cashier_advance';

  const handleSelectPreset = (preset: (typeof PRESET_CATEGORIES)[number]) => {
    const resolvedLabel =
      preset.defaultType === 'cashier_advance'
        ? `سلفة ${cashierName}`
        : preset.label;
    setCategoryLabel(resolvedLabel);
    if (preset.defaultType === 'barber_advance') {
      setSourceType('barber_advance');
    } else if (preset.defaultType === 'cashier_advance') {
      setSourceType('cashier_advance');
    } else if (
      sourceType === 'barber_advance' ||
      sourceType === 'cashier_advance'
    ) {
      setSourceType('drawer_expense');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const numericAmount = Number(amount);
      const selectedBarber = barbers?.find((b) => String(b.id) === barberId);
      const finalNote = customNote.trim()
        ? `${categoryLabel} - ${customNote.trim()}`
        : isBarberAdvance && selectedBarber
          ? `سلفة: ${selectedBarber.name}`
          : isCashierAdvance
            ? `سلفة ${cashierName} (كاشير)`
            : categoryLabel;

      await recordExpenseOrAdvance({
        type: sourceType,
        amount: numericAmount,
        barberId: isBarberAdvance ? Number(barberId) : null,
        note: finalNote,
      });

      onRecorded(`تم تسجيل ${finalNote} (${numericAmount} ج.م)`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل المصروف');
    } finally {
      setSaving(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gold/15 text-brand-gold">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-primary">
                تسجيل مصروف أو سلفة سريعة
              </h3>
              <p className="text-xs text-muted">يُخصم تلقائياً من تقفيلة اليوم</p>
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
          {/* Preset Categories */}
          <div className="flex flex-wrap gap-2">
            {PRESET_CATEGORIES.map((preset) => {
              const displayLabel =
                preset.defaultType === 'cashier_advance'
                  ? `سلفة ${cashierName}`
                  : preset.label;
              const active = categoryLabel === displayLabel;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    active
                      ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                      : 'border-border bg-elevated text-primary hover:border-brand-orange/50'
                  }`}
                >
                  {displayLabel}
                </button>
              );
            })}
          </div>

          {/* Amount Input + 1-Tap Preset Chips */}
          <div className="space-y-2">
            <label className="mb-1.5 block text-xs font-bold text-muted">
              المبلغ (ج.م)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min={1}
              step="any"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="font-mono tabular-nums w-full rounded-2xl border border-border bg-elevated px-4 py-3 text-center text-2xl font-extrabold text-primary focus:border-brand-orange focus:outline-none"
            />
            <div className="grid grid-cols-5 gap-1.5" dir="ltr">
              {AMOUNT_PRESETS.map((preset) => {
                const isSelected = amount === String(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className={`font-mono tabular-nums rounded-xl border py-2 text-xs font-extrabold transition active:scale-95 ${
                      isSelected
                        ? 'border-brand-gold bg-brand-gold text-[#121214] shadow-neon-gold'
                        : 'border-border bg-elevated text-primary hover:border-brand-gold/60'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Source Toggle (unless barber/cashier advance) */}
          {isCashierAdvance ? (
            <div className="rounded-xl border border-brand-gold/40 bg-brand-gold/10 px-3.5 py-2.5 text-xs font-bold text-primary">
              تُخصم من عهدة الدرج كـ سلفة من راتب {cashierName} الشهري.
            </div>
          ) : !isBarberAdvance ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSourceType('drawer_expense')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
                  sourceType === 'drawer_expense'
                    ? 'border-brand-orange bg-brand-orange/15 text-primary'
                    : 'border-border bg-elevated text-muted'
                }`}
              >
                <Wallet className="h-4 w-4 text-brand-orange" />
                <span>من الدرج</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceType('pocket_expense')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-bold transition ${
                  sourceType === 'pocket_expense'
                    ? 'border-brand-gold bg-brand-gold/15 text-primary'
                    : 'border-border bg-elevated text-muted'
                }`}
              >
                <Wallet className="h-4 w-4 text-brand-gold" />
                <span>من جيبي</span>
              </button>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-muted">
                <UserCheck className="h-3.5 w-3.5 text-brand-gold" />
                <span>اختر الحلاق / الصنايعي (تُخصم من الدرج وحسابه)</span>
              </label>
              <select
                value={barberId}
                onChange={(e) => setBarberId(e.target.value)}
                required
                className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm font-bold text-primary focus:border-brand-orange focus:outline-none"
              >
                <option value="">-- اختر الحلاق --</option>
                {barbers?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Optional Note */}
          <input
            type="text"
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="ملاحظة إضافية (اختياري)..."
            className="w-full rounded-xl border border-border bg-elevated px-3 py-2.5 text-sm text-primary focus:border-brand-orange focus:outline-none"
          />

          {error && (
            <div className="rounded-xl border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs font-bold text-status-danger">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-2xl bg-brand-gold py-3.5 text-sm font-extrabold text-[#121214] shadow-neon-gold transition hover:opacity-95 disabled:opacity-50"
          >
            {saving ? 'جاري الحفظ...' : 'حفظ المصروف'}
          </button>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : modal;
}
