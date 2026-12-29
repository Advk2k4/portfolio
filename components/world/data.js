// Layout and copy for the ride-around world. Shared by the 3D world and its HUD (minimap, cards).
// Units are metres. x = east, z = south. The bike starts at the garage facing north (-z).
// All copy must stay factual: project text comes from lib/projects.js, roles from lib/experience.js.

import { projects } from '../../lib/projects'
import { experiences } from '../../lib/experience'

export const EDGE = 100 // soft edge of the ridable area (radius)
export const RING = 40 // ring road radius

// ---- roads (polylines). Everything within ROAD_HALF of these is flat tarmac. ----
export const ROAD_HALF = 3.6
const ring = Array.from({ length: 65 }, (_, i) => {
  const a = (i / 64) * Math.PI * 2
  return [Math.cos(a) * RING, Math.sin(a) * RING]
})
export const ROADS = [
  ring,
  [[0, 0], [0, -48]], // north to the EchoSafe lab
  [[0, 0], [48, 0]], // east to the pitch
  [[0, 12], [0, 82]], // south: Experience Road
  [[-6, 0], [-86, 0]], // west: Project Avenue
  [[0, 0], [46, -46]], // north-east to the mountain pass
  [[0, 0], [-44, 44]], // south-west to the post office
]

// ---- project billboards along Project Avenue ----
const AVENUE = ['echosafe', 'microvibe', 'farewise', 'tinytemp', 'noc', 'accumulator', 'foolingai', 'digit', 'safestride', 'uplay']
export const BILLBOARDS = AVENUE.map((id, i) => {
  const p = projects.find((q) => q.id === id) || { id, title: 'EchoSafe', meta: 'Senior design capstone · team lead', blurb: '' }
  // all on the north side, facing south: the camera always looks north
  return {
    id: `p-${id}`,
    project: id,
    x: -16 - i * 6.8,
    z: -9,
    title: id === 'echosafe' ? 'EchoSafe' : p.title,
    meta: id === 'echosafe' ? 'Senior design capstone · team lead' : p.meta,
    blurb:
      id === 'echosafe'
        ? 'An ear-worn wearable that tells deaf and hard-of-hearing people what a sound was and which way it came from.'
        : p.blurb,
    award: p.award,
    category: p.category || 'hardware',
    anchor: id === 'echosafe' ? '#echosafe' : `#p-${id}`,
  }
})

// ---- arches along Experience Road (oldest first, riding away from the garage) ----
export const ARCHES = [...experiences].reverse().map((e, i) => ({
  id: `arch-${i}`,
  x: 0,
  z: 22 + i * 11,
  title: e.title,
  company: e.company,
  period: e.period,
  blurb: e.bullets[0],
  current: Boolean(e.current),
}))

// ---- the big places (zones) ----
export const PLACES = [
  {
    id: 'garage',
    title: 'Aadvik’s Garage',
    x: 0,
    z: 6,
    r: 9,
    color: '#FF5B23',
    kicker: 'Start here',
    blurb:
      'Hi, I’m Aadvik: a computer engineer (UMass Amherst ’26) who builds the hardware, the firmware, and the software around it. Open to full-time roles.',
    hint: 'Those crates are my skills. Go knock them over.',
    anchor: '#about',
    action: 'Read about me',
  },
  {
    id: 'echosafe',
    title: 'EchoSafe Lab',
    x: 0,
    z: -62,
    r: 15,
    color: '#D5F542',
    kicker: 'Featured project · team lead',
    blurb:
      'An ear-worn wearable that tells deaf and hard-of-hearing people what a sound was and which way it came from: four mics, an ESP32-S3 running the classifier, and a haptic motor on each side.',
    hint: 'Press H to honk. The mic that hears you first lights up, and the motor on your side buzzes.',
    anchor: '#echosafe',
    action: 'Open EchoSafe',
  },
  {
    id: 'pitch',
    title: 'The pitch',
    x: 66,
    z: 0,
    r: 20,
    color: '#FFFFFF',
    kicker: 'Off the clock · Real Madrid fan',
    blurb: 'When I’m not building things I’m watching Real Madrid. Push the ball into a goal.',
    hint: 'Ride into the ball to dribble it. Score to hear the crowd.',
  },
  {
    id: 'pass',
    title: 'The mountain pass',
    x: 64,
    z: -64,
    r: 22,
    color: '#FF5B23',
    kicker: 'Off the clock · motorcycles',
    blurb: 'I ride a Royal Enfield Goan Classic 350 in Shack Black. This bike is my best guess at it in code.',
    hint: 'Ride up the hill and boost off the top.',
  },
  {
    id: 'avenue',
    title: 'Project Avenue',
    x: -50,
    z: 0,
    r: 0, // the avenue itself has no card; each billboard does
    color: '#D5F542',
  },
  {
    id: 'post',
    title: 'Post office',
    x: -52,
    z: 52,
    r: 12,
    color: '#FF5B23',
    kicker: 'Contact',
    blurb: 'Open to full-time roles in embedded, firmware, hardware, VLSI or software engineering.',
    hint: 'The signs fall over if you ride into them. They stand back up.',
    links: [
      { label: 'Email', href: 'mailto:aadvikmishra7@gmail.com' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aadvikm' },
      { label: 'GitHub', href: 'https://github.com/Advk2k4' },
      { label: 'Résumé', href: '/AadvikMishra_Resume.pdf' },
    ],
  },
]

// The bike's skills crates at the garage
export const SKILLS = ['Python', 'Java', 'C / C++', 'KiCad', 'ESP32-S3', 'PCB layout', 'Cadence', 'TensorFlow', 'React', 'MATLAB', 'SQL', 'Git']

// Kicker ramps out in the fields: [x, z, heading (rad, 0 = north), length, height]
export const RAMPS = [
  [22, 18, -Math.PI / 4, 7, 2.2],
  [-22, -22, Math.PI * 0.75, 7, 2.6],
  [30, -13, Math.PI / 3, 6, 1.8],
]

// Pitch geometry
export const PITCH = { x: 66, z: 0, hl: 18, hw: 11, goalW: 7, goalH: 2.4 }
