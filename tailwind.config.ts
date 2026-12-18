import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0a0f',
        surface: '#12121a',
        surface2: '#1a1a26',
        line: '#262636',
        accent: { DEFAULT: '#8b5cf6', soft: '#a78bfa', blue: '#60a5fa' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 40px -10px rgba(139,92,246,0.5)',
      },
    },
  },
  plugins: [],
};

export default config;
