// The hero's LED matrix: a wall of small 3D blocks that light up and rise to draw shapes.
// Plain three.js, loaded on demand (never during SSR).
//
//   createMatrix(container, { frames, font, reduced, onFrame }) ->
//     { setFrame(i), next(), setScroll(p), setVisible(bool), dispose() }
//
// Everything runs on the GPU: one InstancedBufferGeometry (one rounded box per cell) and a
// custom shader. Each frame is a picture drawn on a small canvas, one canvas pixel per cell;
// the shader reads it to decide which blocks are lit, how tall they stand, and blends between
// two frames with a sweeping wipe. The cursor pushes a bump of light through the wall, a click
// sends a shockwave and moves to the next frame, and dragging tilts the whole wall.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

const vertexShader = /* glsl */ `
  attribute vec2 aCell;
  attribute float aRand;
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform float uMorph;
  uniform vec2 uGrid;
  uniform vec2 uMouse;
  uniform float uMouseOn;
  uniform vec4 uShock;
  uniform float uTime;
  uniform float uScatter;
  uniform vec3 uColA;
  uniform vec3 uColB;
  varying vec3 vNormal;
  varying vec3 vCol;
  varying float vOn;
  varying float vGlow;
  varying float vTop;

  void main() {
    float a = texture2D(uA, aCell).r;
    float b = texture2D(uB, aCell).r;
    // a wipe that sweeps left to right with a little per-block jitter
    float m = smoothstep(0.0, 1.0, clamp(uMorph * 1.7 - aCell.x * 0.5 - aRand * 0.2, 0.0, 1.0));
    float on = mix(a, b, m);
    float hop = sin(m * 3.14159) * abs(b - a);

    vec2 d = (aCell - uMouse) * uGrid / uGrid.y;
    float md = length(d);
    float bump = uMouseOn * exp(-md * md * 140.0);

    vec2 ds = (aCell - uShock.xy) * uGrid / uGrid.y;
    float age = uTime - uShock.z;
    float ring = exp(-pow((length(ds) - age * 0.9) * 22.0, 2.0)) * exp(-age * 1.6) * step(0.0, age);

    float twinkle = step(0.9975, fract(sin(aRand * 913.7 + floor(uTime * 1.5 + aRand * 7.0)) * 4375.85));
    float breathe = on * sin(uTime * 1.6 + aCell.x * 6.0 + aRand * 2.0) * 0.06;

    float h = 0.16 + on * 1.15 + hop * 1.4 + bump * 1.6 + ring * 1.4 + breathe;

    vec3 p = position;
    p.z = p.z * h;
    p.xy += (aCell - 0.5) * uGrid;
    p.z += uScatter * (aRand * 10.0 + on * 8.0) * (0.4 + aCell.y);
    p.xy += uScatter * (aCell - 0.5) * uGrid * aRand * 0.35;

    vNormal = normalize(normalMatrix * normal);
    vCol = mix(uColA, uColB, m);
    vOn = on;
    vGlow = bump * 0.9 + ring + twinkle * 0.5;
    vTop = step(0.6, normal.z);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uLight;
  varying vec3 vNormal;
  varying vec3 vCol;
  varying float vOn;
  varying float vGlow;
  varying float vTop;

  void main() {
    vec3 n = normalize(vNormal);
    float diff = max(dot(n, normalize(uLight)), 0.0);
    float shade = 0.35 + 0.65 * diff;
    vec3 off = uBase * shade + uBase * vTop * 0.35;
    vec3 lit = vCol * mix(0.6 * shade, 1.6, vTop);
    vec3 col = mix(off, lit, vOn);
    col += mix(vec3(0.9, 0.92, 1.0), vCol, 0.6) * vGlow * (0.25 + vTop * 0.8);
    gl_FragColor = vec4(col, 1.0);
  }
`

