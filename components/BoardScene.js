// The 3D circuit board. Plain three.js, loaded on demand (never during SSR).
//
//   createBoardScene(container, options) -> { dispose, setPaused, setInput }
//
// mode 'hero':  a diorama you can drag to turn; hovering a part lifts it and shows its name,
//               clicking it calls onSelect(project).
// mode 'drive': full-screen; a little rover drives over the board with setInput({ throttle, steer }),
//               loose parts get knocked around, and onNear(project | null) fires when the rover
//               pulls up next to a project.
//
// Every model is built from primitives here: no model files. The board's copper traces and
// silkscreen are painted on one canvas texture; signal pulses are small glowing beads riding
// along the same traces.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const PROJECTS = [
  { id: 'echosafe', name: 'EchoSafe', blurb: 'Ear-worn sound alerts on an ESP32-S3', anchor: '#echosafe', x: -3.6, z: -1.5, hx: 0.85, hz: 1.05 },
  { id: 'microvibe', name: 'MicroVibe', blurb: 'Vibration fault lab · Hackachusetts 2026', anchor: '#p-microvibe', x: 3.6, z: -1.6, hx: 1.05, hz: 0.75 },
  { id: 'tinytemp', name: 'TinyTemp', blurb: 'Low-power thermometer on a custom PCB', anchor: '#p-tinytemp', x: -3.7, z: 2.0, hx: 0.95, hz: 0.75 },
  { id: 'digit', name: 'Digit recognition on an FPGA', blurb: 'Neural-net inference on a DE1-SoC', anchor: '#p-digit', x: 3.7, z: 2.0, hx: 0.9, hz: 0.9 },
  { id: 'noc', name: '3×3 mesh network-on-chip', blurb: 'RTL to layout in Cadence Innovus', anchor: '#p-noc', x: 0, z: 2.5, hx: 0.7, hz: 0.7 },
  { id: 'about', name: 'About me', blurb: 'Who I am and what I’m looking for', anchor: '#about', x: 0, z: -0.25, hx: 1.7, hz: 0.38 },
]

const C = {
  paper: '#F5F1E8',
  cream: '#EDE7DA',
  ink: '#141414',
  board: '#1D3FE6',
  boardEdge: '#1631B8',
  copper: '#FFB45A',
  signal: '#FF5B23',
  lime: '#D5F542',
  silver: '#C9CDD3',
}

const W = 11 // board width (x)
const D = 7.5 // board depth (z)
const PX = 200 // texture pixels per unit

const TRACES = [
  [[-1.45, 0.55], [-2.3, 0.55], [-2.3, -1.5], [-2.75, -1.5]],
  [[1.45, 0.55], [2.3, 0.55], [2.3, -1.6], [2.55, -1.6]],
  [[-1.45, 0.95], [-2.6, 0.95], [-2.6, 2.0], [-2.75, 2.0]],
  [[1.45, 0.95], [2.65, 0.95], [2.65, 2.0], [2.8, 2.0]],
  [[0, 0.55], [0, 1.8]],
  [[-0.6, 0.55], [-0.6, 1.45], [-1.5, 1.45], [-1.5, 3.4]],
  [[0.6, 0.55], [0.6, 1.45], [1.5, 1.45], [1.5, 3.4]],
  [[-3.6, -0.45], [-5.2, -0.45]],
  [[3.6, -0.75], [3.6, -0.3], [5.2, -0.3]],
  [[-3.7, 2.75], [-3.7, 3.45]],
  [[3.7, 2.9], [3.7, 3.45]],
  [[-2.75, -2.75], [-1.1, -2.75], [-1.1, -3.45]],
  [[2.6, -2.75], [1.1, -2.75], [1.1, -3.45]],
  [[-4.6, -2.6], [-4.6, -3.2], [-5.2, -3.2]],
  [[4.7, 1.0], [5.2, 1.0]],
]

const LOOSE = [
  [-1.0, -1.6, 'res'], [1.1, -1.9, 'cap'], [-1.9, -3.0, 'led'], [2.0, 3.0, 'res'], [-2.1, 3.1, 'cap'],
  [4.5, 0.4, 'led'], [-4.6, 0.6, 'res'], [0.9, 3.25, 'led'], [-0.8, 3.2, 'cap'], [4.6, -3.0, 'cap'],
  [-4.7, -3.0, 'led'], [2.0, -0.6, 'res'], [-2.0, -0.7, 'led'],
]

// ---------- helpers ----------

const toU = (x) => (x + W / 2) * PX
const toV = (z) => (z + D / 2) * PX

function polyLength(pts) {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return len
}

