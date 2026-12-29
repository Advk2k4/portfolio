// The places along the Night Ride Lab road. Each is a small hand-placed group of primitives.
// Positions are in world units (about 1 unit = 1 metre at the miniature's scale).

import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mats, glowTexture, canvasTexture, makeBike } from './kit'
import { HEX } from './palette'
import { projects } from '../../lib/projects'

export function Box({ p, s, m, r, cast = true, receive = true }) {
  return (
    <mesh position={p} rotation={r} castShadow={cast} receiveShadow={receive} material={m}>
      <boxGeometry args={s} />
    </mesh>
  )
}

export function Cyl({ p, args, m, r, cast = true }) {
  return (
    <mesh position={p} rotation={r} castShadow={cast} receiveShadow material={m}>
      <cylinderGeometry args={args} />
    </mesh>
  )
}

export function Glow({ p, color = HEX.flood, size = 1, opacity = 0.9 }) {
  return (
    <sprite position={p} scale={[size, size, size]}>
      <spriteMaterial map={glowTexture()} color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </sprite>
  )
}


// A spotlight whose target lives in the scene (R3F does not add spotlight targets on its own).
export function Spot({ position, target, ...props }) {
  const light = useRef()
  const aim = useRef()
  useLayoutEffect(() => {
    light.current.target = aim.current
  }, [])
  return (
    <>
      <spotLight ref={light} position={position} {...props} />
      <object3D ref={aim} position={target} />
    </>
  )
}

const mono = '600 28px ui-monospace, "Geist Mono", monospace'

