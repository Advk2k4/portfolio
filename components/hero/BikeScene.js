// The live scene behind the hero menu: the bike from tools/blender (public/hero/bike.glb) in its
// garage (Garage.js), with a road behind it in the mirror (Mirror.js).
// Drag to look around, click a thing and the camera goes to it. A drag never picks, a click never
// turns the scene, and the page's scroll is never captured.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, PerformanceMonitor, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import Garage from './Garage'
import Mirror from './Mirror'
import { HEADING, MIRROR, none, onBike, paintTexture, radial, v } from './kit'
import { STOPS, stopById } from './stops'

const BIKE = '/hero/bike.glb'

// The opening shots match the two poster crops (VIEWS in tools/blender/render.py), so the live scene
// fades in over the same picture.
const HOME = {
  wide: { pos: v(2.62, 1.92, 0.95), look: v(-0.06, -0.06, 0.66), fov: 32 },
  tall: { pos: v(3.0, 2.3, 1.0), look: v(-0.1, -0.05, 0.72), fov: 42.7 },
}
const CENTRE = v(0, 0, 0.6)

// Where the camera goes for a stop: round the bike, right up to something in the room, or to the
// rider's eye behind the mirror.
function shotFor(s, shape) {
  const n = shape === 'wide' ? 0 : 1
  if (s.mirror) return { close: true, pos: MIRROR.at.clone().addScaledVector(MIRROR.facing, n ? 0.262 : 0.3), look: MIRROR.at, fov: n ? 41 : 32 }
  if (s.shot) return { close: true, pos: v(...s.shot.pos), look: v(...s.shot.look), fov: s.shot.fov[n] }
  const [deg, height] = s.from
  const a = THREE.MathUtils.degToRad(deg) + HEADING
  const dist = n ? 3.35 : 3.3
  return {
    pos: v(Math.cos(a) * dist, Math.sin(a) * dist, height),
    look: CENTRE.clone().lerp(onBike(s.at), 0.14),
    fov: n ? 45 : 34,
  }
}

// a dot on the bike sits on whichever side of it faces the camera
const ANCHORS = STOPS.map((s) => (s.room ? [v(...s.at), v(...s.at)] : [onBike(s.at), onBike([s.at[0], -s.at[1], s.at[2]])]))
const LEFT = onBike([0, 1, 0], false)
const PART_STOP = Object.fromEntries(STOPS.filter((s) => !s.room).flatMap((s) => s.parts.map((p) => [p, s.id])))
const GLOWS = ['headlamp', 'engine', 'mirrors'] // these answer the pointer; the paint keeps its colour
const DRAG = 6 // px a press may wander and still count as a click
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

// How far round the camera may go (three's azimuth): everywhere but behind the tool chest.
const ROUND = [THREE.MathUtils.degToRad(-15), THREE.MathUtils.degToRad(236)]
const UP = [Math.PI * 0.32, Math.PI * 0.51]
const unwrap = (t) => {
  const mid = (ROUND[0] + ROUND[1]) / 2
  return mid + Math.atan2(Math.sin(t - mid), Math.cos(t - mid))
}