function pointOn(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (d <= seg) {
      const f = d / seg
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]
    }
    d -= seg
  }
  return pts[pts.length - 1]
}

function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  draw(cv.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra })
}

function rbox(w, h, d, r, material) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), material)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

function cyl(rt, rb, h, material, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material)
  m.castShadow = true
  m.receiveShadow = true
  return m
}

// ---------- textures ----------

function boardTexture(fonts) {
  return canvasTexture(W * PX, D * PX, (g, w, h) => {
    g.fillStyle = C.board
    g.fillRect(0, 0, w, h)
    // faint ground-pour hatch
    g.strokeStyle = 'rgba(255,255,255,0.05)'
    g.lineWidth = 2
    for (let i = -h; i < w; i += 28) {
      g.beginPath()
      g.moveTo(i, 0)
      g.lineTo(i + h, h)
      g.stroke()
    }
    // traces
    g.lineCap = 'round'
    g.lineJoin = 'round'
    for (const t of TRACES) {
      g.strokeStyle = C.copper
      g.lineWidth = 0.1 * PX
      g.beginPath()
      t.forEach(([x, z], i) => (i ? g.lineTo(toU(x), toV(z)) : g.moveTo(toU(x), toV(z))))
      g.stroke()
      for (const [x, z] of [t[0], t[t.length - 1]]) {
        g.fillStyle = C.copper
        g.beginPath()
        g.arc(toU(x), toV(z), 0.12 * PX, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = C.board
        g.beginPath()
        g.arc(toU(x), toV(z), 0.05 * PX, 0, Math.PI * 2)
        g.fill()
      }
    }
    // mounting holes
    for (const [x, z] of [[-W / 2 + 0.45, -D / 2 + 0.45], [W / 2 - 0.45, -D / 2 + 0.45], [-W / 2 + 0.45, D / 2 - 0.45], [W / 2 - 0.45, D / 2 - 0.45]]) {
      g.fillStyle = C.copper
      g.beginPath()
      g.arc(toU(x), toV(z), 0.22 * PX, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = C.paper
      g.beginPath()
      g.arc(toU(x), toV(z), 0.13 * PX, 0, Math.PI * 2)
      g.fill()
    }
    // silkscreen
    g.fillStyle = C.lime
    g.strokeStyle = C.lime
    g.font = `600 ${0.2 * PX}px ${fonts.mono}`
    g.textBaseline = 'middle'
    const silk = [
      ['U1  ECHOSAFE', -3.6, -2.85, 'center'],
      ['M1  MICROVIBE', 3.6, -2.65, 'center'],
      ['U2  TINYTEMP', -3.7, 3.05, 'center'],
      ['U3  FPGA', 3.7, 3.15, 'center'],
      ['U4  NOC 3×3', 0, 3.4, 'center'],
    ]
    for (const [s, x, z, a] of silk) {
      g.textAlign = a
      g.fillText(s, toU(x), toV(z))
    }
    g.lineWidth = 4
    for (const p of PROJECTS.filter((p) => p.id !== 'about')) {
      g.strokeRect(toU(p.x - p.hx - 0.1), toV(p.z - p.hz - 0.1), (p.hx + 0.1) * 2 * PX, (p.hz + 0.1) * 2 * PX)
    }
    g.textAlign = 'left'
    g.font = `500 ${0.16 * PX}px ${fonts.mono}`
    g.fillText('REV A · 2026 · AMHERST', toU(-W / 2 + 0.8), toV(-D / 2 + 0.4))
  })
}

function labelTexture(lines, fonts, { bg = C.silver, fg = C.ink, w = 512, h = 512 } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = fg
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    lines.forEach(([text, size, weight, y, family]) => {
      g.font = `${weight} ${size}px ${family === 'display' ? fonts.display : fonts.mono}`
      g.fillText(text, w / 2, y)
    })
  })
}

