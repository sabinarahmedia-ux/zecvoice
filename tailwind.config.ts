import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        zv: {
          gold: '#C084FC', // bright neon lavender-purple primary accent
          neon: '#A855F7', // electric purple
          magenta: '#D946EF', // vibrant neon fuchsia highlight
          amber: '#9333EA', // deeper hover purple
          bg: '#06050B', // deep obsidian black
          surface: '#0E0B1A', // dark violet-black panel
          card: '#16112B', // elevated purple-tinted card
          border: '#2B1F4D', // crisp neon-violet border
        },
      },
      boxShadow: {
        neon: '0 0 24px rgba(168, 85, 247, 0.28)',
        'neon-strong': '0 0 32px rgba(217, 70, 239, 0.35)',
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
