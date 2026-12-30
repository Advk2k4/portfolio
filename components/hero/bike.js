// A stylised retro single-cylinder motorcycle, built from primitives in code (no model file to
// download). Matte Shack Black, spoked wheels, round headlamp, sprung saddle, peashooter exhaust.
// Inspired by Aadvik's bike, not a replica: no badges, logos or brand marks anywhere.
// Units are metres. The bike faces -z, the ground is y = 0, the origin sits between the wheels.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const UP = new THREE.Vector3(0, 1, 0)
const v = (x, y, z) => new THREE.Vector3(x, y, z)

// A cylinder running from a to b (geometry already placed, ready to merge).
function rod(a, b, r, radial = 8, r2 = r) {
  const dir = new THREE.Vector3().subVectors(b, a)
  const g = new THREE.CylinderGeometry(r2, r, dir.length(), radial, 1)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return g
}

// A bent tube through a list of points.
function tube(points, r, seg = 48, radial = 10) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'centripetal'), seg, r, radial, false)
}

// A coil spring between two points.
function spring(a, b, r, turns, wire) {
  const len = a.distanceTo(b)
  const pts = []
  for (let i = 0; i <= turns * 16; i++) {
    const t = i / (turns * 16)
    const ang = t * turns * Math.PI * 2
    pts.push(v(Math.cos(ang) * r, t * len, Math.sin(ang) * r))
  }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 24, wire, 5, false)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3().subVectors(b, a).normalize()))
  g.translate(a.x, a.y, a.z)
  return g
}

// A unit sphere pushed into a teardrop / saddle shape. f(t) gives [half width, half height] along the
// length (t = 0 front, 1 rear); flat squashes the underside.
function shaped(len, f, flat = 0.55) {
  const g = new THREE.SphereGeometry(1, 56, 32)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    let y = p.getY(i)
    const z = p.getZ(i)
    const t = (z + 1) / 2
    const [w, h] = f(t)
    if (y < 0) y *= flat
    p.setXYZ(i, x * w, y * h, z * (len / 2))
  }
  g.computeVertexNormals()
  return g
}

export function bikeMaterials() {
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: '#121215', roughness: 0.5, metalness: 0.15, clearcoat: 0.18, clearcoatRoughness: 0.6, envMapIntensity: 0.55 }),
    frame: new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.62, metalness: 0.25 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#F1F2F4', roughness: 0.07, metalness: 1 }),
    alloy: new THREE.MeshStandardMaterial({ color: '#9EA3AA', roughness: 0.28, metalness: 0.92 }),
    engine: new THREE.MeshStandardMaterial({ color: '#1E2023', roughness: 0.45, metalness: 0.7, envMapIntensity: 0.6 }),
    fin: new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.45, metalness: 0.55, envMapIntensity: 0.55 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#0C0C0E', roughness: 0.88 }),
    leather: new THREE.MeshStandardMaterial({ color: '#21170F', roughness: 0.62, metalness: 0.05 }),
    lens: new THREE.MeshBasicMaterial({ color: '#FFF6E2' }),
    lensRing: new THREE.MeshBasicMaterial({ color: '#FFE3A8' }),
    dial: new THREE.MeshBasicMaterial({ color: '#D9D2BF' }),
    tail: new THREE.MeshBasicMaterial({ color: '#B3200F' }),
    amber: new THREE.MeshStandardMaterial({ color: '#6B3A0E', roughness: 0.3, metalness: 0.1 }),
  }
}

// Positions other parts of the scene need (bike space, before the lean).
export const BIKE = {
  headlamp: v(0, 0.93, -0.66), // centre of the lens
  steerHead: v(0, 0.99, -0.43),
  rake: 0.41, // steering axis tilt from vertical (rad)
  engine: v(-0.15, 0.4, -0.02), // left side of the crankcase, for the label
}

