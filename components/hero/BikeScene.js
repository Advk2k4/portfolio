// The live scene behind the hero menu: the bike from tools/blender (public/hero/bike.glb) standing on
// the same dusk road as the poster, which was rendered as a 360 image and projected onto the ground.
// Drag to look around, click a part to fly to it. The page's scroll is never captured.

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

// The opening shots match the two poster crops, so the live scene fades in over the same picture.
const HOME = {
  wide: { pos: v(3.0, 1.55, 0.48), look: v(-0.3, -0.25, 0.7), fov: 33.4 },
  tall: { pos: v(2.25, 1.2, 0.5), look: v(0.05, -0.05, 0.68), fov: 65.5 },
}

const ANCHORS = STOPS.map((s) => onBike(s.at))
const PART_STOP = Object.fromEntries(STOPS.map((s) => [s.part, s.id]))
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
  const none = () => null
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
      if (!n.isMesh || n.name.includes('lamp_glass')) return
      const part = n.name.split('__')[0]
      n.updateWorldMatrix(true, false) // a mesh with two materials sits in a scaled group
      const material = n.material.clone()
      if (material.name === 'lamp_lens') material.emissiveIntensity = 6
      else if (PART_STOP[part]) {
        material.emissive = new THREE.Color('#2F6BFF')
        material.emissiveIntensity = 0
      }
      out.push({ part, stop: PART_STOP[part], node: n, material, lens: material.name === 'lamp_lens' || material.name === 'tail_lens' })
    })
    return out
  }, [nodes])
  useEffect(() => () => meshes.forEach((m) => m.material.dispose()), [meshes])
  // the part under the pointer (or its label) lights up a little
  useFrame((_, dt) => {
    for (const m of meshes) {
      if (!m.stop || m.lens) continue
      m.material.emissiveIntensity = THREE.MathUtils.damp(m.material.emissiveIntensity, m.stop === hot ? 0.16 : 0, 9, dt)
    }
  })
  return meshes.map((m) => (
    <mesh
      key={m.node.uuid}
      geometry={m.node.geometry}
      material={m.material}
      matrix={m.node.matrixWorld}
      matrixAutoUpdate={false}
      castShadow
      receiveShadow
      onPointerOver={m.stop ? (e) => { e.stopPropagation(); setHot(m.stop) } : undefined}
      onPointerOut={m.stop ? () => setHot(null) : undefined}
      onClick={m.stop ? (e) => { e.stopPropagation(); if (e.delta < 5) onPick(m.stop) } : undefined}
    />
  ))
}

function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64)
  for (let i = 0; i <= 10; i += 1) r.addColorStop(i / 10, `rgba(255,243,220,${(0.8 * Math.pow(1 - i / 10, 3)).toFixed(3)})`)
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function Halo({ still }) {
  const ref = useRef(null)
  const map = useMemo(haloTexture, [])
  const at = useMemo(() => onBike([0.71, 0, 0.93]), [])
  const facing = useMemo(() => onBike([1, 0, 0], false), [])
  const to = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, clock }) => {
    if (!ref.current) return
    // only seen from the front, with a flicker of about one percent
    const f = THREE.MathUtils.clamp(to.copy(camera.position).sub(at).normalize().dot(facing) * 1.6, 0, 1)
    ref.current.material.opacity = f * (still ? 0.8 : 0.8 + 0.012 * Math.sin(clock.elapsedTime * 11) * Math.sin(clock.elapsedTime * 2.3))
  })
  return (
    <sprite ref={ref} position={at} scale={0.85} raycast={() => null}>
      <spriteMaterial map={map} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={false} transparent toneMapped={false} />
    </sprite>
  )
}

