// The Night Ride Lab world: a miniature coastal diorama at dusk on a floating plinth.
// Stage 1 uses it as one composed still frame on the moodboard page; Stage 2 adds the scroll
// camera. Loaded with next/dynamic (ssr: false) so three.js never blocks first paint.

import { useMemo } from 'react'
import { Canvas } from '@react-three/fiber'
import { Html, Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { mats } from './kit'
import { HEX } from './palette'
import { Workshop, EchoSafeExploded, Tunnel, Floodlight, Garage, Cafe, PitStops, Pine, Palm, StreetLamp, Ball, Box, Spot } from './places'

// The road: a rounded rectangle loop. Its centre line is also the scroll-progress line later.
const LOOP = { x0: -13, x1: 13, z0: -8.5, z1: 3, r: 3.5, w: 2.4 }

export function loopPoints(step = 0.25) {
  const { x0, x1, z0, z1, r } = LOOP
  const pts = []
  const line = (ax, az, bx, bz) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step))
    for (let i = 0; i < n; i++) pts.push(new THREE.Vector3(ax + ((bx - ax) * i) / n, 0, az + ((bz - az) * i) / n))
  }
  const arc = (cx, cz, a0) => {
    const n = Math.round((Math.PI / 2) * r / step)
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * (Math.PI / 2)
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r))
    }
  }
  // clockwise seen from above, starting at the north-west straight
  line(x0 + r, z0, x1 - r, z0)
  arc(x1 - r, z0 + r, -Math.PI / 2)
  line(x1, z0 + r, x1, z1 - r)
  arc(x1 - r, z1 - r, 0)
  line(x1 - r, z1, x0 + r, z1)
  arc(x0 + r, z1 - r, Math.PI / 2)
  line(x0, z1 - r, x0, z0 + r)
  arc(x0 + r, z0 + r, Math.PI)
  return pts
}

// A flat ribbon following a closed polyline; `dash` makes it a dashed line.
function ribbon(pts, half, y, dash = 0) {
  const pos = []
  const idx = []
  let run = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const seg = Math.hypot(b.x - a.x, b.z - a.z)
    run += seg
    if (dash && Math.floor(run / dash) % 2) continue
    const nx = -(b.z - a.z) / seg
    const nz = (b.x - a.x) / seg
    const k = pos.length / 3
    pos.push(a.x + nx * half, y, a.z + nz * half, a.x - nx * half, y, a.z - nz * half, b.x + nx * half, y, b.z + nz * half, b.x - nx * half, y, b.z - nz * half)
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function roundedRect(w, d, r) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -d / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + d - r)
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d)
  s.lineTo(x + r, y + d)
  s.quadraticCurveTo(x, y + d, x, y + d - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

function Island() {
  const M = mats()
  const { plinth, land, road, centre } = useMemo(() => {
    const pl = new THREE.ExtrudeGeometry(roundedRect(40, 24, 2.4), { depth: 2.2, bevelEnabled: false })
    pl.rotateX(-Math.PI / 2)
    pl.translate(0, -2.6, -2)
    const ld = new THREE.ExtrudeGeometry(roundedRect(40, 18, 2.4), { depth: 0.4, bevelEnabled: false, curveSegments: 12 })
    ld.rotateX(-Math.PI / 2)
    ld.translate(0, -0.4, -5)
    const pts = loopPoints()
    return {
      plinth: pl,
      land: ld,
      road: ribbon(pts, LOOP.w / 2, 0.02),
      centre: ribbon(pts, 0.06, 0.035, 0.7),
    }
  }, [])
  return (
    <group>
      <mesh geometry={plinth} material={M.plinth} receiveShadow />
      <mesh geometry={land} material={M.grass} receiveShadow />
      {/* sea: a calm dark plane with a little sheen, inside the plinth's south end */}
      <mesh position={[0, -0.55, 6.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[39.4, 6.2]} />
        <meshStandardMaterial color="#1A2A55" roughness={0.1} metalness={0.85} />
      </mesh>
      {/* sea wall and promenade */}
      <Box p={[0, -0.15, 4.15]} s={[40, 0.6, 0.5]} m={M.seaWall} />
      <mesh geometry={road} material={M.asphalt} receiveShadow />
      <mesh geometry={centre} material={M.line} />
    </group>
  )
}

function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color(HEX.navy) },
          mid: { value: new THREE.Color('#1B2550') },
          dusk: { value: new THREE.Color(HEX.coral) },
          sunDir: { value: new THREE.Vector3(-1, 0.05, 0.25).normalize() },
        },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 dusk; uniform vec3 sunDir; varying vec3 vDir;
          void main(){
            float h = clamp(vDir.y, -0.2, 1.0);
            vec3 c = mix(mid, top, smoothstep(0.0, 0.55, h));
            float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 6.0);
            float band = exp(-abs(h - 0.02) * 14.0);
            c = mix(c, dusk, clamp(band * (0.35 + sun * 0.9), 0.0, 0.85));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    []
  )
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[120, 32, 16]} />
    </mesh>
  )
}

const LABELS = [
  { id: 'bench', n: '01', name: 'Workbench', meta: 'LAT 42.37 / LON -72.52', at: [-7.6, 3.6, -11.6] },
  { id: 'echo', n: '02', name: 'EchoSafe', meta: 'SHAPE TBC', at: [-1.9, 2.2, -10.6] },
  { id: 'tunnel', n: '03', name: 'Tunnel', meta: 'FLOODLIGHTS ON', at: [13, 3.7, -4.8], left: true },
  { id: 'garage', n: '04', name: 'Garage', meta: 'SINGLE CYL / 350', at: [5, 3.6, -11.4] },
  { id: 'cafe', n: '05', name: 'Cafe', meta: 'LAT 19.22 / LON 72.98', at: [-16.2, 3.4, -2] },
  { id: 'pits', n: '06', name: 'Pit stops', meta: '5 PROJECTS', at: [0, 2.6, -0.6] },
]

