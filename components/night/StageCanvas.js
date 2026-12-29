// The live stage: the Night Ride Lab world with a camera that follows scroll between stops.
// Loaded with next/dynamic (ssr: false) after first paint. Renders on demand only: a frame is
// drawn when scroll, pointer or the camera's own easing asks for one, so an idle stage costs nothing.

import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Scene } from './World'
import { STOPS } from '../../lib/stops'
import { openCase } from '../../lib/caseStudies'

const DWELL = 0.18 // default share of each leg the camera stays parked at either end

const ECHO = STOPS.findIndex((s) => s.id === 'echosafe')

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

function poses(narrow) {
  return STOPS.map((s, i) => {
    if (narrow && s.narrow) return { ...s.cam, ...s.narrow, fov: 42 }
    const pos = narrow
      ? s.cam.pos.map((v, k) => s.cam.target[k] + (v - s.cam.target[k]) * 1.5)
      : s.cam.pos
    return { ...s.cam, pos, fov: i === 0 ? (narrow ? 42 : 29) : narrow ? 52 : 40 }
  })
}

function CameraRig({ drive, narrow, fx }) {
  const { camera, invalidate, size } = useThree()
  const P = useMemo(() => poses(narrow), [narrow])
  const st = useRef({ c: drive.current.target, px: 0, py: 0 })
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), t: new THREE.Vector3(), u: new THREE.Vector3() }), [])

  useEffect(() => {
    drive.current.invalidate = invalidate
    invalidate()
    return () => {
      drive.current.invalidate = null
    }
  }, [drive, invalidate])

  useFrame((_, dt) => {
    const d = drive.current
    const s = st.current
    const step = Math.min(dt, 0.05)
    const goal = d.reduced ? Math.round(d.target) : d.target
    const k = d.reduced ? 1 : 1 - Math.exp(-step * 3.4) // heavy-bike inertia
    s.c += (goal - s.c) * k
    if (Math.abs(goal - s.c) < 1e-4) s.c = goal
    const kp = d.reduced ? 1 : 1 - Math.exp(-step * 2.5)
    s.px += (d.px - s.px) * kp
    s.py += (d.py - s.py) * kp

    const last = P.length - 1
    const c = Math.min(Math.max(s.c, 0), last)
    const i = Math.min(Math.floor(c), last - 1)
    const A = P[i]
    const B = P[i + 1]
    const d0 = A.dwell ?? DWELL
    const d1 = B.dwell ?? DWELL
    const raw = Math.min(Math.max((c - i - d0) / (1 - d0 - d1), 0), 1)
    const e = easeInOut(raw)
    // EchoSafe opens up as the camera arrives
    fx.explode = Math.min(Math.max(1.6 - Math.abs(c - ECHO) * 2.2, 0), 1)
    v.a.fromArray(A.pos).lerp(v.b.fromArray(B.pos), e)
    v.a.y += Math.sin(Math.PI * e) * (A.lift || 0)
    v.t.fromArray(A.target).lerp(v.u.fromArray(B.target), e)
    // subtle parallax lean, scaled by how far the camera is from what it looks at
    const reach = v.a.distanceTo(v.t) * 0.02
    v.a.x += s.px * reach
    v.a.y += s.py * reach * 0.6
    camera.position.copy(v.a)
    camera.lookAt(v.t)
    const fov = A.fov + (B.fov - A.fov) * e
    // close-ups leave room for the stop card: subject sits right of it (desktop) or above it (phone)
    const frame = (i === 0 ? 0 : 1) * (1 - e) + (i + 1 === 0 ? 0 : 1) * e
    const ox = narrow ? 0 : -size.width * 0.17 * frame
    const oy = narrow ? size.height * 0.24 * frame : 0
    if (Math.abs(camera.fov - fov) > 1e-3 || Math.abs((camera.view ? camera.view.offsetX : 0) - ox) > 0.5 || Math.abs((camera.view ? camera.view.offsetY : 0) - oy) > 0.5) {
      camera.fov = fov
      camera.setViewOffset(size.width, size.height, ox, oy, size.width, size.height)
      camera.updateProjectionMatrix()
    }
    d.onPose && d.onPose(c)

    const moving = Math.abs(goal - s.c) > 1e-4 || Math.abs(d.px - s.px) > 1e-3 || Math.abs(d.py - s.py) > 1e-3
    if (moving) invalidate()
  })
  return null
}

export default function StageCanvas({ drive, narrow, labels }) {
  const fx = useMemo(() => ({ explode: 0 }), [])
  return (
    <Canvas
      className="!absolute inset-0"
      shadows="percentage"
      dpr={narrow ? [1, 1.5] : [1, 1.75]}
      frameloop="demand"
      camera={{ position: [19, 17, 29], fov: 29, near: 0.3, far: 400 }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.45
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      aria-hidden="true"
    >
      <Scene labels={labels} fx={fx} onSelect={openCase} partLabels />
      <CameraRig drive={drive} narrow={narrow} fx={fx} />
    </Canvas>
  )
}
