// "Aadvik's Ride": a small toon-shaded island you ride a motorcycle around. Every stop is part of
// the portfolio (see ./data.js). three.js draws it; cannon-es only runs the props (the football,
// the skill crates). The bike is an arcade controller on the analytic terrain height H(x, z),
// stepped at a fixed rate, with a chase camera that swings round behind it.
//
//   createWorld(container, { fonts, onZone, onEvent, onState }) -> api
//   api.setActive(bool), api.setInput({ throttle, steer, boost }), api.jump(), api.horn(),
//   api.reset(), api.teleport(x, z, heading), api.startAudio(), api.setMuted(bool), api.dispose()

import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createAudio } from './audio'
import { makeBike } from './bike'
import {
  ISLAND,
  RIDE,
  PATH_HALF,
  SPAWN,
  ECHO,
  PROJECTS_AT,
  EXPERIENCE_AT,
  PITCH,
  CONTACT,
  HILL,
  SKILLS_AT,
  PATHS,
  PADS,
  MILESTONES,
  PLACES,
  STOPS,
  CRATES,
  RAMPS,
} from './data'

const C = {
  ink: '#22201C',
  paper: '#FBF6EA',
  signal: '#FF5B23',
  lime: '#D5F542',
  cobalt: '#1F45F5',
  gold: '#E2B23C',
  grassA: '#79BD5E',
  grassB: '#A2D161',
  path: '#EBD5A0',
  beach: '#F3E1AE',
  wet: '#D6B57F',
  water: '#4CC3DA',
  shallow: '#9FE6E6',
  skyTop: '#4FAEF0',
  horizon: '#FFE4BC',
}
const CAT = { hardware: C.signal, vlsi: C.cobalt, ml: C.lime, software: '#3B3833' }

// ---------------- maths ----------------
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
const hash = (x, z) => {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x, z) {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash(xi, zi)
  const b = hash(xi + 1, zi)
  const c = hash(xi, zi + 1)
  const d = hash(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const fbm = (x, z) => vnoise(x, z) * 0.65 + vnoise(x * 2.03, z * 2.03) * 0.35
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

const SEGS = []
for (const line of PATHS) for (let i = 1; i < line.length; i++) SEGS.push([line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]])
function pathDist(x, z) {
  let best = 1e9
  for (const [x1, z1, x2, z2] of SEGS) {
    const dx = x2 - x1
    const dz = z2 - z1
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz)))
    const d = Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t))
    if (d < best) best = d
  }
  return best
}
const rectDist = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1))
// distance to the nearest flat area (places sit on flat ground)
function flatDist(x, z) {
  return Math.min(
    Math.hypot(x, z) - 8,
    Math.hypot(x - ECHO.x, z - ECHO.z) - 10,
    Math.hypot(x - CONTACT.x, z - CONTACT.z) - 8,
    Math.hypot(x - SKILLS_AT.x, z - SKILLS_AT.z) - 6,
    rectDist(x, z, PROJECTS_AT.x - 11, PROJECTS_AT.x + 10, PROJECTS_AT.z - 7, PROJECTS_AT.z + 8),
    rectDist(x, z, -6, 6, EXPERIENCE_AT.z - 8, EXPERIENCE_AT.z + 20),
    rectDist(x, z, PITCH.x - PITCH.hl - 3, PITCH.x + PITCH.hl + 3, PITCH.z - PITCH.hw - 4, PITCH.z + PITCH.hw + 3)
  )
}
const BASE = 0.25
function hTerrain(x, z) {
  const r = Math.hypot(x, z)
  const mask = smooth(PATH_HALF, PATH_HALF + 5, pathDist(x, z)) * smooth(0, 6, flatDist(x, z)) * (1 - smooth(33, 39, r))
  const bumps = (fbm(x * 0.07 + 2.3, z * 0.07 + 5.1) - 0.45) * 2.2
  const dh = Math.hypot(x - HILL.x, z - HILL.z)
  const hill = HILL.h * Math.exp(-(dh * dh) / (2 * HILL.s * HILL.s))
  return BASE + bumps * mask + hill - smooth(41, 54, r) * 3.3
}
function rampHeight(x, z) {
  let add = 0
  for (const [rx, rz, hd, len, ht] of RAMPS) {
    const dx = -Math.sin(hd)
    const dz = -Math.cos(hd)
    const u = (x - rx) * dx + (z - rz) * dz
    const v = (x - rx) * -dz + (z - rz) * dx
    if (Math.abs(v) < 1.9 && u > 0 && u < len) add = Math.max(add, (u / len) * ht)
  }
  return add
}
const H = (x, z) => hTerrain(x, z) + rampHeight(x, z)
function nearRamp(x, z, pad = 4) {
  for (const [rx, rz, hd, len] of RAMPS) {
    const dx = -Math.sin(hd)
    const dz = -Math.cos(hd)
    const u = (x - rx) * dx + (z - rz) * dz
    const v = (x - rx) * -dz + (z - rz) * dx
    if (Math.abs(v) < pad && u > -14 && u < len + 14) return true
  }
  return false
}

// ---------------- canvas helpers ----------------
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