function ringTexture(fonts) {
  return canvasTexture(1024, 1024, (g, w) => {
    const c = w / 2
    g.fillStyle = C.lime
    g.beginPath()
    g.arc(c, c, c, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = C.ink
    g.lineWidth = 10
    g.beginPath()
    g.arc(c, c, c - 6, 0, Math.PI * 2)
    g.stroke()
    const text = 'EMBEDDED · FIRMWARE · HARDWARE · VLSI · MACHINE LEARNING · SOFTWARE · '
    g.fillStyle = C.ink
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

// ---------- models ----------

function makeStandee(fonts, photoUrl) {
  const g = new THREE.Group()
  const base = rbox(2.7, 0.28, 0.75, 0.08, mat(C.ink))
  base.position.set(0, 0.14, 0)
  g.add(base)
  const disc = new THREE.Group()
  disc.position.set(0, 2.3, 0.02)
  disc.scale.setScalar(1.45)
  const back = cyl(1.42, 1.42, 0.12, mat(C.ink), 64)
  back.rotation.x = Math.PI / 2
  disc.add(back)
  const ring = new THREE.Mesh(new THREE.CircleGeometry(1.4, 96), new THREE.MeshStandardMaterial({ map: ringTexture(fonts), roughness: 0.6 }))
  ring.position.z = 0.062
  disc.add(ring)
  const photoMat = new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.7 })
  new THREE.TextureLoader().load(photoUrl, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace
    // the portrait is 3:4; show a centred square, nudged up towards the face
    tex.repeat.set(1, 0.75)
    tex.offset.set(0, 0.18)
    photoMat.map = tex
    photoMat.color.set('#ffffff')
    photoMat.needsUpdate = true
  })
  const photo = new THREE.Mesh(new THREE.CircleGeometry(1.06, 96), photoMat)
  photo.position.z = 0.068
  disc.add(photo)
  const edge = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.025, 8, 96), mat(C.ink))
  edge.position.z = 0.07
  disc.add(edge)
  g.add(disc)
  return g
}

function makeEchoSafe(fonts) {
  const g = new THREE.Group()
  const pcb = rbox(1.6, 0.1, 2.0, 0.03, mat('#0E1A3D'))
  pcb.position.y = 0.05
  g.add(pcb)
  const can = rbox(1.3, 0.24, 1.25, 0.04, new THREE.MeshStandardMaterial({ color: C.silver, metalness: 0.75, roughness: 0.32 }))
  can.position.set(0, 0.22, 0.25)
  g.add(can)
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.1),
    new THREE.MeshStandardMaterial({
      map: labelTexture([['ESP32-S3', 74, 700, 210, 'mono'], ['WROOM-1', 50, 500, 300, 'mono']], fonts, { bg: '#C3C7CD', fg: '#2A2D33' }),
      metalness: 0.55,
      roughness: 0.4,
    })
  )
  top.rotation.x = -Math.PI / 2
  top.position.set(0, 0.343, 0.25)
  g.add(top)
  // antenna zig-zag
  const ant = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.55),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(256, 110, (c, w, h) => {
        c.fillStyle = '#0E1A3D'
        c.fillRect(0, 0, w, h)
        c.strokeStyle = C.copper
        c.lineWidth = 9
        c.beginPath()
        c.moveTo(12, h - 16)
        for (let x = 12; x < w - 20; x += 36) {
          c.lineTo(x, 18)
          c.lineTo(x + 18, 18)
          c.lineTo(x + 18, h - 16)
          c.lineTo(x + 36, h - 16)
        }
        c.stroke()
      }),
      roughness: 0.6,
    })
  )
  ant.rotation.x = -Math.PI / 2
  ant.position.set(0, 0.102, -0.68)
  g.add(ant)
  // four microphones, one per corner
  for (const [x, z] of [[-0.68, -0.9], [0.68, -0.9], [-0.68, 0.9], [0.68, 0.9]]) {
    const mic = cyl(0.11, 0.11, 0.12, mat(C.silver, { metalness: 0.6, roughness: 0.35 }), 16)
    mic.position.set(x, 0.16, z)
    g.add(mic)
    const hole = cyl(0.04, 0.04, 0.01, mat(C.lime, { emissive: C.lime, emissiveIntensity: 0.4 }), 12)
    hole.position.set(x, 0.225, z)
    g.add(hole)
  }
  return g
}

function makeMicroVibe() {
  const g = new THREE.Group()
  const cradle = rbox(1.3, 0.22, 0.8, 0.06, mat(C.ink))
  cradle.position.set(-0.25, 0.11, 0)
  g.add(cradle)
  const motor = cyl(0.36, 0.36, 1.05, new THREE.MeshStandardMaterial({ color: C.silver, metalness: 0.7, roughness: 0.35 }), 32)
  motor.rotation.z = Math.PI / 2
  motor.position.set(-0.25, 0.55, 0)
  g.add(motor)
  const band = cyl(0.37, 0.37, 0.22, mat(C.signal), 32)
  band.rotation.z = Math.PI / 2
  band.position.set(-0.45, 0.55, 0)
  g.add(band)
  const shaft = cyl(0.04, 0.04, 0.4, mat(C.silver, { metalness: 0.8 }), 12)
  shaft.rotation.z = Math.PI / 2
  shaft.position.set(0.45, 0.55, 0)
  g.add(shaft)
  const fan = new THREE.Group()
  fan.position.set(0.62, 0.55, 0)
  const hub = cyl(0.12, 0.12, 0.14, mat(C.lime), 20)
  hub.rotation.z = Math.PI / 2
  fan.add(hub)
  for (let i = 0; i < 3; i++) {
    const blade = rbox(0.05, 0.62, 0.2, 0.02, mat(C.lime))
    blade.position.y = 0.36
    const holder = new THREE.Group()
    holder.rotation.x = (i * Math.PI * 2) / 3
    blade.rotation.y = 0.35
    holder.add(blade)
    fan.add(holder)
  }
  g.add(fan)
  g.userData.fan = fan
  return g
}

