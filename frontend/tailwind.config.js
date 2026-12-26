/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#080F19',
        surface: '#101C2B',
        card: '#142131',
        border: '#223247',
        pitch: '#16A34A',
        primary: {
          DEFAULT: '#22C55E',
          foreground: '#04210F',
        },
        gold: {
          DEFAULT: '#F5C451',
          foreground: '#261B02',
        },
        accent: {
          DEFAULT: '#38BDF8',
          foreground: '#082F49',
        },
        india: '#2563EB',
        australia: '#FFCD00',
        foreground: '#F8FAFC',
        muted: {
          DEFAULT: '#1B2A3E',
          foreground: '#94A3B8',
        },
        danger: {
          DEFAULT: '#EF4444',
          foreground: '#FEF2F2',
        },
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
        sans: ['Manrope', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      keyframes: {
        'ball-in': {
          '0%': { opacity: '0', transform: 'translateY(-6px) scale(0.92)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'flash-pop': {
          '0%': { opacity: '0', transform: 'scale(0.86) translateY(8px)' },
          '18%': { opacity: '1', transform: 'scale(1.03) translateY(0)' },
          '82%': { opacity: '1', transform: 'scale(1) translateY(0)' },
          '100%': { opacity: '0', transform: 'scale(0.96) translateY(-8px)' },
        },
        'live-ring': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.4', transform: 'scale(1.25)' },
        },
      },
      animation: {
        'ball-in': 'ball-in 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        'flash-pop': 'flash-pop 2.1s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'live-ring': 'live-ring 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