function Bike({ hot, setHot, onPick }) {
  const { nodes } = useGLTF(BIKE, false, true)
  const meshes = useMemo(() => {
    const out = []
    Object.values(nodes).forEach((n) => {
      if (!n.isMesh || /lamp_glass|lamp_lens|lamp_reflector/.test(n.name)) return
      const part = n.name.split('__')[0]
      n.updateWorldMatrix(true, false) // a mesh with two materials sits in a scaled group
      const material = n.material.clone()
      const lens = /_lens$|^badge_gold$/.test(material.name)
      const decal = /^decal_/.test(material.name) // lettering and tank pattern, a hair above the paint
      if (decal) {
        material.depthWrite = false
        material.polygonOffset = true
        material.polygonOffsetFactor = -2
        material.polygonOffsetUnits = -2
        material.map.anisotropy = 8
      }
      if (part === 'engine' && material.name === 'cast_black') material.roughness = 0.8 // fin tops must not mirror the lamps
      if (material.name === 'badge_gold') {
        // pure metal would only mirror the dark room here, so let it keep more of its own colour
        material.metalness = 0.55
        material.roughness = 0.38
        material.emissive = new THREE.Color('#E0A630')
        material.emissiveIntensity = 0.26
      }
      if (material.name === 'decal_lettering') {
        material.metalness = 0
        material.color.setRGB(1.9, 1.6, 1.1)
      }
      if (material.name === 'fin_edge') {
        // machined edges that only catch the light, so the fin stack stays dark
        material.color.multiplyScalar(0.13)
        material.metalness = 0.35
        material.roughness = 0.6
      }
      const glow = GLOWS.includes(part) && !lens
      if (glow) {
        material.emissive = new THREE.Color('#2F6BFF')
        material.emissiveIntensity = 0
      }
      out.push({ part, stop: PART_STOP[part], node: n, material, glow, decal })
    })
    return out
  }, [nodes])
  useEffect(() => () => meshes.forEach((m) => m.material.dispose()), [meshes])
  // the part under the pointer (or its label) lights up a little
  useFrame((_, dt) => {
    for (const m of meshes) {
      if (!m.glow) continue
      m.material.emissiveIntensity = THREE.MathUtils.damp(m.material.emissiveIntensity, m.stop === hot ? 0.022 : 0, 9, dt)
    }
  })
  return meshes.map((m) => (
    <mesh
      key={m.node.uuid}
      geometry={m.node.geometry}
      material={m.material}
      matrix={m.node.matrixWorld}
      matrixAutoUpdate={false}
      castShadow={!m.decal}
      receiveShadow
      // parts that open nothing still stop a click from reaching the room behind them
      onPointerOver={(e) => { e.stopPropagation(); setHot(m.stop || null) }}
      onPointerOut={() => setHot(null)}
      onClick={(e) => { e.stopPropagation(); if (m.stop) onPick(m.stop) }}
    />
  ))
}

// A round headlamp glass: hot bulb, warm reflector rings around it, fine moulded flutes across.
function drawLens(g, w) {
  const m = w / 2
  const r = g.createRadialGradient(m, m, 0, m, m, m)
  r.addColorStop(0, '#FFFFFF')
  r.addColorStop(0.16, '#FFFDF6')
  r.addColorStop(0.27, '#FFF1D8')
  r.addColorStop(0.42, '#CDBFA8')
  r.addColorStop(0.7, '#7F7B77')
  r.addColorStop(0.9, '#A8A39B')
  r.addColorStop(1, '#3A3734')
  g.fillStyle = r
  g.fillRect(0, 0, w, w)
  for (const [q, a] of [[0.36, 0.5], [0.54, 0.35], [0.74, 0.35], [0.9, 0.3]]) {
    g.beginPath()
    g.arc(m, m, m * q, 0, Math.PI * 2)
    g.lineWidth = w * 0.012
    g.strokeStyle = `rgba(255,240,214,${a})`
    g.stroke()
  }
  for (let x = 0; x < w; x += w / 26) {
    const f = g.createLinearGradient(x, 0, x + w / 26, 0)
    f.addColorStop(0, 'rgba(20,18,16,0.26)')
    f.addColorStop(0.5, 'rgba(255,248,232,0.16)')
    f.addColorStop(1, 'rgba(20,18,16,0.26)')
    g.fillStyle = f
    g.fillRect(x, 0, w / 26, w)
  }
}

const LAMP = [0.5764, 0, 0.9527] // LAMP in bike.py
// The headlamp: a lens you can read as glass, and a glow round it seen from the front. (Its light on
// the floor is in the baked picture.)
function Headlamp({ still }) {
  const glow = useRef(null)
  const tex = useMemo(() => ({
    lens: paintTexture(512, 512, drawLens),
    glow: paintTexture(128, 128, radial('255,240,212', 0.62, 3)),
  }), [])
  useEffect(() => () => Object.values(tex).forEach((t) => t.dispose()), [tex])
  const at = useMemo(() => onBike([LAMP[0] + 0.03, 0, LAMP[2]]), [])
  const facing = useMemo(() => onBike([1, 0, 0], false), [])
  const lens = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.copy(onBike([LAMP[0] + 0.0165, 0, LAMP[2]]))
    o.up.copy(onBike([0, 0, 1]))
    o.lookAt(o.position.clone().add(facing))
    return o
  }, [facing])
  const to = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, clock }) => {
    if (!glow.current) return
    const f = THREE.MathUtils.clamp(to.copy(camera.position).sub(at).normalize().dot(facing) * 1.5, 0, 1)
    glow.current.material.opacity = f * (still ? 0.8 : 0.8 + 0.012 * Math.sin(clock.elapsedTime * 11) * Math.sin(clock.elapsedTime * 2.3))
  })
  return (
    <group>
      <mesh position={lens.position} quaternion={lens.quaternion} raycast={none}>
        <circleGeometry args={[0.0865, 48]} />
        <meshBasicMaterial map={tex.lens} toneMapped={false} />
      </mesh>
      <sprite ref={glow} position={at} scale={0.62} raycast={none}>
        <spriteMaterial map={tex.glow} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={false} transparent toneMapped={false} />
      </sprite>
    </group>
  )
}

