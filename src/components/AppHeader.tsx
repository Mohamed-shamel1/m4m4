import { useLiveQuery } from 'dexie-react-hooks';
import { Coffee, Gamepad2, Lock, LockOpen, Phone, Scissors } from 'lucide-react';
import { db } from '../db/database';
import { useOwnerPin } from '../context/OwnerPinContext';
import { BreakEvenBar } from './BreakEvenBar';
import { OfflineBadge } from './OfflineBadge';
import { ThemeToggle } from './ThemeToggle';

export function AppHeader() {
  const { isUnlocked, lock } = useOwnerPin();
  const phoneSetting = useLiveQuery(() => db.settings.get('shopPhone'), []);
  const shopPhone = String(phoneSetting?.value ?? '01149711453');

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-5 sm:py-3">
        {/* m4m4 Storefront / Banner Brand Identity */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-primary/80 bg-[#121214] shadow-neon-orange sm:h-12 sm:w-12">
            <span className="brand-gradient-text font-num text-sm font-extrabold italic tracking-tight sm:text-base">
              m4m4
            </span>
            <span className="absolute -bottom-1 -left-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand-orange text-[10px] text-white shadow">
              <Scissors className="h-2.5 w-2.5" />
            </span>
          </div>

          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <h1 className="font-num text-lg font-extrabold italic tracking-tight text-primary sm:text-xl">
                <span className="brand-gradient-text">m4m4</span>{' '}
                <span className="text-xs font-bold not-italic text-primary sm:text-sm">
                  POS
                </span>
              </h1>
              <OfflineBadge />
            </div>

            <div className="hidden flex-wrap items-center gap-2 text-[11px] text-muted sm:flex">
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

        {/* Live Daily Break-Even Neon Bar + Controls */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:gap-2.5 lg:w-auto lg:justify-end">
          <BreakEvenBar />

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
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
