/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#0F766E',
          secondary: '#14B8A6',
          mint: '#EAF7F3',
          bg: '#F8FCFA',
          text: '#183B36',
          muted: '#64748B',
          high: '#DC5555',
          medium: '#E9A23B',
          low: '#36A477',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          '"Noto Sans Telugu"',
          'Inter',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        soft: '0 4px 20px -2px rgba(15, 118, 110, 0.08)',
        card: '0 2px 12px rgba(24, 59, 54, 0.05)',
      },
    },
  },
  plugins: [],
};
