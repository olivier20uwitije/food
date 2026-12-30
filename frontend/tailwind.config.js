/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f2f6fb',
          100: '#e2ebf5',
          200: '#c6d7ea',
          300: '#9cbad8',
          400: '#6b95c1',
          500: '#4a77a8',
          600: '#395e8c',
          700: '#2f4c72',
          800: '#1d3557',
          900: '#0b2545',
          950: '#071831',
        },
        gold: {
          50: '#fbf8ec',
          100: '#f6efcd',
          200: '#eddd9c',
          300: '#e2c562',
          400: '#d8b13b',
          500: '#c9a227',
          600: '#aa821e',
          700: '#87621b',
          800: '#71511d',
          900: '#60451e',
        },
        cream: '#f7f5f0',
        success: '#15803d',
        danger: '#b91c1c',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['"Source Serif 4"', 'Georgia', 'Cambria', 'serif'],
      },
      boxShadow: {
        soft: '0 14px 40px -18px rgba(11, 37, 69, 0.28)',
        card: '0 1px 2px rgba(11, 37, 69, 0.05), 0 10px 30px -18px rgba(11, 37, 69, 0.25)',
      },
      backgroundImage: {
        'university-grid':
          'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.12) 1px, transparent 0)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 0.45s ease-out both',
        'fade-in': 'fadeIn 0.3s ease-out both',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
