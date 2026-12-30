// The garage is the menu: each thing in it opens one part of the site, and is picked for what it means.
// The mirror shows what is behind you, the tool chest holds the skills, the bench has the projects on it.
//
// `at` is the point the dot sticks to. On the bike it is in the bike's own frame from
// tools/blender/bike.py; with `room` it is in the garage's (tools/blender/garage.py). Both are metres,
// +x forward, +y the bike's left, +z up. `parts` are the mesh names (before the "__") that open it.
// `from` moves the camera round the bike (degrees, 0 = straight ahead of it, and height) and keeps the
// whole bike in view; `shot` goes right up to a thing in the room.

export const STOPS = [
  { id: 'about', label: 'About', parts: ['headlamp', 'tank', 'seat', 'sidebox', 'sign'], where: 'headlamp', at: [0.49, 0.115, 1.0], from: [36, 0.9] },
  { id: 'echosafe', label: 'EchoSafe', parts: ['engine'], where: 'engine', at: [0.12, 0.12, 0.4], from: [72, 0.62] },
  { id: 'work', label: 'Work', parts: ['bench', 'pegboard', 'stool'], where: 'workbench', room: true, at: [-1.86, -3.9, 1.36], shot: { pos: [-1.5, -1.45, 1.5], look: [-1.87, -4.15, 1.42], fov: [40, 62] } },
  { id: 'experience', label: 'Experience', parts: ['mirrors'], where: 'rear-view mirror', at: [0.165, 0.37, 1.373], mirror: true },
  { id: 'skills', label: 'Toolbox', parts: ['chest', 'drawer0', 'drawer1', 'drawer2', 'drawer3', 'drawer4', 'drawer5'], where: 'tool chest', room: true, at: [-2.12, 0.2, 0.66], shot: { pos: [-1.1, 1.62, 1.42], look: [-2.2, 0.13, 0.6], fov: [38, 46] } },
  { id: 'contact', label: 'Contact', parts: ['phone'], where: 'shop phone', room: true, at: [-4.04, 0.62, 1.52], shot: { pos: [-2.35, 1.3, 1.5], look: [-4.15, 0.66, 1.4], fov: [32, 42] } },
]

export const stopById = (id) => STOPS.find((s) => s.id === id)
