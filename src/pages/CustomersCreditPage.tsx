import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Banknote,
  BookOpen,
  Phone,
  Scissors,
  Search,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import {
  getCustomerSummaries,
  settleCustomerCredit,
  type CustomerSummary,
} from '../services/customerLedgerService';

export function CustomersCreditPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'credit'>('all');
  const [settleTarget, setSettleTarget] = useState<CustomerSummary | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const customers = useLiveQuery(() => getCustomerSummaries(), []) ?? [];

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (filterMode === 'credit' && c.unpaidCreditTotal <= 0) {
        return false;
      }
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [customers, filterMode, searchQuery]);

  const handleSettle = async (method: 'cash' | 'wallet') => {
    if (!settleTarget) return;
    setBusy(true);
    try {
      const res = await settleCustomerCredit(
        settleTarget.creditOrderIds,
        method,
      );
      setSettleTarget(null);
      setToast(
        `تم تحصيل ${res.settledAmount} ج.م آجل من ${settleTarget.customerName} (${method === 'cash' ? 'كاش' : 'محفظة'})`,
      );
      setTimeout(() => setToast(null), 3200);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {toast && (
        <div className="fixed inset-x-3 top-16 z-40 rounded-2xl border border-status-success/50 bg-surface/95 px-4 py-3 text-center text-xs font-extrabold text-status-success shadow-neon-emerald backdrop-blur-md md:inset-x-auto md:bottom-6 md:left-6 md:top-auto md:text-right">
          {toast}
        </div>
      )}

      {/* Search & Filter Bar */}
      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث باسم العميل أو رقم الموبايل..."
            className="w-full rounded-xl border border-border bg-elevated py-2.5 pl-3 pr-9 text-sm font-semibold text-primary focus:border-brand-orange focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold transition ${
              filterMode === 'all'
                ? 'border-brand-orange bg-brand-orange text-white shadow-neon-orange'
                : 'border-border bg-elevated text-muted hover:text-primary'
            }`}
          >
            الكل ({customers.length})
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('credit')}
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold transition ${
              filterMode === 'credit'
                ? 'border-status-danger bg-status-danger text-white'
                : 'border-border bg-elevated text-muted hover:text-primary'
            }`}
          >
            عليهم آجل ({customers.filter((c) => c.unpaidCreditTotal > 0).length})
          </button>
        </div>
      </section>

      {/* Customer Cards */}
      {filteredCustomers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
          <Users className="mb-2 h-8 w-8 text-muted" />
          <p className="text-sm font-bold text-primary">
            لا توجد بيانات عملاء مطابقة
          </p>
          <p className="mt-1 text-xs text-muted">
            تظهر بطاقات العملاء والمديونيات تلقائياً بعد تقفيل الفواتير.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCustomers.map((customer) => {
            const hasCredit = customer.unpaidCreditTotal > 0;
            return (
              <div
                key={customer.key}
                className={`flex min-h-[210px] flex-col justify-between rounded-3xl border bg-surface p-5 transition ${
                  hasCredit
                    ? 'border-brand-orange/60 shadow-neon-orange'
                    : 'border-border'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-extrabold text-primary">
                        {customer.customerName}
                      </h3>
                      {customer.customerPhone && (
                        <div
                          className="font-mono tabular-nums mt-1 flex items-center gap-1.5 text-sm text-muted"
                          dir="ltr"
                        >
                          <Phone className="h-3.5 w-3.5 text-brand-orange" />
                          <span>{customer.customerPhone}</span>
                        </div>
                      )}
                    </div>

                    {hasCredit && (
                      <span className="rounded-full bg-status-danger/15 px-3 py-1 text-xs font-extrabold text-status-danger">
                        عليه آجل
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-border bg-elevated p-3 text-center text-xs">
                    <div>
                      <div className="text-[11px] text-muted">الزيارات</div>
                      <div className="font-mono tabular-nums mt-0.5 text-base font-extrabold text-primary">
                        {customer.visitsCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted">الإنفاق</div>
                      <div className="font-mono tabular-nums mt-0.5 text-base font-extrabold text-brand-gold">
                        {customer.totalSpent} ج.م
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-muted">الآجل</div>
                      <div
                        className={`font-mono tabular-nums mt-0.5 text-base font-extrabold ${
                          hasCredit ? 'text-status-danger' : 'text-status-success'
                        }`}
                      >
                        {customer.unpaidCreditTotal} ج.م
                      </div>
                    </div>
                  </div>

                  {customer.favoriteBarber && (
                    <div className="flex items-center gap-1.5 text-xs text-muted">
                      <Scissors className="h-3.5 w-3.5 text-brand-orange" />
                      <span>
                        الحلاق المفضل:{' '}
                        <strong className="text-primary">
                          {customer.favoriteBarber}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>

                {hasCredit && (
                  <button
                    type="button"
                    onClick={() => setSettleTarget(customer)}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-orange py-3 text-sm font-extrabold text-white shadow-neon-orange transition hover:opacity-95 active:scale-95"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>
                      سداد الآجل ({customer.unpaidCreditTotal} ج.م)
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Settle Credit Modal */}
      {settleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setSettleTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border border-border bg-surface p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="text-base font-extrabold text-primary">
                  تحصيل حساب آجل — {settleTarget.customerName}
                </h3>
                <p className="font-mono tabular-nums text-xs font-bold text-brand-orange">
                  المبلغ المستحق: {settleTarget.unpaidCreditTotal} ج.م
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="rounded-xl border border-border bg-elevated p-2 text-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 text-xs text-muted">
              سيتم تحديث حالة الفواتير الآجلة وإضافتها لإيرادات الدرج أو المحفظة بتاريخ اليوم:
            </p>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSettle('cash')}
                className="flex flex-col items-center gap-2 rounded-2xl border border-status-success/50 bg-status-success/15 p-4 text-sm font-extrabold text-status-success transition hover:bg-status-success/25"
              >
                <Banknote className="h-6 w-6" />
                <span>تحصيل كاش</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSettle('wallet')}
                className="flex flex-col items-center gap-2 rounded-2xl border border-brand-gold/50 bg-brand-gold/15 p-4 text-sm font-extrabold text-brand-gold transition hover:bg-brand-gold/25"
              >
                <Smartphone className="h-6 w-6" />
                <span>تحصيل محفظة</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