export function makeBike({ steer = 0.32 } = {}) {
  const M = bikeMaterials()
  const root = new THREE.Group()
  const buckets = new Map() // material -> geometries, merged at the end (few draw calls)
  const put = (mat, g) => {
    if (!buckets.has(mat)) buckets.set(mat, [])
    buckets.get(mat).push(g)
  }
  const frontBuckets = new Map()
  const putF = (mat, g) => {
    g.translate(-BIKE.steerHead.x, -BIKE.steerHead.y, -BIKE.steerHead.z) // front parts are built in steering-head space
    if (!frontBuckets.has(mat)) frontBuckets.set(mat, [])
    frontBuckets.get(mat).push(g)
  }

  // ---- wheels ----
  const wheel = (cz, R, tyreR, drum, add) => {
    const cy = R + tyreR
    const yz = (g) => g.rotateY(Math.PI / 2).translate(0, cy, cz)
    // tyre: a torus with a slightly squared section reads as a real tyre
    const tyre = new THREE.TorusGeometry(R, tyreR, 18, 72)
    tyre.scale(1, 1, 0.82)
    add(M.rubber, yz(tyre))
    // rim: a shallow chrome channel plus two lips
    const band = new THREE.CylinderGeometry(R - tyreR * 0.75, R - tyreR * 0.75, 0.05, 72, 1, true)
    band.rotateZ(Math.PI / 2).translate(0, cy, cz)
    add(M.chrome, band)
    for (const s of [-1, 1]) add(M.chrome, new THREE.TorusGeometry(R - tyreR * 0.72, 0.007, 6, 72).rotateY(Math.PI / 2).translate(s * 0.024, cy, cz))
    // hub (a drum brake on the front)
    add(M.alloy, new THREE.CylinderGeometry(drum, drum, 0.1, 32).rotateZ(Math.PI / 2).translate(0, cy, cz))
    add(M.engine, new THREE.CylinderGeometry(drum * 0.55, drum * 0.55, 0.13, 20).rotateZ(Math.PI / 2).translate(0, cy, cz))
    // 40 crossed spokes, laced from both hub flanges to the rim
    const spokes = []
    const n = 40
    const rimR = R - tyreR * 0.78
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1
      const a = (i / n) * Math.PI * 2
      const a2 = a + (i % 4 < 2 ? 0.34 : -0.34) // tangential lacing
      const hub = v(side * 0.045, cy + Math.sin(a) * drum * 0.85, cz + Math.cos(a) * drum * 0.85)
      const rim = v(side * 0.01, cy + Math.sin(a2) * rimR, cz + Math.cos(a2) * rimR)
      spokes.push(rod(hub, rim, 0.0028, 4))
    }
    add(M.chrome, mergeGeometries(spokes))
    return cy
  }
  wheel(0.69, 0.27, 0.058, 0.07, put) // rear
  // the front wheel lives on the steering assembly
  const frontAxle = v(0, 0.28 + 0.052, -0.72)
  wheel(-0.72, 0.28, 0.052, 0.088, putF)

  // ---- fenders ----
  const fender = (cz, cy, R, w, start, len, add) => {
    const g = new THREE.CylinderGeometry(R, R, w, 48, 1, true, start, len)
    g.rotateZ(Math.PI / 2).translate(0, cy, cz)
    add(M.paint, g)
  }
  // rear: from just ahead of the top round to behind the wheel
  fender(0.69, 0.328, 0.36, 0.15, Math.PI * 0.02, Math.PI * 0.62, put)
  fender(-0.72, frontAxle.y, 0.355, 0.12, -Math.PI * 0.42, Math.PI * 0.68, putF)
  // fender stays
  for (const s of [-1, 1]) {
    put(M.chrome, rod(v(s * 0.08, 0.33, 0.74), v(s * 0.08, 0.6, 0.98), 0.007))
    putF(M.chrome, rod(v(s * 0.065, frontAxle.y, -0.72), v(s * 0.065, 0.56, -0.98), 0.006))
  }

  // ---- front fork, nacelle, headlamp, bars (steering-head space) ----
  for (const s of [-1, 1]) {
    const x = s * 0.088
    putF(M.chrome, rod(v(x, 0.9, -0.462), v(x, 0.52, -0.625), 0.021, 16))
    putF(M.paint, rod(v(x, 0.55, -0.612), v(x, frontAxle.y + 0.01, -0.712), 0.031, 16))
    putF(M.paint, rod(v(x, 1.02, -0.42), v(x, 0.84, -0.497), 0.036, 18)) // classic fork covers
  }
  putF(M.frame, new RoundedBoxGeometry(0.24, 0.035, 0.09, 2, 0.012).rotateX(-BIKE.rake).translate(0, 1.0, -0.43))
  putF(M.frame, new RoundedBoxGeometry(0.24, 0.035, 0.08, 2, 0.012).rotateX(-BIKE.rake).translate(0, 0.86, -0.49))
  // headlamp: matte bucket, chrome bezel, glowing lens
  const lamp = BIKE.headlamp
  const bucket = new THREE.SphereGeometry(0.112, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2)
  bucket.rotateX(Math.PI / 2).scale(1, 1, 0.85).translate(lamp.x, lamp.y, lamp.z + 0.02)
  putF(M.paint, bucket)
  putF(M.chrome, new THREE.TorusGeometry(0.106, 0.012, 12, 56).translate(lamp.x, lamp.y, lamp.z + 0.004))
  putF(M.lensRing, new THREE.CircleGeometry(0.1, 48).rotateY(Math.PI).translate(lamp.x, lamp.y, lamp.z + 0.008))
  const dome = new THREE.SphereGeometry(0.16, 40, 12, 0, Math.PI * 2, 0, 0.62)
  dome.rotateX(-Math.PI / 2).translate(lamp.x, lamp.y, lamp.z + 0.12)
  putF(M.lens, dome)
  for (const s of [-1, 1]) {
    putF(M.paint, rod(v(s * 0.088, 0.96, -0.47), v(s * 0.1, 0.93, -0.6), 0.012)) // lamp ears
    // round indicators on stalks
    putF(M.chrome, rod(v(s * 0.1, 0.9, -0.52), v(s * 0.2, 0.9, -0.55), 0.008))
    putF(M.chrome, new THREE.SphereGeometry(0.028, 16, 10).scale(1, 1, 1.3).translate(s * 0.215, 0.9, -0.56))
    putF(M.amber, new THREE.CircleGeometry(0.022, 16).rotateY(Math.PI).translate(s * 0.215, 0.9, -0.596))
  }
  // speedo pod on top of the nacelle
  putF(M.chrome, new THREE.CylinderGeometry(0.052, 0.046, 0.05, 32).rotateX(-0.55).translate(0, 1.07, -0.47))
  putF(M.dial, new THREE.CircleGeometry(0.043, 32).rotateX(-Math.PI / 2 - 0.55).translate(0, 1.095, -0.456))
  // handlebar, grips and levers
  const bar = [v(-0.37, 1.13, -0.26), v(-0.27, 1.12, -0.31), v(-0.14, 1.08, -0.4), v(0, 1.065, -0.43), v(0.14, 1.08, -0.4), v(0.27, 1.12, -0.31), v(0.37, 1.13, -0.26)]
  putF(M.chrome, tube(bar, 0.012, 64, 10))
  for (const s of [-1, 1]) {
    putF(M.rubber, rod(v(s * 0.3, 1.125, -0.29), v(s * 0.42, 1.13, -0.25), 0.019, 14))
    putF(M.chrome, rod(v(s * 0.24, 1.12, -0.34), v(s * 0.38, 1.1, -0.36), 0.006))
  }

  // ---- frame ----
  put(M.frame, tube([v(0, 0.99, -0.42), v(0, 0.93, -0.18), v(0, 0.89, 0.05), v(0, 0.78, 0.2), v(0, 0.46, 0.24)], 0.022))
  put(M.frame, tube([v(0, 0.93, -0.42), v(0, 0.6, -0.33), v(0, 0.25, -0.24), v(0, 0.13, -0.05), v(0, 0.16, 0.16), v(0, 0.42, 0.24)], 0.021))
  for (const s of [-1, 1]) {
    put(M.frame, tube([v(s * 0.02, 0.86, 0.12), v(s * 0.1, 0.84, 0.3), v(s * 0.11, 0.82, 0.58), v(s * 0.1, 0.8, 0.72)], 0.014))
    // swingarm
    put(M.frame, rod(v(s * 0.095, 0.4, 0.22), v(s * 0.095, 0.328, 0.69), 0.019, 10))
    // rear shocks: chrome spring over a black damper
    const lo = v(s * 0.11, 0.33, 0.62)
    const hi = v(s * 0.11, 0.8, 0.5)
    put(M.frame, rod(lo, hi, 0.016, 10))
    const a = lo.clone().lerp(hi, 0.16)
    const b = lo.clone().lerp(hi, 0.78)
    put(M.chrome, spring(a, b, 0.03, 9, 0.0055))
    put(M.chrome, rod(hi.clone().lerp(lo, 0.06), hi.clone().lerp(lo, 0.2), 0.032, 16))
  }
  put(M.frame, rod(v(-0.11, 0.4, 0.22), v(0.11, 0.4, 0.22), 0.022, 10)) // swingarm pivot

  // ---- engine ----
  put(M.engine, new RoundedBoxGeometry(0.22, 0.25, 0.44, 4, 0.07).translate(0, 0.33, 0.02))
  // left: a big polished primary cover; right: the round timing cover
  put(M.alloy, new THREE.CylinderGeometry(0.115, 0.115, 0.03, 40).rotateZ(Math.PI / 2).scale(1, 0.95, 1.55).translate(-0.125, 0.32, 0.07))
  put(M.alloy, new THREE.CylinderGeometry(0.1, 0.1, 0.03, 40).rotateZ(Math.PI / 2).translate(0.125, 0.34, -0.06))
  for (const s of [-1, 1]) put(M.engine, new THREE.TorusGeometry(s < 0 ? 0.112 : 0.098, 0.008, 6, 40).rotateY(Math.PI / 2).scale(1, 1, s < 0 ? 1.55 : 1).translate(s * 0.142, s < 0 ? 0.32 : 0.34, s < 0 ? 0.07 : -0.06))
  // finned barrel and head, tilted forward
  const cyl = []
  const fins = []
  for (let i = 0; i < 11; i++) {
    const r = 0.1 - Math.abs(i - 5) * 0.003 + (i > 7 ? 0.01 : 0)
    fins.push(new THREE.CylinderGeometry(r, r, 0.011, 36).rotateY(i * 0.1).translate(0, 0.07 + i * 0.024, 0))
  }
  cyl.push(new THREE.CylinderGeometry(0.06, 0.068, 0.3, 24).translate(0, 0.19, 0))
  const rocker = new RoundedBoxGeometry(0.16, 0.06, 0.15, 3, 0.03).translate(0, 0.35, 0)
  const tilt = (g) => g.rotateX(-0.24).translate(0, 0.42, -0.1)
  put(M.fin, tilt(mergeGeometries(fins)))
  put(M.engine, tilt(mergeGeometries(cyl)))
  put(M.alloy, tilt(rocker))
  put(M.chrome, rod(v(0.07, 0.42, 0.02), v(0.07, 0.75, -0.06), 0.011, 10)) // pushrod tube
  put(M.rubber, rod(v(-0.08, 0.72, -0.12), v(-0.15, 0.73, -0.14), 0.014, 10)) // plug lead cap
  // carburettor and air box behind the barrel
  put(M.alloy, new THREE.CylinderGeometry(0.035, 0.035, 0.08, 20).rotateZ(Math.PI / 2).translate(0.06, 0.6, 0.12))
  put(M.paint, new RoundedBoxGeometry(0.2, 0.17, 0.2, 3, 0.04).translate(0, 0.62, 0.24))

  // ---- exhaust (right side): header bend into a long peashooter ----
  put(M.chrome, tube([v(0.03, 0.62, -0.25), v(0.07, 0.48, -0.36), v(0.12, 0.26, -0.33), v(0.15, 0.2, -0.12), v(0.16, 0.22, 0.2), v(0.17, 0.27, 0.34)], 0.022, 64, 14))
  put(M.chrome, rod(v(0.17, 0.26, 0.3), v(0.18, 0.37, 0.98), 0.036, 24, 0.044))
  put(M.alloy, new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20).rotateX(Math.PI / 2 - 0.15).translate(0.18, 0.372, 0.99))

  // ---- tank: rounded teardrop, knee pads, filler cap (no badge) ----
  const tank = shaped(0.6, (t) => [0.165 * (1 - 0.42 * t * t), 0.125 * (1 - 0.25 * t)], 0.62)
  tank.rotateX(0.09).translate(0, 0.985, -0.16)
  put(M.paint, tank)
  for (const s of [-1, 1]) put(M.rubber, new RoundedBoxGeometry(0.02, 0.075, 0.14, 3, 0.009).rotateY(s * 0.22).translate(s * 0.142, 0.95, -0.04))
  put(M.chrome, new THREE.CylinderGeometry(0.035, 0.038, 0.02, 28).translate(0, 1.108, -0.27))

  // ---- seats: sprung single saddle and pillion ----
  const saddle = shaped(0.34, (t) => [0.075 + 0.075 * t, 0.045], 0.35)
  saddle.translate(0, 0.86, 0.2)
  put(M.leather, saddle)
  for (const s of [-1, 1]) put(M.chrome, spring(v(s * 0.075, 0.74, 0.3), v(s * 0.075, 0.835, 0.31), 0.022, 7, 0.005))
  put(M.leather, new RoundedBoxGeometry(0.22, 0.06, 0.2, 3, 0.025).translate(0, 0.86, 0.54))
  put(M.chrome, tube([v(-0.12, 0.84, 0.45), v(-0.13, 0.84, 0.66), v(0, 0.84, 0.71), v(0.13, 0.84, 0.66), v(0.12, 0.84, 0.45)], 0.01))

  // ---- side boxes, chain guard, pegs, levers ----
  for (const s of [-1, 1]) {
    put(M.paint, new RoundedBoxGeometry(0.05, 0.17, 0.2, 3, 0.02).translate(s * 0.115, 0.64, 0.33))
    put(M.rubber, rod(v(s * 0.1, 0.27, 0.12), v(s * 0.24, 0.27, 0.12), 0.018, 12))
  }
  put(M.paint, new RoundedBoxGeometry(0.02, 0.07, 0.42, 2, 0.008).translate(0.125, 0.38, 0.45))
  put(M.chrome, rod(v(-0.17, 0.28, 0.06), v(-0.17, 0.27, -0.12), 0.008)) // gear lever
  put(M.chrome, rod(v(0.17, 0.24, 0.1), v(0.17, 0.2, -0.08), 0.008)) // brake pedal
  put(M.chrome, rod(v(0.15, 0.36, 0.26), v(0.2, 0.25, 0.33), 0.009)) // kick start

  // ---- tail lamp and a blank plate ----
  put(M.frame, new RoundedBoxGeometry(0.1, 0.06, 0.07, 2, 0.02).translate(0, 0.68, 1.03))
  put(M.tail, new RoundedBoxGeometry(0.08, 0.04, 0.02, 2, 0.008).translate(0, 0.69, 1.07))
  put(M.frame, new RoundedBoxGeometry(0.17, 0.11, 0.01, 2, 0.004).rotateX(-0.25).translate(0, 0.59, 1.06))

  // ---- assemble: few merged meshes per material ----
  const build = (map, parent) => {
    for (const [mat, list] of map) {
      const mesh = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat)
      mesh.castShadow = mat !== M.lens && mat !== M.lensRing
      mesh.receiveShadow = true
      parent.add(mesh)
    }
  }
  build(buckets, root)
  // the front assembly turns about the raked steering axis
  const pivot = new THREE.Group()
  pivot.position.copy(BIKE.steerHead)
  pivot.rotation.x = BIKE.rake
  const steerG = new THREE.Group()
  steerG.rotation.y = steer
  const inner = new THREE.Group()
  inner.rotation.x = -BIKE.rake
  pivot.add(steerG)
  steerG.add(inner)
  root.add(pivot)
  build(frontBuckets, inner)
  // a handle to where the headlamp sits and points, for the beam and the light
  const lampAnchor = new THREE.Object3D()
  lampAnchor.position.set(lamp.x - BIKE.steerHead.x, lamp.y - BIKE.steerHead.y, lamp.z - BIKE.steerHead.z)
  const lampAim = new THREE.Object3D()
  lampAim.position.set(lamp.x - BIKE.steerHead.x, lamp.y - BIKE.steerHead.y - 0.93, lamp.z - BIKE.steerHead.z - 1.75)
  inner.add(lampAnchor, lampAim)
  root.userData = { lampAnchor, lampAim, materials: M }
  return root
}
