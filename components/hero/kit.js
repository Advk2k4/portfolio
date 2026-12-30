// Small helpers shared by the pieces of the live scene.

import * as THREE from 'three'

export const none = () => null

// Blender world (z up) to three (y up)
export const v = (x, y, z) => new THREE.Vector3(x, z, -y)

// the parked pose, as in tools/blender/export.py
export const LEAN = THREE.MathUtils.degToRad(6.5)
export const HEADING = THREE.MathUtils.degToRad(-15)

// A point (or, with lean, a direction) in the bike's own frame, in the scene.
export function onBike([x, y, z], lean = true) {
  const l = lean ? LEAN : 0
  const y1 = y * Math.cos(l) + z * Math.sin(l)
  const z1 = -y * Math.sin(l) + z * Math.cos(l)
  return v(x * Math.cos(HEADING) - y1 * Math.sin(HEADING), x * Math.sin(HEADING) + y1 * Math.cos(HEADING), z1)
}

// The left mirror's glass: its middle, and the way it faces (MIRROR in bike.py).
const face = new THREE.Vector3(-1, -0.12, -0.04).normalize()
export const MIRROR = {
  at: onBike([0.1709 + face.x * 0.0088, 0.375 + face.y * 0.0088, 1.3727 + face.z * 0.0088]),
  facing: onBike([face.x, face.y, face.z]),
  up: onBike([0, 0, 1]),
  radius: 0.0645,
}

export function paintTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export const radial = (rgb, peak, power) => (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
  for (let i = 0; i <= 12; i += 1) r.addColorStop(i / 12, `rgba(${rgb},${(peak * Math.pow(1 - i / 12, power)).toFixed(3)})`)
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
}