// ---------------- the world ----------------
export function createWorld(container, opts = {}) {
  const { fonts = { mono: 'monospace', display: 'sans-serif', sans: 'sans-serif' }, onZone, onEvent, onState } = opts
  const fine = window.matchMedia('(pointer: fine)').matches
  const lowPower = !fine || window.innerWidth < 900
  const F = (w, s, fam = 'display') => `${w} ${s}px ${fam === 'mono' ? fonts.mono : fam === 'sans' ? fonts.sans : fonts.display}`

  // ----- renderer / scene -----
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const canvas = renderer.domElement
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' })
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(C.horizon, 80, 230)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  scene.environmentIntensity = 0.5
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 700)

  scene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(500, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { top: { value: new THREE.Color(C.skyTop) }, bottom: { value: new THREE.Color(C.horizon) } },
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = smoothstep(-0.02, 0.45, vP.y); gl_FragColor = vec4(mix(bottom, top, h), 1.0); }',
      })
    )
  )

  scene.add(new THREE.HemisphereLight('#CDE8FF', '#9A86C2', 1.35))
  const sun = new THREE.DirectionalLight('#FFE6BE', 2.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 120 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)

  // toon shading: three soft bands
  const gradient = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 195, 195, 195, 255, 255, 255, 255, 255]), 3, 1)
  gradient.minFilter = THREE.NearestFilter
  gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  const mats = new Map()
  const toon = (color, o = {}) => {
    const key = color + JSON.stringify(o)
    if (!o.map && mats.has(key)) return mats.get(key)
    const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...o })
    if (!o.map) mats.set(key, m)
    return m
  }
  const mesh = (geo, m, { cast = true, receive = true } = {}) => {
    const x = new THREE.Mesh(geo, m)
    x.castShadow = cast
    x.receiveShadow = receive
    return x
  }
  const put = (obj, x, y, z) => {
    obj.position.set(x, y, z)
    scene.add(obj)
    return obj
  }

  // ----- terrain -----
  {
    const size = 128
    const seg = lowPower ? 100 : 128
    const geo = new THREE.PlaneGeometry(size, size, seg, seg)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const a = new THREE.Color(C.grassA)
    const b = new THREE.Color(C.grassB)
    const path = new THREE.Color(C.path)
    const beach = new THREE.Color(C.beach)
    const wet = new THREE.Color(C.wet)
    const col = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = hTerrain(x, z)
      pos.setY(i, y)
      const r = Math.hypot(x, z)
      col.copy(a).lerp(b, smooth(0.3, 0.7, fbm(x * 0.09, z * 0.09)))
      col.lerp(path, 1 - smooth(PATH_HALF - 0.2, PATH_HALF + 0.7, pathDist(x, z)))
      col.lerp(beach, smooth(38.5, 41.5, r))
      col.lerp(wet, smooth(-0.1, -0.6, y))
      colors.set([col.r, col.g, col.b], i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    scene.add(mesh(geo, toon('#ffffff', { vertexColors: true }), { cast: false }))
  }

  // ----- sea -----
  const water = mesh(new THREE.CircleGeometry(520, 64), toon(C.water), { cast: false })
  water.rotation.x = -Math.PI / 2
  put(water, 0, -0.75, 0)
  const shallow = mesh(new THREE.RingGeometry(ISLAND - 3, ISLAND + 9, 96), new THREE.MeshBasicMaterial({ color: C.shallow, transparent: true, opacity: 0.75, depthWrite: false }), { cast: false })
  shallow.rotation.x = -Math.PI / 2
  put(shallow, 0, -0.72, 0)
  const foam = mesh(new THREE.RingGeometry(ISLAND - 0.6, ISLAND + 0.3, 128), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false }), { cast: false })
  foam.rotation.x = -Math.PI / 2
  put(foam, 0, -0.69, 0)

  // ----- collision shapes for the bike -----
  const circles = []
  const boxes = []

  // ----- trees, bushes, flowers, rocks -----
  const R = rng(7)
  const spots = (n, test, minGap = 2.2) => {
    const out = []
    let guard = 0
    while (out.length < n && guard++ < n * 60) {
      const a = R() * Math.PI * 2
      const r = Math.sqrt(R()) * 40
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (!test(x, z, r)) continue
      if (out.some(([px, pz]) => Math.hypot(px - x, pz - z) < minGap)) continue
      out.push([x, z, 0.75 + R() * 0.6])
    }
    return out
  }
  const free = (x, z, r, pad = 2.6) =>
    r < 39 && pathDist(x, z) > PATH_HALF + pad && flatDist(x, z) > pad && !nearRamp(x, z) && Math.hypot(x - HILL.x, z - HILL.z) > 4 && Math.hypot(x - SPAWN.x, z - SPAWN.z) > 8
  {
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const s = new THREE.Vector3()
    const inst = (geo, mat, list, place, colors) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length)
      list.forEach((it, i) => {
        place(it, p, s, e)
        im.setMatrixAt(i, m4.compose(p, q.setFromEuler(e), s))
        if (colors) im.setColorAt(i, new THREE.Color(colors[Math.floor(hash(it[0], it[1]) * colors.length)]))
      })
      im.castShadow = true
      im.receiveShadow = true
      scene.add(im)
      return im
    }
    const trees = spots(lowPower ? 60 : 85, (x, z, r) => free(x, z, r) && r > 12, 3.2)
    const round = trees.filter((_, i) => i % 3)
    const pines = trees.filter((_, i) => !(i % 3))
    inst(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 7), toon('#8B5A3C'), trees, ([x, z, k], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 0.8 * k, z)
      s2.set(k, k, k)
      e2.set(0, 0, 0)
    })
    const canopy = new THREE.IcosahedronGeometry(1.25, 1)
    inst(canopy, toon('#ffffff'), round, ([x, z, k], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 2.25 * k, z)
      s2.set(k, k * 1.05, k)
      e2.set(0, hash(x, z) * 6, 0)
    }, ['#4FA352', '#6BBF4C', '#3E8F4A', '#F0A33A', '#E8774A'])
    inst(canopy, toon('#ffffff'), round, ([x, z, k], p2, s2, e2) => {
      p2.set(x + 0.45 * k, hTerrain(x, z) + 2.95 * k, z - 0.2 * k)
      s2.set(k * 0.68, k * 0.68, k * 0.68)
      e2.set(0, 0, 0)
    }, ['#5CB458', '#7CCB55', '#4A9B50', '#F6B64A', '#F08A55'])
    inst(new THREE.ConeGeometry(1.15, 3, 7), toon('#2F7D4B'), pines, ([x, z, k], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 2.6 * k, z)
      s2.set(k, k, k)
      e2.set(0, hash(x, z) * 6, 0)
    })
    for (const [x, z, k] of trees) circles.push({ x, z, r: 0.35 * k + 0.25 })

    const bushes = spots(lowPower ? 40 : 70, (x, z, r) => free(x, z, r, 1.8), 1.6)
    inst(new THREE.IcosahedronGeometry(0.7, 1), toon('#ffffff'), bushes, ([x, z, k], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 0.25, z)
      s2.set(k * 1.2, k * 0.8, k)
      e2.set(0, hash(z, x) * 6, 0)
    }, ['#5DAF4D', '#7DC452', '#4E9E48'])

    const flowers = []
    for (let c = 0; c < (lowPower ? 26 : 40); c++) {
      const [cx, cz] = spots(1, (x, z, r) => free(x, z, r, 1.2), 0)[0] || [0, 30]
      for (let k = 0; k < 8; k++) flowers.push([cx + (R() - 0.5) * 3, cz + (R() - 0.5) * 3, 1])
    }
    inst(new THREE.IcosahedronGeometry(0.12, 0), toon('#ffffff'), flowers, ([x, z], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 0.12, z)
      s2.set(1, 1, 1)
      e2.set(0, 0, 0)
    }, ['#FFFFFF', '#FFD84A', '#FF8FB1', '#FF7A3D'])

    const tufts = spots(lowPower ? 220 : 380, (x, z, r) => r < 40 && pathDist(x, z) > PATH_HALF + 0.6 && flatDist(x, z) > 0.5, 0.6)
    const tm = inst(new THREE.ConeGeometry(0.09, 0.5, 3), toon('#5E9F43'), tufts, ([x, z, k], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 0.2, z)
      s2.set(k, k, k)
      e2.set(0, hash(x, z) * 3, 0)
    })
    tm.castShadow = false

    const rocks = spots(16, (x, z, r) => r > 36 && r < 41 && !nearRamp(x, z) && pathDist(x, z) > 3, 3)
    inst(new THREE.DodecahedronGeometry(0.9, 0), toon('#B9B2A4'), rocks, ([x, z, k], p2, s2, e2) => {
      p2.set(x, hTerrain(x, z) + 0.15, z)
      s2.set(k * 1.3, k * 0.75, k)
      e2.set(hash(x, z), hash(z, x) * 6, 0)
    })
    for (const [x, z, k] of rocks) circles.push({ x, z, r: k * 1.05 })
  }

  // clouds and far islets
  const clouds = []
  {
    const cm = toon('#FFFFFF')
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group()
      for (let k = 0; k < 4; k++) {
        const puff = mesh(new THREE.IcosahedronGeometry(2 + R() * 2.4, 1), cm, { cast: false, receive: false })
        puff.position.set(k * 2.6 - 4, R() * 1.1, R() * 1.6)
        puff.scale.y = 0.65
        g.add(puff)
      }
      const a = R() * Math.PI * 2
      const d = 45 + R() * 90
      g.position.set(Math.cos(a) * d, 30 + R() * 16, Math.sin(a) * d)
      g.userData.v = 0.5 + R() * 0.7
      scene.add(g)
      clouds.push(g)
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.6
      const d = 95 + i * 22
      const g = new THREE.Group()
      const isle = mesh(new THREE.CylinderGeometry(5 + i, 8 + i, 2, 18), toon(C.beach), { cast: false })
      isle.position.y = -0.4
      g.add(isle)
      const top = mesh(new THREE.SphereGeometry(4 + i, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#6DB852'), { cast: false })
      top.position.y = 0.5
      top.scale.y = 0.5
      g.add(top)
      const tr = mesh(new THREE.ConeGeometry(1.3, 4, 7), toon('#2F7D4B'), { cast: false })
      tr.position.set(1, 3, 0)
      g.add(tr)
      put(g, Math.cos(a) * d, -0.5, Math.sin(a) * d)
    }
  }

  // ----- physics (props only) -----
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) })
  world.allowSleep = true
  world.defaultContactMaterial.friction = 0.35
  world.defaultContactMaterial.restitution = 0.3
  {
    // a big box as the ground (cannon-es 0.20 raycasts miss rotated planes; boxes are reliable)
    const g = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(60, 1, 60)) })
    g.position.set(0, BASE - 1, 0)
    world.addBody(g)
  }
  const dynamics = []
  const addStatic = (shape, x, y, z) => {
    const b = new CANNON.Body({ mass: 0, shape })
    b.position.set(x, y, z)
    world.addBody(b)
    return b
  }
  const addDynamic = (obj, shape, mass, x, y, z, extra = {}) => {
    const b = new CANNON.Body({ mass, shape, linearDamping: 0.2, angularDamping: 0.3, sleepSpeedLimit: 0.25, ...extra })
    b.position.set(x, y, z)
    world.addBody(b)
    scene.add(obj)
    const d = { body: b, obj, home: { p: b.position.clone(), q: b.quaternion.clone() } }
    dynamics.push(d)
    return d
  }
  const resetBodies = (list) =>
    list.forEach((d) => {
      d.body.position.copy(d.home.p)
      d.body.quaternion.copy(d.home.q)
      d.body.velocity.setZero()
      d.body.angularVelocity.setZero()
      d.body.wakeUp()
    })
  const bikeBody = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(0.9) })
  world.addBody(bikeBody)

  // ----- text: floating labels, painted ground text, boards -----
  const sprites = [] // { s, x, z, near, far, big }
  // height is a fraction of the screen height: labels stay the same size however close you are
  const labelSprite = (text, { bg = C.ink, fg = C.paper, height = 0.04, sub = '', x, y, z, near = 0, far = 1e9, big = false }) => {
    const pad = 44
    const meas = document.createElement('canvas').getContext('2d')
    meas.font = F(800, 92)
    let w = meas.measureText(text).width
    if (sub) {
      meas.font = F(500, 40, 'mono')
      w = Math.max(w * 0.87, meas.measureText(sub).width)
    }
    const cw = Math.ceil(w + pad * 2)
    const ch = sub ? 200 : 140
    const tex = canvasTex(cw, ch + 16, (g) => {
      g.fillStyle = 'rgba(0,0,0,0.18)'
      roundRect(g, 4, 12, cw - 8, ch, 34)
      g.fill()
      g.fillStyle = bg
      roundRect(g, 4, 2, cw - 8, ch, 34)
      g.fill()
      g.fillStyle = fg
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      if (sub) {
        g.font = F(500, 40, 'mono')
        g.globalAlpha = 0.75
        g.fillText(sub, cw / 2, 52)
        g.globalAlpha = 1
        g.font = F(800, 80)
        g.fillText(text, cw / 2, 128)
      } else {
        g.font = F(800, 92)
        g.fillText(text, cw / 2, 2 + ch / 2 + 4)
      }
    })
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, sizeAttenuation: false }))
    const hh = height * ((ch + 16) / 140)
    s.scale.set((hh * cw) / (ch + 16), hh, 1)
    s.center.set(0.5, 0)
    s.renderOrder = 10
    put(s, x, y, z)
    sprites.push({ s, x, z, near, far, big })
    return s
  }
  // pick the biggest font size (up to max) that fits the width
  const fit = (g, text, weight, max, width, fam) => {
    let size = max
    g.font = F(weight, size, fam)
    while (size > 10 && g.measureText(text).width > width) {
      size -= 4
      g.font = F(weight, size, fam)
    }
  }
  // text painted on the ground, readable by someone riding with heading `facing`
  const paint = (w, h, x, z, facing, draw, y = 0.035) => {
    const tex = canvasTex(Math.round(w * 128), Math.round(h * 128), draw)
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon('#ffffff', { map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }))
    m.receiveShadow = true
    m.rotation.x = -Math.PI / 2
    const g = new THREE.Group()
    g.add(m)
    g.rotation.y = facing
    put(g, x, H(x, z) + y, z)
    return g
  }

  // ----- the hub: painted title, plaza and a signpost -----
  {
    const plaza = mesh(new THREE.CircleGeometry(7.5, 48), toon('#F6EAD0'), { cast: false })
    plaza.rotation.x = -Math.PI / 2
    put(plaza, 0, BASE + 0.02, 0)
    const ring = mesh(new THREE.RingGeometry(7.5, 7.8, 64), toon('#D9C49A'), { cast: false })
    ring.rotation.x = -Math.PI / 2
    put(ring, 0, BASE + 0.025, 0)
    paint(13, 2.6, 0, -1.6, 0, (g, w, h) => {
      g.fillStyle = C.ink
      fit(g, 'AADVIK MISHRA', 800, 250, w * 0.96)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('AADVIK MISHRA', w / 2, h / 2 + 14)
    })
    paint(12, 1.2, 0, 1.2, 0, (g, w, h) => {
      g.fillStyle = C.signal
      fit(g, 'COMPUTER ENGINEER · HARDWARE · FIRMWARE · SOFTWARE', 700, 64, w * 0.96, 'mono')
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('COMPUTER ENGINEER · HARDWARE · FIRMWARE · SOFTWARE', w / 2, h / 2)
    })

    // signpost: arrows to the big places
    const sx = 6.8
    const sz = 7.5
    put(mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 8), toon('#7A5233')), sx, BASE + 2.2, sz)
    circles.push({ x: sx, z: sz, r: 0.35 })
    const targets = [
      ['ECHOSAFE', ECHO.x, ECHO.z, C.lime, C.ink],
      ['PROJECTS', PROJECTS_AT.x, PROJECTS_AT.z, C.signal, C.ink],
      ['EXPERIENCE', 0, 30, C.ink, C.paper],
      ['THE PITCH', PITCH.x, PITCH.z, '#FFFFFF', C.ink],
      ['CONTACT', CONTACT.x, CONTACT.z, C.cobalt, '#FFFFFF'],
    ]
    targets.forEach(([text, tx, tz, bg, fg], i) => {
      const g = new THREE.Group()
      g.rotation.y = Math.atan2(-(tz - sz), tx - sx)
      put(g, sx, BASE + 3.9 - i * 0.55, sz)
      const draw = (flip) => (gg, w, h) => {
        gg.fillStyle = bg
        gg.beginPath()
        if (!flip) {
          gg.moveTo(0, 6)
          gg.lineTo(w - 46, 6)
          gg.lineTo(w - 4, h / 2)
          gg.lineTo(w - 46, h - 6)
          gg.lineTo(0, h - 6)
        } else {
          gg.moveTo(w, 6)
          gg.lineTo(46, 6)
          gg.lineTo(4, h / 2)
          gg.lineTo(46, h - 6)
          gg.lineTo(w, h - 6)
        }
        gg.closePath()
        gg.fill()
        gg.fillStyle = fg
        gg.font = F(800, 60)
        gg.textAlign = 'center'
        gg.textBaseline = 'middle'
        gg.fillText(text, flip ? w / 2 + 18 : w / 2 - 18, h / 2 + 3)
      }
      for (const flip of [false, true]) {
        const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.45), toon('#ffffff', { map: canvasTex(512, 96, draw(flip)), transparent: true }))
        board.castShadow = true
        board.position.set(1.2, 0, flip ? -0.02 : 0.02)
        if (flip) board.rotation.y = Math.PI
        g.add(board)
      }
    })
  }

  // ----- EchoSafe Lab -----
  const towers = []
  {
    const plaza = mesh(new THREE.CircleGeometry(9, 48), toon('#EEE6D5'), { cast: false })
    plaza.rotation.x = -Math.PI / 2
    put(plaza, ECHO.x, BASE + 0.02, ECHO.z)
    put(mesh(new THREE.CylinderGeometry(2.2, 2.5, 0.9, 32), toon(C.ink)), ECHO.x, BASE + 0.45, ECHO.z - 2)
    circles.push({ x: ECHO.x, z: ECHO.z - 2, r: 2.5 })
    // a bust wearing the device: one unit on each ear
    const skin = toon('#F1DEC6')
    const neck = mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.1, 20), skin)
    put(neck, ECHO.x, BASE + 1.4, ECHO.z - 2)
    const head = mesh(new THREE.SphereGeometry(1.35, 32, 24), skin, { receive: false })
    head.scale.set(0.9, 1.08, 1)
    put(head, ECHO.x, BASE + 2.95, ECHO.z - 2)
    const hair = mesh(new THREE.SphereGeometry(1.4, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), toon('#2A2522'), { receive: false })
    hair.scale.set(0.93, 1.1, 1.03)
    hair.rotation.x = -0.25
    put(hair, ECHO.x, BASE + 3.0, ECHO.z - 2.05)
    for (const s of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(0.11, 12, 8), toon(C.ink), { cast: false })
      put(eye, ECHO.x + s * 0.42, BASE + 3.1, ECHO.z - 2 + 1.25)
      const unit = mesh(new THREE.SphereGeometry(0.42, 20, 14), toon(C.lime))
      unit.scale.set(0.55, 1, 0.75)
      put(unit, ECHO.x + s * 1.28, BASE + 2.95, ECHO.z - 2.15)
      const hook = mesh(new THREE.TorusGeometry(0.32, 0.07, 8, 20, Math.PI), toon(C.ink))
      hook.rotation.y = Math.PI / 2
      put(hook, ECHO.x + s * 1.26, BASE + 3.35, ECHO.z - 2.2)
      const dot = mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: C.signal }), { cast: false })
      put(dot, ECHO.x + s * 1.52, BASE + 3.05, ECHO.z - 2.1)
    }
    ;[
      ['NW', -6, -6],
      ['NE', 6, -6],
      ['SW', -6, 4.5],
      ['SE', 6, 4.5],
    ].forEach(([name, dx, dz]) => {
      const g = new THREE.Group()
      put(g, ECHO.x + dx, BASE, ECHO.z + dz)
      const pole = mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.6, 16), toon('#DADDE2'))
      pole.position.y = 1.3
      g.add(pole)
      const head = mesh(new THREE.SphereGeometry(0.42, 16, 12), toon('#3A3A3A'))
      head.position.y = 2.85
      g.add(head)
      const motorMat = new THREE.MeshToonMaterial({ color: C.ink, gradientMap: gradient })
      const motor = mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), motorMat)
      motor.position.y = 3.4
      g.add(motor)
      circles.push({ x: ECHO.x + dx, z: ECHO.z + dz, r: 0.7 })
      towers.push({ name, x: ECHO.x + dx, z: ECHO.z + dz, motor, motorMat, lit: 0, flash: 0, buzz: 0 })
      labelSprite(`MIC ${name}`, { bg: C.paper, fg: C.ink, height: 0.022, near: 0, x: ECHO.x + dx, y: BASE + 3.75, z: ECHO.z + dz, far: 26 })
    })
  }

  // ----- Projects: one pad per project -----
  const pads = []
  for (const p of PADS) {
    const color = CAT[p.category] || C.signal
    put(mesh(new THREE.CylinderGeometry(2, 2.15, 0.22, 40), toon(C.paper)), p.x, BASE + 0.11, p.z)
    const ringMat = new THREE.MeshToonMaterial({ color, gradientMap: gradient })
    const ring = mesh(new THREE.TorusGeometry(1.7, 0.14, 8, 40), ringMat)
    ring.rotation.x = -Math.PI / 2
    put(ring, p.x, BASE + 0.24, p.z)
    const gem = mesh(new THREE.OctahedronGeometry(0.55, 0), new THREE.MeshToonMaterial({ color, gradientMap: gradient, emissive: color, emissiveIntensity: 0.15 }))
    put(gem, p.x, BASE + 1.4, p.z)
    pads.push({ id: p.id, gem, ringMat, seen: false, phase: hash(p.x, p.z) * 6 })
    const short = p.title.length > 22 ? `${p.title.split(' ').slice(0, 3).join(' ')}…` : p.title
    labelSprite(short, { bg: C.paper, fg: C.ink, height: 0.028, x: p.x, y: BASE + 2.2, z: p.z, near: 2.6, far: 13 })
  }

  // ----- Experience: a lamp post per role -----
  MILESTONES.forEach((m, i) => {
    const g = new THREE.Group()
    put(g, m.x, BASE, m.z)
    const col = m.current ? C.signal : C.ink
    const pole = mesh(new THREE.CylinderGeometry(0.09, 0.12, 3, 8), toon(col))
    pole.position.y = 1.5
    g.add(pole)
    const light = m.current ? C.lime : '#FFE7A8'
    const lamp = mesh(new THREE.BoxGeometry(0.42, 0.5, 0.42), toon(light, { emissive: light, emissiveIntensity: 0.35 }))
    lamp.position.y = 3.2
    g.add(lamp)
    const cap = mesh(new THREE.ConeGeometry(0.4, 0.3, 4), toon(col))
    cap.position.y = 3.6
    cap.rotation.y = Math.PI / 4
    g.add(cap)
    circles.push({ x: m.x, z: m.z, r: 0.35 })
    const years = m.kicker
    labelSprite(m.title.length > 26 ? `${m.title.slice(0, 25)}…` : m.title, {
      sub: years,
      bg: m.current ? C.signal : C.paper,
      fg: C.ink,
      height: 0.03,
      x: m.x,
      y: BASE + 3.95,
      z: m.z,
      near: 2.8,
      far: 14,
    })
  })

  // ----- Skills: crates you can knock over -----
  const crates = []
  {
    let n = 0
    ;[4, 3, 2, 1].forEach((count, row) => {
      for (let i = 0; i < count && n < CRATES.length; i++, n++) {
        const skill = CRATES[n]
        const shade = [C.lime, C.signal, C.paper, '#9EE7F0'][n % 4]
        const tex = canvasTex(256, 256, (g, w) => {
          g.fillStyle = shade
          g.fillRect(0, 0, w, w)
          g.strokeStyle = C.ink
          g.lineWidth = 14
          g.strokeRect(7, 7, w - 14, w - 14)
          g.fillStyle = C.ink
          g.font = F(800, skill.length > 8 ? 38 : 52)
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillText(skill, w / 2, w / 2)
        })
        const box = mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), toon('#ffffff', { map: tex }))
        crates.push(addDynamic(box, new CANNON.Box(new CANNON.Vec3(0.55, 0.55, 0.55)), 0.5, SKILLS_AT.x + (i - (count - 1) / 2) * 1.15, BASE + 0.56 + row * 1.11, SKILLS_AT.z))
      }
    })
  }

  // ----- the pitch -----
  const flags = []
  const ball = (() => {
    const { x, z, hl, hw, goalW, goalH } = PITCH
    const y0 = BASE
    const turf = canvasTex(1024, 680, (g, w, h) => {
      for (let i = 0; i < 10; i++) {
        g.fillStyle = i % 2 ? '#56AC4A' : '#62B856'
        g.fillRect((i * w) / 10, 0, w / 10 + 1, h)
      }
      g.strokeStyle = 'rgba(255,255,255,0.95)'
      g.lineWidth = 7
      const px = (v) => ((v + hl + 1) / (hl * 2 + 2)) * w
      const pz = (v) => ((v + hw + 1) / (hw * 2 + 2)) * h
      g.strokeRect(px(-hl), pz(-hw), px(hl) - px(-hl), pz(hw) - pz(-hw))
      g.beginPath()
      g.moveTo(px(0), pz(-hw))
      g.lineTo(px(0), pz(hw))
      g.stroke()
      g.beginPath()
      g.arc(px(0), pz(0), px(2.6) - px(0), 0, Math.PI * 2)
      g.stroke()
      g.strokeRect(px(-hl), pz(-3.6), px(-hl + 3.6) - px(-hl), pz(3.6) - pz(-3.6))
      g.strokeRect(px(hl - 3.6), pz(-3.6), px(hl) - px(hl - 3.6), pz(3.6) - pz(-3.6))
    })
    const pitch = mesh(new THREE.PlaneGeometry(hl * 2 + 2, hw * 2 + 2), toon('#ffffff', { map: turf }), { cast: false })
    pitch.rotation.x = -Math.PI / 2
    put(pitch, x, y0 + 0.03, z)
    const white = toon('#FFFFFF')
    for (const s of [-1, 1]) {
      const gx = x + s * hl
      for (const zz of [-goalW / 2, goalW / 2]) {
        put(mesh(new THREE.CylinderGeometry(0.1, 0.1, goalH, 10), white), gx, y0 + goalH / 2, z + zz)
        addStatic(new CANNON.Cylinder(0.1, 0.1, goalH, 8), gx, y0 + goalH / 2, z + zz)
        circles.push({ x: gx, z: z + zz, r: 0.3 })
      }
      const bar = mesh(new THREE.CylinderGeometry(0.1, 0.1, goalW, 10), white)
      bar.rotation.x = Math.PI / 2
      put(bar, gx, y0 + goalH, z)
      const net = new THREE.Mesh(new THREE.BoxGeometry(1.4, goalH, goalW), new THREE.MeshBasicMaterial({ color: '#FFFFFF', wireframe: true, transparent: true, opacity: 0.5 }))
      put(net, gx + s * 0.75, y0 + goalH / 2, z)
      addStatic(new CANNON.Box(new CANNON.Vec3(0.1, goalH / 2, goalW / 2 + 0.2)), gx + s * 1.5, y0 + goalH / 2, z)
      for (const zz of [-goalW / 2 - 0.1, goalW / 2 + 0.1]) addStatic(new CANNON.Box(new CANNON.Vec3(0.75, goalH / 2, 0.1)), gx + s * 0.75, y0 + goalH / 2, z + zz)
      addStatic(new CANNON.Box(new CANNON.Vec3(0.75, 0.1, goalW / 2)), gx + s * 0.75, y0 + goalH + 0.1, z)
      boxes.push({ x: gx + s * 0.85, z, hx: 0.75, hz: goalW / 2 + 0.2 })
    }
    // invisible walls keep the ball in play; the bike passes through them
    const wh = 3
    addStatic(new CANNON.Box(new CANNON.Vec3(hl + 2, wh, 0.3)), x, y0 + wh, z - hw - 1.2)
    addStatic(new CANNON.Box(new CANNON.Vec3(hl + 2, wh, 0.3)), x, y0 + wh, z + hw + 1.2)
    const sideHalf = (hw + 1.2 - goalW / 2) / 2
    for (const s of [-1, 1]) for (const sz of [-1, 1]) addStatic(new CANNON.Box(new CANNON.Vec3(0.3, wh, sideHalf)), x + s * (hl + 0.5), y0 + wh, z + sz * (goalW / 2 + sideHalf))
    // white and gold bunting along the north side
    for (let k = 0; k < 9; k++) {
      const fx = x - hl + 1 + k * ((hl * 2 - 2) / 8)
      put(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), toon('#D8D8D8')), fx, y0 + 1.3, z - hw - 2.2)
      const flag = mesh(new THREE.PlaneGeometry(0.9, 0.6), toon(k % 2 ? '#FFFFFF' : C.gold, { side: THREE.DoubleSide }))
      put(flag, fx + 0.45, y0 + 2.3, z - hw - 2.2)
      flag.userData.phase = k
      flags.push(flag)
    }
    paint(10, 1.5, x, z + hw + 2.4, 0, (g, w, h) => {
      g.fillStyle = C.gold
      g.font = F(800, 130)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('¡HALA MADRID!', w / 2, h / 2 + 8)
    })
    const tex = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#FFFFFF'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#1B1B1B'
      for (let i = 0; i < 10; i++) {
        const cx = ((i % 5) * w) / 5 + (i > 4 ? w / 10 : 0) + 25
        const cy = i > 4 ? h * 0.72 : h * 0.28
        g.beginPath()
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2
          g.lineTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14)
        }
        g.fill()
      }
    })
    const bm = new CANNON.Material('ball')
    world.addContactMaterial(new CANNON.ContactMaterial(bm, world.defaultMaterial, { friction: 0.3, restitution: 0.6 }))
    return addDynamic(mesh(new THREE.SphereGeometry(0.45, 24, 16), toon('#ffffff', { map: tex })), new CANNON.Sphere(0.45), 0.4, x, y0 + 0.5, z, {
      linearDamping: 0.3,
      angularDamping: 0.3,
      material: bm,
    })
  })()

  // ----- the hill: prayer flags over the top -----
  {
    const cols = ['#2C6FD6', '#FFFFFF', '#D8352A', '#2E9E4F', '#F1C232']
    for (const [a0, a1] of [[0.3, 2.4], [2.9, 5.0]]) {
      const ax = HILL.x + Math.cos(a0) * 4.5
      const az = HILL.z + Math.sin(a0) * 4.5
      const bx = HILL.x + Math.cos(a1) * 4.5
      const bz = HILL.z + Math.sin(a1) * 4.5
      const ya = H(ax, az) + 3
      const yb = H(bx, bz) + 3
      for (const [px, pz, py] of [[ax, az, ya], [bx, bz, yb]]) {
        put(mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 6), toon('#8A6A45')), px, py - 1.5, pz)
        circles.push({ x: px, z: pz, r: 0.3 })
      }
      for (let k = 1; k < 12; k++) {
        const t = k / 12
        const f = mesh(new THREE.PlaneGeometry(0.4, 0.5), toon(cols[k % 5], { side: THREE.DoubleSide }), { cast: false })
        put(f, lerp(ax, bx, t), lerp(ya, yb, t) - 0.3 - Math.sin(t * Math.PI) * 0.7, lerp(az, bz, t))
        f.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI / 2
        f.userData.phase = k * 0.7
        flags.push(f)
      }
    }
  }

  // ----- contact: a little post office and painted link pads -----
  {
    const { x, z } = CONTACT
    const house = new THREE.Group()
    put(house, x - 4.5, BASE, z + 3.5)
    house.rotation.y = 0.5
    const walls = mesh(new THREE.BoxGeometry(4, 2.6, 3.2), toon('#D9473A'))
    walls.position.y = 1.3
    house.add(walls)
    const roof = mesh(new THREE.ConeGeometry(3.3, 1.5, 4), toon('#F4E7CC'))
    roof.position.y = 3.35
    roof.rotation.y = Math.PI / 4
    roof.scale.z = 0.8
    house.add(roof)
    const door = mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), toon(C.ink))
    door.position.set(0, 0.75, -1.62)
    house.add(door)
    boxes.push({ x: x - 4.5, z: z + 3.5, hx: 2.4, hz: 2.2 })
    put(mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 16), toon('#D9473A')), x + 2.6, BASE + 0.6, z + 3.6)
    circles.push({ x: x + 2.6, z: z + 3.6, r: 0.55 })
    ;[
      ['EMAIL', C.signal, C.ink],
      ['LINKEDIN', C.cobalt, '#FFFFFF'],
      ['GITHUB', C.ink, C.paper],
      ['RÉSUMÉ', C.lime, C.ink],
    ].forEach(([text, bg, fg], i) => {
      paint(2.8, 1.1, x - 3 + (i % 2) * 3.2, z - 2.2 + Math.floor(i / 2) * 1.6, 0, (g, w, h) => {
        g.fillStyle = bg
        roundRect(g, 4, 4, w - 8, h - 8, 26)
        g.fill()
        g.fillStyle = fg
        g.font = F(800, 70)
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(text, w / 2, h / 2 + 4)
      })
    })
  }

  // ----- ramps -----
  for (const [rx, rz, hd, len, ht] of RAMPS) {
    const w = 3.8
    const v = [[-w / 2, 0, 0], [w / 2, 0, 0], [-w / 2, 0, -len], [w / 2, 0, -len], [-w / 2, ht, -len], [w / 2, ht, -len]]
    const tri = [0, 1, 4, 1, 5, 4, 2, 4, 3, 3, 4, 5, 0, 4, 2, 1, 3, 5, 0, 2, 1, 1, 2, 3]
    const arr = []
    for (const i of tri) arr.push(...v[i])
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    geo.computeVertexNormals()
    const ramp = mesh(geo, toon('#D9A066', { side: THREE.DoubleSide }))
    ramp.rotation.y = hd
    put(ramp, rx, hTerrain(rx, rz) - 0.02, rz)
    const stripe = mesh(new THREE.BoxGeometry(w + 0.04, 0.1, 0.45), toon(C.signal))
    stripe.position.set(0, ht - 0.04, -len + 0.22)
    ramp.add(stripe)
  }

  // ----- big floating labels over each place -----
  for (const p of PLACES) {
    if (p.id === 'hub') continue
    const y = p.id === 'echosafe' ? 6.2 : p.id === 'pass' ? HILL.h + 4.2 : 4.2
    const lime = p.id === 'echosafe'
    labelSprite(p.label, { bg: lime ? C.lime : p.id === 'contact' ? C.cobalt : C.ink, fg: lime ? C.ink : '#FFFFFF', height: 0.042, x: p.x, y: BASE + y, z: p.z, near: 7, big: true })
  }

  // ----- particles -----
  const MAXP = 700
  const parts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), toon('#ffffff'), MAXP)
  parts.frustumCulled = false
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const pState = Array.from({ length: MAXP }, () => ({ life: 0 }))
  const m4 = new THREE.Matrix4()
  const q4 = new THREE.Quaternion()
  const e4 = new THREE.Euler()
  const v4 = new THREE.Vector3()
  const s4 = new THREE.Vector3()
  const c4 = new THREE.Color()
  for (let i = 0; i < MAXP; i++) {
    parts.setMatrixAt(i, m4.makeScale(0, 0, 0))
    parts.setColorAt(i, c4.set('#ffffff'))
  }
  scene.add(parts)
  let pNext = 0
  const emit = (x, y, z, vx, vy, vz, life, size, color, grav = -10, grow = 0, flat = false) => {
    const i = pNext
    pNext = (pNext + 1) % MAXP
    Object.assign(pState[i], { x, y, z, vx, vy, vz, life, max: life, size, grav, grow, flat, rot: Math.random() * 6, spin: flat ? 6 + Math.random() * 6 : 1 })
    parts.setColorAt(i, c4.set(color))
    parts.instanceColor.needsUpdate = true
  }
  const confetti = (x, y, z, colors, n = 140) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 2 + Math.random() * 5
      emit(x, y, z, Math.cos(a) * s * 0.6, 7 + Math.random() * 8, Math.sin(a) * s * 0.6, 2.2 + Math.random(), 0.16, colors[i % colors.length], -12, 0, true)
    }
  }

  // ----- the bike -----
  const B = makeBike()
  const bikeRoot = new THREE.Group()
  const leanG = new THREE.Group()
  const pivot = new THREE.Group()
  pivot.position.z = 0.72
  B.bike.position.z = -0.72
  pivot.add(B.bike)
  leanG.add(pivot)
  bikeRoot.add(leanG)
  bikeRoot.rotation.order = 'YXZ'
  bikeRoot.scale.setScalar(1.25)
  scene.add(bikeRoot)
  // soft blob shadow so the bike always sits on the ground
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({
      map: canvasTex(128, 128, (g, w) => {
        const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
        gr.addColorStop(0, 'rgba(30,25,40,0.45)')
        gr.addColorStop(1, 'rgba(30,25,40,0)')
        g.fillStyle = gr
        g.fillRect(0, 0, w, w)
      }),
      transparent: true,
      depthWrite: false,
    })
  )
  blob.rotation.x = -Math.PI / 2
  blob.scale.set(0.9, 1.7, 1)
  scene.add(blob)

  const bike = { x: SPAWN.x, z: SPAWN.z, y: BASE, vy: 0, h: SPAWN.h, v: 0, lean: 0, steer: 0, pitch: 0, wheelie: 0, air: false }
  const input = { throttle: 0, steer: 0, boost: false }
  let active = false
  let paused = false
  let shake = 0
  let boostWas = false
  const audio = createAudio()

  const collide = () => {
    const RB = 0.75
    let hit = 0
    const fx = -Math.sin(bike.h)
    const fz = -Math.cos(bike.h)
    const push = (nx, nz, depth) => {
      bike.x += nx * depth
      bike.z += nz * depth
      const headOn = -(fx * nx + fz * nz)
      const into = headOn * bike.v
      if (into > 0.5) {
        hit = Math.max(hit, into)
        // glance off: keep most of the speed on a scrape, lose it head-on
        bike.v *= 1 - headOn * 0.75
      }
    }
    for (const c of circles) {
      const dx = bike.x - c.x
      const dz = bike.z - c.z
      const min = c.r + RB
      if (Math.abs(dx) > min || Math.abs(dz) > min) continue
      const d = Math.hypot(dx, dz)
      if (d < min && d > 1e-4) push(dx / d, dz / d, min - d)
    }
    for (const b of boxes) {
      const cx = Math.max(b.x - b.hx, Math.min(bike.x, b.x + b.hx))
      const cz = Math.max(b.z - b.hz, Math.min(bike.z, b.z + b.hz))
      const dx = bike.x - cx
      const dz = bike.z - cz
      const d = Math.hypot(dx, dz)
      if (d < RB) {
        if (d > 1e-4) push(dx / d, dz / d, RB - d)
        else {
          const ox = b.hx - Math.abs(bike.x - b.x) + RB
          const oz = b.hz - Math.abs(bike.z - b.z) + RB
          if (ox < oz) push(Math.sign(bike.x - b.x) || 1, 0, ox)
          else push(0, Math.sign(bike.z - b.z) || 1, oz)
        }
      }
    }
    const r = Math.hypot(bike.x, bike.z)
    if (r > RIDE) {
      // the beach edge: slide along it, kicking up spray
      push(-bike.x / r, -bike.z / r, r - RIDE)
      if (Math.random() < 0.3) emit(bike.x, bike.y + 0.2, bike.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.6, 0.12, '#FFFFFF', -9)
    }
    if (hit > 4) {
      shake = Math.min(0.5, shake + hit * 0.03)
      audio.hit(hit)
      for (let i = 0; i < 12; i++) emit(bike.x, bike.y + 0.8, bike.z, (Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.5, 0.08, i % 2 ? C.lime : C.signal, -14)
    }
  }

  const STEP = 1 / 120
  const stepBike = (dt) => {
    const boosting = input.boost && input.throttle > 0
    if (boosting && !boostWas) {
      audio.whoosh()
      if (!bike.air && bike.v < 12) bike.wheelie = Math.max(bike.wheelie, 0.55)
    }
    boostWas = boosting
    const maxV = boosting ? 24 : 16
    if (input.throttle > 0) bike.v += (bike.v < maxV ? (boosting ? 15 : 10) * (1 - Math.max(0, bike.v) / (maxV * 1.25)) + 1.5 : -5) * dt
    else if (input.throttle < 0) bike.v += (bike.v > 0.3 ? -24 : -6) * dt
    else bike.v -= Math.sign(bike.v) * Math.min(Math.abs(bike.v), (2.2 + Math.abs(bike.v) * 0.18) * dt)
    bike.v = Math.max(-4, Math.min(maxV + 1, bike.v))
    const sp = Math.abs(bike.v)
    bike.steer += (input.steer - bike.steer) * Math.min(1, dt * 7)
    const turn = ((bike.steer * 2.3 * Math.min(1, sp / 3)) / (1 + sp * 0.045)) * (bike.air ? 0.3 : 1) * Math.sign(bike.v || 1)
    bike.h -= turn * dt
    const ox = bike.x
    const oz = bike.z
    bike.x += -Math.sin(bike.h) * bike.v * dt
    bike.z += -Math.cos(bike.h) * bike.v * dt
    collide()
    const fx = -Math.sin(bike.h)
    const fz = -Math.cos(bike.h)
    const dir = Math.sign(bike.v || 1)
    const g0 = H(ox, oz)
    const g1 = H(bike.x, bike.z)
    if (!bike.air) {
      bike.vy = (g1 - g0) / dt
      bike.y = g1
      const ahead = H(bike.x + fx * 0.6 * dir, bike.z + fz * 0.6 * dir)
      if (sp > 6 && g1 - ahead > 0.3) {
        bike.air = true
        bike.vy = Math.max(bike.vy, 0) + sp * 0.08
      }
    } else {
      bike.vy -= 22 * dt
      bike.y += bike.vy * dt
      if (bike.y <= g1) {
        const impact = -bike.vy
        bike.y = g1
        bike.vy = 0
        bike.air = false
        if (impact > 5) {
          shake = Math.min(0.6, shake + impact * 0.03)
          audio.thud(impact)
          for (let i = 0; i < 20; i++) emit(bike.x, g1 + 0.2, bike.z, (Math.random() - 0.5) * 7, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 7, 0.8, 0.2, '#E7D3A6', -7, 1.2)
        }
      }
    }
    const slope = bike.air ? Math.atan2(bike.vy, Math.max(4, sp)) * 0.55 : Math.atan2(H(bike.x + fx * 0.9, bike.z + fz * 0.9) - H(bike.x - fx * 0.9, bike.z - fz * 0.9), 1.8)
    bike.pitch += (slope - bike.pitch) * Math.min(1, dt * (bike.air ? 3 : 12))
    bike.lean += (-bike.steer * Math.min(1, sp / 9) * 0.62 - bike.lean) * Math.min(1, dt * 7)
    if (input.throttle > 0 && sp < 3 && !bike.air) bike.wheelie = Math.max(bike.wheelie, 0.1)
    bike.wheelie = Math.max(0, bike.wheelie - dt * 0.6)
    bikeBody.velocity.set((bike.x - ox) / dt, bike.air ? bike.vy : 0, (bike.z - oz) / dt)

    // exhaust puffs and dust (chance scaled to the step so it's frame-rate independent)
    const k = dt * 60
    if (Math.random() < (0.25 + Math.max(0, input.throttle) * 0.35) * k) {
      emit(bike.x - fx * 1.3 - fz * 0.33, bike.y + 0.42, bike.z - fz * 1.3 + fx * 0.33, -fx * 1.2 + (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.4, -fz * 1.2 + (Math.random() - 0.5) * 0.4, 0.7, 0.07, boosting ? '#FFB27F' : '#EDEAE4', 0.5, 0.9)
    }
    if (!bike.air && sp > 7 && Math.random() < 0.3 * k) {
      emit(bike.x - fx * 1.1, bike.y + 0.12, bike.z - fz * 1.1, (Math.random() - 0.5) * 1.6, 0.6 + Math.random(), (Math.random() - 0.5) * 1.6, 0.6, 0.1, pathDist(bike.x, bike.z) < PATH_HALF ? '#F6E8C6' : '#CDE6A8', -1, 1.2)
    }
    return boosting
  }

  const syncBike = (dt) => {
    bikeRoot.position.set(bike.x, bike.y, bike.z)
    bikeRoot.rotation.set(bike.pitch, bike.h, 0)
    leanG.rotation.z = bike.lean
    pivot.rotation.x = Math.sin(Math.min(1, bike.wheelie) * Math.PI * 0.5) * 0.5
    B.front.rotation.y = -bike.steer * 0.3
    for (const w of B.wheels) w.rotation.x -= (bike.v * dt) / (B.R * 1.25)
    const gy = H(bike.x, bike.z)
    blob.position.set(bike.x, gy + 0.04, bike.z)
    blob.rotation.z = bike.h
    blob.material.opacity = Math.max(0.2, 1 - Math.max(0, bike.y - gy) * 0.25)
    bikeBody.position.set(bike.x, bike.y + 0.8, bike.z)
  }

  // ----- honk at EchoSafe -----
  const rings = []
  const ringMeshes = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: C.lime, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.visible = false
    scene.add(m)
    return m
  })
  const honk = () => {
    audio.horn()
    for (let k = 0; k < 3; k++) rings.push({ x: bike.x, z: bike.z, y: bike.y, t: -k * 0.18 })
    const near = towers.map((t) => ({ t, d: Math.hypot(t.x - bike.x, t.z - bike.z) })).filter((o) => o.d < 24)
    if (!near.length) return
    near.sort((a, b) => a.d - b.d)
    const first = near[0].d
    near.forEach(({ t, d }) => (t.lit = 0.2 + (d - first) * 0.06))
    near[0].t.buzz = 1.5
    onEvent && onEvent({ type: 'echo', order: near.map((o) => o.t.name), delays: near.map((o) => ((o.d - first) / 343) * 1000), nearest: near[0].t.name })
  }

  // ----- state -----
  let currentZone = null
  const visited = new Set()
  let goals = 0
  let goalLock = 0
  let cratesDone = false
  let flagT = 0

  // ----- sizing -----
  const resize = () => {
    const r = container.getBoundingClientRect()
    renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false)
    camera.aspect = Math.max(1, r.width) / Math.max(1, r.height)
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)
  resize()

  // ----- loop -----
  const timer = new THREE.Timer()
  const camPos = new THREE.Vector3(-5, 20, 26)
  const camLook = new THREE.Vector3(0, 0, -4)
  const tmpA = new THREE.Vector3()
  const tmpB = new THREE.Vector3()
  let camYaw = SPAWN.h
  let elapsed = 0
  let acc = 0
  let raf = 0
  let visible = true
  let stateTick = 0
  let boosting = false

  const frame = () => {
    raf = 0
    timer.update()
    const dt = Math.min(timer.getDelta(), 0.1)
    if (!paused) {
      elapsed += dt
      acc = Math.min(acc + dt, 0.1)
      while (acc >= STEP) {
        boosting = stepBike(STEP)
        acc -= STEP
      }
      syncBike(dt)
      world.step(1 / 60, dt, 4)
      for (const d of dynamics) {
        d.obj.position.copy(d.body.position)
        d.obj.quaternion.copy(d.body.quaternion)
      }
      const sp = Math.abs(bike.v)

      // particles
      for (let i = 0; i < MAXP; i++) {
        const p = pState[i]
        if (p.life <= 0) continue
        p.life -= dt
        p.vy += p.grav * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        if (p.flat && p.y < BASE + 0.05) {
          p.y = BASE + 0.05
          p.vx *= 0.6
          p.vz *= 0.6
          p.vy = 0
          p.spin *= 0.9
        }
        p.rot += p.spin * dt
        const k = Math.max(0, p.life / p.max)
        const s = p.life > 0 ? p.size * (p.flat ? 1 : k + p.grow * (1 - k)) : 0
        q4.setFromEuler(e4.set(p.rot, p.rot * 0.6, 0))
        parts.setMatrixAt(i, m4.compose(v4.set(p.x, p.y, p.z), q4, p.flat ? s4.set(s, s * 0.15, s * 1.3) : s4.set(s, s, s)))
      }
      parts.instanceMatrix.needsUpdate = true

      // honk rings and mic towers
      let ri = 0
      for (let k = rings.length - 1; k >= 0; k--) {
        const r = rings[k]
        r.t += dt
        if (r.t > 1.4) {
          rings.splice(k, 1)
          continue
        }
        if (r.t < 0 || ri >= ringMeshes.length) continue
        const m = ringMeshes[ri++]
        m.visible = true
        m.position.set(r.x, r.y + 0.3, r.z)
        m.scale.setScalar(1 + r.t * 18)
        m.material.opacity = Math.max(0, 0.9 * (1 - r.t / 1.4))
      }
      for (; ri < ringMeshes.length; ri++) ringMeshes[ri].visible = false
      for (const t of towers) {
        if (t.lit > 0) {
          t.lit -= dt
          if (t.lit <= 0) t.flash = 0.7
        }
        if (t.flash > 0) t.flash -= dt
        if (t.buzz > 0) t.buzz -= dt
        t.motorMat.color.set(t.buzz > 0 ? C.signal : t.flash > 0 ? C.lime : C.ink)
        t.motor.position.x = t.buzz > 0 ? (Math.random() - 0.5) * 0.14 : 0
      }

      // ambient motion
      flagT += dt
      for (const f of flags) f.rotation.x = Math.sin(flagT * 4 + f.userData.phase) * 0.25
      for (const c of clouds) {
        c.position.x += c.userData.v * dt
        if (c.position.x > 150) c.position.x = -150
      }
      foam.material.opacity = 0.55 + Math.sin(elapsed * 1.3) * 0.25
      foam.scale.setScalar(1 + Math.sin(elapsed * 1.3) * 0.006)
      for (const p of pads) {
        p.gem.rotation.y += dt * (p.seen ? 2.5 : 1)
        p.gem.position.y = BASE + 1.4 + Math.sin(elapsed * 2 + p.phase) * 0.15
      }
      for (const L of sprites) {
        let o
        if (active) {
          const d = Math.hypot(L.x - bike.x, L.z - bike.z)
          o = (1 - smooth(L.far - 4, L.far, d)) * (L.near ? smooth(L.near - 2, L.near, d) : 1)
        } else o = L.big ? 1 : 0
        L.s.material.opacity = o
        L.s.visible = o > 0.01
      }

      // football
      const bp = ball.body.position
      if (goalLock > 0) {
        goalLock -= dt
        if (goalLock <= 0) resetBodies([ball])
      } else if (Math.abs(bp.x - PITCH.x) > PITCH.hl + 0.3 && Math.abs(bp.z - PITCH.z) < PITCH.goalW / 2 && bp.y < BASE + PITCH.goalH) {
        goals++
        goalLock = 2.5
        confetti(bp.x, BASE + 1.5, bp.z, ['#FFFFFF', C.gold, '#FFFFFF', '#1B2A4A'])
        audio.cheer()
        onEvent && onEvent({ type: 'goal', count: goals })
      }
      if (Math.abs(bp.x - PITCH.x) > PITCH.hl + 5 || Math.abs(bp.z - PITCH.z) > PITCH.hw + 5 || bp.y < -3) resetBodies([ball])

      // skill crates
      if (!cratesDone) {
        if (crates.every((d) => d.body.position.distanceTo(d.home.p) > 1.2)) {
          cratesDone = true
          audio.chime()
          confetti(SKILLS_AT.x, BASE + 1, SKILLS_AT.z, [C.lime, C.signal, C.paper, '#9EE7F0'])
          onEvent && onEvent({ type: 'skills' })
        }
      } else if (Math.hypot(bike.x - SKILLS_AT.x, bike.z - SKILLS_AT.z) > 22) {
        resetBodies(crates)
        cratesDone = false
      }

      if (active) {
        // which stop are we at?
        let zone = null
        let best = 1
        for (const s of STOPS) {
          const d = Math.hypot(bike.x - s.x, bike.z - s.z) / s.r
          if (d < best) {
            best = d
            zone = s
          }
        }
        if (zone !== currentZone) {
          currentZone = zone
          onZone && onZone(zone)
          if (zone && !visited.has(zone.id)) {
            visited.add(zone.id)
            const pad = pads.find((p) => p.id === zone.id)
            if (pad) {
              pad.seen = true
              pad.ringMat.color.set(C.lime)
              audio.blip(true)
              confetti(pad.gem.position.x, pad.gem.position.y, pad.gem.position.z, [CAT[zone.category] || C.signal, C.lime, C.paper], 40)
            }
            onEvent && onEvent({ type: 'visit', id: zone.id, count: visited.size, total: STOPS.length })
          }
        }
        // chase camera: swings round behind the bike
        camYaw += wrapAngle(bike.h - camYaw) * Math.min(1, dt * (2.2 + sp * 0.08))
        const narrow = camera.aspect < 0.8 ? 1.3 : 1
        const back = (7.2 + sp * 0.12) * narrow
        const up = (3.3 + sp * 0.04) * narrow
        tmpA.set(bike.x + Math.sin(camYaw) * back, bike.y + up, bike.z + Math.cos(camYaw) * back)
        tmpA.y = Math.max(tmpA.y, H(tmpA.x, tmpA.z) + 1.6)
        camPos.lerp(tmpA, 1 - Math.exp(-7 * dt))
        tmpB.set(bike.x - Math.sin(camYaw) * 4, bike.y + 1.1, bike.z - Math.cos(camYaw) * 4)
        camLook.lerp(tmpB, 1 - Math.exp(-9 * dt))
        const fov = 52 + Math.min(12, sp * 0.35) + (boosting ? 4 : 0)
        if (Math.abs(camera.fov - fov) > 0.05) {
          camera.fov += (fov - camera.fov) * Math.min(1, dt * 3)
          camera.updateProjectionMatrix()
        }
      } else {
        // attract mode: drift slowly over the hub, title upright
        const a = Math.sin(elapsed * 0.12) * 0.42
        const tall = camera.aspect < 0.8
        tmpA.set(Math.sin(a) * 9 + (tall ? 0 : -5), tall ? 26 : 17, tall ? 24 : 21)
        camPos.lerp(tmpA, 1 - Math.exp(-1.2 * dt))
        tmpB.set(tall ? 0 : -6.5, 0, tall ? 2 : -3)
        camLook.lerp(tmpB, 1 - Math.exp(-1.2 * dt))
        camYaw = bike.h
        if (Math.abs(camera.fov - 52) > 0.05) {
          camera.fov += (52 - camera.fov) * Math.min(1, dt * 2)
          camera.updateProjectionMatrix()
        }
      }
      shake *= Math.exp(-7 * dt)
      camera.position.set(camPos.x + (Math.random() - 0.5) * shake, camPos.y + (Math.random() - 0.5) * shake, camPos.z + (Math.random() - 0.5) * shake)
      camera.lookAt(camLook)
      const focus = active ? bikeRoot.position : camLook
      sun.position.set(focus.x - 18, focus.y + 40, focus.z + 22)
      sun.target.position.copy(focus)

      audio.engine(bike.v, active ? input.throttle : 0, boosting)
      stateTick += dt
      if (stateTick > 0.1 && onState) {
        stateTick = 0
        onState({ x: bike.x, z: bike.z, heading: bike.h, speed: sp, boosting })
      }
    }
    renderer.render(scene, camera)
    schedule()
  }
  const schedule = () => {
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame)
  }
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible) {
      timer.update()
      schedule()
    }
  })
  io.observe(container)
  const onVis = () => {
    timer.update()
    schedule()
  }
  document.addEventListener('visibilitychange', onVis)

  const placeBike = (x, z, h) => {
    Object.assign(bike, { x, z, h, v: 0, vy: 0, air: false, y: H(x, z), wheelie: 0, lean: 0, steer: 0 })
    camYaw = h
    syncBike(0)
  }
  placeBike(SPAWN.x, SPAWN.z, SPAWN.h)
  schedule()

  return {
    setActive(a) {
      active = Boolean(a)
      if (!active) {
        Object.assign(input, { throttle: 0, steer: 0, boost: false })
        if (currentZone) {
          currentZone = null
          onZone && onZone(null)
        }
      }
    },
    setPaused(p) {
      paused = Boolean(p)
      if (!paused) timer.update()
    },
    setInput(next) {
      Object.assign(input, next)
    },
    jump() {
      if (bike.air) return
      bike.air = true
      bike.vy = 8
      audio.blip(true)
      for (let i = 0; i < 14; i++) emit(bike.x, bike.y + 0.2, bike.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4, 0.7, 0.18, '#E7D3A6', -6, 1)
    },
    horn: honk,
    reset() {
      placeBike(SPAWN.x, SPAWN.z, SPAWN.h)
    },
    teleport(x, z, h = 0) {
      placeBike(x, z, h)
      camPos.set(x + Math.sin(h) * 8, H(x, z) + 4, z + Math.cos(h) * 8)
    },
    startAudio() {
      audio.start()
    },
    setMuted(m) {
      audio.setMuted(m)
    },
    dispose() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      audio.dispose()
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose()
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
        ms.forEach((m) => {
          if (m.map) m.map.dispose()
          m.dispose()
        })
      })
      gradient.dispose()
      envTex.dispose()
      pmrem.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