// ---------------------------------------------------------------- 1. the workbench
export function Workshop({ position = [0, 0, 0] }) {
  const M = mats()
  const scope = useMemo(
    () =>
      canvasTexture(256, 160, (g, w, h) => {
        g.fillStyle = '#05070D'
        g.fillRect(0, 0, w, h)
        g.strokeStyle = 'rgba(157,184,255,0.18)'
        g.lineWidth = 1
        for (let x = 0; x <= w; x += 32) g.strokeRect(x, 0, 0, h)
        for (let y = 0; y <= h; y += 32) g.strokeRect(0, y, w, 0)
        g.strokeStyle = HEX.volt
        g.lineWidth = 3
        g.shadowColor = HEX.volt
        g.shadowBlur = 8
        g.beginPath()
        for (let x = 0; x <= w; x++) {
          const t = x / w
          const y = h / 2 - Math.sin(t * Math.PI * 6) * 34 * Math.exp(-t * 1.2)
          x ? g.lineTo(x, y) : g.moveTo(x, y)
        }
        g.stroke()
      }),
    []
  )
  const monitor = useMemo(
    () =>
      canvasTexture(512, 320, (g, w, h) => {
        g.fillStyle = '#F7F5EF'
        g.fillRect(0, 0, w, h)
        g.fillStyle = HEX.shack
        g.font = '700 30px Georgia, serif'
        g.fillText('Selected work', 28, 50)
        g.font = mono.replace('28px', '17px')
        const list = ['EchoSafe', ...projects.slice(0, 7).map((p) => p.title)]
        list.forEach((t, i) => {
          g.fillStyle = i === 0 ? '#1D5EFF' : '#3A3A3F'
          g.fillText(`${String(i + 1).padStart(2, '0')}  ${t}`, 28, 92 + i * 28)
        })
        g.fillStyle = HEX.volt
        g.fillRect(28, 64, 70, 3)
      }),
    []
  )
  return (
    <group position={position}>
      {/* floor, back and side walls; roof left off so the diorama can be seen into */}
      <Box p={[0, 0.05, 0]} s={[7, 0.1, 3.6]} m={M.woodDark} />
      <Box p={[0, 1.6, -1.75]} s={[7, 3.2, 0.12]} m={M.wall} />
      <Box p={[-3.45, 1.6, 0]} s={[0.12, 3.2, 3.6]} m={M.wall} />
      <Box p={[3.45, 1.6, 0]} s={[0.12, 3.2, 3.6]} m={M.wall} />
      {/* cold blue Massachusetts window on the left wall */}
      <mesh position={[-3.38, 1.9, -0.3]} rotation={[0, Math.PI / 2, 0]} material={M.coldWindow}>
        <planeGeometry args={[1.2, 1]} />
      </mesh>
      <Glow p={[-3.1, 1.9, -0.3]} color="#7FA2FF" size={1.8} opacity={0.35} />
      {/* bench */}
      <Box p={[-0.6, 1.0, -1.1]} s={[4.4, 0.12, 1.1]} m={M.wood} />
      {[-2.6, 1.4].map((x) => (
        <Box key={x} p={[x, 0.5, -1.1]} s={[0.1, 1, 0.9]} m={M.woodDark} />
      ))}
      {/* green cutting mat with a PCB */}
      <Box p={[-0.9, 1.07, -1.0]} s={[1.4, 0.02, 0.8]} m={M.mat} />
      <Box p={[-0.9, 1.1, -1.0]} s={[0.7, 0.03, 0.45]} m={M.pcb} />
      {[
        [-1.1, -1.05],
        [-0.8, -0.92],
        [-0.65, -1.12],
      ].map(([x, z], i) => (
        <Box key={i} p={[x, 1.14, z]} s={[0.12, 0.05, 0.1]} m={M.plastic} />
      ))}
      {/* oscilloscope */}
      <Box p={[1.0, 1.35, -1.35]} s={[0.9, 0.58, 0.5]} m={M.plasticLight} />
      <mesh position={[0.92, 1.37, -1.098]}>
        <planeGeometry args={[0.6, 0.38]} />
        <meshBasicMaterial map={scope} toneMapped={false} />
      </mesh>
      {/* soldering station */}
      <Box p={[-2.2, 1.18, -1.2]} s={[0.5, 0.24, 0.4]} m={M.plastic} />
      <Cyl p={[-1.85, 1.25, -1.0]} args={[0.06, 0.08, 0.2, 10]} m={M.metal} />
      {/* ESP32 dev board with a tiny glowing display */}
      <Box p={[0.15, 1.09, -0.85]} s={[0.4, 0.03, 0.18]} m={M.pcb} />
      <mesh position={[0.15, 1.11, -0.85]} rotation={[-Math.PI / 2, 0, 0]} material={M.coldWindow}>
        <planeGeometry args={[0.14, 0.08]} />
      </mesh>
      {/* notebook */}
      <Box p={[-1.9, 1.08, -0.75]} s={[0.5, 0.03, 0.36]} m={M.paper} r={[0, 0.2, 0]} />
      {/* monitor with the project list (Henry Heffernan nod) */}
      <Box p={[-0.2, 1.75, -1.5]} s={[1.5, 0.95, 0.08]} m={M.black} />
      <mesh position={[-0.2, 1.75, -1.455]}>
        <planeGeometry args={[1.4, 0.86]} />
        <meshBasicMaterial map={monitor} toneMapped={false} />
      </mesh>
      <Cyl p={[-0.2, 1.17, -1.5]} args={[0.04, 0.04, 0.3, 8]} m={M.black} />
      {/* component drawers on the wall */}
      <group position={[2.6, 1.95, -1.55]}>
        <Box p={[0, 0, 0]} s={[1.2, 1.1, 0.3]} m={M.plasticLight} />
        {Array.from({ length: 12 }, (_, i) => (
          <Box key={i} p={[-0.4 + (i % 3) * 0.4, 0.38 - Math.floor(i / 3) * 0.25, 0.16]} s={[0.32, 0.18, 0.03]} m={i % 5 === 2 ? M.mat : M.plastic} />
        ))}
      </group>
      {/* bench lamp: arm and head, warm pool of light */}
      <Cyl p={[-1.4, 1.5, -1.45]} args={[0.03, 0.03, 0.9, 6]} m={M.black} r={[0.4, 0, 0]} />
      <Cyl p={[-1.3, 1.95, -1.15]} args={[0.06, 0.22, 0.25, 16, 1, true]} m={M.black} r={[0.5, 0, 0]} />
      <Glow p={[-1.3, 1.82, -1.05]} color="#FFC37A" size={1.3} />
      <Spot position={[-1.3, 1.9, -1.1]} target={[-0.9, 1, -0.9]} color="#FFB868" intensity={18} distance={7} angle={0.95} penumbra={0.7} decay={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005} />
      <pointLight position={[0, 2.6, 0.6]} color="#FFB868" intensity={3} distance={7} decay={1.5} />
    </group>
  )
}

