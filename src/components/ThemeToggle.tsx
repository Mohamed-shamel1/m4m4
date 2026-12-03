import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
      title={isDark ? 'الوضع النهاري (Day Salon)' : 'الوضع الليلي (Night Lounge)'}
      className="group relative inline-flex items-center gap-2 rounded-xl border border-border bg-elevated px-3 py-2 text-xs font-semibold text-primary transition-all duration-200 hover:border-brand-orange/60 hover:shadow-neon-orange focus:outline-none focus:ring-2 focus:ring-brand-orange/40"
    >
      <span className="relative flex h-4 w-4 items-center justify-center">
        {isDark ? (
          <Sun className="h-4 w-4 text-brand-gold transition-transform duration-300 group-hover:rotate-45" />
        ) : (
          <Moon className="h-4 w-4 text-brand-orange transition-transform duration-300 group-hover:-rotate-12" />
        )}
      </span>
      <span className="hidden sm:inline">
        {isDark ? 'نهاري' : 'ليلي'}
      </span>
    </button>
  );
}