// The dark contact patches right where the tyres and the stand meet the floor.
function Contact() {
  const tex = useMemo(() => paintTexture(128, 128, radial('4,5,9', 1, 1.25)), [])
  useEffect(() => () => tex.dispose(), [tex])
  const spots = useMemo(() => [
    [onBike([0.731, 0, 0], false), 0.56, 0.24],
    [onBike([-0.731, 0, 0], false), 0.6, 0.3],
    [onBike([-0.175, 0.28, 0], false), 0.16, 0.13],
  ], [])
  return spots.map(([p, w, h], i) => (
    <mesh key={i} position={[p.x, 0.009 + i * 0.0005, p.z]} rotation={[-Math.PI / 2, 0, HEADING]} raycast={none}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} depthWrite={false} transparent toneMapped={false} />
    </mesh>
  ))
}

// Eases between the opening shot and the stops, then hands over to drag-to-look-around.
function Rig({ active, still, dots, resets, onTurned }) {
  const controls = useRef(null)
  const { camera, size } = useThree()
  const shape = size.width / size.height > 1.2 ? 'wide' : 'tall'
  const flight = useRef(null)
  const shift = useRef(0)
  const first = useRef(true)
  const p = useMemo(() => new THREE.Vector3(), [])

  // a press only starts turning the scene once it has clearly become a drag
  const press = useRef(null)
  useEffect(() => {
    const el = controls.current && controls.current.domElement
    if (!el) return undefined
    const down = (e) => {
      press.current = [e.clientX, e.clientY]
      controls.current.rotateSpeed = 0
    }
    const move = (e) => {
      if (!press.current || controls.current.rotateSpeed) return
      if (Math.hypot(e.clientX - press.current[0], e.clientY - press.current[1]) > DRAG) {
        controls.current.rotateSpeed = 0.45
        if (controls.current.enabled) onTurned()
      }
    }
    const up = () => { press.current = null }
    el.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    return () => {
      el.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
    }
  }, [onTurned])

  // round the bike the camera has the run of the room; right up to a thing it can only lean a little
  const settle = (shot) => {
    const c = controls.current
    const q = new THREE.Spherical().setFromVector3(shot.pos.clone().sub(shot.look))
    const lean = shot.close ? 0.16 : null
    c.minAzimuthAngle = lean ? q.theta - lean : ROUND[0]
    c.maxAzimuthAngle = lean ? q.theta + lean : ROUND[1]
    c.minPolarAngle = lean ? q.phi - lean / 2 : UP[0]
    c.maxPolarAngle = lean ? q.phi + lean / 2 : UP[1]
    c.enabled = true
    // spend whatever spin is left over from a drag, then stand exactly where the shot says
    const damping = c.enableDamping
    c.enableDamping = false
    c.update()
    camera.position.copy(shot.pos)
    c.target.copy(shot.look)
    c.update()
    c.enableDamping = damping
  }

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const s = active && stopById(active)
    const shot = s ? shotFor(s, shape) : HOME[shape]
    if (first.current || still) {
      camera.position.copy(shot.pos)
      c.target.copy(shot.look)
      camera.fov = shot.fov
      flight.current = null
      first.current = false
      settle(shot)
    } else {
      // swing round the bike rather than cutting through it, and never through the tool chest
      const polar = (pos) => new THREE.Spherical().setFromVector3(pos.clone().sub(CENTRE))
      const from = polar(camera.position)
      const end = polar(shot.pos)
      from.theta = unwrap(from.theta)
      end.theta = unwrap(end.theta)
      flight.current = { t: 0, from, end, look: c.target.clone(), fov: camera.fov, to: shot }
      c.enabled = false
    }
  }, [active, shape, still, camera, resets])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    const f = flight.current
    if (f) {
      f.t = Math.min(1, f.t + Math.min(dt, 0.05) / 1.6)
      const k = ease(f.t)
      const mix = (a, b, q = k) => a + (b - a) * q
      camera.position.setFromSphericalCoords(mix(f.from.radius, f.end.radius), mix(f.from.phi, f.end.phi), mix(f.from.theta, f.end.theta)).add(CENTRE)
      c.target.lerpVectors(f.look, f.to.look, k)
      camera.fov = mix(f.fov, f.to.fov)
      camera.lookAt(c.target)
      if (f.t === 1) {
        flight.current = null
        settle(f.to)
      }
    }
    // slide the whole picture left where the card lies over it, so nothing is hidden behind the card
    const want = active && window.innerWidth >= 1024 ? 0.17 : 0
    shift.current = still ? want : THREE.MathUtils.damp(shift.current, want, 4, dt)
    camera.setViewOffset(size.width, size.height, shift.current * size.width, 0, size.width, size.height)
    camera.updateMatrixWorld()

    // pin the dots to their parts
    const near = active && shotFor(stopById(active), shape).close // no dots over a close-up
    const side = camera.position.dot(LEFT) >= 0 ? 0 : 1
    ANCHORS.forEach((a, i) => {
      const el = dots.current[i]
      if (!el) return
      p.copy(a[side]).project(camera)
      const on = !near && p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.96
      el.style.transform = `translate3d(${((p.x + 1) / 2) * size.width}px, ${((1 - p.y) / 2) * size.height}px, 0)`
      el.style.visibility = on ? 'visible' : 'hidden'
    })
  })

  return (
    <OrbitControls ref={controls} enableZoom={false} enablePan={false} enableDamping={!still} rotateSpeed={0} />
  )
}

