/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#090D16',
        surface: '#0F1623',
        elevated: '#161F30',
      },
    },
  },
  plugins: [],
};
