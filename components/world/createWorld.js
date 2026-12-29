// The drivable circuit-board world: three.js for drawing, cannon-es for physics.
//
//   createWorld(container, { fonts, photoUrl, onZone, onEvent, onState }) -> api
//   api.setInput({ throttle, steer, boost }), api.jump(), api.horn(), api.reset(),
//   api.setMuted(bool), api.startAudio(), api.dispose()
//
// Note: cannon-es 0.20 raycasts miss a rotated CANNON.Plane on half the map, so the
// ground is a big flat box instead (the raycast vehicle needs it).

import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { createAudio } from './audio'
import { HALF, ZONES, ROADS } from './data'

const COL = {
  paper: '#F5F1E8',
  cream: '#EDE7DA',
  ink: '#141414',
  board: '#1E43EE',
  boardDark: '#1634C2',
  copper: '#FFB45A',
  copperDark: '#E08A2E',
  signal: '#FF5B23',
  lime: '#D5F542',
  silver: '#C9CDD3',
  navy: '#0E1A3D',
}

// deterministic pseudo-random so the world is the same every visit
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// ---------- texture helpers ----------

function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat, repeat)
  }
  return t
}

function textTex(lines, fonts, { w = 512, h = 256, bg = COL.paper, fg = COL.ink, border } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    if (border) {
      g.strokeStyle = border
      g.lineWidth = 14
      g.strokeRect(7, 7, w - 14, h - 14)
    }
    g.fillStyle = fg
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const [text, size, weight, y, fam] of lines) {
      g.font = `${weight} ${size}px ${fam === 'mono' ? fonts.mono : fonts.display}`
      g.fillText(text, w / 2, y)
    }
  })
}

