// What the rear-view mirror shows: the road already ridden, with a milestone for each role. It is a
// small scene of its own, drawn onto the mirror's glass only while Experience is open. Going further
// back rides toward the next stone.

import { useEffect, useMemo, useRef } from 'react'
import { createPortal, useFrame } from '@react-three/fiber'
import { useFBO } from '@react-three/drei'
import * as THREE from 'three'
import { experiences } from '../../lib/experience'
import { MIRROR, none, paintTexture } from './kit'

const GAP = 13 // metres between stones
const NEAR = 2.75 // where the current one stands
const DASH = 6

function drawSky(g, w, h) {
  const s = g.createLinearGradient(0, 0, 0, h * 0.62)
  s.addColorStop(0, '#1B2145')
  s.addColorStop(0.45, '#5A4A72')
  s.addColorStop(0.75, '#C77A6A')
  s.addColorStop(1, '#F2B27A')
  g.fillStyle = s
  g.fillRect(0, 0, w, h)
  const hill = (base, amp, col, k) => {
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 4) g.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x * 0.009 * k + k)) - amp * 0.35 * Math.sin(x * 0.023 * k))
    g.lineTo(w, h)
    g.fillStyle = col
    g.fill()
  }
  hill(h * 0.6, 34, '#4B3A58', 1)
  hill(h * 0.62, 20, '#221E33', 1.7)
}

// An Indian-style milestone: yellow cap with the year, white body with the place.
function drawStone(e, family) {
  const year = (/\d{4}/.exec(e.period) || [''])[0]
  const name = e.company.split(/[,(]/)[0].trim()
  return (g, w, h) => {
    g.fillStyle = '#EDE8DA'
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#E9B23C'
    g.fillRect(0, 0, w, h * 0.4)
    g.fillStyle = '#17181B'
    g.fillRect(0, h * 0.4, w, h * 0.012)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = `700 ${w * 0.3}px ${family}`
    g.fillText(year, w / 2, h * 0.25)
    // the name, as large as fits in the body
    let size = w * 0.15
    let lines = []
    for (; size > w * 0.06; size -= 2) {
      g.font = `600 ${size}px ${family}`
      lines = ['']
      name.split(' ').forEach((word) => {
        const next = `${lines[lines.length - 1]} ${word}`.trim()
        if (g.measureText(next).width > w * 0.84 && lines[lines.length - 1]) lines.push(word)
        else lines[lines.length - 1] = next
      })
      if (lines.length * size * 1.12 < h * 0.38 && lines.every((l) => g.measureText(l).width <= w * 0.86)) break
    }
    lines.forEach((l, i) => g.fillText(l, w / 2, h * 0.65 + (i - (lines.length - 1) / 2) * size * 1.12))
    // weather
    const d = g.createLinearGradient(0, h * 0.7, 0, h)
    d.addColorStop(0, 'rgba(60,48,36,0)')
    d.addColorStop(1, 'rgba(60,48,36,0.5)')
    g.fillStyle = d
    g.fillRect(0, h * 0.7, w, h * 0.3)
  }
}

function stoneShape() {
  const s = new THREE.Shape()
  s.moveTo(-0.45, 0)
  s.lineTo(-0.45, 0.78)
  s.absarc(0, 0.78, 0.45, Math.PI, 0, true)
  s.lineTo(0.45, 0)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 24 })
  const { position, uv } = g.attributes
  for (let i = 0; i < position.count; i += 1) uv.setXY(i, position.getX(i) / 0.94 + 0.5, position.getY(i) / 1.25)
  return g
}

