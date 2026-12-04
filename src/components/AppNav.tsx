import {
  Calculator,
  Gamepad2,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type AppTabKey = 'lounge' | 'shift' | 'customers' | 'admin';

export interface NavTabItem {
  key: AppTabKey;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}

export const APP_NAV_TABS: NavTabItem[] = [
  {
    key: 'lounge',
    label: 'الصالة',
    subtitle: 'الأجهزة وطابور الحلاقة',
    icon: Gamepad2,
  },
  {
    key: 'shift',
    label: 'تقفيلة اليوم',
    subtitle: 'الدرج وحساب الحلاقين',
    icon: Calculator,
  },
  {
    key: 'customers',
    label: 'الزباين والآجل',
    subtitle: 'الديون وسجل العملاء',
    icon: Users,
  },
  {
    key: 'admin',
    label: 'الإدارة',
    subtitle: 'الأسعار والنسخ الاحتياطي',
    icon: Settings,
  },
];

interface AppNavProps {
  activeTab: AppTabKey;
  onSelectTab: (tab: AppTabKey) => void;
}

export function AppNav({ activeTab, onSelectTab }: AppNavProps) {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:static md:border-b md:border-t-0 md:bg-surface/70 md:pb-0"
    >
      <div className="mx-auto grid max-w-[1440px] grid-cols-4 gap-1 px-2 py-1.5 sm:gap-2.5 sm:px-5 sm:py-2">
        {APP_NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onSelectTab(tab.key)}
              className={`group flex flex-col items-center justify-center gap-1 rounded-2xl border px-1 py-2 text-center transition-all duration-150 md:flex-row md:justify-start md:gap-2.5 md:px-4 md:py-3 ${
                isActive
                  ? 'border-brand-orange/70 bg-brand-orange/15 text-primary shadow-neon-orange'
                  : 'border-transparent bg-transparent text-muted hover:border-border hover:bg-elevated hover:text-primary'
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 transition-colors ${
                  isActive
                    ? 'text-brand-orange'
                    : 'text-muted group-hover:text-brand-gold'
                }`}
              />
              <div className="flex flex-col md:text-right">
                <span className="whitespace-nowrap text-[10.5px] font-extrabold leading-tight sm:text-xs md:text-sm">
                  {tab.label}
                </span>
                <span className="hidden text-[11px] text-muted lg:block">
                  {tab.subtitle}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
