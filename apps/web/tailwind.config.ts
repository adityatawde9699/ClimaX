import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './features/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      // Neutral graphite chrome. Strong color is reserved for the CPCB AQI bands
      // and severity, both defined in lib/aqi.ts.
      colors: {
        sunken: '#0f0f10',
        canvas: '#141415',
        card: '#19191b',
        raised: '#232325',
        line: 'rgba(237, 237, 237, .08)',
        'line-strong': 'rgba(237, 237, 237, .16)',
        ink: { DEFAULT: '#ededed', 2: '#a1a1a6', 3: '#85858b' },
        accent: '#7cc0f2',
        danger: '#f07f82',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'var(--font-devanagari)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: { sm: '4px', md: '6px', lg: '8px', xl: '12px', '2xl': '16px' },
      transitionDuration: { DEFAULT: '150ms' },
      transitionTimingFunction: { DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      boxShadow: { float: '0 8px 24px rgba(0, 0, 0, .32)' },
    },
  },
  plugins: [],
};

export default config;