export default function Mirror({ open, role, still }) {
  const fbo = useFBO(1024, 1024, { samples: 4 })
  const world = useMemo(() => {
    const s = new THREE.Scene()
    s.background = new THREE.Color('#F0B07A')
    s.fog = new THREE.Fog('#8A5F62', 9, 75)
    return s
  }, [])
  const eye = useMemo(() => {
    const c = new THREE.PerspectiveCamera(42, 1, 0.1, 200)
    c.position.set(0, 1.12, 0)
    c.lookAt(0.2, 0.86, -3)
    return c
  }, [])
  const tex = useMemo(() => {
    const family = getComputedStyle(document.getElementById('app-root') || document.body).fontFamily
    return {
      sky: paintTexture(1024, 512, drawSky),
      stones: experiences.map((e) => paintTexture(512, 700, drawStone(e, family))),
      etched: paintTexture(1024, 160, (g, w) => {
        g.fillStyle = 'rgba(255,255,255,0.82)'
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.font = `600 46px ${family}`
        g.fillText('EXPERIENCES IN MIRROR ARE', w / 2, 48)
        g.fillText('CLOSER THAN THEY APPEAR', w / 2, 108)
      }),
    }
  }, [])
  const geo = useMemo(stoneShape, [])
  useEffect(() => () => {
    tex.sky.dispose()
    tex.etched.dispose()
    tex.stones.forEach((t) => t.dispose())
    geo.dispose()
  }, [tex, geo])

  const glass = useRef(null)
  const road = useRef(null)
  const dashes = useRef(null)
  const ridden = useRef(role * GAP)
  const pose = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.copy(MIRROR.at)
    o.up.copy(MIRROR.up)
    o.lookAt(MIRROR.at.clone().add(MIRROR.facing))
    return o
  }, [])

  useFrame(({ gl }, dt) => {
    const m = glass.current
    if (!m) return
    const want = open ? 1 : 0
    m.material.opacity = still ? want : THREE.MathUtils.damp(m.material.opacity, want, 4, Math.min(dt, 0.05))
    m.visible = m.material.opacity > 0.01
    if (!m.visible) {
      ridden.current = role * GAP
      return
    }
    ridden.current = still ? role * GAP : THREE.MathUtils.damp(ridden.current, role * GAP, 3.2, Math.min(dt, 0.05))
    road.current.position.z = ridden.current
    dashes.current.position.z = ridden.current % DASH
    const before = gl.getRenderTarget()
    gl.setRenderTarget(fbo)
    gl.render(world, eye)
    gl.setRenderTarget(before)
  })

  return (
    <>
      {createPortal(
        <>
          <hemisphereLight args={['#C9B4D6', '#3A2E2A', 1.5]} />
          <directionalLight position={[-3, 3, 4]} intensity={2.1} color="#FFD7AE" />
          {/* the bike's own tail lamp, on whatever is closest behind */}
          <pointLight position={[-0.4, 0.7, -1.2]} intensity={1.6} distance={7} color="#FF5A3C" />
          <mesh position={[0, 17, -110]}>
            <planeGeometry args={[190, 95]} />
            <meshBasicMaterial map={tex.sky} fog={false} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, -60]}>
            <planeGeometry args={[240, 130]} />
            <meshStandardMaterial color="#3A3A2C" roughness={1} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[-2.9, 0, -60]}>
            <planeGeometry args={[5.4, 130]} />
            <meshStandardMaterial color="#34343C" roughness={0.9} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[-0.42, 0.005, -60]}>
            <planeGeometry args={[0.1, 130]} />
            <meshStandardMaterial color="#D8D2C2" />
          </mesh>
          <group ref={dashes}>
            {Array.from({ length: 16 }, (_, i) => (
              <mesh key={i} rotation-x={-Math.PI / 2} position={[-2.9, 0.005, 3 - i * DASH]}>
                <planeGeometry args={[0.12, 2.8]} />
                <meshStandardMaterial color="#D8D2C2" />
              </mesh>
            ))}
          </group>
          {/* etched on the glass, so it is fixed to the eye and not to the road */}
          <primitive object={eye}>
            <mesh position={[0, 0.255, -1]} renderOrder={5}>
              <planeGeometry args={[0.46, 0.072]} />
              <meshBasicMaterial map={tex.etched} transparent depthTest={false} depthWrite={false} fog={false} />
            </mesh>
          </primitive>
          <group ref={road}>
            {experiences.map((e, i) => (
              <group key={e.company + e.period} position={[0.36, 0, -NEAR - 0.2 - i * GAP]} rotation-y={-0.1}>
                <mesh geometry={geo}>
                  <meshStandardMaterial attach="material-0" map={tex.stones[i]} roughness={0.85} />
                  <meshStandardMaterial attach="material-1" color="#B9B2A2" roughness={0.9} />
                </mesh>
              </group>
            ))}
          </group>
        </>,
        world,
      )}
      <mesh ref={glass} position={pose.position} quaternion={pose.quaternion} visible={false} raycast={none}>
        <circleGeometry args={[MIRROR.radius, 64]} />
        <meshBasicMaterial map={fbo.texture} transparent opacity={0} toneMapped={false} />
      </mesh>
    </>
  )
}
