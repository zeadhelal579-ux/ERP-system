import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // القيم دي منسوخة من الـ Theme الفعلي المعتمد في تصاميم Stitch النهائية
        // (مش القيم الأصلية المقترحة في البرومبت الأول) عشان الكود يطابق الشكل
        // المعتمد فعليًا بالظبط.
        brand: {
          50: '#effbf9',
          100: '#d2f4ee',
          200: '#99e2d5',
          600: '#087469',
          700: '#085c55',
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', '"Segoe UI"', 'Tahoma', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
