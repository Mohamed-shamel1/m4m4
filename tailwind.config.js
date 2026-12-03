/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        elevated: 'var(--color-elevated)',
        border: 'var(--color-border)',
        primary: 'var(--color-text-primary)',
        muted: 'var(--color-text-muted)',
        brand: {
          orange: 'var(--color-brand-orange)',
          gold: 'var(--color-brand-gold)',
        },
        status: {
          success: 'var(--color-success)',
          warning: 'var(--color-warning)',
          danger: 'var(--color-danger)',
        },
      },
      fontFamily: {
        sans: ['Cairo', 'system-ui', '-apple-system', 'sans-serif'],
        num: ['Outfit', 'JetBrains Mono', 'monospace'],
        mono: ['JetBrains Mono', 'Outfit', 'monospace'],
      },
      boxShadow: {
        'neon-orange': '0 0 18px rgba(255, 94, 26, 0.38)',
        'neon-gold': '0 0 16px rgba(245, 158, 11, 0.30)',
        'neon-emerald': '0 0 16px rgba(16, 185, 129, 0.35)',
      },
    },
  },
  plugins: [],
};
