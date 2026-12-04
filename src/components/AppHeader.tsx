import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Coffee,
  Gamepad2,
  HelpCircle,
  Lock,
  LockOpen,
  Phone,
  Scissors,
} from 'lucide-react';
import { db } from '../db/database';
import { useOwnerPin } from '../context/OwnerPinContext';
import { BrandLogo } from './BrandLogo';
import { BreakEvenBar } from './BreakEvenBar';
import { GuideTipsModal } from './GuideTipsModal';
import { OfflineBadge } from './OfflineBadge';
import { ThemeToggle } from './ThemeToggle';

export function AppHeader() {
  const [showGuide, setShowGuide] = useState(false);
  const { isUnlocked, lock } = useOwnerPin();
  const phoneSetting = useLiveQuery(() => db.settings.get('shopPhone'), []);
  const shopPhone = String(phoneSetting?.value ?? '01149711453');

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-2 sm:gap-3 sm:px-5 sm:py-3">
        {/* m4m4 Storefront / Banner Brand Identity */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <BrandLogo className="h-11 w-11 shrink-0 drop-shadow-[0_0_10px_rgba(255,94,26,0.35)] sm:h-12 sm:w-12" />

          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h1 className="font-num text-base font-extrabold italic tracking-tight text-primary sm:text-xl">
                <span className="brand-gradient-text">m4m4</span>{' '}
                <span className="text-xs font-bold not-italic text-primary sm:text-sm">
                  POS
                </span>
              </h1>
              <OfflineBadge />
            </div>

            <div className="hidden flex-wrap items-center gap-2 text-[11px] text-muted md:flex">
              <span className="inline-flex items-center gap-1 font-medium">
                <Scissors className="h-3 w-3 text-brand-orange" />
                <span>Barber Shop</span>
              </span>
              <span className="text-border">•</span>
              <span className="inline-flex items-center gap-1 font-medium">
                <Gamepad2 className="h-3 w-3 text-brand-gold" />
                <span>Relax Zone</span>
              </span>
              <span className="text-border">•</span>
              <span className="inline-flex items-center gap-1 font-medium">
                <Coffee className="h-3 w-3 text-brand-orange" />
                <span>Buffet</span>
              </span>
              <span className="hidden items-center gap-1 font-num tabular-nums text-muted md:inline-flex">
                <span className="text-border">•</span>
                <Phone className="h-3 w-3 text-brand-orange" />
                <span dir="ltr">{shopPhone}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Live Daily Break-Even Neon Bar (Tablet/Desktop) + Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <div className="hidden md:block">
            <BreakEvenBar />
          </div>

          <div className="flex items-center gap-2">
            {isUnlocked ? (
              <button
                type="button"
                onClick={lock}
                title="قفل وضع المالك"
                className="inline-flex items-center gap-1.5 rounded-xl border border-status-success/40 bg-status-success/10 px-3 py-2 text-xs font-semibold text-status-success transition hover:bg-status-success/20"
              >
                <LockOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">وضع المالك مفتوح</span>
              </button>
            ) : (
              <span
                title="وضع المالك مقفل"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-elevated px-2.5 py-2 text-xs font-medium text-muted"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">كاشير</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              title="دليل التشغيل بالصور"
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-gold/40 bg-brand-gold/10 px-2.5 py-2 text-xs font-extrabold text-brand-gold transition hover:bg-brand-gold/20"
            >
              <HelpCircle className="h-4 w-4" />
              <span className="hidden sm:inline">دليل</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </div>

      {showGuide && <GuideTipsModal onClose={() => setShowGuide(false)} />}
    </header>
  );
}