// Flies between the opening shot and the close-ups, then hands over to drag-to-look-around.
function Rig({ active, still, labels }) {
  const controls = useRef(null)
  const { camera, size } = useThree()
  const shape = size.width / size.height > 1.2 ? 'wide' : 'tall'
  const flight = useRef(null)
  const shift = useRef(0)
  const first = useRef(true)
  const p = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    const c = controls.current
    if (!c) return
    const home = HOME[shape]
    const s = active && stopById(active)
    const to = s
      ? { pos: onBike(s.cam, false), look: onBike(s.look), fov: shape === 'tall' ? 48 : 33.4 }
      : { pos: home.pos.clone(), look: home.look.clone(), fov: home.fov }
    if (first.current || still) {
      camera.position.copy(to.pos)
      c.target.copy(to.look)
      camera.fov = to.fov
      flight.current = null
      first.current = false
      c.update()
    } else {
      flight.current = { t: 0, from: { pos: camera.position.clone(), look: c.target.clone(), fov: camera.fov }, to }
      c.enabled = false
    }
  }, [active, shape, still, camera])

  useFrame(({ pointer, clock }, dt) => {
    const c = controls.current
    if (!c) return
    const f = flight.current
    if (f) {
      f.t = Math.min(1, f.t + Math.min(dt, 0.05) / 1.5)
      const k = ease(f.t)
      camera.position.lerpVectors(f.from.pos, f.to.pos, k)
      c.target.lerpVectors(f.from.look, f.to.look, k)
      camera.fov = f.from.fov + (f.to.fov - f.from.fov) * k
      camera.lookAt(c.target)
      if (f.t === 1) {
        flight.current = null
        c.enabled = true
        c.update()
      }
    }
    // keep the subject clear of the panel on wide screens; a few pixels of idle drift and parallax
    const want = active && shape === 'wide' ? 0.17 : 0
    shift.current = still ? want : THREE.MathUtils.damp(shift.current, want, 3, dt)
    const dx = still || shape === 'tall' ? 0 : pointer.x * 7 + Math.sin(clock.elapsedTime * 0.25) * 5
    const dy = still || shape === 'tall' ? 0 : -pointer.y * 4
    camera.setViewOffset(size.width, size.height, shift.current * size.width + dx, dy, size.width, size.height)
    camera.updateMatrixWorld()

    // pin the HTML labels to their parts
    ANCHORS.forEach((a, i) => {
      const el = labels.current[i]
      if (!el) return
      p.copy(a).project(camera)
      const on = p.z < 1 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.96
      el.style.transform = `translate3d(${((p.x + 1) / 2) * size.width}px, ${((1 - p.y) / 2) * size.height}px, 0)`
      el.style.visibility = on ? 'visible' : 'hidden'
    })
  })

  return (
    <OrbitControls
      ref={controls}
      enableZoom={false}
      enablePan={false}
      enableDamping={!still}
      rotateSpeed={0.45}
      minPolarAngle={Math.PI * 0.28}
      maxPolarAngle={Math.PI * 0.525}
    />
  )
}

function Ready({ onReady }) {
  const n = useRef(0)
  useFrame(() => {
    n.current += 1
    if (n.current === 4) onReady()
  })
  return null
}

export default function BikeScene({ active, hot, setHot, onPick, onReady, still, running, labels }) {
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 1.75))
  return (
    <Canvas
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
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Road />
      <Bike hot={hot} setHot={setHot} onPick={onPick} />
      <Halo still={still} />
      {/* the poster's lights: soft cool top, cool fill from the camera side, sunset from down the road */}
      <directionalLight
        position={[1.2, 4.2, -1.4]}
        intensity={1.5}
        color="#D6DEF5"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.01}
        shadow-radius={6}
      />
      <directionalLight position={[3.5, 2.2, -6]} intensity={0.8} color="#9FB4E8" />
      <directionalLight position={[-6, 1.4, 1.5]} intensity={1.6} color="#FFB08A" />
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow raycast={() => null}>
        <planeGeometry args={[6, 6]} />
        <shadowMaterial opacity={0.35} transparent depthWrite={false} />
      </mesh>
      <ContactShadows position={[0, 0.006, 0]} scale={3.4} far={0.8} blur={1.8} opacity={0.85} resolution={512} frames={1} />
      <Rig active={active} still={still} labels={labels} />
      <Ready onReady={onReady} />
    </Canvas>
  )
}