// ---- frame pictures, drawn in a 100 x 100 box that is fitted into the shape area ----
const DRAW = {
  chip(g) {
    g.fillRect(25, 25, 50, 50)
    for (let i = 0; i < 6; i++) {
      const t = 30 + i * 8
      g.fillRect(t, 13, 4, 10)
      g.fillRect(t, 77, 4, 10)
      g.fillRect(13, t, 10, 4)
      g.fillRect(77, t, 10, 4)
    }
    g.clearRect(32, 32, 36, 36)
    g.fillRect(38, 38, 24, 24)
    g.clearRect(31, 31, 6, 6)
  },
  wave(g) {
    const hs = [10, 18, 30, 46, 64, 80, 92, 80, 64, 46, 30, 18, 10]
    hs.forEach((h, i) => g.fillRect(4 + i * 7.4, 50 - h / 2, 4.6, h))
  },
  noc(g) {
    for (let i = 0; i < 3; i++) {
      g.fillRect(14 + i * 33, 26, 6, 51)
      g.fillRect(24, 14 + i * 33 + 2, 51, 6)
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.fillRect(6 + i * 33, 6 + j * 33, 22, 22)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.clearRect(12 + i * 33, 12 + j * 33, 10, 10)
  },
  code(g, font) {
    g.font = `800 64px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('</>', 50, 54)
  },
  bike(g) {
    g.lineWidth = 6
    g.lineCap = 'round'
    g.lineJoin = 'round'
    const ring = (x, y, r) => {
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.stroke()
    }
    ring(20, 68, 16)
    ring(81, 68, 16)
    g.beginPath()
    g.moveTo(20, 68)
    g.lineTo(38, 48)
    g.lineTo(66, 46)
    g.lineTo(81, 68)
    g.moveTo(38, 48)
    g.lineTo(48, 66)
    g.lineTo(60, 66)
    g.moveTo(66, 46)
    g.lineTo(73, 28)
    g.lineTo(66, 24)
    g.moveTo(44, 70)
    g.lineTo(14, 56)
    g.stroke()
    g.beginPath()
    g.ellipse(55, 40, 12, 7, 0, 0, Math.PI * 2)
    g.fill()
    g.fillRect(27, 36, 16, 6)
    g.fillRect(44, 52, 16, 12)
    g.beginPath()
    g.arc(80, 36, 5, 0, Math.PI * 2)
    g.fill()
  },
  hello(g, font) {
    g.font = `800 46px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('HI!', 50, 54)
  },
}

function drawFrame(kind, cols, rows, area, font) {
  const c = document.createElement('canvas')
  c.width = cols
  c.height = rows
  const g = c.getContext('2d')
  g.fillStyle = g.strokeStyle = '#fff'
  const size = Math.min(area.w, area.h)
  g.save()
  g.translate(area.x + (area.w - size) / 2, area.y + (area.h - size) / 2)
  g.scale(size / 100, size / 100)
  DRAW[kind](g, font)
  g.restore()
  const px = g.getImageData(0, 0, cols, rows).data
  const data = new Uint8Array(cols * rows)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) data[(rows - 1 - y) * cols + x] = px[(y * cols + x) * 4 + 3] > 100 ? 255 : 0
  const t = new THREE.DataTexture(data, cols, rows, THREE.RedFormat, THREE.UnsignedByteType)
  t.magFilter = t.minFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}

