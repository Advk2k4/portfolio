// The Night Ride Lab palette: the visual contract from the moodboard.
// The same names are registered in tailwind.config.js, so classes like bg-madrid work.
// Rules: at most two accents on one screen; gold + signal blue is the signature pair;
// coral only near the cafe and the sunset; gold is jewellery, not paint.

export const PALETTE = {
  madrid: { hex: '#F7F5EF', name: 'Madrid White', use: 'Page background, stadium architecture. Never pure white.' },
  shack: { hex: '#111114', name: 'Shack Black', use: 'The bike, the garage, dark stages, body text.' },
  navy: { hex: '#0B1026', name: 'Night Navy', use: 'Night sky and dark sections.' },
  gold: { hex: '#C6A15B', name: 'Trophy Gold', use: 'Trim, rules, small labels, headlamp glow. Sparingly.' },
  flood: { hex: '#FFF3D6', name: 'Floodlight', use: 'Light sources, glows, highlights, text on dark.' },
  volt: { hex: '#2F6BFF', name: 'Signal Blue', use: 'Interactive states, links, cursor trail, scope trace. The only colour that shouts.' },
  coral: { hex: '#E8836B', name: 'Coastal Dusk', use: 'The cafe corner and the sunset only.' },
  bench: { hex: '#1E5B4A', name: 'Bench Green', use: 'Cutting mat, PCB, project labels. Small doses.' },
}

// Text-safe shades (WCAG AA 4.5:1 for normal text). Use the bright accents for light, trails,
// focus rings and large type only.
export const TEXT_SAFE = {
  voltInk: { hex: '#1D5EFF', on: 'madrid', ratio: 4.7, use: 'Links and small blue text on Madrid White' },
  voltLit: { hex: '#4178FF', on: 'navy / shack', ratio: 4.8, use: 'Links and small blue text on dark' },
  goldInk: { hex: '#88692F', on: 'madrid', ratio: 4.7, use: 'Small gold labels on Madrid White' },
}

export const HEX = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [k, v.hex]))

// WCAG relative luminance and contrast ratio
const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255)
  const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
}
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}
