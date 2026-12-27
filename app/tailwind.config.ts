import type { Config } from 'tailwindcss';

/**
 * Tokens Young-Link.
 * Direção visual alinhada com o site/app oficiais (younglink.net):
 * azul-marinho profundo + neutros "stone" quentes + acento âmbar,
 * títulos em Bricolage Grotesque, corpo em sans do sistema, cantos suaves.
 * Suporte dark mode via class ("dark") controlada pelo utilizador (toggle manual).
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#1e3a8a',   // azul-marinho Young-Link
          hover: '#172554',     // marinho mais escuro (hover)
          soft: '#eef2ff',      // tinta marinho muito clara
          strong: '#172554',
        },
        accent: {
          DEFAULT: '#d97706',   // âmbar/dourado da marca
          soft: '#fef3c7',
          ink: '#92400e',
        },
        ink: {
          DEFAULT: '#111827',
          soft: '#6b7280',
          muted: '#9ca3af',
          invert: '#f3f4f6',
        },
        surface: {
          DEFAULT: '#ffffff',
          alt: '#fafaf9',       // stone-50
          page: '#f5f5f4',      // stone-100 (off-white quente)
        },
        line: {
          DEFAULT: '#e7e5e4',   // stone-200 (borda quente)
          soft: '#f0efed',
        },
        good: { DEFAULT: '#16a34a', soft: '#dcfce7', ink: '#166534' },
        bad:  { DEFAULT: '#e11d48', soft: '#ffe4e6', ink: '#be123c' },
        warn: { DEFAULT: '#f59e0b', soft: '#fef3c7', ink: '#92400e' },
        info: { DEFAULT: '#0ea5e9', soft: '#e0f2fe', ink: '#075985' },
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(10,10,10,.04)',
        card: '0 4px 14px rgba(10,10,10,.06)',
        lg: '0 12px 34px -10px rgba(23,37,84,.14)',
      },
      borderRadius: {
        sm: '8px',
        md: '10px',
        DEFAULT: '12px',
        lg: '16px',
        xl: '20px',
        '2xl': '24px',
      },
      fontSize: {
        xs: ['0.72rem', { lineHeight: '1.4' }],
        sm: ['0.82rem', { lineHeight: '1.45' }],
        base: ['0.9rem', { lineHeight: '1.5' }],
        lg: ['1rem', { lineHeight: '1.5' }],
        xl: ['1.2rem', { lineHeight: '1.4' }],
        '2xl': ['1.5rem', { lineHeight: '1.3' }],
      },
      transitionTimingFunction: {
        // Curvas "spring" tipo iOS (overshoot suave / ease-out profundo)
        spring: 'cubic-bezier(0.22, 1, 0.36, 1)',
        ios: 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
      keyframes: {
        'modal-in': {
          '0%': { opacity: '0', transform: 'scale(0.96) translateY(8px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'sheet-up': {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'overlay-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.9)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'modal-out': {
          '0%': { opacity: '1', transform: 'scale(1) translateY(0)' },
          '100%': { opacity: '0', transform: 'scale(0.96) translateY(8px)' },
        },
        'sheet-down': {
          '0%': { opacity: '1', transform: 'translateY(0)' },
          '100%': { opacity: '0', transform: 'translateY(24px)' },
        },
        'overlay-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
      },
      animation: {
        'modal-in': 'modal-in 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
        'sheet-up': 'sheet-up 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
        'overlay-in': 'overlay-in 0.2s ease-out',
        'pop-in': 'pop-in 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
        'modal-out': 'modal-out 0.2s cubic-bezier(0.32, 0.72, 0, 1) forwards',
        'sheet-down': 'sheet-down 0.24s cubic-bezier(0.32, 0.72, 0, 1) forwards',
        'overlay-out': 'overlay-out 0.2s ease-in forwards',
      },
    },
  },
  plugins: [],
} satisfies Config;
