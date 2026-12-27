/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        napoli: {
          50: '#F0F9FF',
          100: '#E0F2FE',
          200: '#BAE6FD',
          300: '#7DD3FC',
          400: '#38BDF8',
          500: '#0EA5E9',
          600: '#0284C7',
          700: '#0369A1',
          800: '#075985',
          900: '#0C4A6E',
        },
        sage: {
          50: '#F4F7F4',
          100: '#E5EDE5',
          200: '#CDDCCD',
          300: '#ABC3AB',
          400: '#83A583',
          500: '#648864',
          600: '#4D6B4D',
          700: '#3F563F',
          800: '#354635',
          900: '#2D3A2D',
        }
      }
    },
  },
  plugins: [],
}