function makeTinyTemp(fonts) {
  const g = new THREE.Group()
  const pcb = rbox(1.9, 0.1, 1.5, 0.05, mat('#0E3B2E'))
  pcb.position.y = 0.05
  g.add(pcb)
  const oled = rbox(1.25, 0.12, 0.8, 0.03, mat('#050807'))
  oled.position.set(-0.2, 0.16, -0.15)
  g.add(oled)
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.62),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(512, 290, (c, w, h) => {
        c.fillStyle = '#050807'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#9EF0FF'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.font = `800 128px ${fonts.display}`
        c.fillText('29.5°C', w / 2, h / 2 + 8)
      }),
    })
  )
  screen.rotation.x = -Math.PI / 2
  screen.position.set(-0.2, 0.222, -0.15)
  g.add(screen)
  const chip = rbox(0.42, 0.12, 0.42, 0.03, mat(C.ink))
  chip.position.set(0.62, 0.16, -0.2)
  g.add(chip)
  const coin = cyl(0.3, 0.3, 0.1, new THREE.MeshStandardMaterial({ color: C.silver, metalness: 0.8, roughness: 0.3 }), 32)
  coin.position.set(-0.3, 0.15, 0.48)
  g.add(coin)
  const ledMat = new THREE.MeshStandardMaterial({ color: '#7A1A0E', emissive: C.signal, emissiveIntensity: 0.2, roughness: 0.3 })
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), ledMat)
  led.position.set(0.6, 0.2, 0.45)
  g.add(led)
  g.userData.led = ledMat
  return g
}

function makeFpga(fonts) {
  const g = new THREE.Group()
  const chip = rbox(1.6, 0.2, 1.6, 0.05, mat(C.ink))
  chip.position.y = 0.1
  g.add(chip)
  const lid = rbox(1.1, 0.06, 1.1, 0.03, new THREE.MeshStandardMaterial({ color: C.silver, metalness: 0.7, roughness: 0.35 }))
  lid.position.y = 0.23
  g.add(lid)
  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.0),
    new THREE.MeshStandardMaterial({
      map: labelTexture([['FPGA', 120, 800, 210, 'display'], ['“7”', 110, 700, 350, 'display']], fonts, { bg: '#C9CDD3', fg: '#1F45F5' }),
      metalness: 0.5,
      roughness: 0.4,
    })
  )
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.262
  g.add(top)
  // little gold pins around the edge
  const pinGeo = new THREE.BoxGeometry(0.06, 0.05, 0.14)
  const pinMat = new THREE.MeshStandardMaterial({ color: '#E8B04A', metalness: 0.8, roughness: 0.3 })
  for (let i = 0; i < 9; i++) {
    const o = -0.64 + i * 0.16
    for (const [x, z, r] of [[o, -0.86, 0], [o, 0.86, 0], [-0.86, o, 1], [0.86, o, 1]]) {
      const p = new THREE.Mesh(pinGeo, pinMat)
      p.position.set(x, 0.03, z)
      if (r) p.rotation.y = Math.PI / 2
      g.add(p)
    }
  }
  return g
}

function makeNoc() {
  const g = new THREE.Group()
  const chip = rbox(1.25, 0.18, 1.25, 0.05, mat(C.ink))
  chip.position.y = 0.09
  g.add(chip)
  const nodes = []
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const m = new THREE.MeshStandardMaterial({ color: '#2A2D33', emissive: C.lime, emissiveIntensity: 0, roughness: 0.4 })
      const n = rbox(0.22, 0.06, 0.22, 0.03, m)
      n.position.set(-0.36 + c * 0.36, 0.2, -0.36 + r * 0.36)
      g.add(n)
      nodes.push(m)
    }
  }
  const linkMat = mat(C.copper)
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.02, 0.04), linkMat)
    h.position.set(0, 0.19, -0.36 + i * 0.36)
    g.add(h)
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.72), linkMat)
    v.position.set(-0.36 + i * 0.36, 0.19, 0)
    g.add(v)
  }
  g.userData.nodes = nodes
  return g
}

