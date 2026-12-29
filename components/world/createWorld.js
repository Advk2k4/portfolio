// "Aadvik's Ride": an open low-poly world you ride a motorcycle through. three.js draws it;
// cannon-es handles the football and everything you can knock over. The bike itself uses a
// custom arcade controller that follows an analytic terrain height H(x, z), so it can lean,
// wheelie, jump off ramps and land without a fragile two-wheel physics rig.
//
//   createWorld(container, { fonts, onZone, onEvent, onState }) -> api
//   api.setActive(bool)  attract mode (camera orbits, bike idles) vs riding
//   api.setInput({ throttle, steer, boost }), api.jump(), api.horn(), api.reset()
//   api.teleport(x, z, heading), api.startAudio(), api.setMuted(bool), api.setPaused(bool), api.dispose()

import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createAudio } from './audio'
import { makeBike } from './bike'
import { EDGE, ROADS, ROAD_HALF, PLACES, BILLBOARDS, ARCHES, SKILLS, RAMPS, PITCH } from './data'

const C = {
  ink: '#141414',
  paper: '#F5F1E8',
  signal: '#FF5B23',
  lime: '#D5F542',
  cobalt: '#1F45F5',
  gold: '#D4AF37',
  tarmac: '#3A3C42',
  haze: '#F7D9B4',
}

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
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.1
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const SEGS = []
for (const line of ROADS) for (let i = 1; i < line.length; i++) SEGS.push([line[i - 1][0], line[i - 1][1], line[i][0], line[i][1]])
function roadDist(x, z) {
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
const FLAT_PLACES = PLACES.filter((p) => p.r > 0 && p.id !== 'pass')
function placeDist(x, z) {
  let best = 1e9
  for (const p of FLAT_PLACES) best = Math.min(best, Math.hypot(x - p.x, z - p.z) - p.r)
  const dx = Math.max(0, Math.abs(x - PITCH.x) - PITCH.hl - 3)
  const dz = Math.max(0, Math.abs(z - PITCH.z) - PITCH.hw - 9)
  best = Math.min(best, Math.hypot(dx, dz))
  if (x < -8 && x > -90 && Math.abs(z) < 14) best = Math.min(best, 0) // Project Avenue strip
  return best
}
const HILL = { x: 64, z: -64, h: 15, s: 17 }
function hTerrain(x, z) {
  const m = smooth(ROAD_HALF + 1, ROAD_HALF + 9, roadDist(x, z)) * smooth(0, 8, placeDist(x, z))
  const bumps = Math.max(-0.3, (fbm(x * 0.045 + 3.1, z * 0.045 + 7.7) - 0.33) * 3.6)
  const dh = Math.hypot(x - HILL.x, z - HILL.z)
  const hill = HILL.h * Math.exp(-(dh * dh) / (2 * HILL.s * HILL.s))
  const r = Math.hypot(x, z)
  const rim = r > EDGE - 10 ? (r - (EDGE - 10)) ** 2 * 0.09 : 0
  return bumps * m + hill + rim
}
function rampHeight(x, z) {
  let add = 0
  for (const [rx, rz, hd, len, ht] of RAMPS) {
    const dx = -Math.sin(hd)
    const dz = -Math.cos(hd)
    const u = (x - rx) * dx + (z - rz) * dz
    const v = (x - rx) * -dz + (z - rz) * dx
    if (Math.abs(v) < 2.2 && u > 0 && u < len) add = Math.max(add, (u / len) * ht)
  }
  return add
}
const H = (x, z) => hTerrain(x, z) + rampHeight(x, z)
function nearRamp(x, z) {
  for (const [rx, rz, hd, len] of RAMPS) {
    const dx = -Math.sin(hd)
    const dz = -Math.cos(hd)
    const u = (x - rx) * dx + (z - rz) * dz
    const v = (x - rx) * -dz + (z - rz) * dx
    if (Math.abs(v) < 6 && u > -24 && u < len + 26) return true
  }
  return false
}

// ---------------- textures ----------------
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
function wrapText(g, text, x, y, maxW, lineH, maxLines) {
  const words = String(text || '').split(' ')
  let line = ''
  let n = 0
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i]
    if (g.measureText(test).width > maxW && line) {
      if (n === maxLines - 1) {
        g.fillText(`${line}…`, x, y + n * lineH)
        return
      }
      g.fillText(line, x, y + n * lineH)
      line = words[i]
      n++
    } else line = test
  }
  g.fillText(line, x, y + n * lineH)
}

