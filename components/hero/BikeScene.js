// The live scene behind the hero menu: the bike from tools/blender (public/hero/bike.glb) standing on
// the same dusk road as the poster, which was rendered as a 360 image and projected onto the ground.
// Drag to look around, click a part and the camera eases toward it. A drag never picks a part, a click
// never turns the scene, and the page's scroll is never captured.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls, PerformanceMonitor, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { STOPS, stopById } from './stops'

const BIKE = '/hero/bike.glb'
const ROAD = '/hero/road.jpg'
const LEAN = THREE.MathUtils.degToRad(6.5) // same pose as tools/blender/export.py
const HEADING = THREE.MathUtils.degToRad(-15)

// Blender world (z up) to three (y up)
const v = (x, y, z) => new THREE.Vector3(x, z, -y)
function onBike([x, y, z], lean = true) {
  const l = lean ? LEAN : 0
  const y1 = y * Math.cos(l) + z * Math.sin(l)
  const z1 = -y * Math.sin(l) + z * Math.cos(l)
  return v(x * Math.cos(HEADING) - y1 * Math.sin(HEADING), x * Math.sin(HEADING) + y1 * Math.cos(HEADING), z1)
}

// The opening shots match the two poster crops (VIEWS in tools/blender/render.py), so the live scene
// fades in over the same picture.
const HOME = {
  wide: { pos: v(2.62, 1.92, 0.8), look: v(-0.02, -0.04, 0.61), fov: 32 },
  tall: { pos: v(3.0, 2.3, 0.86), look: v(0.0, 0.0, 0.62), fov: 39.5 },
}
const CENTRE = v(0, 0, 0.6)

// Where the camera eases to for a stop: round the bike, pointed mostly at its middle.
function shotFor(s, shape) {
  const [deg, height] = s.from
  const a = THREE.MathUtils.degToRad(deg) + HEADING
  const dist = shape === 'wide' ? 3.55 : 3.6
  return {
    pos: v(Math.cos(a) * dist, Math.sin(a) * dist, height),
    look: CENTRE.clone().lerp(onBike(s.at), 0.14),
    fov: shape === 'wide' ? 32 : 41,
  }
}

// each dot sits on whichever side of the bike faces the camera
const ANCHORS = STOPS.map((s) => [onBike(s.at), onBike([s.at[0], -s.at[1], s.at[2]])])
const LEFT = onBike([0, 1, 0], false)
const PART_STOP = Object.fromEntries(STOPS.map((s) => [s.part, s.id]))
const DRAG = 6 // px a press may wander and still count as a click
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