export function createMatrix(container, { frames, font = 'sans-serif', reduced = false, onFrame = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setClearColor('#0F1013', 1)
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  renderer.domElement.style.touchAction = 'pan-y'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 2000)
  const group = new THREE.Group()
  scene.add(group)

  const uniforms = {
    uA: { value: null },
    uB: { value: null },
    uMorph: { value: 0 },
    uGrid: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(-9, -9) },
    uMouseOn: { value: 0 },
    uShock: { value: new THREE.Vector4(-9, -9, -99, 0) },
    uTime: { value: 0 },
    uScatter: { value: 0 },
    uColA: { value: new THREE.Color() },
    uColB: { value: new THREE.Color() },
    uBase: { value: new THREE.Color('#1F2126') },
    uLight: { value: new THREE.Vector3(-0.5, 0.7, 1) },
  }
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
  let mesh = null
  let textures = []
  let cols = 0
  let rows = 0

  let composer = null
  let bloom = null
  const small = () => container.clientWidth < 700

  const build = () => {
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h) return
    const cell = small() ? 11 : 13
    const vc = w / cell
    const vr = h / cell
    cols = Math.round(vc * 1.3)
    rows = Math.round(vr * 1.3)
    const ox = (cols - vc) / 2
    const oy = (rows - vr) / 2
    if (mesh) {
      group.remove(mesh)
      mesh.geometry.dispose()
    }
    textures.forEach((t) => t.dispose())

    const box = new RoundedBoxGeometry(0.8, 0.8, 1, 1, 0.1)
    box.translate(0, 0, 0.5)
    const geo = new THREE.InstancedBufferGeometry()
    geo.index = box.index
    for (const k of ['position', 'normal']) geo.setAttribute(k, box.getAttribute(k))
    const n = cols * rows
    const cellA = new Float32Array(n * 2)
    const rand = new Float32Array(n)
    for (let y = 0, i = 0; y < rows; y++)
      for (let x = 0; x < cols; x++, i++) {
        cellA[i * 2] = (x + 0.5) / cols
        cellA[i * 2 + 1] = (y + 0.5) / rows
        rand[i] = Math.random()
      }
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cellA, 2))
    geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 1))
    geo.instanceCount = n
    mesh = new THREE.Mesh(geo, material)
    mesh.frustumCulled = false
    group.add(mesh)
    uniforms.uGrid.value.set(cols, rows)

    // where the pictures go: right of the big name on wide screens, above it on phones
    const area = small()
      ? { x: ox + vc * 0.1, y: oy + vr * 0.09, w: vc * 0.8, h: vr * 0.27 }
      : { x: ox + vc * 0.5, y: oy + vr * 0.1, w: vc * 0.4, h: vr * 0.52 }
    textures = frames.map((f) => drawFrame(f.shape, cols, rows, area, font))
    uniforms.uA.value = textures[cur]
    uniforms.uB.value = textures[cur]
    uniforms.uMorph.value = 0
    uniforms.uColA.value.set(frames[cur].color)
    uniforms.uColB.value.set(frames[cur].color)

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small() ? 1.5 : 1.75))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    const fit = (vr * 1.0) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
    camera.position.set(0, 0, fit)
    camera.lookAt(0, 0, 0)
    camera.near = fit * 0.2
    camera.far = fit * 4
    camera.updateProjectionMatrix()
    if (!composer) {
      composer = new EffectComposer(renderer)
      composer.addPass(new RenderPass(scene, camera))
      bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.55, 0.35, 0.8)
      composer.addPass(bloom)
      composer.addPass(new OutputPass())
    }
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(w, h)
    bloom.resolution.set(w / 2, h / 2)
    needsRender = true
  }

  // ---- frames ----
  let cur = 0
  let morphing = false
  let morphT = 0
  let lastSwitch = 0
  const setFrame = (i) => {
    const nxt = ((i % frames.length) + frames.length) % frames.length
    if (nxt === cur && !morphing) return
    if (morphing) {
      uniforms.uA.value = uniforms.uB.value
      uniforms.uColA.value.copy(uniforms.uColB.value)
    }
    cur = nxt
    uniforms.uB.value = textures[cur]
    uniforms.uColB.value.set(frames[cur].color)
    lastSwitch = clockT
    onFrame(cur)
    if (reduced) {
      uniforms.uA.value = textures[cur]
      uniforms.uColA.value.set(frames[cur].color)
      uniforms.uMorph.value = 0
      needsRender = true
      return
    }
    morphing = true
    morphT = 0
  }

  // ---- pointer ----
  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const plane = new THREE.Plane()
  const hit = new THREE.Vector3()
  const inv = new THREE.Matrix4()
  let hover = false
  let mouseOn = 0
  let tiltX = 0
  let tiltY = 0
  let dragX = 0
  let dragY = 0
  let dragging = false
  let downAt = null
  let moved = 0

  const toCell = (e) => {
    const r = container.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    group.updateMatrixWorld()
    plane.set(new THREE.Vector3(0, 0, 1), -0.6).applyMatrix4(group.matrixWorld)
    if (!ray.ray.intersectPlane(plane, hit)) return null
    inv.copy(group.matrixWorld).invert()
    hit.applyMatrix4(inv)
    return { u: hit.x / cols + 0.5, v: hit.y / rows + 0.5, nx: ndc.x, ny: ndc.y }
  }
  const onMove = (e) => {
    const c = toCell(e)
    if (!c) return
    hover = true
    uniforms.uMouse.value.set(c.u, c.v)
    tiltY = c.nx
    tiltX = c.ny
    if (dragging && downAt) {
      const dx = e.clientX - downAt.x
      const dy = e.clientY - downAt.y
      moved = Math.max(moved, Math.hypot(dx, dy))
      dragY = THREE.MathUtils.clamp(dx / 400, -0.6, 0.6)
      dragX = THREE.MathUtils.clamp(dy / 400, -0.45, 0.45)
    }
    needsRender = true
  }
  const onLeave = () => {
    hover = false
    tiltX = tiltY = 0
    dragging = false
  }
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragging = e.pointerType === 'mouse'
    downAt = { x: e.clientX, y: e.clientY }
    if (dragging) el.setPointerCapture?.(e.pointerId)
    moved = 0
  }
  const onUp = (e) => {
    const wasDrag = moved > 8
    const wasDown = !!downAt
    dragging = false
    downAt = null
    if (wasDrag || !wasDown) return
    const c = toCell(e)
    if (!c) return
    uniforms.uShock.value.set(c.u, c.v, clockT, 0)
    setFrame(cur + 1)
  }
  const el = renderer.domElement
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerleave', onLeave)
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointerup', onUp)

  // ---- loop ----
  let visible = true
  let running = false
  let raf = 0
  let clockT = 0
  let last = performance.now()
  let scroll = 0
  let needsRender = true
  const AUTO = 4.6

  const tick = (now) => {
    raf = 0
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!reduced) {
      clockT += dt
      uniforms.uTime.value = clockT
      mouseOn += ((hover ? 1 : 0) - mouseOn) * (1 - Math.exp(-6 * dt))
      uniforms.uMouseOn.value = mouseOn
      if (!dragging) {
        dragX *= Math.exp(-3 * dt)
        dragY *= Math.exp(-3 * dt)
      }
      const idle = hover ? 0 : 1
      const ry = -0.2 + tiltY * 0.22 + dragY + Math.sin(clockT * 0.35) * 0.06 * idle
      const rx = -0.16 - tiltX * 0.14 + dragX + Math.cos(clockT * 0.3) * 0.04 * idle
      group.rotation.y += (ry - group.rotation.y) * (1 - Math.exp(-4 * dt))
      group.rotation.x += (rx - group.rotation.x) * (1 - Math.exp(-4 * dt))
      if (morphing) {
        morphT += dt / 1.3
        uniforms.uMorph.value = Math.min(1, morphT)
        if (morphT >= 1) {
          morphing = false
          uniforms.uA.value = uniforms.uB.value
          uniforms.uColA.value.copy(uniforms.uColB.value)
          uniforms.uMorph.value = 0
        }
      }
      if (!morphing && clockT - lastSwitch > AUTO && !dragging) setFrame(cur + 1)
    } else {
      group.rotation.set(-0.16, -0.2, 0)
    }
    uniforms.uScatter.value = scroll
    group.position.y = scroll * rows * 0.25
    if (needsRender || !reduced) {
      const sx = group.rotation.x
      group.rotation.x = sx - scroll * 0.8
      composer.render()
      group.rotation.x = sx
      needsRender = false
    }
    if (running) raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (running || !visible) return
    running = true
    last = performance.now()
    raf = requestAnimationFrame(tick)
  }
  const stop = () => {
    running = false
    cancelAnimationFrame(raf)
    raf = 0
  }
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(tick)
  }

  let rz = 0
  const ro = new ResizeObserver(() => {
    clearTimeout(rz)
    rz = setTimeout(() => {
      build()
      kick()
    }, 120)
  })
  ro.observe(container)
  const onVis = () => (document.hidden ? stop() : reduced ? kick() : start())
  document.addEventListener('visibilitychange', onVis)

  build()
  onFrame(cur)
  if (reduced) kick()
  else start()

  return {
    setFrame,
    next: () => setFrame(cur + 1),
    prev: () => setFrame(cur - 1),
    setScroll(p) {
      scroll = p
      needsRender = true
      if (reduced) kick()
    },
    setVisible(v) {
      visible = v
      if (reduced) return kick()
      v ? start() : stop()
    },
    dispose() {
      stop()
      ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      textures.forEach((t) => t.dispose())
      mesh?.geometry.dispose()
      material.dispose()
      composer?.dispose()
      renderer.dispose()
      el.remove()
    },
  }
}
