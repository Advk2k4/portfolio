/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./pages/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.js'],
  theme: {
    extend: {
      colors: {
        // Older section tokens, re-pointed at the Night Ride Lab palette until each section is rebuilt.
        paper: '#F7F5EF',
        cream: '#EEEAE0',
        ink: '#111114',
        muted: '#55524C',
        night: '#0B1026',
        signal: '#1D5EFF',
        cobalt: '#1D5EFF',
        lime: '#FFF3D6',
        // Night Ride Lab palette (components/night/palette.js)
        madrid: '#F7F5EF',
        shack: '#111114',
        navy: '#0B1026',
        gold: '#C6A15B',
        flood: '#FFF3D6',
        volt: '#2F6BFF',
        coral: '#E8836B',
        bench: '#1E5B4A',
        'volt-ink': '#1D5EFF',
        'volt-lit': '#4178FF',
        'gold-ink': '#88692F',
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      maxWidth: {
        wrap: '76rem',
      },
    },
  },
  plugins: [],
}
