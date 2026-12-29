// Shared building blocks for the Night Ride Lab world: materials, a soft glow sprite texture,
// canvas textures for screens and signs, and the stylised motorcycle.
// Everything is built from primitives in code: no model or texture files to download.

import * as THREE from 'three'
import { HEX } from './palette'

let cache = null

// Materials are shared across the whole world (fewer shader programs, less memory).
export function mats() {
  if (cache) return cache
  const std = (color, roughness = 0.7, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  cache = {
    asphalt: std('#17191F', 0.32, 0.15),
    kerb: std('#3A3C44', 0.8),
    line: std(HEX.madrid, 0.5, 0, { emissive: '#8C8A84', emissiveIntensity: 0.25 }),
    grass: std('#1C2A24', 0.95),
    earth: std('#15120F', 0.95),
    plinth: std(HEX.shack, 0.85),
    sand: std('#5C5146', 0.95),
    seaWall: std('#9C978D', 0.85),
    concrete: std(HEX.madrid, 0.6),
    gold: std(HEX.gold, 0.35, 0.9),
    wood: std('#6E4A2E', 0.6),
    woodDark: std('#3E2A1C', 0.7),
    mat: std(HEX.bench, 0.9),
    pcb: std('#164233', 0.45, 0.1),
    plastic: std('#2A2C31', 0.55),
    plasticLight: std('#C9C6BD', 0.5),
    metal: std('#8D9199', 0.35, 0.8),
    chrome: std('#E6E8EC', 0.12, 1),
    black: std(HEX.shack, 0.6, 0.2),
    wall: std('#2A2B31', 0.9),
    wallWarm: std('#3A3029', 0.9),
    paper: std('#EFE8D8', 0.9),
    marble: std('#E7E3DA', 0.25),
    awning: std(HEX.coral, 0.8),
    leaf: std('#1F3A2C', 0.9),
    palm: std('#2D4A33', 0.85),
    trunk: std('#3B2B1F', 0.9),
    rubber: std('#1A1A1A', 0.9),
    leather: std('#5E3A24', 0.75),
    // things that give off light: unlit so they read as sources
    floodLamp: new THREE.MeshBasicMaterial({ color: HEX.flood }),
    warmLamp: new THREE.MeshBasicMaterial({ color: '#FFD9A0' }),
    coldWindow: new THREE.MeshBasicMaterial({ color: '#9DB8FF' }),
    coralLamp: new THREE.MeshBasicMaterial({ color: '#FFC2A8' }),
  }
  return cache
}

// A soft round glow (for lamp halos, floodlight glare, headlamp bloom). Cheaper than bloom.
let glowTex = null
export function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  grd.addColorStop(0.6, 'rgba(255,255,255,0.08)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  glowTex = new THREE.CanvasTexture(c)
  glowTex.colorSpace = THREE.SRGBColorSpace
  return glowTex
}

// Draw on a canvas and get a texture back.
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// The stylised retro single-cylinder motorcycle: matte black, chrome, teardrop tank, spoked
// wheels, round headlamp. Inspired by Aadvik's bike; not a replica, no badges or logos.
// Faces -z, origin on the ground between the wheels, about 2.1 units long.
export function makeBike() {
  const M = mats()
  const black = new THREE.MeshStandardMaterial({ color: HEX.shack, roughness: 0.7, metalness: 0.2 })
  const gloss = new THREE.MeshStandardMaterial({ color: '#16171B', roughness: 0.3, metalness: 0.4 })
  const engine = new THREE.MeshStandardMaterial({ color: '#7F858D', roughness: 0.35, metalness: 0.85 })
  const lamp = new THREE.MeshBasicMaterial({ color: HEX.flood })
  const tail = new THREE.MeshBasicMaterial({ color: '#9E1B0C' })
  const dial = new THREE.MeshBasicMaterial({ color: '#E9E2CF' })

  const root = new THREE.Group()
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = root) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }
  const R = 0.34
  const wheel = (z) => {
    const w = new THREE.Group()
    w.position.set(0, R, z)
    root.add(w)
    add(new THREE.TorusGeometry(R, 0.075, 10, 32), M.rubber, 0, 0, 0, 0, Math.PI / 2, 0, w)
    add(new THREE.TorusGeometry(R - 0.07, 0.016, 6, 32), M.chrome, 0, 0, 0, 0, Math.PI / 2, 0, w)
    add(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), M.chrome, 0, 0, 0, 0, 0, Math.PI / 2, w)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      add(new THREE.CylinderGeometry(0.005, 0.005, R - 0.08, 4), M.chrome, 0, (Math.cos(a) * (R - 0.08)) / 2, (Math.sin(a) * (R - 0.08)) / 2, a, 0, 0, w)
    }
    return w
  }
  wheel(0.72)
  wheel(-0.72)
  // fenders
  add(new THREE.TorusGeometry(R + 0.06, 0.05, 6, 18, Math.PI * 0.95), black, 0, R, 0.72, 0, Math.PI / 2, Math.PI * 0.1)
  add(new THREE.TorusGeometry(R + 0.06, 0.045, 6, 18, Math.PI * 0.7), black, 0, R, -0.72, 0, Math.PI / 2, Math.PI * 0.2)
  add(new THREE.BoxGeometry(0.12, 0.05, 0.06), tail, 0, 0.83, 1.12)
  // forks, headlamp nacelle, bars, dials
  for (const x of [-0.09, 0.09]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), M.chrome, x, 0.72, -0.62, -0.32, 0, 0)
  add(new THREE.SphereGeometry(0.15, 18, 14), gloss, 0, 1.02, -0.52)
  add(new THREE.TorusGeometry(0.13, 0.02, 8, 26), M.chrome, 0, 1.02, -0.65)
  add(new THREE.CircleGeometry(0.12, 24), lamp, 0, 1.02, -0.66, Math.PI, 0, 0)
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.82, 8), M.chrome, 0, 1.2, -0.42, 0, 0, Math.PI / 2)
  for (const x of [-0.4, 0.4]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), M.rubber, x, 1.2, -0.42, 0, 0, Math.PI / 2)
  for (const x of [-0.07, 0.07]) {
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), M.chrome, x, 1.24, -0.38, Math.PI / 2 - 0.5, 0, 0)
    add(new THREE.CircleGeometry(0.036, 16), dial, x, 1.262, -0.39, -0.5 - Math.PI / 2 + Math.PI, 0, 0)
  }
  // frame
  add(new THREE.CylinderGeometry(0.035, 0.035, 1.25, 8), black, 0, 0.62, -0.05, Math.PI / 2 - 0.25, 0, 0)
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), black, 0, 0.55, 0.45, Math.PI / 2 + 0.55, 0, 0)
  // engine: crankcase, finned barrel, chrome covers
  add(new THREE.BoxGeometry(0.28, 0.3, 0.46), engine, 0, 0.42, 0.02)
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.14, 0.14, 0.025, 16), engine, 0, 0.6 + i * 0.045, -0.12)
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 20), M.chrome, 0.16, 0.42, 0.05, 0, 0, Math.PI / 2)
  add(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 20), M.chrome, -0.16, 0.4, -0.05, 0, 0, Math.PI / 2)
  // exhaust
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8), M.chrome, 0.12, 0.45, -0.3, Math.PI / 2 - 0.5, 0, 0)
  add(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 10), M.chrome, 0.18, 0.3, 0.2, Math.PI / 2, 0, 0)
  add(new THREE.CylinderGeometry(0.055, 0.045, 0.62, 14), M.chrome, 0.2, 0.36, 0.78, Math.PI / 2 - 0.12, 0, 0)
  // teardrop tank with a chrome strip (no badge)
  const tank = add(new THREE.SphereGeometry(0.2, 24, 16), gloss, 0, 0.92, -0.25)
  tank.scale.set(1.15, 0.95, 2.1)
  add(new THREE.BoxGeometry(0.025, 0.025, 0.7), M.chrome, 0, 1.11, -0.26)
  // sprung seat and pillion
  add(new THREE.BoxGeometry(0.3, 0.08, 0.36), M.leather, 0, 0.97, 0.18)
  for (const x of [-0.08, 0.08]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), M.chrome, x, 0.88, 0.3)
  add(new THREE.BoxGeometry(0.26, 0.07, 0.3), M.leather, 0, 0.92, 0.6)
  for (const x of [-0.15, 0.15]) add(new THREE.BoxGeometry(0.06, 0.18, 0.22), black, x, 0.72, 0.32)
  // side stand
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), black, -0.22, 0.2, 0.05, 0.2, 0, 0.6)
  return root
}