// ---------------------------------------------------------------- 2. EchoSafe, under a cloth until its real shape is confirmed
export function EchoSafeStand({ position = [0, 0, 0] }) {
  const M = mats()
  return (
    <group position={position}>
      <Cyl p={[0, 0.5, 0]} args={[0.45, 0.55, 1, 24]} m={M.black} />
      <Cyl p={[0, 1.02, 0]} args={[0.5, 0.5, 0.04, 24]} m={M.gold} />
      <mesh position={[0, 1.35, 0]} castShadow material={M.concrete}>
        <sphereGeometry args={[0.42, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow material={M.concrete}>
        <cylinderGeometry args={[0.34, 0.5, 0.32, 24, 1, true]} />
      </mesh>
      <Spot position={[0, 3.2, 0.6]} target={[0, 1.2, 0]} color={HEX.flood} intensity={14} distance={5} angle={0.45} penumbra={0.5} decay={1.4} />
    </group>
  )
}

// ---------------------------------------------------------------- 3. the stadium tunnel
export function Tunnel({ position = [0, 0, 0], length = 4.6 }) {
  const M = mats()
  const geo = useMemo(() => {
    const W = 1.75
    const H = 1.7
    const s = new THREE.Shape()
    s.moveTo(-W - 0.6, 0)
    s.lineTo(-W - 0.6, H + 0.2)
    s.absarc(0, H + 0.2, W + 0.6, Math.PI, 0, true)
    s.lineTo(W + 0.6, 0)
    s.lineTo(W, 0)
    s.lineTo(W, H)
    s.absarc(0, H, W, 0, Math.PI, false)
    s.lineTo(-W, 0)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, curveSegments: 24 })
    g.translate(0, 0, -length / 2)
    return g
  }, [length])
  const trim = useMemo(() => new THREE.TorusGeometry(2.05, 0.06, 8, 40, Math.PI), [])
  return (
    <group position={position}>
      <mesh geometry={geo} material={M.concrete} castShadow receiveShadow />
      {[-length / 2 - 0.02, length / 2 + 0.02].map((z) => (
        <mesh key={z} geometry={trim} material={M.gold} position={[0, 1.8, z]} />
      ))}
      {/* light strip along the ceiling */}
      <Box p={[0, 3.38, 0]} s={[0.12, 0.05, length - 0.4]} m={M.floodLamp} cast={false} />
      <pointLight position={[0, 2.9, 0]} color={HEX.flood} intensity={6} distance={6} decay={1.5} />
    </group>
  )
}

export function Floodlight({ position, aim }) {
  const M = mats()
  return (
    <group position={position}>
      <Cyl p={[0, 3.5, 0]} args={[0.08, 0.12, 7, 8]} m={M.metal} />
      <Box p={[0, 7.1, 0]} s={[1.4, 0.8, 0.15]} m={M.black} />
      <Box p={[0, 7.1, 0.09]} s={[1.25, 0.65, 0.02]} m={M.floodLamp} cast={false} />
      <Glow p={[0, 7.1, 0.4]} size={4.5} opacity={0.75} />
      <Spot position={[0, 7, 0.3]} target={aim} color={HEX.flood} intensity={60} distance={22} angle={0.55} penumbra={0.6} decay={1.2} />
    </group>
  )
}

// ---------------------------------------------------------------- 4. the garage and the bike
export function Garage({ position = [0, 0, 0] }) {
  const M = mats()
  const bike = useMemo(() => makeBike(), [])
  const peg = useMemo(
    () =>
      canvasTexture(256, 128, (g, w, h) => {
        g.fillStyle = '#6A5843'
        g.fillRect(0, 0, w, h)
        g.fillStyle = 'rgba(0,0,0,0.45)'
        for (let x = 8; x < w; x += 16) for (let y = 8; y < h; y += 16) g.fillRect(x, y, 3, 3)
      }),
    []
  )
  return (
    <group position={position}>
      <Box p={[0, 0.05, 0]} s={[4.6, 0.1, 3.6]} m={M.kerb} />
      <Box p={[0, 1.5, -1.75]} s={[4.6, 3, 0.12]} m={M.wallWarm} />
      <Box p={[-2.25, 1.5, 0]} s={[0.12, 3, 3.6]} m={M.wallWarm} />
      <Box p={[2.25, 1.5, 0]} s={[0.12, 3, 3.6]} m={M.wallWarm} />
      <Box p={[0, 3.05, -0.3]} s={[4.7, 0.12, 3.0]} m={M.black} />
      {/* roller door, rolled up */}
      <Cyl p={[0, 2.85, 1.5]} args={[0.18, 0.18, 4.5, 12]} m={M.metal} r={[0, 0, Math.PI / 2]} />
      {/* pegboard with tools, and a wall clock */}
      <mesh position={[-0.9, 1.7, -1.68]}>
        <planeGeometry args={[2, 1]} />
        <meshStandardMaterial map={peg} roughness={0.9} />
      </mesh>
      {[-1.6, -1.2, -0.8, -0.35].map((x, i) => (
        <Box key={x} p={[x, 1.7 + (i % 2) * 0.1, -1.64]} s={[0.06, 0.45 - i * 0.05, 0.04]} m={M.metal} />
      ))}
      <mesh position={[1.2, 2.2, -1.68]}>
        <circleGeometry args={[0.28, 28]} />
        <meshStandardMaterial color={HEX.madrid} roughness={0.6} />
      </mesh>
      <Cyl p={[1.2, 2.2, -1.66]} args={[0.3, 0.3, 0.04, 28]} m={M.black} r={[Math.PI / 2, 0, 0]} />
      {/* the bike, parked facing out, helmet on the seat */}
      <primitive object={bike} position={[0.2, 0.1, 0.1]} rotation={[0, Math.PI - 0.35, 0]} />
      <mesh position={[0.08, 1.18, -0.08]} castShadow material={M.concrete}>
        <sphereGeometry args={[0.17, 20, 14]} />
      </mesh>
      {/* running shoes by the door */}
      {[-1.75, -1.5].map((x) => (
        <Box key={x} p={[x, 0.16, 1.3]} s={[0.16, 0.12, 0.34]} m={M.plasticLight} />
      ))}
      <pointLight position={[0, 2.6, -0.4]} color="#FFC98A" intensity={5} distance={6} decay={1.5} castShadow={false} />
      {/* headlamp: glow and a soft cone of light down the apron */}
      <Glow p={[0.42, 1.12, 0.75]} size={1.1} />
      <Spot position={[0.42, 1.1, 0.8]} target={[2.6, 0, 6.5]} color={HEX.flood} intensity={30} distance={12} angle={0.32} penumbra={0.5} decay={1.2} />
    </group>
  )
}

