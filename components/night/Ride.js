// Ride mode (optional). The bike rolls out of the garage onto the loop road. It is on rails: it
// can only follow the road, the steering only moves it across the lane, and the throttle eases in
// and out like a heavy single-cylinder bike. Near a stop, the HTML overlay offers Enter to open it.
// Input arrives in drive.current.ride (set by Journey from keyboard or the touch joystick).

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { loopPoints } from './World'
import { makeBike } from './kit'
import { PIT_IDS } from '../../lib/caseStudies'

const VMAX = 7.5 // m/s, toy scale
const VREV = -1.2

// where each stop sits beside the road (x, z); pit signs one by one
export const RIDE_POINTS = [
  { key: 'bench', at: [-7.2, -8.5] },
  { key: 'echosafe', at: [-1.9, -8.5] },
  { key: 'garage', at: [5, -8.5] },
  { key: 'tunnel', at: [13, -3] },
  ...PIT_IDS.map((id, i) => ({ key: `pit:${id}`, at: [(i - 2) * 3.4, 3] })),
  { key: 'cafe', at: [-13, -2.6] },
]
const ECHO_AT = new THREE.Vector2(-1.9, -8.5)

export default function RideRig({ drive, fx }) {
  const { camera, invalidate, size } = useThree()
  const bike = useMemo(() => {
    const b = makeBike()
    b.visible = false
    return b
  }, [])
  const curve = useMemo(() => new THREE.CatmullRomCurve3(loopPoints(0.5), true, 'centripetal'), [])
  const L = useMemo(() => curve.getLength(), [curve])
  // start at the garage, on the north straight
  const s0 = useMemo(() => {
    let best = 0
    let bd = Infinity
    for (let i = 0; i < 400; i++) {
      const p = curve.getPointAt(i / 400)
      const d = (p.x - 5) ** 2 + (p.z + 8.5) ** 2
      if (d < bd) {
        bd = d
        best = i / 400
      }
    }
    return best * L
  }, [curve, L])
  const st = useRef({ on: false, s: 0, v: 0, lat: 0, lean: 0, near: null })
  const v = useMemo(() => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), t2: new THREE.Vector3(), r: new THREE.Vector3(), cam: new THREE.Vector3(), look: new THREE.Vector3(), want: new THREE.Vector3(), wl: new THREE.Vector3() }), [])

  useEffect(() => () => (document.body.style.cursor = ''), [])

  useFrame((_, dt) => {
    const R = drive.current.ride
    const S = st.current
    const on = Boolean(R && R.on)
    if (on !== S.on) {
      S.on = on
      bike.visible = on
      fx.riding = on
      if (on) {
        S.s = s0
        S.v = 0
        S.lat = 0.35
        S.lean = 0
        S.near = null
        S.fresh = true
      }
      invalidate()
    }
    if (!on) return
    const step = Math.min(dt, 0.05)

    // throttle and brake, heavy: speed eases toward the target instead of jumping
    const thr = R.throttle
    const target = thr > 0 ? thr * VMAX : thr < 0 ? (S.v > 0.3 ? 0 : -thr * VREV) : 0
    const k = thr > 0 ? 1.1 : thr < 0 ? 2.6 : 0.55 // accelerate, brake hard, coast long
    S.v += (target - S.v) * (1 - Math.exp(-step * k))
    if (Math.abs(S.v) < 0.01 && thr === 0) S.v = 0
    S.s = (((S.s + S.v * step) % L) + L) % L

    // steering only moves the bike across its lane, more easily when it is rolling
    const grip = Math.min(1, Math.abs(S.v) / 2) * 0.9 + 0.1
    const latGoal = THREE.MathUtils.clamp(S.lat + R.steer * 2.2 * grip * step, -0.8, 0.8)
    const latVel = (latGoal - S.lat) / step
    S.lat = latGoal

    const u = S.s / L
    curve.getPointAt(u, v.p)
    curve.getTangentAt(u, v.t)
    curve.getTangentAt((u + 0.01) % 1, v.t2)
    const turn = v.t.x * v.t2.z - v.t.z * v.t2.x // + = turning right (clockwise)
    v.r.set(-v.t.z, 0, v.t.x)
    v.p.addScaledVector(v.r, S.lat)

    const leanGoal = THREE.MathUtils.clamp(-turn * S.v * S.v * 0.9 - latVel * 0.12, -0.5, 0.5)
    S.lean += (leanGoal - S.lean) * (1 - Math.exp(-step * 4))
    bike.position.copy(v.p)
    bike.rotation.set(0, Math.atan2(-v.t.x, -v.t.z), 0, 'YXZ')
    bike.rotateZ(S.lean)
    bike.updateMatrixWorld()

    // chase camera: behind and above, easing after the bike; widens a little with speed
    v.want.copy(v.p).addScaledVector(v.t, -4.4)
    v.want.y += 2.1
    v.wl.copy(v.p).addScaledVector(v.t, 3)
    v.wl.y += 0.7
    const kc = S.fresh ? 1 : 1 - Math.exp(-step * 3)
    S.fresh = false
    v.cam.copy(camera.position).lerp(v.want, kc)
    camera.position.copy(v.cam)
    v.look.lerp(v.wl, kc === 1 ? 1 : 1 - Math.exp(-step * 5))
    camera.lookAt(v.look)
    const fov = 54 + Math.abs(S.v) * 1.1
    camera.fov = fov
    camera.setViewOffset(size.width, size.height, 0, 0, size.width, size.height)
    camera.updateProjectionMatrix()

    // EchoSafe opens when you ride past it
    const de = Math.hypot(v.p.x - ECHO_AT.x, v.p.z - ECHO_AT.y)
    fx.explode = THREE.MathUtils.clamp((4.5 - de) / 2, 0, 1)

    // nearest stop within reach
    let near = null
    let nd = 2.4
    for (const pt of RIDE_POINTS) {
      const d = Math.hypot(v.p.x - pt.at[0], v.p.z - pt.at[1])
      if (d < nd) {
        nd = d
        near = pt.key
      }
    }
    if (near !== S.near) {
      S.near = near
      R.onNear && R.onNear(near)
    }
    if (R.onSpeed) R.onSpeed(S.v / VMAX)
    invalidate()
  })

  return <primitive object={bike} />
}
