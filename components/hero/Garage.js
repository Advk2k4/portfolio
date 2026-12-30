// The room round the bike, from tools/blender/garage.py. Its light is baked into three pictures, so it
// costs almost nothing to draw. The drawers slide, and the job sheets over the bench open case studies.

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { CASE_ORDER } from '../../lib/caseStudies'
import { STOPS } from './stops'
import { none, paintTexture, radial, v } from './kit'

const ROOM = '/hero/garage.glb'
const ENV = '/hero/garage-env.webp'
const PICTURES = ['floor', 'walls', 'props']
const URLS = [...PICTURES.map((n) => `/hero/garage-${n}.webp`), '/hero/sheets.webp']
// keep in step with garage.py
const SLIDE = v(Math.cos(THREE.MathUtils.degToRad(42)), Math.sin(THREE.MathUtils.degToRad(42)), 0).multiplyScalar(0.3)
const SHEETS = CASE_ORDER.map((id, i) => ({ id, at: v(-1.02 - 0.34 * i, -4.144, 1.69 + 0.012 * (i % 2)), tilt: THREE.MathUtils.degToRad([1.5, -1.2, 0.8, -2, 1.1, -0.7][i]) }))
const SIGN = v(-4, -1.3, 2.06)
const BULB = v(-3.1, 0.75, 2.23)
const STOP_OF = Object.fromEntries(STOPS.flatMap((s) => s.parts.map((p) => [p, s.id])))

// close-up grain, so the floor stays crisp under a camera that is nearer than the picture allows for
function drawGrain(g, w, h) {
  const d = g.createImageData(w, h)
  let s = 7
  for (let i = 0; i < d.data.length; i += 4) {
    s = (s * 16807) % 2147483647
    const n = 118 + ((s >> 8) % 1000) / 1000 * 20 - ((s >> 4) % 97 === 0 ? 45 : 0)
    d.data[i] = d.data[i + 1] = d.data[i + 2] = n
    d.data[i + 3] = 255
  }
  g.putImageData(d, 0, 0)
}