// The 360 render, painted back onto simple surfaces from the point it was taken: the ground, an
// upright plane along the sea wall (where the rail and street lamps really stand), and a dome for
// the rest. Seen from anywhere near the bike, the road, wall and lamps keep their true positions.
const WALL_Z = 6.75
const paint = {
  vertexShader: `varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
  fragmentShader: `uniform sampler2D map; varying vec3 w;
    void main() {
      vec3 d = normalize(w - vec3(0.0, 0.7, 0.0));
      gl_FragColor = vec4(texture2D(map, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5)).rgb, 1.0);
    }`,
}

function Road() {
  const map = useLoader(THREE.TextureLoader, ROAD)
  const scene = useThree((st) => st.scene)
  const material = useMemo(() => {
    const t = map.clone() // sampled as is: the render already has its film look
    t.colorSpace = THREE.NoColorSpace
    t.generateMipmaps = false
    t.minFilter = THREE.LinearFilter
    t.wrapS = THREE.RepeatWrapping
    t.needsUpdate = true
    return new THREE.ShaderMaterial({ ...paint, uniforms: { map: { value: t } }, side: THREE.DoubleSide, toneMapped: false })
  }, [map])
  useEffect(() => {
    const env = map.clone()
    env.colorSpace = THREE.SRGBColorSpace
    env.mapping = THREE.EquirectangularReflectionMapping
    env.needsUpdate = true
    scene.environment = env
    scene.environmentIntensity = 1.1
    return () => {
      scene.environment = null
      env.dispose()
      material.uniforms.map.value.dispose()
      material.dispose()
    }
  }, [map, scene, material])
  return (
    <group>
      <mesh material={material} rotation-x={-Math.PI / 2} position={[0, 0, WALL_Z - 90]} raycast={none}>
        <planeGeometry args={[360, 180]} />
      </mesh>
      <mesh material={material} position={[0, 60, WALL_Z]} raycast={none}>
        <planeGeometry args={[360, 120]} />
      </mesh>
      <mesh material={material} raycast={none}>
        <sphereGeometry args={[180, 48, 24]} />
      </mesh>
    </group>
  )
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
      if (part === 'engine' && material.name === 'cast_black') material.roughness = 0.8 // fin tops must not mirror the sky
      if (material.name === 'badge_gold') {
        // pure metal would only mirror the dark road here, so let it keep more of its own colour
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
        // machined edges that only catch the light, so the fin stack stays dark at sunset
        material.color.multiplyScalar(0.3)
        material.metalness = 0.35
        material.roughness = 0.6
      }
      if (PART_STOP[part] && !lens) {
        material.emissive = new THREE.Color('#2F6BFF')
        material.emissiveIntensity = 0
      }
      out.push({ part, stop: PART_STOP[part], node: n, material, lens, decal })
    })
    return out
  }, [nodes])
  useEffect(() => () => meshes.forEach((m) => m.material.dispose()), [meshes])
  // the part under the pointer (or its label) lights up a little
  useFrame((_, dt) => {
    for (const m of meshes) {
      if (!m.stop || m.lens) continue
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
      onPointerOver={m.stop ? (e) => { e.stopPropagation(); setHot(m.stop) } : undefined}
      onPointerOut={m.stop ? () => setHot(null) : undefined}
      onClick={m.stop ? (e) => { e.stopPropagation(); onPick(m.stop) } : undefined}
    />
  ))
}

function paintTexture(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const radial = (rgb, peak, power) => (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
  for (let i = 0; i <= 12; i += 1) r.addColorStop(i / 12, `rgba(${rgb},${(peak * Math.pow(1 - i / 12, power)).toFixed(3)})`)
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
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
const none = () => null

// The headlamp: a lens you can read as glass, a glow round it seen from the front, and a pool of
// light on the road ahead.
function Headlamp({ still }) {
  const glow = useRef(null)
  const tex = useMemo(() => ({
    lens: paintTexture(512, 512, drawLens),
    glow: paintTexture(128, 128, radial('255,240,212', 0.62, 3)),
    pool: paintTexture(256, 256, radial('255,236,210', 0.55, 1.25)),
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
  const pool = useMemo(() => onBike([1.95, 0, 0], false).setY(0.007), [])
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
      <mesh position={pool} rotation={[-Math.PI / 2, 0, HEADING]} raycast={none}>
        <planeGeometry args={[3.3, 1.9]} />
        <meshBasicMaterial map={tex.pool} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
      </mesh>
    </group>
  )
}

// The dark contact patches right where the tyres and the stand meet the road.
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

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const s = active && stopById(active)
    const shot = s ? shotFor(s, shape) : HOME[shape]
    const to = { pos: shot.pos.clone(), look: shot.look.clone(), fov: shot.fov }
    if (first.current || still) {
      camera.position.copy(to.pos)
      c.target.copy(to.look)
      camera.fov = to.fov
      flight.current = null
      first.current = false
      c.update()
    } else {
      // swing round the bike rather than cutting through it
      const polar = (pos) => new THREE.Spherical().setFromVector3(pos.clone().sub(CENTRE))
      const from = polar(camera.position)
      const end = polar(to.pos)
      end.theta = from.theta + Math.atan2(Math.sin(end.theta - from.theta), Math.cos(end.theta - from.theta))
      flight.current = { t: 0, from, end, look: c.target.clone(), fov: camera.fov, to }
      c.enabled = false
    }
  }, [active, shape, still, camera, resets])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    const f = flight.current
    if (f) {
      f.t = Math.min(1, f.t + Math.min(dt, 0.05) / 1.3)
      const k = ease(f.t)
      const mix = (a, b) => a + (b - a) * k
      camera.position.setFromSphericalCoords(mix(f.from.radius, f.end.radius), mix(f.from.phi, f.end.phi), mix(f.from.theta, f.end.theta)).add(CENTRE)
      c.target.lerpVectors(f.look, f.to.look, k)
      camera.fov = mix(f.fov, f.to.fov)
      camera.lookAt(c.target)
      if (f.t === 1) {
        flight.current = null
        c.enabled = true
        c.update()
      }
    }
    // slide the whole picture left on wide screens, so the bike stays clear of the card
    const want = active && shape === 'wide' ? 0.17 : 0
    shift.current = still ? want : THREE.MathUtils.damp(shift.current, want, 4, dt)
    camera.setViewOffset(size.width, size.height, shift.current * size.width, 0, size.width, size.height)
    camera.updateMatrixWorld()

    // pin the dots to their parts
    const side = camera.position.dot(LEFT) >= 0 ? 0 : 1
    ANCHORS.forEach((a, i) => {
      const el = dots.current[i]
      if (!el) return
      p.copy(a[side]).project(camera)
      const on = p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.96
      el.style.transform = `translate3d(${((p.x + 1) / 2) * size.width}px, ${((1 - p.y) / 2) * size.height}px, 0)`
      el.style.visibility = on ? 'visible' : 'hidden'
    })
  })

  // the limits keep the camera above the road; with no zoom it can never enter the bike
  return (
    <OrbitControls
      ref={controls}
      enableZoom={false}
      enablePan={false}
      enableDamping={!still}
      rotateSpeed={0}
      minPolarAngle={Math.PI * 0.3}
      maxPolarAngle={Math.PI * 0.515}
    />
  )
}

// The road shows only the key light's shadow (the first shadow light below); the sunset's shadow is
// there to keep its glare off the engine, and would double up on the ground.
function keyShadowOnly(shader) {
  const all = THREE.ShaderChunk.shadowmask_pars_fragment
  shader.fragmentShader = shader.fragmentShader.replace('#include <shadowmask_pars_fragment>', all.replace('i < NUM_DIR_LIGHT_SHADOWS', 'i < 1'))
}

function Ready({ onReady }) {
  const n = useRef(0)
  useFrame(({ gl }) => {
    n.current += 1
    if (n.current === 3) gl.shadowMap.autoUpdate = false // the bike and lights never move, so draw shadows once
    if (n.current === 4) onReady()
  })
  return null
}

export default function BikeScene({ active, hot, setHot, onPick, onReady, still, running, dots, resets, onTurned }) {
  // the furthest a press has wandered decides click or drag, even if it ends where it began
  const press = useRef({ x: 0, y: 0, far: 0 })
  const pick = (id) => press.current.far <= DRAG && onPick(id)
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 1.75))
  return (
    <Canvas
      onPointerDownCapture={(e) => { press.current = { x: e.clientX, y: e.clientY, far: 0 } }}
      onPointerMoveCapture={(e) => { const q = press.current; q.far = Math.max(q.far, e.buttons ? Math.hypot(e.clientX - q.x, e.clientY - q.y) : 0) }}
      dpr={dpr}
      shadows
      frameloop={running ? 'always' : 'never'}
      camera={{ near: 0.05, far: 400, fov: 33.4 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.AgXToneMapping
        gl.toneMappingExposure = 1.15
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.min(d, 1.25))} />
      <Road />
      <Bike hot={hot} setHot={setHot} onPick={pick} />
      <Headlamp still={still} />
      <Contact />
      {/* soft key from above the camera side, so matte black separates from the road */}
      <directionalLight
        position={[2.4, 3.6, -1.6]}
        intensity={2.6}
        color="#DDE4F7"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
        shadow-radius={2.5}
      />
      {/* cool fill, then two rims from behind that trace the tank, seat and mudguard edges */}
      <directionalLight position={[3.2, 1.2, -4]} intensity={0.9} color="#9FB4E8" />
      <directionalLight
        position={[-3.5, 2.6, 3.2]}
        intensity={2.1}
        color="#FFDCC8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
        shadow-radius={4}
      />
      <directionalLight position={[-4.5, 2.2, -2.6]} intensity={1.6} color="#C9D4F5" />
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow raycast={() => null}>
        <planeGeometry args={[6, 6]} />
        <shadowMaterial opacity={0.35} transparent depthWrite={false} onBeforeCompile={keyShadowOnly} />
      </mesh>
      <ContactShadows position={[0, 0.006, 0]} scale={3.4} far={0.8} blur={1.8} opacity={0.85} resolution={512} frames={1} />
      <Rig active={active} still={still} dots={dots} resets={resets} onTurned={onTurned} />
      <Ready onReady={onReady} />
    </Canvas>
  )
}
