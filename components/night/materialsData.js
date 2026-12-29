// Material swatches for the moodboard (plain data, so pages can import it without three.js).
import { HEX } from './palette'

export const MATERIALS = [
  { name: 'Matte black paint', note: 'Bike tank, garage', color: HEX.shack, roughness: 0.62, metalness: 0.25 },
  { name: 'Brushed chrome', note: 'Bike trim, exhaust', color: '#E6E8EC', roughness: 0.22, metalness: 1 },
  { name: 'Headlamp lens', note: 'The one warm light on the road', color: HEX.flood, emissive: HEX.flood, emissiveIntensity: 1.6, roughness: 0.2 },
  { name: 'Stadium concrete', note: 'Tunnel, cafe walls', color: HEX.madrid, roughness: 0.6 },
  { name: 'Gold foil trim', note: 'Jewellery, not paint', color: HEX.gold, roughness: 0.3, metalness: 0.95 },
  { name: 'Wet asphalt', note: 'The coastal road', color: '#17191F', roughness: 0.18, metalness: 0.2 },
  { name: 'Workbench wood', note: 'Bench top', color: '#6E4A2E', roughness: 0.6 },
  { name: 'Cutting mat', note: 'Bench Green, small doses', color: HEX.bench, roughness: 0.9 },
  { name: 'Cafe marble', note: 'Table top', color: '#E7E3DA', roughness: 0.25 },
]
