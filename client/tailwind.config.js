/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#FDF8F2',
        cream: '#FAF1E6',
        crimson: {
          DEFAULT: '#B91C1C',
          dark: '#991B1B',
          soft: '#FEE2E2',
        },
        terracotta: {
          DEFAULT: '#C2410C',
          dark: '#9A3412',
          soft: '#FFEDD5',
        },
        gold: '#D97706',
        ink: '#1F1715',
        stone: '#6B5B53',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
