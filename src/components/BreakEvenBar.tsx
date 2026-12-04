import { useLiveQuery } from 'dexie-react-hooks';
import { Flame, Target } from 'lucide-react';
import { getDailyReport } from '../services/shiftClosingService';

export function BreakEvenBar() {
  const report = useLiveQuery(() => getDailyReport(), []);

  const current = report?.netOperatingContribution ?? 0;
  const target = report?.dailyFixedCostTarget ?? 633.33;
  const percent = report?.breakEvenPercent ?? 0;
  const isReached = report?.isBreakEvenReached ?? false;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 rounded-xl border border-border bg-elevated/80 px-3 py-2 sm:min-w-[230px] sm:max-w-xs">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-muted">
          {isReached ? (
            <Flame className="h-3.5 w-3.5 text-status-success" />
          ) : (
            <Target className="h-3.5 w-3.5 text-brand-orange" />
          )}
          <span>التعادل اليومي</span>
        </span>
        <span className="font-num tabular-nums font-bold text-primary">
          <span className={isReached ? 'text-status-success' : 'text-brand-gold'}>
            {current.toLocaleString('en-US')}
          </span>
          <span className="mx-1 text-muted">/</span>
          <span className="text-muted">{target.toLocaleString('en-US')}</span>
          <span className="mr-1 font-sans text-[11px] font-medium text-muted">
            ج.م
          </span>
        </span>
      </div>

      <div className="relative h-2 w-full overflow-hidden rounded-full bg-bg">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isReached
              ? 'bg-status-success shadow-neon-emerald'
              : 'brand-gradient-bg shadow-neon-orange'
          }`}
          style={{ width: `${Math.max(4, percent)}%` }}
        />
      </div>
    </div>
  );
}