// ---------------------------------------------------------------- 5. the cafe and poetry corner
export function Cafe({ position = [0, 0, 0], rotation = [0, 0, 0] }) {
  const M = mats()
  const stripes = useMemo(
    () =>
      canvasTexture(128, 32, (g, w, h) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? HEX.madrid : HEX.coral
          g.fillRect((i * w) / 8, 0, w / 8, h)
        }
      }),
    []
  )
  return (
    <group position={position} rotation={rotation}>
      {/* building with a warm window */}
      <Box p={[0, 1.4, -1]} s={[4, 2.8, 2]} m={M.concrete} />
      <mesh position={[0, 1.3, 0.005]}>
        <planeGeometry args={[2.6, 1.3]} />
        <meshBasicMaterial color="#FFCF9E" toneMapped={false} />
      </mesh>
      <Glow p={[0, 1.3, 0.4]} color="#FFB48C" size={3.2} opacity={0.45} />
      {/* striped awning */}
      <mesh position={[0, 2.35, 0.55]} rotation={[0.45, 0, 0]} castShadow>
        <planeGeometry args={[3.6, 1.2]} />
        <meshStandardMaterial map={stripes} side={THREE.DoubleSide} roughness={0.85} />
      </mesh>
      {/* terrace table: marble top, cup with saucer, the poetry book */}
      <group position={[0.6, 0, 1.9]}>
        <Cyl p={[0, 0.38, 0]} args={[0.04, 0.12, 0.76, 10]} m={M.black} />
        <Cyl p={[0, 0.78, 0]} args={[0.45, 0.45, 0.04, 28]} m={M.marble} />
        <Cyl p={[-0.12, 0.81, 0.05]} args={[0.11, 0.11, 0.015, 20]} m={M.paper} />
        <Cyl p={[-0.12, 0.86, 0.05]} args={[0.05, 0.045, 0.09, 14]} m={M.paper} />
        <Box p={[0.16, 0.81, -0.06]} s={[0.26, 0.02, 0.2]} m={M.paper} r={[0, -0.3, 0]} />
        <Glow p={[-0.12, 1.05, 0.05]} color="#FFFFFF" size={0.35} opacity={0.25} />
        {[-0.8, 0.8].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <Box p={[0, 0.45, 0]} s={[0.4, 0.05, 0.4]} m={M.woodDark} />
            <Box p={[x > 0 ? 0.18 : -0.18, 0.72, 0]} s={[0.05, 0.5, 0.4]} m={M.woodDark} />
            {[-0.15, 0.15].map((z) => (
              <Box key={z} p={[0, 0.22, z]} s={[0.04, 0.44, 0.04]} m={M.black} />
            ))}
          </group>
        ))}
      </group>
      {/* string lights */}
      {Array.from({ length: 7 }, (_, i) => {
        const t = i / 6
        return <Glow key={i} p={[-1.8 + t * 3.6, 2.9 - Math.sin(t * Math.PI) * 0.35, 2.6]} color="#FFC79A" size={0.45} />
      })}
      <pointLight position={[0.6, 2.2, 2]} color="#FF9C7A" intensity={8} distance={6} decay={1.4} />
    </group>
  )
}

