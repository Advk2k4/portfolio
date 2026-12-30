// The bike is the menu: each part opens one part of the site. `at` is the point the dot sticks to,
// in the bike's own frame from tools/blender/bike.py (metres, +x forward, +y the bike's left, +z up).
// `from` is where the camera eases to when the card opens: degrees round the bike (0 = straight ahead
// of it, 90 = its left side) and height in metres. It stays far enough back to keep the whole bike in
// view. The dots sit clear of the tank badge and the side lettering. `part` matches the mesh names in bike.glb.

export const STOPS = [
  { id: 'about', label: 'About', part: 'headlamp', where: 'headlamp', at: [0.49, 0.115, 1.0], from: [36, 0.85] },
  { id: 'echosafe', label: 'EchoSafe', part: 'engine', where: 'engine', at: [0.12, 0.12, 0.4], from: [72, 0.62] },
  { id: 'work', label: 'Work', part: 'tank', where: 'fuel tank', at: [0.03, 0.105, 0.875], from: [58, 1.15] },
  { id: 'experience', label: 'Experience', part: 'seat', where: 'seat', at: [-0.42, 0.1, 0.8], from: [112, 1.1] },
  { id: 'skills', label: 'Toolbox', part: 'sidebox', where: 'side panel', at: [-0.335, 0.135, 0.628], from: [98, 0.7] },
  { id: 'contact', label: 'Contact', part: 'bars', where: 'handlebar', at: [0.2, 0.36, 1.18], from: [48, 1.25] },
]

export const stopById = (id) => STOPS.find((s) => s.id === id)
