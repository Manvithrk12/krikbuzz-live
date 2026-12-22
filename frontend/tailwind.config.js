/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#0B1120',
        card: '#111827',
        border: '#1E293B',
        primary: {
          DEFAULT: '#22C55E',
          foreground: '#052E16',
        },
        accent: {
          DEFAULT: '#38BDF8',
          foreground: '#082F49',
        },
        foreground: '#F8FAFC',
        muted: {
          DEFAULT: '#1E293B',
          foreground: '#94A3B8',
        },
        danger: {
          DEFAULT: '#EF4444',
          foreground: '#FEF2F2',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