// ---------------------------------------------------------------- 6. project pit stops
const PIT_IDS = ['microvibe', 'tinytemp', 'digit', 'noc', 'foolingai']

export function PitStops({ position = [0, 0, 0], spacing = 3.4 }) {
  const M = mats()
  const items = PIT_IDS.map((id) => projects.find((p) => p.id === id)).filter(Boolean)
  const signs = useMemo(
    () =>
      items.map((p, i) =>
        canvasTexture(320, 180, (g, w, h) => {
          g.fillStyle = HEX.madrid
          g.fillRect(0, 0, w, h)
          g.fillStyle = HEX.bench
          g.fillRect(0, 0, w, 10)
          g.fillStyle = '#5C5A55'
          g.font = '600 20px ui-monospace, monospace'
          g.fillText(`PIT_0${i + 1}`, 18, 46)
          g.fillStyle = HEX.shack
          g.font = '700 30px Georgia, serif'
          const words = p.title.split(' ')
          let line = ''
          let y = 96
          for (const wd of words) {
            if (g.measureText(line + wd).width > w - 36) {
              g.fillText(line, 18, y)
              line = ''
              y += 36
            }
            line += wd + ' '
          }
          g.fillText(line, 18, y)
        })
      ),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  )
  return (
    <group position={position}>
      {items.map((p, i) => {
        const x = (i - (items.length - 1) / 2) * spacing
        return (
          <group key={p.id} position={[x, 0, 0]}>
            <Cyl p={[0, 0.7, 0]} args={[0.05, 0.05, 1.4, 8]} m={M.metal} />
            <mesh position={[0, 1.55, 0.03]} castShadow>
              <boxGeometry args={[1.5, 0.85, 0.05]} />
              <meshStandardMaterial attach="material-4" map={signs[i]} roughness={0.7} />
              <meshStandardMaterial attach="material-0" color={HEX.madrid} />
              <meshStandardMaterial attach="material-1" color={HEX.madrid} />
              <meshStandardMaterial attach="material-2" color={HEX.madrid} />
              <meshStandardMaterial attach="material-3" color={HEX.madrid} />
              <meshStandardMaterial attach="material-5" color={HEX.madrid} />
            </mesh>
            <Box p={[0.95, 0.2, 0.3]} s={[0.4, 0.4, 0.4]} m={i % 2 ? M.pcb : M.plasticLight} />
            <Glow p={[0, 2.3, 0.3]} color="#FFD9A0" size={0.6} opacity={0.6} />
          </group>
        )
      })}
    </group>
  )
}

// ---------------------------------------------------------------- scenery
export function Pine({ p, s = 1 }) {
  const M = mats()
  return (
    <group position={p} scale={s}>
      <Cyl p={[0, 0.5, 0]} args={[0.08, 0.12, 1, 6]} m={M.trunk} />
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 1.2 + i * 0.75, 0]} castShadow material={M.leaf}>
          <coneGeometry args={[1 - i * 0.25, 1.4, 8]} />
        </mesh>
      ))}
    </group>
  )
}

export function Palm({ p, s = 1, lean = 0.2 }) {
  const M = mats()
  return (
    <group position={p} scale={s} rotation={[0, 0, lean]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Cyl key={i} p={[i * 0.05, 0.4 + i * 0.75, 0]} args={[0.1 - i * 0.01, 0.12 - i * 0.01, 0.8, 7]} m={M.trunk} />
      ))}
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2
        return (
          <mesh key={i} position={[0.25 + Math.cos(a) * 0.6, 3.9, Math.sin(a) * 0.6]} rotation={[0, -a, -0.5]} castShadow material={M.palm}>
            <boxGeometry args={[1.4, 0.03, 0.32]} />
          </mesh>
        )
      })}
    </group>
  )
}

export function StreetLamp({ p }) {
  const M = mats()
  return (
    <group position={p}>
      <Cyl p={[0, 1.4, 0]} args={[0.04, 0.06, 2.8, 6]} m={M.black} />
      <Box p={[0, 2.85, 0]} s={[0.25, 0.12, 0.25]} m={M.warmLamp} cast={false} />
      <Glow p={[0, 2.8, 0]} color="#FFCF8A" size={1.3} opacity={0.7} />
    </group>
  )
}

export function Ball({ p }) {
  return (
    <mesh position={p} castShadow>
      <sphereGeometry args={[0.22, 24, 18]} />
      <meshStandardMaterial color={HEX.madrid} roughness={0.45} />
    </mesh>
  )
}
