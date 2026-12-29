// Layout and copy for "Aadvik's Ride": a small island you ride a motorcycle around.
// Units are metres. x = east, z = south, heading 0 = north (-z). The bike starts south of the
// painted title at the hub, facing north. Every stop has a panel with real content:
// projects come from lib/projects.js, roles from lib/experience.js, skills from lib/skills.js.

import { projects } from '../../lib/projects'
import { experiences } from '../../lib/experience'
import { skillGroups } from '../../lib/skills'

export const ISLAND = 46 // shoreline radius
export const RIDE = 41.5 // the bike stays inside this radius
export const PATH_HALF = 1.7

export const SPAWN = { x: 0, z: 9, h: 0 }

// ---- the places ----
export const HUB = { x: 0, z: 0 }
export const ECHO = { x: 0, z: -27 }
export const PROJECTS_AT = { x: 27, z: -1 }
export const EXPERIENCE_AT = { x: 0, z: 20 } // the milestones run south from here
export const PITCH = { x: -27, z: -2, hl: 10, hw: 6.5, goalW: 5, goalH: 2 }
export const CONTACT = { x: -19, z: 22 }
export const HILL = { x: 20, z: -25, h: 6.5, s: 6.5 }
export const SKILLS_AT = { x: -12, z: -13 }

// paths (polylines), drawn as sand on the grass
export const PATHS = [
  [[0, 6], [0, -21]],
  [[4, 0], [18, -1]],
  [[0, 6], [0, 40]],
  [[-4, 0], [-15, -1]],
  [[-3, 4], [-15, 18]],
  [[3, -4], [14, -19]],
  [[-3, -3], [-9, -10]],
]

// Projects on the east field: 8 pads, 2 rows of 4
const FEATURED = ['microvibe', 'farewise', 'tinytemp', 'noc', 'accumulator', 'foolingai', 'digit', 'safestride']
export const PADS = FEATURED.map((id, i) => {
  const p = projects.find((q) => q.id === id)
  return {
    id: `p-${id}`,
    kind: 'project',
    x: PROJECTS_AT.x - 7.5 + (i % 4) * 5,
    z: PROJECTS_AT.z - 3 + Math.floor(i / 4) * 6,
    r: 2.4,
    category: p.category,
    kicker: p.meta,
    title: p.title,
    blurb: p.blurb,
    tags: p.tags,
    award: p.award,
    links: p.links,
    anchor: `#p-${id}`,
    action: 'See it on the page',
  }
})

// Experience: a milestone post per role, oldest nearest the hub
export const MILESTONES = [...experiences].reverse().map((e, i) => ({
  id: `role-${i}`,
  kind: 'role',
  x: i % 2 ? 3.4 : -3.4,
  z: EXPERIENCE_AT.z - 3 + i * 4.6,
  r: 2.6,
  kicker: e.period,
  title: e.title,
  sub: e.company,
  bullets: e.bullets,
  current: Boolean(e.current),
  anchor: '#experience',
  action: 'See my experience',
}))

const SKILL_LIST = skillGroups.map((g) => ({ name: g.name, items: g.skills.map((s) => s.name) }))

