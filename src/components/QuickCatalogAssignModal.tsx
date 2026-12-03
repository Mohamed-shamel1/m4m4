import { useState } from 'react';
import {
  Banknote,
  Coffee,
  Gamepad2,
  Scissors,
  UserCheck,
  X,
} from 'lucide-react';
import type { ActiveTab, Barber, CatalogItem, Device } from '../db/types';
import {
  addItemToTab,
  assignBarberFromQueue,
  createWalkInCashOrder,
} from '../services/timerBillingService';

export type QuickAssignMode =
  | { kind: 'catalog'; item: CatalogItem }
  | { kind: 'queue'; tab: ActiveTab; deviceName?: string };

interface QuickCatalogAssignModalProps {
  mode: QuickAssignMode;
  barbers: Barber[];
  preselectedBarber?: Barber | null;
  barberServices: CatalogItem[];
  activeTabs: ActiveTab[];
  devices: Device[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function QuickCatalogAssignModal({
  mode,
  barbers,
  preselectedBarber,
  barberServices,
  activeTabs,
  devices,
  onClose,
  onSuccess,
}: QuickCatalogAssignModalProps) {
  const [selectedBarber, setSelectedBarber] = useState<Barber | null>(
    preselectedBarber ?? (barbers.length === 1 ? barbers[0] : null),
  );
  const [selectedService, setSelectedService] = useState<CatalogItem | null>(
    mode.kind === 'catalog'
      ? mode.item
      : barberServices.length === 1
        ? barberServices[0]
        : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deviceMap = new Map(devices.map((d) => [d.id, d.name]));

  const needsBarberStep =
    mode.kind === 'queue' ||
    (mode.kind === 'catalog' && mode.item.category === 'barber');

  const handleAssignToTab = async (tab: ActiveTab) => {
    if (!tab.id || !selectedService) return;
    if (needsBarberStep && !selectedBarber) {
      setError('اختر الحلاق أولاً');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (mode.kind === 'queue') {
        await assignBarberFromQueue(tab.id, selectedService, selectedBarber!);
        onSuccess(
          `تم إدخال ${tab.customerName} على كرسي ${selectedBarber!.name} (${selectedService.name})`,
        );
      } else {
        await addItemToTab(
          tab.id,
          selectedService,
          selectedBarber ?? undefined,
        );
        const targetLabel =
          tab.deviceId !== null && deviceMap.get(tab.deviceId)
            ? `${deviceMap.get(tab.deviceId)} (${tab.customerName})`
            : tab.customerName;
        onSuccess(`تمت إضافة ${selectedService.name} إلى ${targetLabel}`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذرت الإضافة');
    } finally {
      setBusy(false);
    }
  };

  const handleWalkInCash = async () => {
    if (!selectedService) return;
    if (needsBarberStep && !selectedBarber) {
      setError('اختر الحلاق أولاً');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await createWalkInCashOrder({
        catalogItem: selectedService,
        barber: selectedBarber ?? undefined,
      });
      onSuccess(
        `تم تحصيل ${selectedService.name} نقدي طيار (${selectedService.price} ج.م)`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل البيع السريع');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-surface p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-orange/15 text-brand-orange">
              {mode.kind === 'queue' || mode.item.category === 'barber' ? (
                <Scissors className="h-5 w-5" />
              ) : (
                <Coffee className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-primary">
                {mode.kind === 'queue'
                  ? `دخّله الكرسي — ${mode.tab.customerName}`
                  : mode.item.name}
              </h3>
              <p className="font-mono tabular-nums text-xs font-bold text-brand-gold">
                {mode.kind === 'queue'
                  ? mode.deviceName || 'منتظر في الطابور'
                  : `${mode.item.price} ج.م`}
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

        <div className="space-y-4">
          {/* Step 1: Select Barber (for Barber Services or Queue) */}
          {needsBarberStep && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                <UserCheck className="h-3.5 w-3.5 text-brand-orange" />
                <span>1. اختر الحلاق</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {barbers.map((barber) => {
                  const active = selectedBarber?.id === barber.id;
                  return (
                    <button
                      key={barber.id}
                      type="button"
                      onClick={() => setSelectedBarber(barber)}
                      className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${
                        active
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

          {/* For Queue Mode: Select Barber Service */}
          {mode.kind === 'queue' && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                <Scissors className="h-3.5 w-3.5 text-brand-gold" />
                <span>2. اختر خدمة الحلاقة</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {barberServices.map((svc) => {
                  const active = selectedService?.id === svc.id;
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => setSelectedService(svc)}
                      className={`rounded-xl border p-2.5 text-right transition ${
                        active
                          ? 'border-brand-gold bg-brand-gold/15 text-primary shadow-neon-gold'
                          : 'border-border bg-elevated text-primary hover:border-brand-gold/50'
                      }`}
                    >
                      <div className="text-xs font-bold">{svc.name}</div>
                      <div className="font-mono tabular-nums mt-0.5 text-xs font-extrabold text-brand-gold">
                        {svc.price} ج.م
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busy || !selectedBarber || !selectedService}
                onClick={() => handleAssignToTab(mode.tab)}
                className="mt-2 w-full rounded-2xl bg-status-success py-3.5 text-sm font-extrabold text-white shadow-neon-emerald transition hover:opacity-95 disabled:opacity-50"
              >
                {busy ? 'جاري التنفيذ...' : 'تأكيد دخول الكرسي وإضافة الحساب'}
              </button>
            </div>
          )}

          {/* Step 2 (Catalog Mode): Destination (Active PS Tab or Walk-in Cash) */}
          {mode.kind === 'catalog' && (
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-muted">
                {needsBarberStep ? '2. أضف إلى حساب:' : 'أضف إلى حساب:'}
              </div>

              {/* 1-Tap Walk-in Cash Sale */}
              <button
                type="button"
                disabled={busy || (needsBarberStep && !selectedBarber)}
                onClick={handleWalkInCash}
                className="flex w-full items-center justify-between rounded-2xl border border-status-success/50 bg-status-success/15 px-4 py-3.5 text-right transition hover:bg-status-success/25 disabled:opacity-50"
              >
                <span className="flex items-center gap-2.5">
                  <Banknote className="h-5 w-5 text-status-success" />
                  <span>
                    <span className="block text-sm font-extrabold text-primary">
                      زبون نقدي طيار (كاش فوري)
                    </span>
                    <span className="block text-[11px] text-muted">
                      تسجيل وتقفيل فاتورة كاش بضغطة واحدة
                    </span>
                  </span>
                </span>
                <span className="font-mono tabular-nums text-base font-extrabold text-status-success">
                  {mode.item.price} ج.م
                </span>
              </button>

              {/* Active PS Tabs */}
              {activeTabs.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeTabs.map((tab) => {
                    const devName =
                      tab.deviceId !== null ? deviceMap.get(tab.deviceId) : null;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        disabled={busy || (needsBarberStep && !selectedBarber)}
                        onClick={() => handleAssignToTab(tab)}
                        className="flex items-center justify-between rounded-xl border border-border bg-elevated px-3.5 py-3 text-right transition hover:border-brand-orange disabled:opacity-50"
                      >
                        <div className="flex items-center gap-2">
                          <Gamepad2 className="h-4 w-4 text-brand-orange" />
                          <div>
                            <div className="text-xs font-extrabold text-primary">
                              {devName || 'فاتورة مفتوحة'}
                            </div>
                            <div className="text-[11px] text-muted">
                              {tab.customerName}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-brand-orange">
                          + إضافة
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-status-danger/40 bg-status-danger/10 px-3 py-2 text-xs font-bold text-status-danger">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