function Label({ n, name, meta, at, left }) {
  return (
    <Html position={at} zIndexRange={[10, 0]} wrapperClass="w-label" style={{ pointerEvents: 'none' }}>
      <div className="relative -translate-x-px">
        <span className="absolute left-0 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-volt ring-2 ring-volt/30" />
        <span className={`absolute left-0 top-0 h-px w-8 bg-volt/80 ${left ? 'origin-left rotate-[215deg]' : 'origin-left -rotate-[35deg]'}`} />
        <div className={`absolute top-[-34px] whitespace-nowrap font-mono text-[10px] uppercase leading-[1.35] tracking-[0.14em] text-flood ${left ? 'right-[26px] text-right' : 'left-[26px]'}`}>
          <span className="text-volt-lit">{n}</span> {name}
          <br />
          <span className="text-flood/55">{meta}</span>
        </div>
      </div>
    </Html>
  )
}

export function Scene({ labels, fx, onSelect, partLabels = true }) {
  const M = mats()
  return (
    <>
      <Sky />
      <fog attach="fog" args={[HEX.navy, 45, 95]} />
      <hemisphereLight args={['#4A5CA0', '#0E1018', 1.1]} />
      {/* reflections only: a dusk strip on the western horizon and a faint navy dome */}
      <Environment resolution={128} environmentIntensity={0.55}>
        <Lightformer form="rect" color={HEX.coral} intensity={2.2} position={[-60, 3, 0]} rotation={[0, Math.PI / 2, 0]} scale={[90, 6, 1]} />
        <Lightformer form="rect" color="#3A4A86" intensity={0.8} position={[0, 40, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[120, 120, 1]} />
        <Lightformer form="circle" color={HEX.flood} intensity={3} position={[30, 12, -4]} rotation={[0, -Math.PI / 2, 0]} scale={8} />
      </Environment>
      {/* moonlight: the one hard key light, low and from the west, for long shadows */}
      <directionalLight
        position={[-24, 14, 10]}
        color="#B9C8FF"
        intensity={1.3}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-24}
        shadow-camera-right={24}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-bias={-0.0004}
      />
      <Island />
      <Workshop position={[-7.2, 0, -11.4]} />
      <EchoSafeExploded position={[-1.9, 0, -10.6]} fx={fx} labels={partLabels} />
      <Garage position={[5, 0, -11.6]} fx={fx} />
      <Tunnel position={[13, 0, -3]} />
      <Floodlight position={[16.8, 0, -7.6]} aim={[13, 0, -6]} />
      <Floodlight position={[16.8, 0, 1.6]} aim={[13, 0, 0]} />
      <Ball p={[11.4, 0.22, 0.9]} />
      <Cafe position={[-16.6, 0, -2.6]} rotation={[0, Math.PI / 2, 0]} />
      <PitStops position={[0, 0, 0.5]} onSelect={onSelect} />
      {/* Massachusetts pines by the workshop, coconut palms by the cafe */}
      {[
        [-12, -12, 1.1],
        [-14.5, -11, 0.9],
        [-17.5, -9.5, 1.2],
        [0.4, -13.2, 0.8],
        [-6, -4.5, 0.9],
        [7.5, -4, 1],
        [2, -5, 0.7],
        [10.5, -12, 1.1],
        [17.5, -11, 1],
      ].map(([x, z, s], i) => (
        <Pine key={i} p={[x, 0, z]} s={s} />
      ))}
      {[
        [-18, 2.8, 1, 0.25],
        [-15.2, 3.5, 0.85, -0.2],
        [-18.4, -6.5, 0.9, 0.15],
      ].map(([x, z, s, l], i) => (
        <Palm key={i} p={[x, 0, z]} s={s} lean={l} />
      ))}
      {[
        [-9, -9.9],
        [9, -9.9],
        [-5.5, 4.0],
        [5.5, 4.0],
        [14.3, -7.5],
      ].map(([x, z], i) => (
        <StreetLamp key={i} p={[x, 0, z]} />
      ))}
      <Spot position={[-5.5, 2.7, 4]} target={[-5.5, 0, 3]} color="#FFCF8A" intensity={6} distance={6} angle={0.9} penumbra={0.8} decay={1.5} />
      <Spot position={[5.5, 2.7, 4]} target={[5.5, 0, 3]} color="#FFCF8A" intensity={6} distance={6} angle={0.9} penumbra={0.8} decay={1.5} />
      {labels && LABELS.map((l) => <Label key={l.id} {...l} />)}
      {M && null}
    </>
  )
}

export default function NightWorld({ labels = true, className = '', narrow = false }) {
  return (
    <Canvas
      className={className}
      shadows="percentage"
      dpr={[1, 1.75]}
      frameloop="demand"
      camera={{ position: narrow ? [7, 20, 19] : [19, 17, 29], fov: narrow ? 42 : 29, near: 1, far: 400 }}
      onCreated={({ camera, gl }) => {
        if (narrow) camera.lookAt(-1.5, -0.5, -6.5)
        else camera.lookAt(-0.8, -1.2, -4.2)
        gl.toneMappingExposure = 1.45
      }}
      gl={{ antialias: true }}
    >
      <Scene labels={labels} partLabels={false} />
    </Canvas>
  )
}