export const PLACES = [
  {
    id: 'hub',
    kind: 'place',
    x: HUB.x,
    z: HUB.z,
    r: 4.5,
    label: 'START',
    kicker: 'Hi, I’m Aadvik',
    title: 'Computer engineer',
    blurb:
      'I graduated from UMass Amherst in May 2026 with a B.S. in Computer Engineering. I build the hardware, the firmware, and the software around it, and I’m open to full-time roles in embedded, firmware, hardware, VLSI or software engineering.',
    hint: 'Every stop on this island is part of my portfolio. The signs point the way.',
    anchor: '#about',
    action: 'Read about me',
  },
  {
    id: 'echosafe',
    kind: 'place',
    x: ECHO.x,
    z: ECHO.z,
    r: 8,
    label: 'ECHOSAFE LAB',
    kicker: 'Featured · senior design capstone · team lead',
    title: 'EchoSafe',
    blurb:
      'An ear-worn wearable that tells deaf and hard-of-hearing people what a sound was and which way it came from. Four mics and an ESP32-S3 run a 91% accurate sound classifier, and a haptic motor buzzes on the side the sound came from. I led the team, built the ML pipeline and did all the software-hardware integration.',
    hint: 'Press H (or HORN) to honk: the mics light up in the order they hear you, and the nearest motor buzzes.',
    anchor: '#echosafe',
    action: 'Open EchoSafe',
  },
  {
    id: 'projects',
    kind: 'place',
    x: PROJECTS_AT.x - 13,
    z: PROJECTS_AT.z,
    r: 3,
    label: 'PROJECTS',
    kicker: 'Projects',
    title: 'Eight builds, one pad each',
    blurb: 'Hardware, chips, ML and software. Ride onto a pad to open a project.',
    anchor: '#projects',
    action: 'See all projects',
  },
  {
    id: 'experience',
    kind: 'place',
    x: EXPERIENCE_AT.x,
    z: EXPERIENCE_AT.z - 7,
    r: 2.5,
    label: 'EXPERIENCE',
    kicker: 'Experience',
    title: 'Ride the timeline',
    blurb: 'One post per role, oldest first. Ride past each one.',
    anchor: '#experience',
    action: 'See my experience',
  },
  {
    id: 'skills',
    kind: 'place',
    x: SKILLS_AT.x,
    z: SKILLS_AT.z,
    r: 5.5,
    label: 'SKILLS',
    kicker: 'Skills',
    title: 'What I work with',
    skills: SKILL_LIST,
    hint: 'Those crates are skills. Knock them all over.',
    anchor: '#skills',
    action: 'Explore my skills',
  },
  {
    id: 'pitch',
    kind: 'place',
    x: PITCH.x,
    z: PITCH.z,
    r: 9.5,
    label: 'THE PITCH',
    kicker: 'Off the clock',
    title: 'Real Madrid fan',
    blurb: 'When I’m not building things I’m watching Real Madrid.',
    hint: 'Ride into the ball and push it into a goal.',
  },
  {
    id: 'pass',
    kind: 'place',
    x: HILL.x,
    z: HILL.z,
    r: 6,
    label: 'THE HILL',
    kicker: 'Off the clock',
    title: 'Motorcycles',
    blurb: 'I ride a Royal Enfield Goan Classic 350 in Shack Black. The bike you’re on is my best guess at it in code.',
    hint: 'Hold Shift over the top to catch some air.',
  },
  {
    id: 'contact',
    kind: 'place',
    x: CONTACT.x,
    z: CONTACT.z,
    r: 6.5,
    label: 'CONTACT',
    kicker: 'Contact',
    title: 'Let’s talk',
    blurb: 'Open to full-time roles in embedded, firmware, hardware, VLSI or software engineering.',
    links: [
      { label: 'Email', href: 'mailto:aadvikmishra7@gmail.com' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/aadvikm' },
      { label: 'GitHub', href: 'https://github.com/Advk2k4' },
      { label: 'Résumé', href: '/AadvikMishra_Resume.pdf' },
    ],
    anchor: '#contact',
    action: 'Contact section',
  },
]

// Discoverable stops (for the "explored" counter)
export const STOPS = [...PLACES, ...PADS, ...MILESTONES]

// Skill crates: one per skill, stacked into a little wall
export const CRATES = ['Python', 'C / C++', 'Java', 'KiCad', 'ESP32-S3', 'PCB layout', 'Cadence', 'TensorFlow', 'React', 'MATLAB']

// Ramps: [x, z, heading (rad, 0 = north), length, height]
export const RAMPS = [
  [12, 15, -Math.PI / 2, 6, 1.8],
  [-14, -27, Math.PI / 4, 6, 2],
]
