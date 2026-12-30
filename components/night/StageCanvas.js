// The live stage: the Night Ride Lab world with a camera that follows scroll between stops.
// Loaded with next/dynamic (ssr: false) after first paint. Renders on demand only: a frame is
// drawn when scroll, pointer or the camera's own easing asks for one, so an idle stage costs nothing.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import * as THREE from 'three'
import { Scene } from './World'
import { STOPS } from '../../lib/stops'
import { openCase } from '../../lib/caseStudies'
import RideRig from './Ride'

const DWELL = 0.18 // default share of each leg the camera stays parked at either end

const ECHO = STOPS.findIndex((s) => s.id === 'echosafe')

// quadratic bezier through control point c
function bez(a, c, b, t, out) {
  const u = 1 - t
  return out.set(u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], u * u * a[2] + 2 * u * t * c[2] + t * t * b[2])
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

function poses(narrow) {
  return STOPS.map((s, i) => {
    if (narrow && s.narrow) return { ...s.cam, ...s.narrow, fov: 42 }
    // phones pull back for a wider view, except inside the tunnel, where there is no room
    const pos = narrow && !s.cam.via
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
    if (d.ride && d.ride.on) {
      s.back = true
      return
    }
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
    const via = B.via || A.via
    if (via) {
      // a curved leg through a waypoint (the tunnel mouth): look at the last subject, then ahead
      // along the road, then at the next subject
      bez(A.pos, via, B.pos, e, v.a)
      bez(A.pos, via, B.pos, Math.min(e + 0.1, 1), v.b)
      v.b.sub(v.a)
      if (v.b.lengthSq() < 1e-8) v.b.set(0, 0, 1)
      v.b.normalize().multiplyScalar(6).add(v.a) // the point ahead
      if (e < 0.3) v.t.fromArray(A.target).lerp(v.b, easeInOut(e / 0.3))
      else if (e > 0.7) v.t.copy(v.b).lerp(v.u.fromArray(B.target), easeInOut((e - 0.7) / 0.3))
      else v.t.copy(v.b)
    } else {
      v.a.fromArray(A.pos).lerp(v.b.fromArray(B.pos), e)
      v.a.y += Math.sin(Math.PI * e) * (A.lift || 0)
      v.t.fromArray(A.target).lerp(v.u.fromArray(B.target), e)
    }
    // subtle parallax lean, scaled by how far the camera is from what it looks at
    const reach = v.a.distanceTo(v.t) * 0.02
    v.a.x += s.px * reach
    v.a.y += s.py * reach * 0.6
    camera.position.copy(v.a)
    if (s.back) {
      // back from a ride: force the stop framing to be re-applied
      s.back = false
      camera.fov = 0
    }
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

// tells the loader the truth: the 3D code has arrived (step 2), then the first frame is on screen (3)
function FirstFrame({ onStep }) {
  const done = useRef(false)
  useFrame(() => {
    if (done.current) return
    done.current = true
    requestAnimationFrame(() => onStep && onStep(3))
  })
  return null
}

export default function StageCanvas({ drive, narrow, labels, onStep }) {
  const fx = useMemo(() => ({ explode: 0, riding: false }), [])
  // quality scaling: start sharp, drop the pixel ratio if the GPU cannot keep up
  const [dpr, setDpr] = useState(narrow ? 1.5 : 1.75)
  useEffect(() => {
    onStep && onStep(2)
  }, [onStep])
  return (
    <Canvas
      className="!absolute inset-0"
      shadows="percentage"
      dpr={dpr}
      frameloop="demand"
      camera={{ position: [19, 17, 29], fov: 29, near: 0.3, far: 400 }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.45
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      aria-hidden="true"
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} flipflops={2} onFallback={() => setDpr(1)} />
      <FirstFrame onStep={onStep} />
      <Scene labels={labels} fx={fx} onSelect={openCase} partLabels />
      <CameraRig drive={drive} narrow={narrow} fx={fx} />
      <RideRig drive={drive} fx={fx} />
    </Canvas>
  )
}