function groundTexture(fonts, size) {
  const S = size / (HALF * 2) // px per metre
  const U = (x) => (x + HALF) * S
  const V = (z) => (z + HALF) * S
  return canvasTex(size, size, (g) => {
    g.fillStyle = COL.board
    g.fillRect(0, 0, size, size)
    // fine diagonal hatch (ground pour)
    g.strokeStyle = 'rgba(255,255,255,0.045)'
    g.lineWidth = Math.max(1, S * 0.06)
    for (let i = -size; i < size; i += S * 0.9) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + size, size)
      g.stroke()
    }
    const r = rng(7)
    g.lineCap = 'round'
    g.lineJoin = 'round'
    // decorative thin traces
    for (let i = 0; i < 90; i++) {
      let x = (r() - 0.5) * HALF * 1.9
      let z = (r() - 0.5) * HALF * 1.9
      g.strokeStyle = 'rgba(255,180,90,0.55)'
      g.lineWidth = S * 0.22
      g.beginPath()
      g.moveTo(U(x), V(z))
      for (let k = 0; k < 3; k++) {
        const len = 3 + r() * 8
        const dir = Math.floor(r() * 4)
        if (dir === 0) x += len
        else if (dir === 1) x -= len
        else if (dir === 2) z += len
        else {
          x += len * 0.7
          z += len * 0.7
        }
        g.lineTo(U(x), V(z))
      }
      g.stroke()
      g.fillStyle = COL.copper
      g.beginPath()
      g.arc(U(x), V(z), S * 0.35, 0, Math.PI * 2)
      g.fill()
    }
    // vias
    for (let i = 0; i < 260; i++) {
      const x = (r() - 0.5) * HALF * 1.95
      const z = (r() - 0.5) * HALF * 1.95
      g.fillStyle = COL.copper
      g.beginPath()
      g.arc(U(x), V(z), S * 0.28, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = COL.boardDark
      g.beginPath()
      g.arc(U(x), V(z), S * 0.12, 0, Math.PI * 2)
      g.fill()
    }
    // roads: wide copper traces with darker edges
    for (const [[x1, z1], [x2, z2]] of ROADS) {
      for (const [w, c] of [[3.6, COL.copperDark], [3.0, COL.copper]]) {
        g.strokeStyle = c
        g.lineWidth = w * S
        g.beginPath()
        g.moveTo(U(x1), V(z1))
        g.lineTo(U(x2), V(z2))
        g.stroke()
      }
    }
    // zone pads
    for (const z of ZONES) {
      g.fillStyle = COL.boardDark
      g.beginPath()
      g.arc(U(z.x), V(z.z), z.r * S, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = COL.lime
      g.lineWidth = S * 0.25
      g.setLineDash([S * 1.2, S * 0.8])
      g.beginPath()
      g.arc(U(z.x), V(z.z), (z.r - 0.4) * S, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
      g.fillStyle = COL.lime
      g.font = `700 ${S * 1.5}px ${fonts.mono}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(z.title.toUpperCase(), U(z.x), V(z.z + z.r - 1.6))
    }
    // start pad
    g.fillStyle = COL.paper
    g.beginPath()
    g.arc(U(0), V(0), S * 4.2, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = COL.ink
    g.lineWidth = S * 0.35
    g.stroke()
    g.fillStyle = COL.ink
    g.font = `800 ${S * 1.3}px ${fonts.mono}`
    g.fillText('START', U(0), V(2.6))
    // the name, printed huge in silkscreen just north of the start
    g.fillStyle = COL.lime
    g.font = `800 ${S * 4.6}px ${fonts.display}`
    g.fillText('AADVIK MISHRA', U(0), V(-16.5))
    g.font = `600 ${S * 0.95}px ${fonts.mono}`
    g.fillText('COMPUTER ENGINEER · HARDWARE · FIRMWARE · SOFTWARE', U(0), V(-13.4))
    g.font = `600 ${S * 0.8}px ${fonts.mono}`
    g.fillText('WASD / ARROWS DRIVE · SHIFT BOOST · SPACE JUMP · H HORN · R RESET', U(0), V(7.6))
    // road signs painted on the copper
    g.fillStyle = COL.ink
    g.font = `700 ${S * 0.75}px ${fonts.mono}`
    for (const z of ZONES) {
      const d = Math.hypot(z.x, z.z)
      const ux = z.x / d
      const uz = z.z / d
      const px = ux * 6.6
      const pz = uz * 6.6
      g.save()
      g.translate(U(px), V(pz))
      let a = Math.atan2(uz, ux)
      if (Math.cos(a) < -0.01) a += Math.PI // keep text upright
      g.rotate(a)
      g.fillText(`${z.title.split(' ')[0].toUpperCase()} →`.replace(' →', ux < -0.01 ? '' : ' →'), 0, 0)
      g.restore()
    }
    // board edge silkscreen
    g.strokeStyle = COL.lime
    g.lineWidth = S * 0.2
    g.strokeRect(U(-HALF + 1.5), V(-HALF + 1.5), (HALF * 2 - 3) * S, (HALF * 2 - 3) * S)
  })
}

function ringTexture(fonts) {
  return canvasTex(1024, 1024, (g, w) => {
    const c = w / 2
    g.fillStyle = COL.lime
    g.beginPath()
    g.arc(c, c, c, 0, Math.PI * 2)
    g.fill()
    const text = 'EMBEDDED · FIRMWARE · HARDWARE · VLSI · MACHINE LEARNING · SOFTWARE · '
    g.fillStyle = COL.ink
    g.font = `600 44px ${fonts.mono}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const r = c * 0.88
    const step = (Math.PI * 2) / text.length
    for (let i = 0; i < text.length; i++) {
      const a = -Math.PI / 2 + i * step
      g.save()
      g.translate(c + Math.cos(a) * r, c + Math.sin(a) * r)
      g.rotate(a + Math.PI / 2)
      g.fillText(text[i], 0, 0)
      g.restore()
    }
  })
}

// ---------- the world ----------

export function createWorld(container, opts = {}) {
  const { fonts = { mono: 'monospace', display: 'sans-serif' }, photoUrl = '/Aadvik.jpeg', onZone, onEvent, onState } = opts
  const fine = window.matchMedia('(pointer: fine)').matches
  const lowPower = !fine || window.innerWidth < 900

  // ----- renderer, scene, camera -----
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const canvas = renderer.domElement
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.touchAction = 'none'
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(COL.paper)
  scene.fog = new THREE.Fog(COL.paper, 70, 140)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400)

  scene.add(new THREE.HemisphereLight('#FFF8EA', '#B7C3F5', 1.9))
  const sun = new THREE.DirectionalLight('#FFF0D8', 2.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 })
  sun.shadow.bias = -0.0005
  scene.add(sun)
  scene.add(sun.target)

  // toon shading: three flat bands
  const grad = new THREE.DataTexture(new Uint8Array([95, 175, 255]), 3, 1, THREE.RedFormat)
  grad.minFilter = grad.magFilter = THREE.NearestFilter
  grad.needsUpdate = true
  const toonCache = new Map()
  const toon = (color, extra = {}) => {
    const key = color + JSON.stringify(extra)
    if (!extra.map && toonCache.has(key)) return toonCache.get(key)
    const m = new THREE.MeshToonMaterial({ color, gradientMap: grad, ...extra })
    if (!extra.map) toonCache.set(key, m)
    return m
  }
  const mesh = (geo, mat, { cast = true, receive = true } = {}) => {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = cast
    m.receiveShadow = receive
    return m
  }
  const rbox = (w, h, d, r, mat) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat)
  const cyl = (rt, rb, h, mat, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat)

  // ----- physics -----
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) })
  world.allowSleep = true
  world.defaultContactMaterial.friction = 0.3
  world.defaultContactMaterial.restitution = 0.25
  const dynamics = [] // { body, obj } kept in sync each frame

  const addStatic = (shape, pos, quat) => {
    const b = new CANNON.Body({ mass: 0, shape })
    b.position.set(pos.x, pos.y, pos.z)
    if (quat) b.quaternion.set(quat.x, quat.y, quat.z, quat.w)
    world.addBody(b)
    return b
  }
  const addDynamic = (obj, shape, mass, pos, opts = {}) => {
    const b = new CANNON.Body({ mass, shape, linearDamping: 0.15, angularDamping: 0.2, sleepSpeedLimit: 0.3, ...opts })
    b.position.set(pos.x, pos.y, pos.z)
    if (opts.yaw) b.quaternion.setFromEuler(0, opts.yaw, 0)
    world.addBody(b)
    scene.add(obj)
    const d = { body: b, obj, home: { p: b.position.clone(), q: b.quaternion.clone() } }
    dynamics.push(d)
    return d
  }

  // ground
  addStatic(new CANNON.Box(new CANNON.Vec3(HALF + 6, 1, HALF + 6)), { x: 0, y: -1, z: 0 })
  const groundTex = groundTexture(fonts, lowPower ? 2048 : 4096)
  const ground = mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), toon('#ffffff', { map: groundTex }), { cast: false })
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)
  // raised board edge (and invisible walls)
  for (const [x, z, w, d] of [[0, -HALF - 0.5, HALF * 2 + 2, 1], [0, HALF + 0.5, HALF * 2 + 2, 1], [-HALF - 0.5, 0, 1, HALF * 2], [HALF + 0.5, 0, 1, HALF * 2]]) {
    const rim = rbox(w, 1.2, d, 0.3, toon(COL.boardDark))
    rim.position.set(x, 0.6, z)
    scene.add(rim)
    addStatic(new CANNON.Box(new CANNON.Vec3(w / 2, 4, d / 2)), { x, y: 3, z })
  }
  // below-board slab so the edges look thick
  const slab = mesh(new THREE.BoxGeometry(HALF * 2 + 2, 2, HALF * 2 + 2), toon(COL.boardDark), { cast: false })
  slab.position.y = -1.01
  scene.add(slab)

  // ----- the car -----
  const car = new THREE.Group()
  scene.add(car)
  const bodyMesh = rbox(1.15, 0.5, 2.0, 0.18, toon(COL.signal))
  bodyMesh.position.y = 0.28
  car.add(bodyMesh)
  const cab = rbox(0.86, 0.4, 0.8, 0.14, toon(COL.paper))
  cab.position.set(0, 0.68, 0.15)
  car.add(cab)
  const visor = rbox(0.78, 0.18, 0.08, 0.04, toon(COL.ink))
  visor.position.set(0, 0.7, -0.27)
  car.add(visor)
  const bumper = rbox(1.2, 0.18, 0.22, 0.08, toon(COL.ink))
  bumper.position.set(0, 0.12, -1.02)
  car.add(bumper)
  const lightMat = new THREE.MeshBasicMaterial({ color: COL.lime })
  for (const x of [-0.36, 0.36]) {
    const l = rbox(0.22, 0.1, 0.06, 0.03, lightMat)
    l.position.set(x, 0.33, -1.0)
    car.add(l)
  }
  const tail = new THREE.MeshBasicMaterial({ color: '#B3200A' })
  for (const x of [-0.4, 0.4]) {
    const l = rbox(0.2, 0.1, 0.05, 0.02, tail)
    l.position.set(x, 0.36, 1.0)
    car.add(l)
  }
  const mast = cyl(0.025, 0.025, 0.8, toon(COL.ink), 8)
  mast.position.set(0.38, 1.0, 0.55)
  car.add(mast)
  const tip = mesh(new THREE.SphereGeometry(0.08, 12, 8), lightMat)
  tip.position.set(0.38, 1.42, 0.55)
  car.add(tip)
  const flame = mesh(new THREE.ConeGeometry(0.16, 0.7, 10), new THREE.MeshBasicMaterial({ color: COL.signal }), { cast: false })
  flame.rotation.x = Math.PI / 2
  flame.position.set(0, 0.3, 1.35)
  flame.visible = false
  car.add(flame)

  const chassisBody = new CANNON.Body({ mass: 40, angularDamping: 0.4, allowSleep: false })
  chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.55, 0.22, 0.95)), new CANNON.Vec3(0, 0.25, 0))
  const vehicle = new CANNON.RaycastVehicle({ chassisBody, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 })
  const wheelBase = {
    radius: 0.38,
    directionLocal: new CANNON.Vec3(0, -1, 0),
    suspensionStiffness: 40,
    suspensionRestLength: 0.3,
    dampingRelaxation: 2.3,
    dampingCompression: 4.4,
    maxSuspensionForce: 1e5,
    rollInfluence: 0.05,
    axleLocal: new CANNON.Vec3(-1, 0, 0),
    maxSuspensionTravel: 0.3,
    customSlidingRotationalSpeed: -30,
    useCustomSlidingRotationalSpeed: true,
  }
  for (const [x, z] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]]) {
    vehicle.addWheel({ ...wheelBase, frictionSlip: z < 0 ? 2.6 : 1.9, chassisConnectionPointLocal: new CANNON.Vec3(x, 0, z) })
  }
  vehicle.addToWorld(world)
  const wheelMeshes = vehicle.wheelInfos.map(() => {
    const g = new THREE.Group()
    const tyre = cyl(0.38, 0.38, 0.3, toon(COL.ink), 20)
    tyre.rotation.z = Math.PI / 2
    g.add(tyre)
    const hub = cyl(0.17, 0.17, 0.32, toon(COL.lime), 12)
    hub.rotation.z = Math.PI / 2
    g.add(hub)
    scene.add(g)
    return g
  })

  const SPAWN = { x: 0, y: 0.6, z: 1.5 }
  const placeCar = (x, z, yaw = 0) => {
    chassisBody.position.set(x, SPAWN.y, z)
    chassisBody.quaternion.setFromEuler(0, yaw, 0)
    chassisBody.velocity.setZero()
    chassisBody.angularVelocity.setZero()
  }
  placeCar(SPAWN.x, SPAWN.z)

  // ----- particles (one instanced mesh for dust, sparks, confetti, wind) -----
  const MAXP = 700
  const pGeo = new THREE.BoxGeometry(1, 1, 1)
  const pMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const parts = new THREE.InstancedMesh(pGeo, pMat, MAXP)
  parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  parts.frustumCulled = false
  const pState = Array.from({ length: MAXP }, () => ({ life: 0 }))
  const tmpM = new THREE.Matrix4()
  const tmpQ = new THREE.Quaternion()
  const tmpE = new THREE.Euler()
  const tmpS = new THREE.Vector3()
  const pScale = new THREE.Vector3()
  const tmpC = new THREE.Color()
  for (let i = 0; i < MAXP; i++) {
    parts.setMatrixAt(i, tmpM.makeScale(0, 0, 0))
    parts.setColorAt(i, tmpC.set('#ffffff'))
  }
  scene.add(parts)
  let pNext = 0
  const emit = (x, y, z, vx, vy, vz, life, size, color, grav = -12, spin = 0) => {
    const p = pState[pNext]
    pNext = (pNext + 1) % MAXP
    Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, size, grav, spin, rot: Math.random() * 6 })
    parts.setColorAt(pNext === 0 ? MAXP - 1 : pNext - 1, tmpC.set(color))
    parts.instanceColor.needsUpdate = true
  }
  const confetti = (x, y, z, n = 120) => {
    const colors = [COL.lime, COL.signal, COL.paper, '#1F45F5', COL.copper]
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 4 + Math.random() * 7
      emit(x, y, z, Math.cos(a) * s * 0.6, 8 + Math.random() * 9, Math.sin(a) * s * 0.6, 2.2 + Math.random(), 0.22, colors[i % 5], -14, 8)
    }
  }

  // ----- skid marks -----
  const MAXS = 600
  const skidMat = new THREE.MeshBasicMaterial({ color: '#0B1F86', transparent: true, opacity: 0.55, depthWrite: false })
  const skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 0.42), skidMat, MAXS)
  skids.frustumCulled = false
  for (let i = 0; i < MAXS; i++) skids.setMatrixAt(i, tmpM.makeScale(0, 0, 0))
  scene.add(skids)
  let sNext = 0
  const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
  const ONE = new THREE.Vector3(1, 1, 1)
  const skid = (x, z, yaw) => {
    tmpQ.setFromEuler(tmpE.set(0, yaw, 0)).multiply(flat)
    skids.setMatrixAt(sNext, tmpM.compose(tmpS.set(x, 0.012, z), tmpQ, ONE))
    skids.instanceMatrix.needsUpdate = true
    sNext = (sNext + 1) % MAXS
  }

  // ----- ambient pulses on the roads -----
  const pulseMat = [new THREE.MeshBasicMaterial({ color: COL.lime }), new THREE.MeshBasicMaterial({ color: '#ffffff' })]
  const pulses = ROADS.flatMap((road, i) =>
    [0, 1].map((k) => {
      const m = mesh(new THREE.SphereGeometry(0.28, 10, 8), pulseMat[k], { cast: false, receive: false })
      scene.add(m)
      return { m, road, t: (i * 0.13 + k * 0.5) % 1, speed: 0.12 + ((i * 7) % 5) * 0.02 }
    })
  )

  // ----- zones -----
  const zoneObjs = {}
  const Z = Object.fromEntries(ZONES.map((z) => [z.id, z]))

  // EchoSafe: a giant ESP32-S3 module with four mic towers and a headband arching over it
  {
    const { x, z } = Z.echosafe
    const base = rbox(7, 0.6, 8, 0.2, toon(COL.navy))
    base.position.set(x, 0.3, z)
    scene.add(base)
    const can = rbox(5.6, 1.4, 5.2, 0.25, toon(COL.silver))
    can.position.set(x, 1.3, z + 0.9)
    scene.add(can)
    const label = mesh(
      new THREE.PlaneGeometry(4.8, 2.4),
      toon('#ffffff', { map: textTex([['ESP32-S3', 120, 800, 100, 'display'], ['WROOM-1 · SOUND CLASSIFIER', 34, 600, 190, 'mono']], fonts, { w: 1024, h: 512, bg: '#C9CDD3' }) }),
      { cast: false }
    )
    label.rotation.x = -Math.PI / 2
    label.position.set(x, 2.02, z + 0.9)
    scene.add(label)
    addStatic(new CANNON.Box(new CANNON.Vec3(3.5, 1.1, 4)), { x, y: 1.1, z })
    const band = mesh(new THREE.TorusGeometry(10.6, 0.42, 12, 60, Math.PI), toon(COL.ink))
    band.position.set(x, 0, z)
    band.rotation.y = Math.PI / 4
    band.scale.set(1, 0.62, 1)
    scene.add(band)
    const towers = [
      ['NW', -7.5, -7.5],
      ['NE', 7.5, -7.5],
      ['SW', -7.5, 7.5],
      ['SE', 7.5, 7.5],
    ].map(([name, dx, dz]) => {
      const g = new THREE.Group()
      g.position.set(x + dx, 0, z + dz)
      const pole = cyl(0.75, 0.9, 3.2, toon(COL.silver), 24)
      pole.position.y = 1.6
      g.add(pole)
      const grill = cyl(0.62, 0.62, 0.1, toon(COL.lime), 24)
      grill.position.y = 3.25
      g.add(grill)
      const motorMat = toon(COL.ink).clone()
      const motor = rbox(1.1, 0.5, 1.1, 0.15, motorMat)
      motor.position.y = 3.6
      g.add(motor)
      const tag = mesh(new THREE.PlaneGeometry(1.6, 0.8), toon('#ffffff', { map: textTex([[`MIC ${name}`, 90, 800, 128, 'mono']], fonts, { w: 512, h: 256, bg: COL.ink, fg: COL.lime }) }), { cast: false })
      tag.position.set(0, 1.9, 0.92)
      g.add(tag)
      scene.add(g)
      addStatic(new CANNON.Cylinder(0.9, 0.9, 3.4, 12), { x: x + dx, y: 1.7, z: z + dz })
      return { name, g, motor, motorMat, x: x + dx, z: z + dz, buzz: 0, lit: 0 }
    })
    zoneObjs.echosafe = { towers }
  }

  // MicroVibe: a giant DC motor with a fan that blows the car back
  {
    const { x, z } = Z.microvibe
    const cradle = rbox(6, 1.2, 4.6, 0.3, toon(COL.ink))
    cradle.position.set(x + 0.5, 0.6, z)
    scene.add(cradle)
    const motor = cyl(2.3, 2.3, 6.2, toon(COL.silver), 32)
    motor.rotation.z = Math.PI / 2
    motor.position.set(x + 0.5, 3.1, z)
    scene.add(motor)
    const band = cyl(2.36, 2.36, 1.4, toon(COL.signal), 32)
    band.rotation.z = Math.PI / 2
    band.position.set(x - 0.6, 3.1, z)
    scene.add(band)
    addStatic(new CANNON.Box(new CANNON.Vec3(3.4, 2.6, 2.4)), { x: x + 0.5, y: 2.6, z })
    const fan = new THREE.Group()
    fan.position.set(x - 3.4, 3.1, z)
    const hub = cyl(0.6, 0.6, 0.7, toon(COL.lime), 20)
    hub.rotation.z = Math.PI / 2
    fan.add(hub)
    for (let i = 0; i < 3; i++) {
      const holder = new THREE.Group()
      holder.rotation.x = (i * Math.PI * 2) / 3
      const blade = rbox(0.25, 2.9, 1.1, 0.12, toon(COL.lime))
      blade.position.y = 1.7
      blade.rotation.y = 0.4
      holder.add(blade)
      fan.add(holder)
    }
    scene.add(fan)
    const guard = mesh(new THREE.TorusGeometry(3.4, 0.14, 8, 48), toon(COL.ink))
    guard.rotation.y = Math.PI / 2
    guard.position.set(x - 3.8, 3.1, z)
    scene.add(guard)
    zoneObjs.microvibe = { fan, wind: { x0: x - 18, x1: x - 3.6, hz: 4.2 } }
  }

  // TinyTemp: a giant OLED billboard showing your speed, a coin cell and an overheat LED
  {
    const { x, z } = Z.tinytemp
    const screenCanvas = document.createElement('canvas')
    screenCanvas.width = 1024
    screenCanvas.height = 560
    const screenTex = new THREE.CanvasTexture(screenCanvas)
    screenTex.colorSpace = THREE.SRGBColorSpace
    const bb = new THREE.Group()
    bb.position.set(x - 3, 0, z - 3)
    bb.rotation.y = Math.PI / 4
    const frame = rbox(11.4, 6.6, 0.8, 0.3, toon(COL.ink))
    frame.position.y = 5.2
    bb.add(frame)
    const screen = mesh(new THREE.PlaneGeometry(10.4, 5.7), new THREE.MeshBasicMaterial({ map: screenTex }), { cast: false })
    screen.position.set(0, 5.2, 0.42)
    bb.add(screen)
    for (const dx of [-4, 4]) {
      const post = cyl(0.3, 0.3, 2.2, toon(COL.ink), 12)
      post.position.set(dx, 1.1, 0)
      bb.add(post)
      const wx = bb.position.x + dx * Math.cos(Math.PI / 4)
      const wz = bb.position.z - dx * Math.sin(Math.PI / 4)
      addStatic(new CANNON.Cylinder(0.35, 0.35, 2.2, 10), { x: wx, y: 1.1, z: wz })
    }
    scene.add(bb)
    const coin = cyl(3, 3, 0.32, toon(COL.silver), 40)
    coin.position.set(x + 5, 0.16, z + 6)
    scene.add(coin)
    addStatic(new CANNON.Cylinder(3, 3, 0.32, 20), { x: x + 5, y: 0.16, z: z + 6 })
    const coinLabel = mesh(new THREE.PlaneGeometry(4, 1.5), toon('#ffffff', { map: textTex([['CR2032', 130, 800, 128, 'display']], fonts, { bg: COL.silver }) }), { cast: false })
    coinLabel.rotation.x = -Math.PI / 2
    coinLabel.position.set(x + 5, 0.33, z + 6)
    scene.add(coinLabel)
    const ledMat = new THREE.MeshBasicMaterial({ color: '#5A1208' })
    const led = mesh(new THREE.SphereGeometry(0.7, 16, 12), ledMat)
    led.position.set(x - 3, 9.2, z - 3)
    scene.add(led)
    zoneObjs.tinytemp = { screenCanvas, screenTex, ledMat, last: 0 }
  }

  // Network-on-chip: nine router pads to light up
  {
    const { x, z } = Z.noc
    const chip = rbox(20, 0.24, 20, 0.4, toon(COL.ink))
    chip.position.set(x, 0.12, z)
    chip.receiveShadow = true
    scene.add(chip)
    const pads = []
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const mat = toon('#2A2D33').clone()
        const pad = rbox(4.4, 0.2, 4.4, 0.2, mat)
        const px = x - 6 + c * 6
        const pz = z - 6 + r * 6
        pad.position.set(px, 0.3, pz)
        scene.add(pad)
        pads.push({ mat, x: px, z: pz, lit: false, flash: 0 })
      }
    }
    for (let i = 0; i < 3; i++) {
      const h = mesh(new THREE.BoxGeometry(12, 0.06, 0.4), toon(COL.copper), { cast: false })
      h.position.set(x, 0.27, z - 6 + i * 6)
      scene.add(h)
      const v = mesh(new THREE.BoxGeometry(0.4, 0.06, 12), toon(COL.copper), { cast: false })
      v.position.set(x - 6 + i * 6, 0.27, z)
      scene.add(v)
    }
    zoneObjs.noc = { pads, done: false, doneAt: 0 }
  }

  // Bowling: ten capacitors
  {
    const { x, z } = Z.bowling
    const ux = x / Math.hypot(x, z)
    const uz = z / Math.hypot(x, z)
    const px = -uz
    const pz = ux
    const pins = []
    let n = 0
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k <= row; k++) {
        const off = (k - row / 2) * 1.25
        const cx = x - ux * 1.5 + ux * row * 1.15 + px * off
        const cz = z - uz * 1.5 + uz * row * 1.15 + pz * off
        const g = new THREE.Group()
        const body = cyl(0.42, 0.42, 1.8, toon('#1F45F5'), 18)
        g.add(body)
        const top = cyl(0.42, 0.42, 0.06, toon(COL.silver), 18)
        top.position.y = 0.93
        g.add(top)
        const band = cyl(0.43, 0.43, 0.28, toon(COL.signal), 18)
        band.position.y = 0.5
        g.add(band)
        const d = addDynamic(g, new CANNON.Cylinder(0.42, 0.42, 1.8, 10), 1.3, { x: cx, y: 0.92, z: cz })
        pins.push(d)
        n++
      }
    }
    zoneObjs.bowling = { pins, strike: false, strikeAt: 0, count: 0 }
  }

  // Jump ramps: three IC packages tilted up
  {
    const { x, z } = Z.ramps
    const d = Math.hypot(x, z)
    const ux = x / d
    const uz = z / d
    const yaw = Math.atan2(-ux, -uz) // ramp rises away from the start
    const px = -uz // sideways, across the approach road
    const pz = ux
    ;[
      [-5.2, -1.5, 0.22, 7, 3.4],
      [0, 0, 0.33, 7.5, 3.8],
      [5.2, 1.5, 0.45, 6.5, 3.4],
    ].forEach(([side, along, slope, len, wid], i) => {
      const t = 0.5
      const cx = x + px * side + ux * along
      const cz = z + pz * side + uz * along
      const cy = Math.sin(slope) * (len / 2) + (t / 2) * Math.cos(slope) - 0.05
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(slope, yaw, 0, 'YXZ'))
      const g = new THREE.Group()
      const body = rbox(wid, t, len, 0.12, toon(COL.ink))
      g.add(body)
      const lbl = mesh(new THREE.PlaneGeometry(wid * 0.8, len * 0.5), toon('#ffffff', { map: textTex([[`JMP${i + 1}`, 150, 800, 128, 'display']], fonts, { bg: COL.ink, fg: COL.lime }) }), { cast: false })
      lbl.rotation.x = -Math.PI / 2
      lbl.position.y = t / 2 + 0.01
      g.add(lbl)
      for (let k = 0; k < 6; k++) {
        for (const s of [-1, 1]) {
          const pin = rbox(0.5, 0.12, 0.35, 0.04, toon(COL.silver))
          pin.position.set(s * (wid / 2 + 0.2), -0.1, -len / 2 + 0.8 + k * ((len - 1.6) / 5))
          g.add(pin)
        }
      }
      g.position.set(cx, cy, cz)
      g.quaternion.copy(q)
      scene.add(g)
      addStatic(new CANNON.Box(new CANNON.Vec3(wid / 2, t / 2, len / 2)), { x: cx, y: cy, z: cz }, q)
    })
  }

  // Contact: four signs you can knock over
  {
    const { x, z } = Z.contact
    const signs = [
      ['EMAIL', COL.signal, COL.ink],
      ['LINKEDIN', '#1F45F5', COL.paper],
      ['GITHUB', COL.ink, COL.paper],
      ['RÉSUMÉ', COL.lime, COL.ink],
    ].map(([text, bg, fg], i) => {
      const cx = x - 6.6 + i * 4.4
      const cz = z - 2 + Math.abs(i - 1.5) * 1.2
      const g = new THREE.Group()
      const post = cyl(0.14, 0.14, 2.2, toon(COL.ink), 8)
      post.position.y = -0.9
      g.add(post)
      const panel = rbox(3.6, 1.8, 0.3, 0.12, toon(bg))
      panel.position.y = 0.8
      g.add(panel)
      const face = mesh(new THREE.PlaneGeometry(3.3, 1.5), toon('#ffffff', { map: textTex([[text, 120, 800, 128, 'display']], fonts, { bg, fg }) }), { cast: false })
      face.position.set(0, 0.8, 0.16)
      g.add(face)
      // the sign's front (+z) faces the start pad
      const shape = new CANNON.Box(new CANNON.Vec3(1.8, 1.9, 0.2))
      return addDynamic(g, shape, 3, { x: cx, y: 2.05, z: cz }, { yaw: 0.25 })
    })
    zoneObjs.contact = { signs }
  }

  // About: the photo standee
  {
    const { x, z } = Z.about
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    g.rotation.y = 0
    const base = rbox(6.4, 0.7, 1.8, 0.2, toon(COL.ink))
    base.position.y = 0.35
    g.add(base)
    const disc = new THREE.Group()
    disc.position.y = 4.4
    const back = cyl(3.6, 3.6, 0.3, toon(COL.ink), 64)
    back.rotation.x = Math.PI / 2
    disc.add(back)
    const ring = mesh(new THREE.CircleGeometry(3.55, 96), toon('#ffffff', { map: ringTexture(fonts) }), { cast: false })
    ring.position.z = 0.16
    disc.add(ring)
    const photoMat = toon(COL.cream).clone()
    new THREE.TextureLoader().load(photoUrl, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      tex.repeat.set(1, 0.75)
      tex.offset.set(0, 0.18)
      photoMat.map = tex
      photoMat.color.set('#ffffff')
      photoMat.needsUpdate = true
    })
    const photo = mesh(new THREE.CircleGeometry(2.7, 96), photoMat, { cast: false })
    photo.position.z = 0.17
    disc.add(photo)
    g.add(disc)
    scene.add(g)
    addStatic(new CANNON.Box(new CANNON.Vec3(3.2, 4, 0.9)), { x, y: 4, z }, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, g.rotation.y, 0)))
    zoneObjs.about = { disc }
  }

  // loose crates and resistors scattered around
  {
    const r = rng(42)
    const crateTex = textTex([['IC', 200, 800, 128, 'display']], fonts, { w: 256, h: 256, bg: COL.ink, fg: COL.lime })
    const crateMat = toon('#ffffff', { map: crateTex })
    let placed = 0
    let guard = 0
    while (placed < 34 && guard++ < 500) {
      const a = r() * Math.PI * 2
      const d = 12 + r() * 40
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      if (ZONES.some((zn) => Math.hypot(zn.x - x, zn.z - z) < zn.r + 1)) continue
      if (Math.hypot(x, z) < 12) continue
      // keep the roads clear: distance from each road (a ray from the start through its zone)
      if (ZONES.some((zn) => {
        const L = Math.hypot(zn.x, zn.z)
        const t = (x * zn.x + z * zn.z) / L
        return t > 0 && t < L && Math.abs(x * zn.z - z * zn.x) / L < 3.2
      })) continue
      if (Math.abs(x) > HALF - 3 || Math.abs(z) > HALF - 3) continue
      if (placed % 3 === 0) {
        const g = new THREE.Group()
        const body = cyl(0.26, 0.26, 1.3, toon('#E9D3A6'), 14)
        body.rotation.z = Math.PI / 2
        g.add(body)
        for (const [bx, c] of [[-0.3, COL.signal], [0, COL.ink], [0.3, '#1F45F5']]) {
          const b = cyl(0.27, 0.27, 0.12, toon(c), 14)
          b.rotation.z = Math.PI / 2
          b.position.x = bx
          g.add(b)
        }
        const shape = new CANNON.Cylinder(0.26, 0.26, 1.3, 8)
        const q = new CANNON.Quaternion().setFromEuler(0, 0, Math.PI / 2)
        const b = new CANNON.Body({ mass: 0.6, linearDamping: 0.2, angularDamping: 0.3 })
        b.addShape(shape, new CANNON.Vec3(), q)
        b.position.set(x, 0.3, z)
        b.quaternion.setFromEuler(0, r() * 6, 0)
        world.addBody(b)
        scene.add(g)
        dynamics.push({ body: b, obj: g, home: { p: b.position.clone(), q: b.quaternion.clone() } })
      } else {
        const s = 0.8 + r() * 0.5
        const box = mesh(new THREE.BoxGeometry(s, s, s), crateMat)
        addDynamic(box, new CANNON.Box(new CANNON.Vec3(s / 2, s / 2, s / 2)), 1.2 * s, { x, y: s / 2, z }, { yaw: r() * 6 })
      }
      placed++
    }
    // a pile of crates in front of the fan, for the wind to scatter
    const mv = Z.microvibe
    for (let i = 0; i < 8; i++) {
      const box = mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), crateMat)
      addDynamic(box, new CANNON.Box(new CANNON.Vec3(0.45, 0.45, 0.45)), 0.7, { x: mv.x - 9 - (i % 3), y: 0.45 + Math.floor(i / 3) * 0.95, z: mv.z - 1 + (i % 3) })
    }
  }

  // ----- collisions: sound, shake, sparks -----
  let shake = 0
  const audio = createAudio()
  chassisBody.addEventListener('collide', (e) => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal())
    if (v > 2.5) {
      shake = Math.min(0.7, shake + v * 0.05)
      audio.hit(v)
      const p = chassisBody.position
      for (let i = 0; i < Math.min(18, v * 2); i++) emit(p.x, p.y + 0.4, p.z, (Math.random() - 0.5) * 6, 3 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.5, 0.12, i % 2 ? COL.lime : COL.signal, -18)
    }
  })

  // ----- input + game state -----
  const input = { throttle: 0, steer: 0, boost: false }
  let currentZone = null
  let flipTimer = 0
  let boostWas = false
  const MAX = 14
  const MAX_BOOST = 22
  const REV = 6

  const fwd = new CANNON.Vec3()
  const up = new CANNON.Vec3()
  const forwardSpeed = () => {
    chassisBody.quaternion.vmult(new CANNON.Vec3(0, 0, -1), fwd)
    return chassisBody.velocity.dot(fwd)
  }
  const onGround = () => vehicle.wheelInfos.some((w) => w.isInContact)

  const honk = () => {
    audio.horn()
    const p = chassisBody.position
    // expanding sound rings
    for (let k = 0; k < 3; k++) rings.push({ x: p.x, z: p.z, t: -k * 0.18 })
    const es = zoneObjs.echosafe
    const d = es.towers.map((t) => ({ t, d: Math.hypot(t.x - p.x, t.z - p.z) }))
    const near = d.filter((o) => o.d < 30)
    if (!near.length) return
    near.sort((a, b) => a.d - b.d)
    const first = near[0].d
    near.forEach(({ t, d: dist }) => {
      t.lit = 0.25 + (dist - first) * 0.05 // arrival order, slowed down so you can see it
    })
    near[0].t.buzz = 1.6
    onEvent &&
      onEvent({
        type: 'echo',
        order: near.map((o) => o.t.name),
        delays: near.map((o) => ((o.d - first) / 343) * 1000),
        nearest: near[0].t.name,
      })
  }
  const rings = []
  const ringGeo = new THREE.RingGeometry(0.92, 1, 64)
  const ringMeshes = Array.from({ length: 9 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: COL.lime, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.visible = false
    scene.add(m)
    return m
  })

  const resetDynamics = (list) => {
    for (const d of list) {
      d.body.position.copy(d.home.p)
      d.body.quaternion.copy(d.home.q)
      d.body.velocity.setZero()
      d.body.angularVelocity.setZero()
      d.body.wakeUp()
    }
  }

  // ----- sizing -----
  let W = 1
  let H = 1
  const resize = () => {
    const r = container.getBoundingClientRect()
    W = Math.max(1, r.width)
    H = Math.max(1, r.height)
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)
  resize()

  // ----- main loop -----
  const timer = new THREE.Timer()
  const camPos = new THREE.Vector3(0, 15, 18.5)
  const camLook = new THREE.Vector3()
  const tmpV = new THREE.Vector3()
  let raf = 0
  let stateTick = 0
  let elapsed = 0

  const frame = () => {
    raf = requestAnimationFrame(frame)
    timer.update()
    const dt = Math.min(timer.getDelta(), 1 / 20)
    elapsed += dt

    // drive
    const v = forwardSpeed()
    const boosting = input.boost && input.throttle > 0
    if (boosting && !boostWas) audio.whoosh()
    boostWas = boosting
    let force = 0
    if (input.throttle > 0) force = v < (boosting ? MAX_BOOST : MAX) ? (boosting ? 420 : 240) : 0
    if (input.throttle < 0) force = v > -REV ? -170 : 0
    const braking = (input.throttle < 0 && v > 1) || (input.throttle > 0 && v < -1)
    for (const w of [2, 3]) vehicle.applyEngineForce(force, w)
    for (let w = 0; w < 4; w++) vehicle.setBrake(braking ? 7 : input.throttle === 0 ? 0.5 : 0, w)
    const steerAmt = input.steer * (0.55 - Math.min(0.28, Math.abs(v) * 0.014))
    for (const w of [0, 1]) vehicle.setSteeringValue(-steerAmt, w)

    // MicroVibe wind
    const mv = zoneObjs.microvibe
    const inWind = (p) => p.x > mv.wind.x0 && p.x < mv.wind.x1 && Math.abs(p.z - Z.microvibe.z) < mv.wind.hz && p.y < 7
    if (inWind(chassisBody.position)) {
      const k = (chassisBody.position.x - mv.wind.x0) / (mv.wind.x1 - mv.wind.x0)
      chassisBody.applyForce(new CANNON.Vec3(-(200 + 900 * k), 0, 0), chassisBody.position)
    }
    for (const d of dynamics) {
      if (inWind(d.body.position)) {
        d.body.wakeUp()
        const k = (d.body.position.x - mv.wind.x0) / (mv.wind.x1 - mv.wind.x0)
        d.body.applyForce(new CANNON.Vec3(-(10 + 40 * k) * d.body.mass, 2 * d.body.mass, (Math.random() - 0.5) * 6 * d.body.mass), d.body.position)
      }
    }

    world.step(1 / 60, dt, 3)

    // sync dynamic objects
    for (const d of dynamics) {
      d.obj.position.copy(d.body.position)
      d.obj.quaternion.copy(d.body.quaternion)
    }
    // car + wheels
    car.position.copy(chassisBody.position)
    car.quaternion.copy(chassisBody.quaternion)
    flame.visible = boosting
    flame.scale.setScalar(0.8 + Math.random() * 0.5)
    vehicle.wheelInfos.forEach((w, i) => {
      vehicle.updateWheelTransform(i)
      const t = w.worldTransform
      wheelMeshes[i].position.copy(t.position)
      wheelMeshes[i].quaternion.copy(t.quaternion)
    })

    // effects: dust, skids, boost flame
    const speedAbs = Math.abs(v)
    const yaw = Math.atan2(-fwd.x, -fwd.z)
    vehicle.wheelInfos.forEach((w, i) => {
      if (!w.isInContact) return
      const hp = w.raycastResult.hitPointWorld
      const sliding = w.skidInfo < 0.7 && speedAbs > 4
      if (i >= 2 && (sliding || (braking && speedAbs > 6))) skid(hp.x, hp.z, yaw)
      if (i >= 2 && speedAbs > 7 && Math.random() < 0.35) emit(hp.x, 0.15, hp.z, (Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5, 0.6, 0.2, COL.paper, -2)
    })
    if (boosting) {
      chassisBody.quaternion.vmult(new CANNON.Vec3(0, 0.3, 1.3), up)
      const p = chassisBody.position
      for (let k = 0; k < 2; k++) emit(p.x + up.x, p.y + up.y, p.z + up.z, fwd.x * -4 + (Math.random() - 0.5), 0.5 + Math.random(), fwd.z * -4 + (Math.random() - 0.5), 0.35, 0.22, k ? COL.signal : COL.lime, 0)
    }
    // wind streaks coming off the fan
    if (Math.random() < 0.5) emit(mv.wind.x1, 1 + Math.random() * 4.5, Z.microvibe.z + (Math.random() - 0.5) * 7, -18, 0, 0, 0.9, 0.08, COL.paper, 0)

    // particles update
    for (let i = 0; i < MAXP; i++) {
      const p = pState[i]
      if (p.life <= 0) continue
      p.life -= dt
      p.vy += p.grav * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.y < 0.05) {
        p.y = 0.05
        p.vy *= -0.3
        p.vx *= 0.7
        p.vz *= 0.7
      }
      p.rot += p.spin * dt
      const s = p.life > 0 ? p.size * Math.min(1, (p.life / p.max) * 2) : 0
      tmpQ.setFromEuler(tmpE.set(p.rot, p.rot * 0.7, 0))
      parts.setMatrixAt(i, tmpM.compose(tmpS.set(p.x, p.y, p.z), tmpQ, pScale.set(s, s * (p.spin ? 0.25 : 1), s)))
    }
    parts.instanceMatrix.needsUpdate = true

    // pulses on roads
    for (const pu of pulses) {
      pu.t = (pu.t + pu.speed * dt * 0.25) % 1
      const [[x1, z1], [x2, z2]] = pu.road
      pu.m.position.set(x1 + (x2 - x1) * pu.t, 0.15, z1 + (z2 - z1) * pu.t)
    }

    // sound rings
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
      m.position.set(r.x, 0.1, r.z)
      m.scale.setScalar(1 + r.t * 22)
      m.material.opacity = Math.max(0, 0.85 * (1 - r.t / 1.6))
    }
    for (; ri < ringMeshes.length; ri++) ringMeshes[ri].visible = false

    // EchoSafe towers
    for (const t of zoneObjs.echosafe.towers) {
      if (t.lit > 0) {
        t.lit -= dt
        if (t.lit <= 0) t.flash = 0.6
      }
      if (t.flash > 0) t.flash -= dt
      if (t.buzz > 0) t.buzz -= dt
      const lit = t.flash > 0 || t.buzz > 0
      t.motorMat.color.set(t.buzz > 0 ? COL.signal : lit ? COL.lime : COL.ink)
      t.motor.position.x = t.buzz > 0 ? (Math.random() - 0.5) * 0.18 : 0
      t.motor.position.z = t.buzz > 0 ? (Math.random() - 0.5) * 0.18 : 0
    }

    // MicroVibe fan
    mv.fan.rotation.x += dt * 14

    // TinyTemp screen
    const tt = zoneObjs.tinytemp
    tt.last += dt
    if (tt.last > 0.12) {
      tt.last = 0
      const g = tt.screenCanvas.getContext('2d')
      g.fillStyle = '#050807'
      g.fillRect(0, 0, 1024, 560)
      g.fillStyle = '#9EF0FF'
      g.textAlign = 'left'
      g.font = `600 40px ${fonts.mono}`
      g.fillText('TINYTEMP · SSD1306 · 128×64', 48, 70)
      g.textAlign = 'right'
      g.fillText('29.5°C', 976, 70)
      g.textAlign = 'center'
      g.font = `800 250px ${fonts.display}`
      g.fillText(speedAbs.toFixed(1), 512, 350)
      g.font = `600 48px ${fonts.mono}`
      g.fillText('METRES PER SECOND · YOUR SPEED', 512, 470)
      g.strokeStyle = '#9EF0FF'
      g.lineWidth = 6
      g.strokeRect(24, 24, 976, 512)
      tt.screenTex.needsUpdate = true
    }
    tt.ledMat.color.set(speedAbs > 12 && Math.sin(elapsed * 20) > 0 ? COL.signal : '#5A1208')

    // NoC pads
    const noc = zoneObjs.noc
    const cp = chassisBody.position
    for (const p of noc.pads) {
      if (!p.lit && Math.abs(cp.x - p.x) < 2.3 && Math.abs(cp.z - p.z) < 2.3) {
        p.lit = true
        p.flash = 0.4
        audio.blip(true)
      }
      if (p.flash > 0) p.flash -= dt
      p.mat.color.set(p.lit ? (p.flash > 0 ? '#ffffff' : COL.lime) : '#2A2D33')
    }
    if (!noc.done && noc.pads.every((p) => p.lit)) {
      noc.done = true
      noc.doneAt = elapsed
      confetti(Z.noc.x, 1, Z.noc.z, 160)
      audio.chime()
      onEvent && onEvent({ type: 'noc' })
    }
    if (noc.done && elapsed - noc.doneAt > 4) {
      noc.done = false
      noc.pads.forEach((p) => (p.lit = false))
    }

    // bowling
    const bw = zoneObjs.bowling
    const down = bw.pins.filter((d) => {
      d.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0), up)
      return up.y < 0.7 || d.body.position.distanceTo(d.home.p) > 2
    }).length
    if (!bw.strike && down === bw.pins.length) {
      bw.strike = true
      bw.strikeAt = elapsed
      bw.count++
      confetti(Z.bowling.x, 1, Z.bowling.z, 160)
      audio.chime()
      onEvent && onEvent({ type: 'strike', count: bw.count })
    }
    const farFromBowling = Math.hypot(cp.x - Z.bowling.x, cp.z - Z.bowling.z) > Z.bowling.r + 6
    if (farFromBowling && (bw.strike ? elapsed - bw.strikeAt > 3 : down > 0) && !bw.resetQueued) {
      bw.resetQueued = elapsed
    }
    if (bw.resetQueued && elapsed - bw.resetQueued > 1.5 && farFromBowling) {
      resetDynamics(bw.pins)
      bw.strike = false
      bw.resetQueued = 0
    }

    // contact signs stand back up after a while
    for (const s of zoneObjs.contact.signs) {
      s.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0), up)
      if (up.y < 0.6) {
        s.down = (s.down || 0) + dt
        if (s.down > 5) {
          resetDynamics([s])
          s.down = 0
        }
      } else s.down = 0
    }

    // standee gently turns
    zoneObjs.about.disc.rotation.y = Math.sin(elapsed * 0.6) * 0.25

    // fell off, or stuck upside down
    chassisBody.quaternion.vmult(new CANNON.Vec3(0, 1, 0), up)
    if (up.y < 0.25 && speedAbs < 2) flipTimer += dt
    else flipTimer = 0
    if (flipTimer > 1.4) {
      const p = chassisBody.position
      placeCar(p.x, p.z, yaw)
      chassisBody.position.y = 1.4
      flipTimer = 0
    }
    if (chassisBody.position.y < -8) placeCar(SPAWN.x, SPAWN.z)

    // zone detection
    let zone = null
    for (const z of ZONES) if (Math.hypot(cp.x - z.x, cp.z - z.z) < z.r + 2) zone = z
    if (zone !== currentZone) {
      currentZone = zone
      onZone && onZone(zone)
    }

    // camera: fixed angle, follows the car with a little lead, shakes on hits
    const narrow = Math.max(1, 1.15 / camera.aspect)
    const lead = tmpV.set(chassisBody.velocity.x, 0, chassisBody.velocity.z).multiplyScalar(0.22)
    const target = new THREE.Vector3(cp.x + lead.x, 0.5, cp.z + lead.z)
    camLook.lerp(target, 1 - Math.exp(-6 * dt))
    const dist = (1 + Math.min(0.35, speedAbs * 0.015)) * narrow
    camPos.lerp(new THREE.Vector3(camLook.x, 15 * dist, camLook.z + 17 * dist), 1 - Math.exp(-5 * dt))
    shake *= Math.exp(-6 * dt)
    camera.position.set(camPos.x + (Math.random() - 0.5) * shake, camPos.y + (Math.random() - 0.5) * shake, camPos.z + (Math.random() - 0.5) * shake)
    camera.lookAt(camLook)
    // shadow camera follows the car
    sun.position.set(cp.x + 12, 26, cp.z + 9)
    sun.target.position.set(cp.x, 0, cp.z)

    audio.engine(v, input.throttle, boosting)

    stateTick += dt
    if (stateTick > 0.08 && onState) {
      stateTick = 0
      onState({ x: cp.x, z: cp.z, heading: yaw, speed: speedAbs, boosting })
    }

    renderer.render(scene, camera)
  }
  raf = requestAnimationFrame(frame)

  const onVis = () => timer.update()
  document.addEventListener('visibilitychange', onVis)

  return {
    setInput(next) {
      Object.assign(input, next)
    },
    jump() {
      if (!onGround()) return
      chassisBody.applyImpulse(new CANNON.Vec3(0, chassisBody.mass * 8.5, 0), chassisBody.position)
      audio.blip(true)
      const p = chassisBody.position
      for (let i = 0; i < 14; i++) emit(p.x, 0.2, p.z, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.5, 0.2, COL.paper, -6)
    },
    horn: honk,
    reset() {
      placeCar(SPAWN.x, SPAWN.z)
    },
    teleport(x, z, yaw = 0) {
      placeCar(x, z, yaw)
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
      renderer.dispose()
      canvas.remove()
    },
  }
}