makeLoose.n = 0
function makeLoose(kind) {
  const g = new THREE.Group()
  if (kind === 'res') {
    const body = cyl(0.09, 0.09, 0.42, mat('#E9D3A6'), 16)
    body.rotation.z = Math.PI / 2
    body.position.y = 0.09
    g.add(body)
    for (const [x, col] of [[-0.1, C.signal], [0, C.ink], [0.1, '#1F45F5']]) {
      const b = cyl(0.093, 0.093, 0.035, mat(col), 16)
      b.rotation.z = Math.PI / 2
      b.position.set(x, 0.09, 0)
      g.add(b)
    }
    g.userData.r = 0.24
  } else if (kind === 'cap') {
    const body = cyl(0.15, 0.15, 0.36, mat('#1F45F5'), 20)
    body.position.y = 0.18
    g.add(body)
    const top = cyl(0.15, 0.15, 0.03, new THREE.MeshStandardMaterial({ color: C.silver, metalness: 0.7, roughness: 0.3 }), 20)
    top.position.y = 0.375
    g.add(top)
    g.userData.r = 0.17
  } else {
    const color = kind === 'led' && makeLoose.n++ % 2 ? C.signal : C.lime
    const body = cyl(0.1, 0.1, 0.16, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.25 }), 16)
    body.position.y = 0.08
    g.add(body)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), body.material)
    dome.position.y = 0.16
    dome.castShadow = true
    g.add(dome)
    g.userData.r = 0.13
  }
  return g
}

function makeRover() {
  const g = new THREE.Group()
  const body = rbox(0.62, 0.26, 0.9, 0.1, mat(C.signal, { roughness: 0.45 }))
  body.position.y = 0.3
  g.add(body)
  const cab = rbox(0.46, 0.2, 0.38, 0.07, mat(C.paper))
  cab.position.set(0, 0.52, -0.1)
  g.add(cab)
  const visor = rbox(0.4, 0.1, 0.05, 0.02, mat(C.ink))
  visor.position.set(0, 0.54, 0.1)
  g.add(visor)
  const lights = new THREE.MeshStandardMaterial({ color: C.lime, emissive: C.lime, emissiveIntensity: 0.8 })
  for (const x of [-0.18, 0.18]) {
    const l = rbox(0.12, 0.06, 0.04, 0.02, lights)
    l.position.set(x, 0.32, 0.46)
    g.add(l)
  }
  const mast = cyl(0.015, 0.015, 0.42, mat(C.ink), 8)
  mast.position.set(0.2, 0.75, -0.3)
  g.add(mast)
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), lights)
  tip.position.set(0.2, 0.97, -0.3)
  g.add(tip)
  const wheels = []
  const front = []
  const wGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 20)
  const wMat = mat(C.ink, { roughness: 0.8 })
  for (const [x, z] of [[-0.36, 0.3], [0.36, 0.3], [-0.36, -0.3], [0.36, -0.3]]) {
    const holder = new THREE.Group()
    holder.position.set(x, 0.15, z)
    const w = new THREE.Mesh(wGeo, wMat)
    w.rotation.z = Math.PI / 2
    w.castShadow = true
    holder.add(w)
    g.add(holder)
    wheels.push(w)
    if (z > 0) front.push(holder)
  }
  g.userData.wheels = wheels
  g.userData.front = front
  return g
}

// ---------- scene ----------