// ---------------- the world ----------------
export function createWorld(container, opts = {}) {
  const { fonts = { mono: 'monospace', display: 'sans-serif', sans: 'sans-serif' }, onZone, onEvent, onState } = opts
  const fine = window.matchMedia('(pointer: fine)').matches
  const lowPower = !fine || window.innerWidth < 900
  const F = (w, s, fam = 'display') => `${w} ${s}px ${fam === 'mono' ? fonts.mono : fam === 'sans' ? fonts.sans || fonts.display : fonts.display}`
  const flags = []
  const clouds = []

  // ----- renderer / scene -----
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const canvas = renderer.domElement
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' })
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(C.haze, 110, 300)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  scene.environmentIntensity = 0.55

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900)

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color('#3E8FE0') }, mid: { value: new THREE.Color('#8CC4F0') }, bottom: { value: new THREE.Color(C.haze) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.18 ? mix(mid, top, smoothstep(0.18, 0.7, h)) : mix(bottom, mid, smoothstep(-0.02, 0.18, h)); gl_FragColor = vec4(c, 1.0); }',
    })
  )
  scene.add(sky)

  scene.add(new THREE.HemisphereLight('#CFE9FF', '#6F8F3E', 1.25))
  const sun = new THREE.DirectionalLight('#FFE1B5', 2.7)
  sun.castShadow = true
  sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 160 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  scene.add(sun)
  scene.add(sun.target)

  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...o })
  const mesh = (geo, m, { cast = true, receive = true } = {}) => {
    const x = new THREE.Mesh(geo, m)
    x.castShadow = cast
    x.receiveShadow = receive
    return x
  }

  // ----- terrain (flat-shaded, coloured per triangle) -----
  {
    const size = 260
    const seg = lowPower ? 110 : 150
    let geo = new THREE.PlaneGeometry(size, size, seg, seg)
    geo.rotateX(-Math.PI / 2)
    geo = geo.toNonIndexed()
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setY(i, hTerrain(pos.getX(i), pos.getZ(i)))
    const colors = new Float32Array(pos.count * 3)
    const col = new THREE.Color()
    const grass = ['#8DBF4F', '#7DB146', '#9AC95A', '#86B84C'].map((c) => new THREE.Color(c))
    for (let i = 0; i < pos.count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
      const rd = roadDist(cx, cz)
      const r = Math.hypot(cx, cz)
      if (cy > 12.5) col.set('#F3F1EA')
      else if (cy > 9) col.set('#A39985')
      else if (r > EDGE - 4) col.set(cy > 6 ? '#9C8F78' : '#7EA04A')
      else if (rd < ROAD_HALF + 1.4) col.set('#D8C690')
      else col.copy(grass[Math.floor(hash(Math.floor(cx / 3), Math.floor(cz / 3)) * 4)])
      for (let k = 0; k < 3; k++) colors.set([col.r, col.g, col.b], (i + k) * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.computeVertexNormals()
    scene.add(mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), { cast: false }))
  }

  // ----- roads: tarmac ribbons draped on the terrain, with a dashed centre line -----
  {
    const pts = []
    const idx = []
    const dashes = []
    for (const line of ROADS) {
      const samples = []
      for (let i = 1; i < line.length; i++) {
        const [x1, z1] = line[i - 1]
        const [x2, z2] = line[i]
        const L = Math.hypot(x2 - x1, z2 - z1)
        const n = Math.max(1, Math.ceil(L / 1.5))
        for (let k = i === 1 ? 0 : 1; k <= n; k++) samples.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n])
      }
      const base = pts.length / 3
      samples.forEach(([x, z], i) => {
        const a = samples[Math.max(0, i - 1)]
        const b = samples[Math.min(samples.length - 1, i + 1)]
        let tx = b[0] - a[0]
        let tz = b[1] - a[1]
        const tl = Math.hypot(tx, tz) || 1
        tx /= tl
        tz /= tl
        for (const s of [-1, 1]) {
          const px = x - tz * ROAD_HALF * s
          const pz = z + tx * ROAD_HALF * s
          pts.push(px, hTerrain(px, pz) + 0.05, pz)
        }
        if (i % 3 === 0) dashes.push([x, z, Math.atan2(tx, tz)])
      })
      for (let i = 0; i < samples.length - 1; i++) {
        const a = base + i * 2
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    scene.add(mesh(geo, new THREE.MeshStandardMaterial({ color: C.tarmac, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), { cast: false }))
    const dashMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.02, 1.6), new THREE.MeshStandardMaterial({ color: '#F2D36B', roughness: 0.6 }), dashes.length)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const one = new THREE.Vector3(1, 1, 1)
    dashes.forEach(([x, z, a], i) => {
      q.setFromEuler(new THREE.Euler(0, a, 0))
      dashMesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, hTerrain(x, z) + 0.08, z), q, one))
    })
    dashMesh.receiveShadow = true
    scene.add(dashMesh)
  }

  // ----- obstacles the bike collides with -----
  const circles = [] // { x, z, r }
  const boxes = [] // axis-aligned { x, z, hx, hz }

  // ----- scenery: trees, pines, rocks, grass, mountains, clouds -----
  {
    const r = rng(11)
    const treeSpots = []
    const pineSpots = []
    const maxTrees = lowPower ? 140 : 230
    const maxPines = lowPower ? 60 : 110
    let guard = 0
    while ((treeSpots.length < maxTrees || pineSpots.length < maxPines) && guard++ < 12000) {
      const x = (r() - 0.5) * 2 * (EDGE + 30)
      const z = (r() - 0.5) * 2 * (EDGE + 30)
      const rr = Math.hypot(x, z)
      if (rr > EDGE + 32) continue
      if (roadDist(x, z) < ROAD_HALF + 3.5 || placeDist(x, z) < 3) continue
      if (nearRamp(x, z)) continue
      if (Math.hypot(x - 4, z) < 18) continue
      const dHill = Math.hypot(x - HILL.x, z - HILL.z)
      const onHill = dHill < 30
      if (onHill || rr > EDGE - 6) {
        if (dHill < 10 || pineSpots.length >= maxPines) continue
        pineSpots.push([x, z, 0.8 + r() * 0.8])
      } else if (fbm(x * 0.06, z * 0.06) > 0.45 && treeSpots.length < maxTrees) treeSpots.push([x, z, 0.8 + r() * 0.7])
    }
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const s = new THREE.Vector3()
    const p = new THREE.Vector3()
    const place = (inst, spots, yOff, scaleFn, colorFn) => {
      spots.forEach(([x, z, k], i) => {
        q.setFromEuler(new THREE.Euler(0, hash(x, z) * 6.28, 0))
        inst.setMatrixAt(i, m4.compose(p.set(x, hTerrain(x, z) + yOff * k, z), q, s.copy(scaleFn(k))))
        if (colorFn) inst.setColorAt(i, colorFn(x, z))
      })
      inst.castShadow = true
      inst.receiveShadow = true
      scene.add(inst)
    }
    const all = [...treeSpots, ...pineSpots]
    place(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 6), mat('#7A5233'), all.length), all, 1.1, (k) => new THREE.Vector3(k, k, k))
    const greens = ['#5E9E3A', '#6FAF45', '#4F8F35', '#86B94E', '#E9A23B'].map((c) => new THREE.Color(c))
    place(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 0), mat('#ffffff'), treeSpots.length), treeSpots, 3.4, (k) => new THREE.Vector3(k, k * 1.1, k), (x, z) => greens[Math.floor(hash(x * 0.7, z * 0.3) * 5)])
    place(new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 4.2, 6), mat('#2F6B3A'), pineSpots.length), pineSpots, 3.6, (k) => new THREE.Vector3(k, k, k))
    for (const [x, z, k] of all) if (Math.hypot(x, z) < EDGE + 2) circles.push({ x, z, r: 0.55 * k + 0.3 })

    const rocks = []
    let g2 = 0
    while (rocks.length < 50 && g2++ < 5000) {
      const x = (r() - 0.5) * 2 * EDGE
      const z = (r() - 0.5) * 2 * EDGE
      if (Math.hypot(x, z) > EDGE - 4 || roadDist(x, z) < ROAD_HALF + 3 || placeDist(x, z) < 4 || Math.hypot(x - 4, z) < 18) continue
      if (nearRamp(x, z)) continue
      rocks.push([x, z, 0.5 + r() * 1.1])
    }
    place(new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat('#A6A196'), rocks.length), rocks, 0.3, (k) => new THREE.Vector3(k * 1.3, k * 0.8, k))
    for (const [x, z, k] of rocks) circles.push({ x, z, r: k * 1.1 })

    const tufts = []
    let g3 = 0
    while (tufts.length < (lowPower ? 700 : 1600) && g3++ < 20000) {
      const x = (r() - 0.5) * 2 * EDGE
      const z = (r() - 0.5) * 2 * EDGE
      if (Math.hypot(x, z) > EDGE || roadDist(x, z) < ROAD_HALF + 1.5 || placeDist(x, z) < 0) continue
      tufts.push([x, z, 0.5 + r() * 0.7])
    }
    const tuft = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.7, 3), mat('#5E9A35'), tufts.length)
    place(tuft, tufts, 0.3, (k) => new THREE.Vector3(k, k, k))
    tuft.castShadow = false

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.2
      const d = 190 + r() * 60
      const hgt = 45 + r() * 55
      const rad = 35 + r() * 25
      const g = new THREE.Group()
      g.position.set(Math.cos(a) * d, -2, Math.sin(a) * d)
      const body = mesh(new THREE.ConeGeometry(rad, hgt, 7), mat(i % 2 ? '#7C8796' : '#6E7A8C'), { cast: false, receive: false })
      body.position.y = hgt / 2
      g.add(body)
      const cap = mesh(new THREE.ConeGeometry(rad * 0.34, hgt * 0.34, 7), mat('#F4F3EF'), { cast: false, receive: false })
      cap.position.y = hgt * 0.835
      g.add(cap)
      g.rotation.y = r() * 6
      scene.add(g)
    }

    const cloudMat = mat('#FFFFFF', { roughness: 1 })
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group()
      for (let k = 0; k < 4; k++) {
        const puff = mesh(new THREE.IcosahedronGeometry(3 + r() * 3, 0), cloudMat, { cast: false, receive: false })
        puff.position.set(k * 3.5 - 5, r() * 1.5, r() * 2)
        puff.scale.y = 0.6
        g.add(puff)
      }
      g.position.set((r() - 0.5) * 320, 45 + r() * 25, (r() - 0.5) * 320)
      g.userData.v = 0.6 + r()
      scene.add(g)
      clouds.push(g)
    }
  }

  // ----- physics -----
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) })
  world.allowSleep = true
  world.defaultContactMaterial.friction = 0.35
  world.defaultContactMaterial.restitution = 0.3
  // ground is a big box (cannon-es 0.20 raycasts miss rotated planes; boxes are reliable)
  const groundBody = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(130, 1, 130)) })
  groundBody.position.set(0, -1, 0)
  world.addBody(groundBody)
  const dynamics = []
  const addStatic = (shape, x, y, z) => {
    const b = new CANNON.Body({ mass: 0, shape })
    b.position.set(x, y, z)
    world.addBody(b)
    return b
  }
  const addDynamic = (obj, shape, mass, x, y, z, extra = {}) => {
    const { yaw, ...rest } = extra
    const b = new CANNON.Body({ mass, shape, linearDamping: 0.2, angularDamping: 0.25, sleepSpeedLimit: 0.25, ...rest })
    b.position.set(x, y, z)
    if (yaw) b.quaternion.setFromEuler(0, yaw, 0)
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
  const bikeBody = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, shape: new CANNON.Sphere(0.95) })
  world.addBody(bikeBody)

  const textBoard = (w, h, draw, o2 = {}) => {
    const t = canvasTex(o2.cw || 1024, o2.ch || Math.round((1024 * h) / w), draw)
    return mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), { cast: false })
  }
  const centred = (g, text, x, y) => {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, x, y)
  }

  // ----- the garage, welcome arch and skill crates -----
  {
    const gx = -12
    const gz = 12
    const walls = mesh(new THREE.BoxGeometry(9, 4.6, 7.5), mat('#EADCC2'))
    walls.position.set(gx, 2.3, gz)
    scene.add(walls)
    const roof = mesh(new THREE.BoxGeometry(9.8, 0.6, 8.3), mat('#B4472F'))
    roof.position.set(gx, 4.9, gz)
    scene.add(roof)
    const door = mesh(new THREE.BoxGeometry(0.1, 3.2, 4.6), mat('#2A2A2E'))
    door.position.set(gx + 4.52, 1.6, gz)
    scene.add(door)
    const drawSign = (g, w, h) => {
      g.fillStyle = C.ink
      g.fillRect(0, 0, w, h)
      g.fillStyle = C.lime
      g.font = F(800, 120)
      centred(g, 'AADVIK’S GARAGE', w / 2, h / 2 + 6)
    }
    const sign = textBoard(7.6, 1.5, drawSign)
    sign.position.set(gx, 5.9, gz + 3.85)
    scene.add(sign)
    const sign2 = textBoard(7.6, 1.5, drawSign)
    sign2.position.set(gx + 4.95, 5.9, gz)
    sign2.rotation.y = Math.PI / 2
    scene.add(sign2)
    boxes.push({ x: gx, z: gz, hx: 4.6, hz: 3.9 })

    // welcome arch over the north road
    const az = -8
    for (const s of [-1, 1]) {
      const pillar = mesh(new THREE.BoxGeometry(1.1, 6.4, 1.1), mat(C.ink))
      pillar.position.set(s * 5.4, 3.2, az)
      scene.add(pillar)
      circles.push({ x: s * 5.4, z: az, r: 0.9 })
    }
    const beam = mesh(new THREE.BoxGeometry(12, 1.9, 0.8), mat(C.ink))
    beam.position.set(0, 6.9, az)
    scene.add(beam)
    for (const [zz, ry] of [[az + 0.41, 0], [az - 0.41, Math.PI]]) {
      const face = textBoard(11.6, 1.7, (g, w, h) => {
        g.fillStyle = C.signal
        g.fillRect(0, 0, w, h)
        g.fillStyle = C.ink
        g.font = F(800, 112)
        centred(g, 'AADVIK MISHRA', w / 2, h * 0.42)
        g.font = F(600, 38, 'mono')
        centred(g, 'COMPUTER ENGINEER · HARDWARE · FIRMWARE · SOFTWARE', w / 2, h * 0.82)
      })
      face.position.set(0, 6.9, zz)
      face.rotation.y = ry
      scene.add(face)
    }

    // skill crates: a wall you can ride through
    SKILLS.forEach((skill, i) => {
      const col = i % 4
      const row = Math.floor(i / 4)
      const tex = canvasTex(256, 256, (g, w) => {
        g.fillStyle = [C.lime, C.signal, C.paper, '#9EF0FF'][i % 4]
        g.fillRect(0, 0, w, w)
        g.strokeStyle = C.ink
        g.lineWidth = 16
        g.strokeRect(8, 8, w - 16, w - 16)
        g.fillStyle = C.ink
        g.font = F(800, skill.length > 8 ? 40 : 54)
        centred(g, skill, w / 2, w / 2)
      })
      const box = mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }))
      addDynamic(box, new CANNON.Box(new CANNON.Vec3(0.575, 0.575, 0.575)), 0.6, 9 + col * 1.2, 0.58 + row * 1.16, -1)
    })
  }
  const skillCrates = dynamics.slice()

  // ----- EchoSafe Lab: a giant headset with four mic towers -----
  const towers = []
  {
    const P = PLACES.find((p) => p.id === 'echosafe')
    const plaza = mesh(new THREE.CircleGeometry(15, 48), mat('#E7DFCF', { roughness: 0.9 }), { cast: false })
    plaza.rotation.x = -Math.PI / 2
    plaza.position.set(P.x, 0.04, P.z)
    scene.add(plaza)
    const plinth = mesh(new THREE.BoxGeometry(9, 1.2, 3.2), mat(C.ink))
    plinth.position.set(P.x, 0.6, P.z - 4)
    scene.add(plinth)
    boxes.push({ x: P.x, z: P.z - 4, hx: 4.8, hz: 1.9 })
    const label = textBoard(8.4, 1, (g, w, h) => {
      g.fillStyle = C.ink
      g.fillRect(0, 0, w, h)
      g.fillStyle = C.lime
      g.font = F(800, 96)
      centred(g, 'ECHOSAFE', w / 2, h / 2 + 4)
    })
    label.position.set(P.x, 0.65, P.z - 2.38)
    scene.add(label)
    const band = mesh(new THREE.TorusGeometry(5.6, 0.55, 12, 40, Math.PI), mat('#1E1F22', { metalness: 0.4, roughness: 0.4, flatShading: false }))
    band.position.set(P.x, 2.6, P.z - 4)
    scene.add(band)
    for (const s of [-1, 1]) {
      const cup = mesh(new THREE.CylinderGeometry(2, 2.2, 1.3, 24), mat('#2A2C31', { metalness: 0.3, roughness: 0.45, flatShading: false }))
      cup.rotation.z = Math.PI / 2
      cup.position.set(P.x + s * 5.6, 2.6, P.z - 4)
      scene.add(cup)
      const ring = mesh(new THREE.TorusGeometry(1.6, 0.18, 8, 28), mat(C.lime, { emissive: C.lime, emissiveIntensity: 0.25 }))
      ring.rotation.y = Math.PI / 2
      ring.position.set(P.x + s * 6.3, 2.6, P.z - 4)
      scene.add(ring)
    }
    ;[
      ['NW', -10, -10],
      ['NE', 10, -10],
      ['SW', -10, 8],
      ['SE', 10, 8],
    ].forEach(([name, dx, dz]) => {
      const g = new THREE.Group()
      g.position.set(P.x + dx, 0, P.z + dz)
      const pole = mesh(new THREE.CylinderGeometry(0.6, 0.75, 3.6, 16), mat('#D4D7DC', { metalness: 0.6, roughness: 0.3, flatShading: false }))
      pole.position.y = 1.8
      g.add(pole)
      const grill = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 16), mat(C.lime))
      grill.position.y = 3.65
      g.add(grill)
      const motorMat = mat(C.ink)
      const motor = mesh(new THREE.BoxGeometry(1, 0.5, 1), motorMat)
      motor.position.y = 4
      g.add(motor)
      const tag = textBoard(1.6, 0.7, (gg, w, h) => {
        gg.fillStyle = C.ink
        gg.fillRect(0, 0, w, h)
        gg.fillStyle = C.lime
        gg.font = F(800, 200, 'mono')
        centred(gg, `MIC ${name}`, w / 2, h / 2 + 8)
      })
      tag.position.set(0, 2.2, 0.77)
      g.add(tag)
      scene.add(g)
      circles.push({ x: P.x + dx, z: P.z + dz, r: 1.1 })
      towers.push({ name, x: P.x + dx, z: P.z + dz, motor, motorMat, lit: 0, flash: 0, buzz: 0 })
    })
  }

  // ----- the pitch -----
  const ball = (() => {
    const { x, z, hl, hw, goalW, goalH } = PITCH
    const turf = canvasTex(1024, 640, (g, w, h) => {
      for (let i = 0; i < 12; i++) {
        g.fillStyle = i % 2 ? '#4FA346' : '#5BB250'
        g.fillRect((i * w) / 12, 0, w / 12 + 1, h)
      }
      g.strokeStyle = '#FFFFFF'
      g.lineWidth = 6
      const px = (v) => ((v + hl + 1) / (hl * 2 + 2)) * w
      const pz = (v) => ((v + hw + 1) / (hw * 2 + 2)) * h
      g.strokeRect(px(-hl), pz(-hw), px(hl) - px(-hl), pz(hw) - pz(-hw))
      g.beginPath()
      g.moveTo(px(0), pz(-hw))
      g.lineTo(px(0), pz(hw))
      g.stroke()
      g.beginPath()
      g.arc(px(0), pz(0), px(4) - px(0), 0, Math.PI * 2)
      g.stroke()
      g.strokeRect(px(-hl), pz(-6), px(-hl + 6) - px(-hl), pz(6) - pz(-6))
      g.strokeRect(px(hl - 6), pz(-6), px(hl) - px(hl - 6), pz(6) - pz(-6))
    })
    const pitch = mesh(new THREE.PlaneGeometry(hl * 2 + 2, hw * 2 + 2), new THREE.MeshStandardMaterial({ map: turf, roughness: 0.95 }), { cast: false })
    pitch.rotation.x = -Math.PI / 2
    pitch.position.set(x, 0.045, z)
    scene.add(pitch)
    const white = mat('#FFFFFF', { flatShading: false, roughness: 0.4 })
    for (const s of [-1, 1]) {
      const gx = x + s * hl
      for (const zz of [-goalW / 2, goalW / 2]) {
        const post = mesh(new THREE.CylinderGeometry(0.12, 0.12, goalH, 10), white)
        post.position.set(gx, goalH / 2, z + zz)
        scene.add(post)
        addStatic(new CANNON.Cylinder(0.12, 0.12, goalH, 8), gx, goalH / 2, z + zz)
        circles.push({ x: gx, z: z + zz, r: 0.35 })
      }
      const bar = mesh(new THREE.CylinderGeometry(0.12, 0.12, goalW, 10), white)
      bar.rotation.x = Math.PI / 2
      bar.position.set(gx, goalH, z)
      scene.add(bar)
      const net = new THREE.Mesh(new THREE.BoxGeometry(1.8, goalH, goalW), new THREE.MeshBasicMaterial({ color: '#FFFFFF', wireframe: true, transparent: true, opacity: 0.55 }))
      net.position.set(gx + s * 0.95, goalH / 2, z)
      scene.add(net)
      addStatic(new CANNON.Box(new CANNON.Vec3(0.1, goalH / 2, goalW / 2 + 0.2)), gx + s * 1.9, goalH / 2, z)
      for (const zz of [-goalW / 2 - 0.1, goalW / 2 + 0.1]) addStatic(new CANNON.Box(new CANNON.Vec3(0.95, goalH / 2, 0.1)), gx + s * 0.95, goalH / 2, z + zz)
      addStatic(new CANNON.Box(new CANNON.Vec3(0.95, 0.1, goalW / 2)), gx + s * 0.95, goalH + 0.1, z)
      boxes.push({ x: gx + s * 1.1, z, hx: 1, hz: goalW / 2 + 0.2 })
    }
    // invisible walls keep the ball on the pitch (the bike passes through them)
    const wallH = 4
    addStatic(new CANNON.Box(new CANNON.Vec3(hl + 3, wallH, 0.3)), x, wallH, z - hw - 1.5)
    addStatic(new CANNON.Box(new CANNON.Vec3(hl + 3, wallH, 0.3)), x, wallH, z + hw + 1.5)
    const sideHalf = (hw + 1.5 - goalW / 2) / 2
    for (const s of [-1, 1]) for (const sz of [-1, 1]) addStatic(new CANNON.Box(new CANNON.Vec3(0.3, wallH, sideHalf)), x + s * (hl + 0.6), wallH, z + sz * (goalW / 2 + sideHalf))
    // advertising boards (decoration)
    for (const s of [-1, 1]) {
      const board = textBoard(
        hl * 2,
        0.8,
        (g, w, h) => {
          g.fillStyle = '#FFFFFF'
          g.fillRect(0, 0, w, h)
          g.fillStyle = C.gold
          g.fillRect(0, h - 10, w, 10)
          g.fillStyle = '#1B2A4A'
          g.font = F(800, 52)
          g.textBaseline = 'middle'
          for (let k = 0; k < 4; k++) g.fillText(k % 2 ? 'HALA MADRID' : 'BUILT BY AADVIK', 40 + (k * w) / 4, h / 2)
        },
        { cw: 2048, ch: 90 }
      )
      board.position.set(x, 0.45, z + s * (hw + 1.6))
      board.rotation.y = s < 0 ? 0 : Math.PI
      scene.add(board)
    }
    // a small stand with white and gold flags
    for (let tier = 0; tier < 3; tier++) {
      const step = mesh(new THREE.BoxGeometry(hl * 1.4, (tier + 1) * 0.7, 1.4), mat(tier % 2 ? '#F4F4F2' : '#E8E6DF'))
      step.position.set(x, ((tier + 1) * 0.7) / 2, z - hw - 4 - tier * 1.4)
      scene.add(step)
    }
    boxes.push({ x, z: z - hw - 5.4, hx: hl * 0.7, hz: 2.2 })
    for (let k = 0; k < 6; k++) {
      const fx = x - hl * 0.6 + k * ((hl * 1.2) / 5)
      const pole = mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), mat('#C8C8C8'))
      pole.position.set(fx, 4.1, z - hw - 7.2)
      scene.add(pole)
      const flag = mesh(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshStandardMaterial({ color: k % 2 ? '#FFFFFF' : C.gold, side: THREE.DoubleSide, roughness: 0.8 }))
      flag.position.set(fx + 0.8, 5.5, z - hw - 7.2)
      flag.userData.phase = k
      scene.add(flag)
      flags.push(flag)
    }
    const banner = textBoard(hl * 1.2, 1.4, (g, w, h) => {
      g.fillStyle = '#FFFFFF'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = C.gold
      g.lineWidth = 12
      g.strokeRect(6, 6, w - 12, h - 12)
      g.fillStyle = '#1B2A4A'
      g.font = F(800, 110)
      centred(g, '¡HALA MADRID!', w / 2, h / 2 + 6)
    })
    banner.position.set(x, 2.6, z - hw - 3.25)
    scene.add(banner)
    // the ball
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
    const ballMesh = mesh(new THREE.IcosahedronGeometry(0.5, 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }))
    const bm = new CANNON.Material('ball')
    world.addContactMaterial(new CANNON.ContactMaterial(bm, world.defaultMaterial, { friction: 0.3, restitution: 0.6 }))
    return addDynamic(ballMesh, new CANNON.Sphere(0.5), 0.45, x, 0.6, z, { linearDamping: 0.32, angularDamping: 0.3, material: bm })
  })()

  // ----- the mountain pass: prayer flags and a summit sign -----
  {
    const cols = ['#2C6FD6', '#FFFFFF', '#D8352A', '#2E9E4F', '#F1C232']
    for (let line = 0; line < 5; line++) {
      const a0 = line * 1.25
      const ax = HILL.x + Math.cos(a0) * 11
      const az = HILL.z + Math.sin(a0) * 11
      const bx = HILL.x + Math.cos(a0 + 0.8) * 11
      const bz = HILL.z + Math.sin(a0 + 0.8) * 11
      const ya = hTerrain(ax, az)
      const yb = hTerrain(bx, bz)
      for (const [px, pz, py] of [[ax, az, ya], [bx, bz, yb]]) {
        const pole = mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.2, 6), mat('#8A6A45'))
        pole.position.set(px, py + 2.1, pz)
        scene.add(pole)
      }
      for (let k = 1; k < 14; k++) {
        const t = k / 14
        const f = mesh(new THREE.PlaneGeometry(0.45, 0.55), new THREE.MeshStandardMaterial({ color: cols[k % 5], side: THREE.DoubleSide, roughness: 0.9 }), { cast: false })
        f.position.set(ax + (bx - ax) * t, ya + (yb - ya) * t + 3.7 - Math.sin(t * Math.PI) * 0.8, az + (bz - az) * t)
        f.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI / 2
        f.userData.phase = k + line * 3
        scene.add(f)
        flags.push(f)
      }
    }
    const top = hTerrain(HILL.x, HILL.z)
    const sign = textBoard(4.2, 2, (g, w, h) => {
      g.fillStyle = '#F1C232'
      g.fillRect(0, 0, w, h)
      g.strokeStyle = C.ink
      g.lineWidth = 14
      g.strokeRect(7, 7, w - 14, h - 14)
      g.fillStyle = C.ink
      g.font = F(800, 120)
      centred(g, 'THE PASS', w / 2, h * 0.38)
      g.font = F(600, 54, 'mono')
      centred(g, 'ELEV. 15 M · RIDE ON', w / 2, h * 0.75)
    })
    sign.position.set(HILL.x - 3, top + 2.6, HILL.z + 3)
    scene.add(sign)
    const post = mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6), mat('#8A6A45'))
    post.position.set(HILL.x - 3, top + 1.2, HILL.z + 2.9)
    scene.add(post)
    circles.push({ x: HILL.x - 3, z: HILL.z + 2.9, r: 0.4 })
  }

  // ----- ramps -----
  for (const [rx, rz, hd, len, ht] of RAMPS) {
    const w = 4.4
    const v = [[-w / 2, 0, 0], [w / 2, 0, 0], [-w / 2, 0, -len], [w / 2, 0, -len], [-w / 2, ht, -len], [w / 2, ht, -len]]
    const tri = [0, 1, 4, 1, 5, 4, 2, 4, 3, 3, 4, 5, 0, 4, 2, 1, 3, 5, 0, 2, 1, 1, 2, 3]
    const arr = []
    for (const i of tri) arr.push(...v[i])
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    g.computeVertexNormals()
    const ramp = mesh(g, mat('#C98B4F', { side: THREE.DoubleSide }))
    ramp.position.set(rx, hTerrain(rx, rz) - 0.02, rz)
    ramp.rotation.y = hd
    scene.add(ramp)
    const stripe = mesh(new THREE.BoxGeometry(w + 0.04, 0.12, 0.5), mat(C.signal))
    stripe.position.set(0, ht - 0.06, -len + 0.25)
    ramp.add(stripe)
  }

  // ----- Project Avenue: one billboard per project, all facing the road -----
  const CAT = { hardware: C.signal, vlsi: C.cobalt, ml: C.lime, software: C.ink }
  for (const b of BILLBOARDS) {
    const g = new THREE.Group()
    g.position.set(b.x, hTerrain(b.x, b.z), b.z)
    for (const s of [-1, 1]) {
      const pole = mesh(new THREE.CylinderGeometry(0.14, 0.14, 3, 8), mat('#2A2B2F'))
      pole.position.set(s * 2.3, 1.5, 0)
      g.add(pole)
      circles.push({ x: b.x + s * 2.3, z: b.z, r: 0.4 })
    }
    const back = mesh(new THREE.BoxGeometry(6, 3.5, 0.25), mat('#2A2B2F'))
    back.position.y = 4.5
    g.add(back)
    const face = textBoard(5.8, 3.3, (gg, w, h) => {
      gg.fillStyle = C.paper
      gg.fillRect(0, 0, w, h)
      gg.fillStyle = CAT[b.category] || C.signal
      gg.fillRect(0, 0, w, 26)
      gg.fillStyle = C.ink
      gg.textAlign = 'left'
      gg.textBaseline = 'alphabetic'
      gg.font = F(500, 30, 'mono')
      gg.fillText(String(b.meta).toUpperCase(), 48, 92)
      const long = b.title.length > 22
      gg.font = F(800, long ? 62 : 84)
      wrapText(gg, b.title, 48, 180, w - 96, 72, 2)
      gg.font = F(400, 32, 'sans')
      gg.fillStyle = '#3A3833'
      wrapText(gg, b.blurb, 48, long ? 350 : 280, w - 96, 42, long ? 4 : 5)
      if (b.award) {
        gg.fillStyle = C.lime
        gg.fillRect(w - 480, h - 84, 440, 52)
        gg.fillStyle = C.ink
        gg.font = F(700, 28, 'mono')
        gg.fillText(`★ ${b.award}`, w - 465, h - 48)
      }
    })
    face.position.set(0, 4.5, 0.14)
    g.add(face)
    scene.add(g)
  }
  {
    const sign = textBoard(5, 1.2, (g, w, h) => {
      g.fillStyle = C.lime
      g.fillRect(0, 0, w, h)
      g.fillStyle = C.ink
      g.font = F(800, 116)
      centred(g, '← PROJECT AVENUE', w / 2, h / 2 + 8)
    })
    sign.position.set(-9, 3.4, -6.15)
    scene.add(sign)
    const pole = mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.8, 6), mat('#2A2B2F'))
    pole.position.set(-9, 1.4, -6.3)
    scene.add(pole)
    circles.push({ x: -9, z: -6.3, r: 0.4 })
    const sign2 = textBoard(5, 1.2, (g, w, h) => {
      g.fillStyle = C.ink
      g.fillRect(0, 0, w, h)
      g.fillStyle = C.lime
      g.font = F(800, 104)
      centred(g, 'EXPERIENCE ROAD ↓', w / 2, h / 2 + 8)
    })
    sign2.position.set(6.3, 3.4, 13.05)
    scene.add(sign2)
    const pole2 = mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.8, 6), mat('#2A2B2F'))
    pole2.position.set(6.3, 1.4, 12.9)
    scene.add(pole2)
    circles.push({ x: 6.3, z: 12.9, r: 0.4 })
  }

  // ----- Experience Road: an arch per role -----
  for (const a of ARCHES) {
    for (const s of [-1, 1]) {
      const pillar = mesh(new THREE.BoxGeometry(0.8, 5, 0.8), mat(a.current ? C.signal : C.ink))
      pillar.position.set(a.x + s * 4.9, hTerrain(a.x + s * 4.9, a.z) + 2.5, a.z)
      scene.add(pillar)
      circles.push({ x: a.x + s * 4.9, z: a.z, r: 0.75 })
    }
    for (const [dz, ry] of [[0.02, 0], [-0.02, Math.PI]]) {
      const face = textBoard(10.6, 1.9, (g, w, h) => {
        g.fillStyle = a.current ? C.signal : C.ink
        g.fillRect(0, 0, w, h)
        g.fillStyle = a.current ? C.ink : C.lime
        g.font = F(600, 34, 'mono')
        centred(g, a.period.toUpperCase(), w / 2, h * 0.24)
        g.fillStyle = a.current ? C.ink : C.paper
        g.font = F(800, a.title.length > 30 ? 56 : 66)
        centred(g, a.title, w / 2, h * 0.56)
        g.font = F(500, 32, 'mono')
        centred(g, a.company.length > 52 ? `${a.company.slice(0, 50)}…` : a.company, w / 2, h * 0.84)
      })
      face.position.set(a.x, hTerrain(a.x, a.z) + 5.6, a.z + dz)
      face.rotation.y = ry
      scene.add(face)
    }
  }

  // ----- post office and knockable contact signs -----
  const contactSigns = []
  {
    const P = PLACES.find((p) => p.id === 'post')
    const hx = P.x - 4
    const hz = P.z + 6
    const house = mesh(new THREE.BoxGeometry(7, 4, 5.5), mat('#C8382D'))
    house.position.set(hx, 2, hz)
    scene.add(house)
    const roof = mesh(new THREE.BoxGeometry(7.6, 0.5, 6.1), mat('#F1E6D0'))
    roof.position.set(hx, 4.25, hz)
    scene.add(roof)
    for (const [dz, ry] of [[-2.77, Math.PI], [2.77, 0]]) {
      const sign = textBoard(6, 1, (g, w, h) => {
        g.fillStyle = C.paper
        g.fillRect(0, 0, w, h)
        g.fillStyle = '#C8382D'
        g.font = F(800, 120)
        centred(g, 'POST OFFICE', w / 2, h / 2 + 8)
      })
      sign.position.set(hx, 3.3, hz + dz)
      sign.rotation.y = ry
      scene.add(sign)
    }
    boxes.push({ x: hx, z: hz, hx: 3.7, hz: 3 })
    const pbox = mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.5, 16), mat('#C8382D', { flatShading: false, roughness: 0.4 }))
    pbox.position.set(P.x + 4, 0.75, P.z + 2)
    scene.add(pbox)
    circles.push({ x: P.x + 4, z: P.z + 2, r: 0.7 })
    ;[
      ['EMAIL', C.signal, C.ink],
      ['LINKEDIN', C.cobalt, C.paper],
      ['GITHUB', C.ink, C.paper],
      ['RÉSUMÉ', C.lime, C.ink],
    ].forEach(([text, bg, fg], i) => {
      const g = new THREE.Group()
      const post = mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), mat('#2A2B2F'))
      post.position.y = -0.9
      g.add(post)
      const panel = textBoard(3.4, 1.5, (gg, w, h) => {
        gg.fillStyle = bg
        gg.fillRect(0, 0, w, h)
        gg.fillStyle = fg
        gg.font = F(800, 150)
        centred(gg, text, w / 2, h / 2 + 10)
      })
      panel.position.y = 0.8
      g.add(panel)
      const back = mesh(new THREE.BoxGeometry(3.5, 1.6, 0.2), mat('#2A2B2F'))
      back.position.set(0, 0.8, -0.12)
      g.add(back)
      contactSigns.push(addDynamic(g, new CANNON.Box(new CANNON.Vec3(1.75, 1.9, 0.2)), 2.5, P.x - 7 + i * 4.3, 2.05, P.z - 5))
    })
  }

  // ----- particles -----
  const MAXP = 900
  const parts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), MAXP)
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
  const confetti = (x, y, z, colors, n = 160) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 3 + Math.random() * 7
      emit(x, y, z, Math.cos(a) * s * 0.6, 8 + Math.random() * 10, Math.sin(a) * s * 0.6, 2.4 + Math.random(), 0.2, colors[i % colors.length], -12, 0, true)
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
  bikeRoot.scale.setScalar(1.35)
  scene.add(bikeRoot)

  const SPAWN = { x: 0, z: 4, h: 0 }
  const bike = { x: SPAWN.x, z: SPAWN.z, y: 0, vy: 0, h: SPAWN.h, v: 0, lean: 0, steer: 0, pitch: 0, wheelie: 0, air: false }
  const input = { throttle: 0, steer: 0, boost: false }
  let active = false
  let paused = false
  let shake = 0
  let boostWas = false
  const audio = createAudio()

  const collide = () => {
    const R = 0.8
    let hit = 0
    const fx = -Math.sin(bike.h)
    const fz = -Math.cos(bike.h)
    const push = (nx, nz, depth) => {
      bike.x += nx * depth
      bike.z += nz * depth
      const into = -(fx * nx + fz * nz) * bike.v
      if (into > 0.5) {
        hit = Math.max(hit, into)
        bike.v *= into > 6 ? -0.25 : 0.5
      }
    }
    for (const c of circles) {
      const dx = bike.x - c.x
      const dz = bike.z - c.z
      if (Math.abs(dx) > c.r + R || Math.abs(dz) > c.r + R) continue
      const d = Math.hypot(dx, dz)
      const min = c.r + R
      if (d < min && d > 1e-4) push(dx / d, dz / d, min - d)
    }
    for (const b of boxes) {
      const cx = Math.max(b.x - b.hx, Math.min(bike.x, b.x + b.hx))
      const cz = Math.max(b.z - b.hz, Math.min(bike.z, b.z + b.hz))
      const dx = bike.x - cx
      const dz = bike.z - cz
      const d = Math.hypot(dx, dz)
      if (d < R) {
        if (d > 1e-4) push(dx / d, dz / d, R - d)
        else {
          const ox = b.hx - Math.abs(bike.x - b.x) + R
          const oz = b.hz - Math.abs(bike.z - b.z) + R
          if (ox < oz) push(Math.sign(bike.x - b.x) || 1, 0, ox)
          else push(0, Math.sign(bike.z - b.z) || 1, oz)
        }
      }
    }
    const r = Math.hypot(bike.x, bike.z)
    if (r > EDGE + 6) {
      bike.x *= (EDGE + 6) / r
      bike.z *= (EDGE + 6) / r
      bike.v *= 0.5
    }
    if (hit > 4) {
      shake = Math.min(0.8, shake + hit * 0.05)
      audio.hit(hit)
      for (let i = 0; i < 14; i++) emit(bike.x, bike.y + 1, bike.z, (Math.random() - 0.5) * 6, 2 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.5, 0.08, i % 2 ? C.lime : C.signal, -16)
    }
  }

  const stepBike = (dt) => {
    const boosting = input.boost && input.throttle > 0
    if (boosting && !boostWas) {
      audio.whoosh()
      if (!bike.air && bike.v < 14) bike.wheelie = Math.max(bike.wheelie, 0.5)
    }
    boostWas = boosting
    const maxV = boosting ? 27 : 18
    if (input.throttle > 0) bike.v += (bike.v < maxV ? (boosting ? 18 : 11) : -6) * dt
    else if (input.throttle < 0) bike.v += (bike.v > 0.5 ? -26 : -7) * dt
    else bike.v -= Math.sign(bike.v) * Math.min(Math.abs(bike.v), (2 + Math.abs(bike.v) * 0.25) * dt)
    bike.v = Math.max(-5, Math.min(maxV + 2, bike.v))
    const sp = Math.abs(bike.v)
    const turn = ((input.steer * 2.1 * Math.min(1, sp / 5)) / (1 + sp * 0.035)) * (bike.air ? 0.35 : 1) * Math.sign(bike.v || 1)
    bike.h -= turn * dt
    bike.steer += (input.steer - bike.steer) * Math.min(1, dt * 10)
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
      bike.vy = (g1 - g0) / Math.max(dt, 1e-3)
      bike.y = g1
      // the ground falls away in front (ramp lip, crest): take off
      const ahead = H(bike.x + fx * 0.7 * dir, bike.z + fz * 0.7 * dir)
      if (sp > 5 && g1 - ahead > 0.35) {
        bike.air = true
        bike.vy = Math.max(bike.vy, 0) + sp * 0.1
      }
    } else {
      bike.vy -= 24 * dt
      bike.y += bike.vy * dt
      if (bike.y <= g1) {
        const impact = -bike.vy
        bike.y = g1
        bike.vy = 0
        bike.air = false
        if (impact > 6) {
          shake = Math.min(0.9, shake + impact * 0.04)
          audio.thud(impact)
          for (let i = 0; i < 26; i++) emit(bike.x, g1 + 0.2, bike.z, (Math.random() - 0.5) * 8, 1 + Math.random() * 3, (Math.random() - 0.5) * 8, 0.8, 0.22, '#D9C08F', -8, 1.2)
        }
      }
    }
    const slope = bike.air ? Math.atan2(bike.vy, Math.max(4, sp)) * 0.6 : Math.atan2(H(bike.x + fx * 0.9, bike.z + fz * 0.9) - H(bike.x - fx * 0.9, bike.z - fz * 0.9), 1.8)
    bike.pitch += (slope - bike.pitch) * Math.min(1, dt * (bike.air ? 3 : 12))
    const leanTarget = -input.steer * Math.min(1, sp / 12) * 0.55
    bike.lean += (leanTarget - bike.lean) * Math.min(1, dt * 6)
    if (input.throttle > 0 && sp < 4 && !bike.air) bike.wheelie = Math.max(bike.wheelie, 0.12)
    bike.wheelie = Math.max(0, bike.wheelie - dt * 0.55)

    bikeRoot.position.set(bike.x, bike.y, bike.z)
    bikeRoot.rotation.set(bike.pitch, bike.h, 0)
    leanG.rotation.z = bike.lean
    pivot.rotation.x = Math.sin(Math.min(1, bike.wheelie) * Math.PI * 0.5) * 0.55
    B.front.rotation.y = -bike.steer * 0.35
    for (const w of B.wheels) w.rotation.x -= (bike.v * dt) / (B.R * 1.35)

    bikeBody.position.set(bike.x, bike.y + 0.9, bike.z)
    bikeBody.velocity.set((bike.x - ox) / Math.max(dt, 1e-3), bike.vy, (bike.z - oz) / Math.max(dt, 1e-3))

    const ex = bike.x - fx * 1.45 - fz * 0.36
    const ez = bike.z - fz * 1.45 + fx * 0.36
    if (Math.random() < 0.35 + Math.max(0, input.throttle) * 0.4) emit(ex, bike.y + 0.45, ez, -fx * 1.5 + (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.5, -fz * 1.5 + (Math.random() - 0.5) * 0.4, 0.9, 0.12, boosting ? '#FF9A5A' : '#B9B4AA', 0.6, 0.6)
    if (!bike.air && sp > 7 && roadDist(bike.x, bike.z) > ROAD_HALF && Math.random() < 0.6)
      emit(bike.x - fx * 1.2, bike.y + 0.15, bike.z - fz * 1.2, (Math.random() - 0.5) * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2, 0.9, 0.22, '#CDB685', -1, 1.4)
    audio.engine(bike.v, input.throttle, boosting)
    return { boosting, sp }
  }

  // ----- honking at EchoSafe -----
  const rings = []
  const ringMeshes = Array.from({ length: 9 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), new THREE.MeshBasicMaterial({ color: C.lime, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.visible = false
    scene.add(m)
    return m
  })
  const honk = () => {
    audio.horn()
    for (let k = 0; k < 3; k++) rings.push({ x: bike.x, z: bike.z, y: bike.y, t: -k * 0.18 })
    const near = towers.map((t) => ({ t, d: Math.hypot(t.x - bike.x, t.z - bike.z) })).filter((o) => o.d < 32)
    if (!near.length) return
    near.sort((a, b) => a.d - b.d)
    const first = near[0].d
    near.forEach(({ t, d }) => (t.lit = 0.25 + (d - first) * 0.05))
    near[0].t.buzz = 1.6
    onEvent && onEvent({ type: 'echo', order: near.map((o) => o.t.name), delays: near.map((o) => ((o.d - first) / 343) * 1000), nearest: near[0].t.name })
  }

  // ----- zones -----
  const ZONES = [
    ...BILLBOARDS.map((b) => ({ ...b, kind: 'project', z: -2, r: 3.6, kicker: b.meta, action: 'Open this project' })),
    ...ARCHES.map((a) => ({ ...a, kind: 'role', r: 4.5, kicker: a.period, blurb: `${a.company}. ${a.blurb}`, anchor: '#experience', action: 'See my experience' })),
    ...PLACES.filter((p) => p.r > 0).map((p) => ({ ...p, kind: 'place' })),
  ]
  let currentZone = null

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
  const camPos = new THREE.Vector3(30, 26, 40)
  const camLook = new THREE.Vector3(0, 2, -6)
  const tmpA = new THREE.Vector3()
  const tmpB = new THREE.Vector3()
  const up = new CANNON.Vec3()
  const Y = new CANNON.Vec3(0, 1, 0)
  let elapsed = 0
  let raf = 0
  let visible = true
  let stateTick = 0

  const frame = () => {
    raf = 0
    timer.update()
    const dt = Math.min(timer.getDelta(), 1 / 20)
    if (!paused) {
      elapsed += dt
      const { boosting, sp } = stepBike(dt)
      world.step(1 / 60, dt, 3)
      for (const d of dynamics) {
        d.obj.position.copy(d.body.position)
        d.obj.quaternion.copy(d.body.quaternion)
      }

      for (let i = 0; i < MAXP; i++) {
        const p = pState[i]
        if (p.life <= 0) continue
        p.life -= dt
        p.vy += p.grav * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        if (p.flat && p.y < 0.06) {
          p.y = 0.06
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

      let ri = 0
      for (let k = rings.length - 1; k >= 0; k--) {
        const r = rings[k]
        r.t += dt
        if (r.t > 1.6) {
          rings.splice(k, 1)
          continue
        }
        if (r.t < 0 || ri >= ringMeshes.length) continue
        const m = ringMeshes[ri++]
        m.visible = true
        m.position.set(r.x, r.y + 0.3, r.z)
        m.scale.setScalar(1 + r.t * 24)
        m.material.opacity = Math.max(0, 0.9 * (1 - r.t / 1.6))
      }
      for (; ri < ringMeshes.length; ri++) ringMeshes[ri].visible = false
      for (const t of towers) {
        if (t.lit > 0) {
          t.lit -= dt
          if (t.lit <= 0) t.flash = 0.6
        }
        if (t.flash > 0) t.flash -= dt
        if (t.buzz > 0) t.buzz -= dt
        t.motorMat.color.set(t.buzz > 0 ? C.signal : t.flash > 0 ? C.lime : C.ink)
        t.motor.position.x = t.buzz > 0 ? (Math.random() - 0.5) * 0.2 : 0
        t.motor.position.z = t.buzz > 0 ? (Math.random() - 0.5) * 0.2 : 0
      }

      flagT += dt
      for (const f of flags) f.rotation.x = Math.sin(flagT * 4 + f.userData.phase) * 0.25
      for (const c of clouds) {
        c.position.x += c.userData.v * dt
        if (c.position.x > 180) c.position.x = -180
      }

      // goals
      const bp = ball.body.position
      if (goalLock > 0) {
        goalLock -= dt
        if (goalLock <= 0) resetBodies([ball])
      } else if (Math.abs(bp.x - PITCH.x) > PITCH.hl + 0.4 && Math.abs(bp.z - PITCH.z) < PITCH.goalW / 2 && bp.y < PITCH.goalH) {
        goals++
        goalLock = 2.5
        confetti(bp.x, 1.5, bp.z, ['#FFFFFF', C.gold, '#FFFFFF', '#1B2A4A'])
        audio.cheer()
        onEvent && onEvent({ type: 'goal', count: goals })
      }
      if (Math.abs(bp.x - PITCH.x) > PITCH.hl + 6 || Math.abs(bp.z - PITCH.z) > PITCH.hw + 6 || bp.y < -3) resetBodies([ball])

      // every skill crate knocked off the wall
      if (!cratesDone) {
        if (skillCrates.every((d) => d.body.position.distanceTo(d.home.p) > 1.5)) {
          cratesDone = true
          audio.chime()
          confetti(bike.x, 1, bike.z, [C.lime, C.signal, C.paper, '#9EF0FF'])
          onEvent && onEvent({ type: 'skills' })
        }
      } else if (Math.hypot(bike.x - 12, bike.z) > 30) {
        resetBodies(skillCrates)
        cratesDone = false
      }
      for (const s of contactSigns) {
        s.body.quaternion.vmult(Y, up)
        s.down = up.y < 0.6 ? (s.down || 0) + dt : 0
        if (s.down > 5) {
          resetBodies([s])
          s.down = 0
        }
      }

      if (active) {
        let zone = null
        let best = 1e9
        for (const z of ZONES) {
          const d = Math.hypot(bike.x - z.x, bike.z - z.z)
          if (d < z.r + 2 && d < best) {
            zone = z
            best = d
          }
        }
        if (zone !== currentZone) {
          currentZone = zone
          onZone && onZone(zone)
        }
        const narrow = Math.max(1, 1.2 / camera.aspect)
        const lead = Math.min(6, sp * 0.25)
        camLook.lerp(tmpA.set(bike.x - Math.sin(bike.h) * lead, bike.y + 1, bike.z - Math.cos(bike.h) * lead), 1 - Math.exp(-6 * dt))
        const dist = (1 + Math.min(0.4, sp * 0.014)) * narrow
        camPos.lerp(tmpB.set(camLook.x, camLook.y + 9.5 * dist, camLook.z + 12.5 * dist), 1 - Math.exp(-4 * dt))
      } else {
        // attract mode: a slow orbit around the start
        const a = elapsed * 0.08
        camLook.lerp(tmpA.set(1, 2, -2), 1 - Math.exp(-2 * dt))
        camPos.lerp(tmpB.set(Math.sin(a) * 26 + 6, 15, Math.cos(a) * 22 + 18), 1 - Math.exp(-1.5 * dt))
      }
      shake *= Math.exp(-6 * dt)
      camera.position.set(camPos.x + (Math.random() - 0.5) * shake, camPos.y + (Math.random() - 0.5) * shake, camPos.z + (Math.random() - 0.5) * shake)
      camera.lookAt(camLook)
      const focus = active ? bikeRoot.position : camLook
      sun.position.set(focus.x + 30, focus.y + 55, focus.z + 22)
      sun.target.position.copy(focus)

      stateTick += dt
      if (stateTick > 0.08 && onState) {
        stateTick = 0
        onState({ x: bike.x, z: bike.z, heading: bike.h, speed: Math.abs(bike.v), boosting })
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
    Object.assign(bike, { x, z, h, v: 0, vy: 0, air: false, y: H(x, z), wheelie: 0 })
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
      bike.vy = 8.5
      audio.blip(true)
      for (let i = 0; i < 16; i++) emit(bike.x, bike.y + 0.2, bike.z, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.7, 0.2, '#D9C08F', -6, 1)
    },
    horn: honk,
    reset() {
      placeBike(SPAWN.x, SPAWN.z, SPAWN.h)
    },
    teleport(x, z, h = 0) {
      placeBike(x, z, h)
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
      envTex.dispose()
      pmrem.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
