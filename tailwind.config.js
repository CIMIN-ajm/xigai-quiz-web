/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        quiz: {
          bg: '#0B1120',
          surface: '#131C31',
          surface2: '#18233C',
          border: '#1E293B',
          text: '#E2E8F0',
          muted: '#94A3B8',
          accent: '#38BDF8',
          ok: '#10B981',
          danger: '#F43F5E',
          warn: '#F59E0B',
        },
      },
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 4px 20px rgba(2, 6, 23, 0.45)',
      },
    },
  },
  plugins: [],
};