export function createBoardScene(container, opts = {}) {
  const { mode = 'hero', fonts = { mono: 'monospace', display: 'sans-serif' }, photoUrl = '/Aadvik.jpeg', onSelect, onNear } = opts
  const drive = mode === 'drive'
  const finePointer = window.matchMedia('(pointer: fine)').matches
  const lowPower = !finePointer || window.innerWidth < 768

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = !lowPower || drive
  renderer.shadowMap.type = THREE.PCFShadowMap
  const canvas = renderer.domElement
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.touchAction = drive ? 'none' : 'pan-y'
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  if (drive) scene.background = new THREE.Color(C.paper)
  const camera = new THREE.PerspectiveCamera(drive ? 42 : 30, 1, 0.1, 200)

  scene.add(new THREE.HemisphereLight('#FFF8EA', '#C9C1B2', 1.7))
  const sun = new THREE.DirectionalLight('#FFF1DC', 2.3)
  sun.position.set(5, 11, 7)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 })
  sun.shadow.bias = -0.0004
  sun.shadow.radius = 4
  scene.add(sun)

  const world = new THREE.Group()
  scene.add(world)

  // floor shadow under the floating board
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: drive ? 0.12 : 0.16 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.7
  floor.receiveShadow = true
  world.add(floor)

  // board
  const topTex = boardTexture(fonts)
  const edgeMat = mat(C.boardEdge)
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.5 })
  // the rounded slab is plain blue; the printed top is a separate plane just above it
  const board = new THREE.Mesh(new RoundedBoxGeometry(W, 0.3, D, 4, 0.12), edgeMat)
  board.position.y = -0.15
  board.receiveShadow = true
  board.castShadow = true
  world.add(board)
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, D - 0.2), topMat)
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.002
  top.receiveShadow = true
  topTex.repeat.set((W - 0.2) / W, (D - 0.2) / D)
  topTex.offset.set(0.1 / W, 0.1 / D)
  world.add(top)

  // project parts
  const makers = {
    about: () => makeStandee(fonts, photoUrl),
    echosafe: () => makeEchoSafe(fonts),
    microvibe: () => makeMicroVibe(),
    tinytemp: () => makeTinyTemp(fonts),
    digit: () => makeFpga(fonts),
    noc: () => makeNoc(),
  }
  const parts = PROJECTS.map((p) => {
    const group = makers[p.id]()
    group.position.set(p.x, 0, p.z)
    group.userData.project = p
    group.userData.lift = 0
    world.add(group)
    // invisible hit box for hovering and clicking
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(p.id === 'about' ? 4.2 : p.hx * 2 + 0.2, p.id === 'about' ? 4.4 : 1.1, p.hz * 2 + 0.2),
      new THREE.MeshBasicMaterial({ visible: false })
    )
    hit.position.y = p.id === 'about' ? 2.2 : 0.5
    hit.userData.part = group
    group.add(hit)
    return { p, group, hit }
  })
  const hits = parts.map((x) => x.hit)
  const fan = parts.find((x) => x.p.id === 'microvibe').group.userData.fan
  const led = parts.find((x) => x.p.id === 'tinytemp').group.userData.led
  const nocNodes = parts.find((x) => x.p.id === 'noc').group.userData.nodes

  // loose parts (pushable in drive mode)
  const loose = LOOSE.map(([x, z, kind]) => {
    const m = makeLoose(kind)
    m.position.set(x, 0, z)
    m.rotation.y = ((x * 7 + z * 3) % 6.28)
    world.add(m)
    return { m, x, z, vx: 0, vz: 0, r: m.userData.r, spin: 0 }
  })

  // signal pulses
  const pulseGeo = new THREE.SphereGeometry(0.075, 12, 8)
  const pulseMats = [new THREE.MeshBasicMaterial({ color: C.lime }), new THREE.MeshBasicMaterial({ color: C.signal }), new THREE.MeshBasicMaterial({ color: '#FFFFFF' })]
  const traceLens = TRACES.map(polyLength)
  const pulses = []
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(pulseGeo, pulseMats[i % 3])
    const ti = i % TRACES.length
    world.add(mesh)
    pulses.push({ mesh, ti, d: (i * 1.37) % traceLens[ti], speed: 1.2 + ((i * 0.37) % 1.1) })
  }

  // rover
  let rover = null
  const car = { x: 0, z: 0.95, h: -Math.PI / 2, v: 0, steer: 0 }
  if (drive) {
    rover = makeRover()
    world.add(rover)
  }

  // ---------- hero interaction ----------
  let yaw = 0
  let yawTarget = 0
  let yawVel = 0
  let tilt = 0
  let tiltTarget = 0
  let lastInteract = -10
  let dragging = false
  let dragMoved = 0
  let lastX = 0
  let hovered = null
  const pointer = new THREE.Vector2(9, 9)
  const ray = new THREE.Raycaster()

  // Label that floats above a hovered part
  const label = document.createElement('div')
  label.className =
    'pointer-events-none absolute left-0 top-0 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl border-2 border-ink bg-paper px-3 py-2 shadow-[3px_3px_0_#141414]'
  label.innerHTML = '<p class="font-display text-sm font-bold" data-n></p><p class="font-mono text-[11px] text-muted" data-b></p>'
  if (!drive) container.appendChild(label)

  const pick = () => {
    ray.setFromCamera(pointer, camera)
    const hit = ray.intersectObjects(hits, false)[0]
    return hit ? hit.object.userData.part : null
  }

  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect()
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  const onDown = (e) => {
    setPointer(e)
    dragging = true
    dragMoved = 0
    lastX = e.clientX
    lastInteract = timer.getElapsed()
  }
  const onMove = (e) => {
    if (!dragging && e.target !== canvas) return
    setPointer(e)
    tiltTarget = finePointer ? pointer.y * 0.05 : 0
    if (dragging) {
      const dx = e.clientX - lastX
      lastX = e.clientX
      dragMoved += Math.abs(dx)
      yawTarget = Math.max(-0.9, Math.min(0.9, yawTarget + dx * 0.006))
      lastInteract = timer.getElapsed()
    }
  }
  const onUp = () => {
    if (dragging && dragMoved < 6) {
      const part = pick()
      if (part && onSelect) onSelect(part.userData.project)
    }
    dragging = false
  }
  const onLeave = () => {
    pointer.set(9, 9)
    tiltTarget = 0
    dragging = false
  }
  if (!drive) {
    canvas.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('pointercancel', onLeave)
  }

  // ---------- drive physics ----------
  let input = { throttle: 0, steer: 0 }
  let near = null
  const obstacles = PROJECTS.map((p) => ({ x: p.x, z: p.z, hx: p.hx + 0.05, hz: p.hz + 0.05 }))
  const LIMX = W / 2 - 0.35
  const LIMZ = D / 2 - 0.35

  const pushOut = (o, r, bounce) => {
    for (const b of obstacles) {
      const cx = Math.max(b.x - b.hx, Math.min(o.x, b.x + b.hx))
      const cz = Math.max(b.z - b.hz, Math.min(o.z, b.z + b.hz))
      const dx = o.x - cx
      const dz = o.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 0.0001
        const nx = d2 ? dx / d : 0
        const nz = d2 ? dz / d : 1
        o.x += nx * (r - d)
        o.z += nz * (r - d)
        bounce(nx, nz)
      }
    }
    if (Math.abs(o.x) > LIMX) {
      o.x = Math.sign(o.x) * LIMX
      bounce(-Math.sign(o.x), 0)
    }
    if (Math.abs(o.z) > LIMZ) {
      o.z = Math.sign(o.z) * LIMZ
      bounce(0, -Math.sign(o.z))
    }
  }

  const stepDrive = (dt) => {
    const accel = 7
    const maxV = 4.2
    car.v += input.throttle * accel * dt
    car.v *= Math.exp(-(input.throttle ? 0.9 : 2.6) * dt)
    car.v = Math.max(-maxV * 0.5, Math.min(maxV, car.v))
    car.steer += (input.steer * 0.55 - car.steer) * Math.min(1, dt * 10)
    car.h -= car.steer * car.v * dt * 1.1
    car.x += Math.sin(car.h) * car.v * dt
    car.z += Math.cos(car.h) * car.v * dt
    pushOut(car, 0.42, () => {
      car.v *= -0.35
    })
    rover.position.set(car.x, 0, car.z)
    rover.rotation.y = car.h
    rover.rotation.z = -car.steer * Math.min(1, Math.abs(car.v) / maxV) * 0.08
    for (const w of rover.userData.wheels) w.rotation.x += (car.v * dt) / 0.15
    for (const f of rover.userData.front) f.rotation.y = car.steer * 0.9
    // knock loose parts around
    const cvx = Math.sin(car.h) * car.v
    const cvz = Math.cos(car.h) * car.v
    for (const l of loose) {
      const dx = l.x - car.x
      const dz = l.z - car.z
      const d = Math.hypot(dx, dz)
      const min = 0.42 + l.r
      if (d < min && d > 0.0001) {
        const nx = dx / d
        const nz = dz / d
        l.x += nx * (min - d)
        l.z += nz * (min - d)
        const hit = Math.max(1.2, Math.abs(car.v) * 1.1)
        l.vx = cvx * 0.9 + nx * hit
        l.vz = cvz * 0.9 + nz * hit
        l.spin = (Math.random() - 0.5) * 18
      }
      l.x += l.vx * dt
      l.z += l.vz * dt
      const f = Math.exp(-2.2 * dt)
      l.vx *= f
      l.vz *= f
      l.spin *= f
      pushOut(l, l.r, (nx, nz) => {
        const dot = l.vx * nx + l.vz * nz
        if (dot < 0) {
          l.vx -= 1.6 * dot * nx
          l.vz -= 1.6 * dot * nz
        }
      })
      l.m.position.set(l.x, Math.min(0.25, Math.hypot(l.vx, l.vz) * 0.05), l.z)
      l.m.rotation.y += l.spin * dt
    }
    // which project are we parked next to?
    let best = null
    let bestD = 1e9
    for (const { p } of parts) {
      const dx = Math.max(0, Math.abs(car.x - p.x) - p.hx)
      const dz = Math.max(0, Math.abs(car.z - p.z) - p.hz)
      const d = Math.hypot(dx, dz)
      if (d < 0.9 && d < bestD) {
        best = p
        bestD = d
      }
    }
    if (best !== near) {
      near = best
      onNear && onNear(near)
    }
  }

  // ---------- sizing ----------
  let width = 1
  let height = 1
  const resize = () => {
    const r = container.getBoundingClientRect()
    width = Math.max(1, r.width)
    height = Math.max(1, r.height)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize)
  ro.observe(container)
  resize()

  const camTarget = new THREE.Vector3()
  const camPos = new THREE.Vector3()

  // ---------- loop ----------
  const timer = new THREE.Timer()
  let raf = 0
  let visible = true
  let paused = false

  const frame = () => {
    raf = 0
    timer.update()
    const dt = Math.min(timer.getDelta(), 1 / 30)
    const t = timer.getElapsed()

    if (!paused) {
      fan.rotation.x += dt * (hovered && hovered.userData.project.id === 'microvibe' ? 16 : 6)
      led.emissiveIntensity = Math.sin(t * 3) > 0.6 ? 1.4 : 0.15
      const lit = Math.floor(t * 4) % 9
      nocNodes.forEach((m, i) => (m.emissiveIntensity = i === lit ? 1.2 : i === (lit + 8) % 9 ? 0.4 : 0))
      for (const pu of pulses) {
        pu.d += pu.speed * dt
        if (pu.d > traceLens[pu.ti]) {
          pu.d = 0
          pu.ti = (pu.ti + 5) % TRACES.length
        }
        const [x, z] = pointOn(TRACES[pu.ti], pu.d)
        pu.mesh.position.set(x, 0.06, z)
      }
    }

    if (drive) {
      stepDrive(dt)
      camTarget.lerp(new THREE.Vector3(car.x * 0.85, 0, car.z * 0.85 + 0.6), 1 - Math.exp(-4 * dt))
      const narrow = Math.max(1, 1.1 / camera.aspect)
      const back = (6.4 + Math.abs(car.v) * 0.35) * narrow
      camPos.set(camTarget.x, (8.6 + Math.abs(car.v) * 0.25) * narrow, camTarget.z + back)
      camera.position.lerp(camPos, 1 - Math.exp(-3 * dt))
      camera.lookAt(camTarget)
      for (const { p, group } of parts) {
        const target = near && near.id === p.id ? 0.22 : 0
        group.userData.lift += (target - group.userData.lift) * Math.min(1, dt * 8)
        group.position.y = group.userData.lift
      }
    } else {
      // idle sway, drag to turn, spring back after a while
      if (!dragging && t - lastInteract > 2.2) yawTarget = paused ? 0 : Math.sin(t * 0.32) * 0.2
      const k = 40
      yawVel += (yawTarget - yaw) * k * dt
      yawVel *= Math.exp(-9 * dt)
      yaw += yawVel * dt
      tilt += (tiltTarget - tilt) * Math.min(1, dt * 4)
      world.rotation.y = yaw
      world.rotation.x = tilt

      const fit = Math.max(1.06, 1.26 / camera.aspect)
      camera.position.set(0, 12.6 * fit, 15.2 * fit)
      camera.lookAt(0, 0.9, 0.2)

      // hover
      const part = finePointer && !dragging ? pick() : null
      if (part !== hovered) {
        hovered = part
        canvas.style.cursor = hovered ? 'pointer' : 'grab'
        if (hovered) {
          label.querySelector('[data-n]').textContent = `${hovered.userData.project.name} ↗`
          label.querySelector('[data-b]').textContent = hovered.userData.project.blurb
          label.classList.remove('hidden')
        } else label.classList.add('hidden')
      }
      for (const { group } of parts) {
        const target = group === hovered ? 0.28 : 0
        group.userData.lift += (target - group.userData.lift) * Math.min(1, dt * 10)
        group.position.y = group.userData.lift
      }
      if (hovered) {
        const v = new THREE.Vector3()
        const p = hovered.userData.project
        v.set(p.x, p.id === 'about' ? 4.5 : 1.15, p.z).applyMatrix4(world.matrixWorld).project(camera)
        label.style.left = `${((v.x + 1) / 2) * width}px`
        label.style.top = `${((1 - v.y) / 2) * height}px`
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
  canvas.style.cursor = drive ? 'default' : 'grab'
  schedule()

  return {
    canvas,
    setPaused(v) {
      paused = Boolean(v)
    },
    setInput(next) {
      input = { ...input, ...next }
    },
    dispose() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointercancel', onLeave)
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
      label.remove()
    },
  }
}

export function supportsWebGL() {
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch (e) {
    return false
  }
}