export default function Garage({ active, hot, setHot, drawer, onStop, onDrawer, onSheet, still }) {
  const { nodes } = useGLTF(ROOM, false, true)
  const maps = useLoader(THREE.TextureLoader, URLS)
  const env = useLoader(THREE.TextureLoader, ENV)
  const scene = useThree((st) => st.scene)

  useEffect(() => {
    env.colorSpace = THREE.SRGBColorSpace
    env.mapping = THREE.EquirectangularReflectionMapping
    env.needsUpdate = true
    scene.environment = env
    scene.environmentIntensity = 1.5
    return () => { scene.environment = null }
  }, [env, scene])

  const meshes = useMemo(() => {
    const grain = paintTexture(256, 256, drawGrain)
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping
    maps.forEach((t, i) => {
      t.flipY = i === 3 // the first three use glTF's texture space
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      t.needsUpdate = true
    })
    const out = []
    Object.values(nodes).forEach((n) => {
      if (!n.isMesh) return
      const [part, picture] = n.name.split('__')
      n.updateWorldMatrix(true, false)
      const material = new THREE.MeshBasicMaterial({
        map: maps[PICTURES.indexOf(picture)],
        toneMapped: false, // the pictures already have the poster's film look
        side: picture === 'props' ? THREE.DoubleSide : THREE.FrontSide,
      })
      if (part === 'floor') {
        material.onBeforeCompile = (s) => {
          s.uniforms.grain = { value: grain }
          s.fragmentShader = `uniform sampler2D grain;\n${s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 0.5 + texture2D(grain, vMapUv * 11.0).r * 0.62 + texture2D(grain, vMapUv * 3.1).r * 0.45;')}`
        }
      }
      const d = /^drawer(\d)$/.exec(part)
      out.push({ part, node: n, material, stop: STOP_OF[part], drawer: d ? Number(d[1]) : null })
    })
    return { list: out, grain }
  }, [nodes, maps])
  useEffect(() => () => {
    meshes.grain.dispose()
    meshes.list.forEach((m) => m.material.dispose())
  }, [meshes])

  const slides = useRef([])
  const open = useRef([0, 0, 0, 0, 0, 0])
  const over = useRef(null) // the one drawer or sheet under the pointer
  const papers = useRef([])
  const sheets = useMemo(() => SHEETS.map((_, i) => {
    const g = new THREE.PlaneGeometry(0.29, 0.38)
    const uv = g.attributes.uv
    for (let k = 0; k < uv.count; k += 1) uv.setX(k, (i + uv.getX(k)) / 6)
    return g
  }), [])
  useEffect(() => () => sheets.forEach((g) => g.dispose()), [sheets])

  useFrame((_, dt) => {
    const near = (a, b, k) => (still ? b : THREE.MathUtils.damp(a, b, k, Math.min(dt, 0.05)))
    for (const m of meshes.list) {
      // what you point at gets a little more light
      const lit = m.stop && m.stop === hot && active !== m.stop
      const own = active === 'skills' && m.drawer !== null && over.current === `drawer${m.drawer}`
      m.material.color.setScalar(near(m.material.color.r, lit || own ? 1.55 : 1, 9))
    }
    open.current.forEach((o, i) => {
      open.current[i] = near(o, active === 'skills' && drawer === i ? 1 : 0, 6)
      const g = slides.current[i]
      if (g) g.position.copy(SLIDE).multiplyScalar(open.current[i])
    })
    papers.current.forEach((p, i) => {
      if (!p) return
      const up = over.current === `sheet${i}` || (hot === 'work' && active !== 'work')
      const s = near(p.scale.x, over.current === `sheet${i}` ? 1.07 : 1, 10)
      p.scale.setScalar(s)
      p.material.color.setRGB(...[0.82, 0.68, 0.5].map((c) => c * (up ? 1.18 : 1)))
    })
  })

  const hover = (stop, own) => ({
    onPointerOver: (e) => {
      e.stopPropagation()
      over.current = own || null
      setHot(stop)
    },
    onPointerOut: () => {
      over.current = null
      setHot(null)
    },
  })
  return (
    <group>
      {meshes.list.map((m) => {
        const mesh = (
          <mesh
            key={m.part}
            geometry={m.node.geometry}
            material={m.material}
            matrix={m.node.matrixWorld}
            matrixAutoUpdate={false}
            {...(m.stop ? hover(m.stop, m.drawer !== null ? `drawer${m.drawer}` : null) : { raycast: none })}
            onClick={m.stop ? (e) => {
              e.stopPropagation()
              if (active === 'skills' && m.drawer !== null) onDrawer(m.drawer)
              else if (active !== m.stop) onStop(m.stop)
            } : undefined}
          />
        )
        return m.drawer === null ? mesh : <group key={m.part} ref={(el) => { slides.current[m.drawer] = el }}>{mesh}</group>
      })}
      {SHEETS.map((s, i) => (
        <mesh
          key={s.id}
          ref={(el) => { papers.current[i] = el }}
          geometry={sheets[i]}
          position={s.at}
          rotation={[0, Math.PI, s.tilt]}
          {...hover('work', `sheet${i}`)}
          onClick={(e) => {
            e.stopPropagation()
            if (active === 'work') onSheet(s.id, e.nativeEvent.clientX, e.nativeEvent.clientY)
            else onStop('work')
          }}
        >
          <meshBasicMaterial map={maps[3]} toneMapped={false} />
        </mesh>
      ))}
      <Glow />
    </group>
  )
}

// The haze round the sign, the bulb and the tube over the bench.
function Glow() {
  const tex = useMemo(() => paintTexture(128, 128, radial('255,176,84', 0.5, 2)), [])
  useEffect(() => () => tex.dispose(), [tex])
  const glow = (o) => <meshBasicMaterial map={tex} opacity={o} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
  // flat against their walls, so they never cut into them
  return (
    <>
      <mesh position={SIGN} rotation-y={Math.PI / 2} raycast={none}>
        <planeGeometry args={[2.7, 1.5]} />
        {glow(0.55)}
      </mesh>
      <mesh position={v(-1.8, -3.95, 2.2)} rotation-y={Math.PI} raycast={none}>
        <planeGeometry args={[2.6, 0.7]} />
        {glow(0.4)}
      </mesh>
      <sprite position={BULB} scale={0.9} raycast={none}>
        <spriteMaterial map={tex} opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
      </sprite>
    </>
  )
}