function Ready({ onReady }) {
  const n = useRef(0)
  useFrame(({ gl }) => {
    n.current += 1
    if (n.current === 3) gl.shadowMap.autoUpdate = false // the bike and its lights never move, so draw shadows once
    if (n.current === 4) onReady()
  })
  return null
}

export default function BikeScene({ active, hot, setHot, onPick, onReady, still, running, dots, resets, onTurned, role, drawer, onDrawer, onSheet }) {
  // the furthest a press has wandered decides click or drag, even if it ends where it began
  const press = useRef({ x: 0, y: 0, far: 0 })
  const click = (fn) => (...args) => press.current.far <= DRAG && fn(...args)
  const pick = click(onPick)
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 1.75))
  return (
    <Canvas
      onPointerDownCapture={(e) => { press.current = { x: e.clientX, y: e.clientY, far: 0 } }}
      onPointerMoveCapture={(e) => { const q = press.current; q.far = Math.max(q.far, e.buttons ? Math.hypot(e.clientX - q.x, e.clientY - q.y) : 0) }}
      dpr={dpr}
      shadows
      frameloop={running ? 'always' : 'never'}
      camera={{ near: 0.04, far: 40, fov: 32 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.AgXToneMapping
        gl.toneMappingExposure = 1
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.min(d, 1.25))} />
      <Garage active={active} hot={hot} setHot={setHot} drawer={drawer} onStop={pick} onDrawer={click(onDrawer)} onSheet={click(onSheet)} still={still} />
      <Bike hot={hot} setHot={setHot} onPick={pick} />
      <Headlamp still={still} />
      <Mirror open={active === 'experience'} role={role} still={still} />
      <Contact />
      {/* the room's own light is baked; these are only for the bike. The tubes overhead: */}
      <directionalLight
        position={[0.5, 4, -0.9]}
        intensity={1.7}
        color="#FFEFD9"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
        shadow-radius={3}
      />
      {/* cool fill from the camera side, warm rim from the bench and the sign, dusk from the door */}
      <directionalLight position={[3.3, 1.7, -3.2]} intensity={0.75} color="#AFC0EC" />
      <directionalLight position={[-3, 2.4, 2.6]} intensity={1.5} color="#FFC98C" />
      <directionalLight position={[5, 0.7, 0]} intensity={0.7} color="#7F98E8" />
      <Rig active={active} still={still} dots={dots} resets={resets} onTurned={onTurned} />
      <Ready onReady={onReady} />
    </Canvas>
  )
}
