// The bike is the menu: each part opens one part of the site. `at` is the point the label sticks to
// and `cam` / `look` the close-up, all in the bike's own frame from tools/blender/bike.py
// (metres, +x forward, +y the bike's left, +z up). `part` matches the mesh names in bike.glb.

export const STOPS = [
  { id: 'about', label: 'About', part: 'headlamp', where: 'headlamp', at: [0.6, -0.12, 1.04], cam: [1.75, 1.35, 1.05], look: [0.45, 0, 0.88] },
  { id: 'echosafe', label: 'EchoSafe', part: 'engine', where: 'engine', at: [0.17, 0.12, 0.5], cam: [0.75, 1.75, 0.62], look: [0.08, 0, 0.47] },
  { id: 'work', label: 'Work', part: 'tank', where: 'fuel tank', at: [0.2, 0.12, 0.9], cam: [1.0, 1.55, 1.3], look: [0.12, 0, 0.78] },
  { id: 'experience', label: 'Experience', part: 'seat', where: 'seat', at: [-0.48, 0.08, 0.86], cam: [-0.75, 1.65, 1.2], look: [-0.32, 0, 0.72] },
  { id: 'skills', label: 'Toolbox', part: 'sidebox', where: 'tool box', at: [-0.42, 0.15, 0.5], cam: [-0.45, 1.6, 0.62], look: [-0.38, 0, 0.52] },
  { id: 'contact', label: 'Contact', part: 'bars', where: 'handlebar', at: [0.3, 0.3, 1.25], cam: [1.25, 1.6, 1.45], look: [0.32, 0.05, 1.15] },
]

export const stopById = (id) => STOPS.find((s) => s.id === id)
