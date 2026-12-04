import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Coffee,
  Gamepad2,
  Lightbulb,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';

interface GuideTipsModalProps {
  onClose: () => void;
}

export function GuideTipsModal({ onClose }: GuideTipsModalProps) {
  const modal = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gold/15 text-brand-gold">
              <Lightbulb className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-primary sm:text-lg">
                دليل التشغيل المصوّر — m4m4 POS
              </h3>
              <p className="text-xs text-muted">
                إزاي تسجل زبون (لعب بلايستيشن + شرب حاجة + قعد يحلق) في فاتورة واحدة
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

        {/* Scrollable Illustrated Steps */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Step 1 */}
          <div className="rounded-2xl border border-border bg-elevated p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="font-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-orange text-xs font-extrabold text-white">
                1
              </span>
              <h4 className="text-sm font-extrabold text-primary sm:text-base">
                أول ما يدخل يلعب بلايستيشن
              </h4>
            </div>

            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-2">
              <p className="text-xs leading-relaxed text-muted sm:text-sm">
                اضغط <strong className="text-brand-orange">▶ سنجل</strong> أو{' '}
                <strong className="text-brand-gold">▶ مالتي</strong> على كارت الجهاز
                عشان العداد يبدأ فوراً بضغطة واحدة.
                <br />
                أو اضغط <strong className="text-primary">⏱️ / اسم / طابور</strong> لو
                عايز تكتب اسمه وتحجزله دور في طابور الحلاقة بالمرة.
              </p>

              {/* Visual Card Illustration */}
              <svg
                viewBox="0 0 320 145"
                className="w-full rounded-2xl border border-border bg-[#121214]"
                aria-label="توضيح بدء جلسة البلايستيشن"
              >
                <rect x="8" y="8" width="304" height="129" rx="16" fill="#1C1C21" stroke="#2E2E36" />
                <text x="292" y="34" textAnchor="end" fill="#F8FAFC" fontSize="15" fontWeight="800" fontFamily="Cairo, sans-serif">PS5 #1</text>
                <rect x="20" y="18" width="52" height="22" rx="11" fill="#10B981" fillOpacity="0.18" />
                <text x="46" y="33" textAnchor="middle" fill="#10B981" fontSize="11" fontWeight="700" fontFamily="Cairo, sans-serif">متاح</text>
                <rect x="166" y="54" width="132" height="36" rx="10" fill="#FF5E1A" fillOpacity="0.18" stroke="#FF5E1A" strokeWidth="1.5" />
                <text x="232" y="77" textAnchor="middle" fill="#FF5E1A" fontSize="13" fontWeight="800" fontFamily="Cairo, sans-serif">▶ سنجل</text>
                <rect x="22" y="54" width="132" height="36" rx="10" fill="#F59E0B" fillOpacity="0.18" stroke="#F59E0B" strokeWidth="1.5" />
                <text x="88" y="77" textAnchor="middle" fill="#F59E0B" fontSize="13" fontWeight="800" fontFamily="Cairo, sans-serif">▶ مالتي</text>
                <rect x="22" y="98" width="276" height="28" rx="9" fill="#26262C" stroke="#2E2E36" />
                <text x="160" y="116" textAnchor="middle" fill="#94A3B8" fontSize="11" fontWeight="700" fontFamily="Cairo, sans-serif">⏱️ / اسم / طابور</text>
              </svg>
            </div>
          </div>

          {/* Step 2 */}
          <div className="rounded-2xl border border-border bg-elevated p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="font-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-gold text-xs font-extrabold text-[#121214]">
                2
              </span>
              <h4 className="text-sm font-extrabold text-primary sm:text-base">
                لو طلب مشروب وهو بيلعب (ينزل على فاتورته)
              </h4>
            </div>

            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-2">
              <p className="text-xs leading-relaxed text-muted sm:text-sm">
                من قسم <strong className="text-brand-gold">المشاريب والبوفيه</strong>،
                اضغط على <strong className="text-primary">اسم/سعر المشروب نفسه</strong>{' '}
                (مش زرار فوري)، وبعدين اختار جهازه (مثلاً{' '}
                <strong className="text-brand-orange">PS5 #1</strong>). كده المشروب
                انضاف تلقائي لفاتورته!
              </p>

              {/* Visual Drink -> Tab Illustration */}
              <svg
                viewBox="0 0 320 145"
                className="w-full rounded-2xl border border-border bg-[#121214]"
                aria-label="توضيح إضافة مشروب على الجهاز"
              >
                <rect x="174" y="14" width="132" height="117" rx="14" fill="#1C1C21" stroke="#F59E0B" strokeWidth="1.5" />
                <text x="290" y="38" textAnchor="end" fill="#F8FAFC" fontSize="13" fontWeight="800" fontFamily="Cairo, sans-serif">بيبسي كانز</text>
                <text x="290" y="64" textAnchor="end" fill="#F59E0B" fontSize="15" fontWeight="800" fontFamily="Outfit, sans-serif">25 ج.م</text>
                <rect x="186" y="88" width="108" height="30" rx="8" fill="#10B981" fillOpacity="0.12" stroke="#10B981" strokeOpacity="0.4" />
                <text x="240" y="107" textAnchor="middle" fill="#10B981" fontSize="10" fontWeight="700" fontFamily="Cairo, sans-serif">💵 فوري (للطيار فقط)</text>

                <path d="M166 72 L144 72" stroke="#FF5E1A" strokeWidth="3" strokeLinecap="round" />
                <polygon points="144,66 132,72 144,78" fill="#FF5E1A" />

                <rect x="14" y="24" width="112" height="96" rx="14" fill="#26262C" stroke="#FF5E1A" strokeWidth="1.8" />
                <text x="114" y="50" textAnchor="end" fill="#F8FAFC" fontSize="13" fontWeight="800" fontFamily="Cairo, sans-serif">PS5 #1</text>
                <text x="114" y="74" textAnchor="end" fill="#94A3B8" fontSize="11" fontWeight="700" fontFamily="Cairo, sans-serif">+ إضافة للفاتورة</text>
                <rect x="26" y="88" width="88" height="20" rx="6" fill="#FF5E1A" />
                <text x="70" y="102" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800" fontFamily="Cairo, sans-serif">إضافات: 1 ☕</text>
              </svg>
            </div>
          </div>

          {/* Step 3 */}
          <div className="rounded-2xl border border-border bg-elevated p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="font-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-orange text-xs font-extrabold text-white">
                3
              </span>
              <h4 className="text-sm font-extrabold text-primary sm:text-base">
                خلص لعب وقام يقعد يحلق عند ضاحي أو مشمش
              </h4>
            </div>

            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-2">
              <div className="space-y-1.5 text-xs leading-relaxed text-muted sm:text-sm">
                <p>
                  1. اضغط على كارت جهازه ← اضغط{' '}
                  <strong className="text-brand-gold">قام لكرسي الحلاقة ✂️</strong>.
                  <br />
                  *(بيوقف وقت البلايستيشن، يفضّي الجهاز فوراً، ويفتحلك قائمة الحلاقة والمشاريب جوه نفس النافذة!)*.
                </p>
                <p>
                  2. اختار <strong className="text-primary">ضاحي</strong> أو{' '}
                  <strong className="text-primary">مشمش</strong> واضغط{' '}
                  <strong>قص شعر</strong> بضغطة واحدة!
                </p>
              </div>

              {/* Visual Move to Chair Illustration */}
              <svg
                viewBox="0 0 320 145"
                className="w-full rounded-2xl border border-border bg-[#121214]"
                aria-label="توضيح التحويل لكرسي الحلاقة"
              >
                <rect x="14" y="14" width="292" height="52" rx="12" fill="#26262C" stroke="#F59E0B" strokeWidth="1.5" />
                <text x="160" y="38" textAnchor="middle" fill="#F59E0B" fontSize="13" fontWeight="800" fontFamily="Cairo, sans-serif">✂️ قام لكرسي الحلاقة</text>
                <text x="160" y="56" textAnchor="middle" fill="#94A3B8" fontSize="10" fontWeight="600" fontFamily="Cairo, sans-serif">يوقف وقت الـ PS ويفضي الجهاز + يحفظ الحساب</text>

                <rect x="14" y="78" width="292" height="54" rx="12" fill="#1C1C21" stroke="#2E2E36" />
                <text x="292" y="100" textAnchor="end" fill="#F8FAFC" fontSize="12" fontWeight="800" fontFamily="Cairo, sans-serif">شغال على كرسي الحلاقة (فواتير مفتوحة)</text>
                <text x="292" y="120" textAnchor="end" fill="#94A3B8" fontSize="11" fontFamily="Cairo, sans-serif">أحمد • PS + بيبسي + قص شعر (ضاحي)</text>
                <text x="28" y="114" textAnchor="start" fill="#F59E0B" fontSize="14" fontWeight="800" fontFamily="Outfit, sans-serif">155 ج.م</text>
              </svg>
            </div>
          </div>

          {/* Step 4 */}
          <div className="rounded-2xl border border-status-success/40 bg-status-success/5 p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="font-mono flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-status-success text-xs font-extrabold text-white">
                4
              </span>
              <h4 className="text-sm font-extrabold text-primary sm:text-base">
                الحساب الموحد آخر القعدة (تقفيل الفاتورة)
              </h4>
            </div>

            <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-2">
              <p className="text-xs leading-relaxed text-muted sm:text-sm">
                بعد ما يخلص حلاقة، هتلاقي اسمه في{' '}
                <strong className="text-brand-gold">شغال على كرسي الحلاقة</strong>{' '}
                مع تفصيل (<strong>PS + بوفيه + حلاقة</strong>). تقدر تضغط{' '}
                <strong className="text-status-success">💵 كاش</strong> من بره
                بضغطة واحدة، أو تضغط على الكارت لـ{' '}
                <strong className="text-brand-gold">جبر الكسر</strong> أو الدفع
                محفظة / آجل.
              </p>

              {/* Visual Unified Receipt */}
              <svg
                viewBox="0 0 320 145"
                className="w-full rounded-2xl border border-border bg-[#121214]"
                aria-label="توضيح الفاتورة الموحدة"
              >
                <rect x="14" y="10" width="292" height="84" rx="12" fill="#1C1C21" stroke="#2E2E36" />
                <text x="292" y="30" textAnchor="end" fill="#FF5E1A" fontSize="11" fontWeight="800" fontFamily="Cairo, sans-serif">🎮 بلايستيشن (60 د)</text>
                <text x="28" y="30" textAnchor="start" fill="#F8FAFC" fontSize="11" fontWeight="700" fontFamily="Outfit, sans-serif">50 ج.م</text>
                <text x="292" y="54" textAnchor="end" fill="#F59E0B" fontSize="11" fontWeight="800" fontFamily="Cairo, sans-serif">☕ بيبسي كانز × 1</text>
                <text x="28" y="54" textAnchor="start" fill="#F8FAFC" fontSize="11" fontWeight="700" fontFamily="Outfit, sans-serif">25 ج.م</text>
                <text x="292" y="78" textAnchor="end" fill="#10B981" fontSize="11" fontWeight="800" fontFamily="Cairo, sans-serif">✂️ قص شعر (ضاحي)</text>
                <text x="28" y="78" textAnchor="start" fill="#F8FAFC" fontSize="11" fontWeight="700" fontFamily="Outfit, sans-serif">80 ج.م</text>

                <rect x="14" y="102" width="292" height="34" rx="10" fill="#FF5E1A" />
                <text x="292" y="124" textAnchor="end" fill="#FFFFFF" fontSize="12" fontWeight="800" fontFamily="Cairo, sans-serif">✓ تحصيل وتقفيل الفاتورة</text>
                <text x="28" y="124" textAnchor="start" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="Outfit, sans-serif">155 ج.م</text>
              </svg>
            </div>
          </div>

          {/* Quick Tips Summary */}
          <div className="rounded-2xl border border-brand-gold/35 bg-brand-gold/10 p-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-brand-gold sm:text-sm">
              <Sparkles className="h-4 w-4" />
              <span>نصائح سريعة ليوسف في الشغل اليومي:</span>
            </div>
            <ul className="space-y-1.5 text-xs text-primary">
              <li className="flex items-start gap-2">
                <Coffee className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-gold" />
                <span>
                  زبون اشترى مشروب أو حلق ومشي علطول؟ اضغط{' '}
                  <strong>💵 فوري</strong> عشان يتقفل كاش بضغطة واحدة.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Scissors className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-orange" />
                <span>
                  زبون جه حجز دور ومشي؟ اضغط <strong>+ حجز دور (جه ومشي)</strong>{' '}
                  واكتب رقمه عشان تبعتله على واتساب لما يجي دوره.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Gamepad2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-success" />
                <span>
                  النور قطع في نص الجلسة؟ افتح الجهاز واضغط{' '}
                  <strong>إيقاف مؤقت</strong> عشان الوقت ما يتحسبش على الزبون.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-success" />
                <span>
                  أي فلوس تخرج من الدرج (مصاريف أو سُلف) سجلها من زر{' '}
                  <strong>+ مصروف / سلفة</strong> عشان الدرج يقفل بالمليم.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modal, document.body)
    : modal;
}
