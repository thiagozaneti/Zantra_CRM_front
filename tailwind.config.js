/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
        },
        surface: {
          50: '#F5F6F8',
          100: '#E9EDF1',
          200: '#D4DAE2',
          300: '#B3BECA',
          400: '#596577',
          500: '#4F5C6C',
          600: '#404B5A',
          700: '#303A47',
          800: '#252D38',
          900: '#19212B',
        },
      },
      fontFamily: {
        sans: ['Segoe UI', 'Arial', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
