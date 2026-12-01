/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      colors: {
        forest: {
          DEFAULT: '#064E3B',
          900: '#064E3B',
          950: '#022C22',
        },
        mint: {
          DEFAULT: '#ECFDF5',
          50: '#F0FDF4',
          100: '#DCFCE7',
        },
      },
      boxShadow: {
        sport:
          '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 4px 16px -4px rgba(0, 0, 0, 0.05)',
        'sport-hover':
          '0 4px 12px -2px rgba(0, 0, 0, 0.07), 0 12px 28px -6px rgba(0, 0, 0, 0.08)',
      },
    },
  },
  plugins: [],
};
