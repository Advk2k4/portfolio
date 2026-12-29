// A classic single-cylinder motorcycle (matte "Shack Black", chrome, brown sprung seat) and its
// rider, built from primitives. No logos. Faces -z; origin is on the ground between the wheels.

import * as THREE from 'three'

export function makeBike() {
  const black = new THREE.MeshStandardMaterial({ color: '#17181A', roughness: 0.62, metalness: 0.25 })
  const gloss = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.25, metalness: 0.4 })
  const chrome = new THREE.MeshStandardMaterial({ color: '#E8EAEE', roughness: 0.12, metalness: 1 })
  const rubber = new THREE.MeshStandardMaterial({ color: '#1C1C1C', roughness: 0.9 })
  const leather = new THREE.MeshStandardMaterial({ color: '#6B3E26', roughness: 0.75 })
  const engineMat = new THREE.MeshStandardMaterial({ color: '#9AA0A8', roughness: 0.35, metalness: 0.85 })
  const lamp = new THREE.MeshBasicMaterial({ color: '#FFF4C8' })
  const tailLamp = new THREE.MeshBasicMaterial({ color: '#C0230E' })
  const copper = new THREE.MeshStandardMaterial({ color: '#B87333', roughness: 0.35, metalness: 0.8 })

  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.rotation.set(rx, ry, rz)
    m.castShadow = true
    m.receiveShadow = true
    parent.add(m)
    return m
  }

  const bike = new THREE.Group() // leans as a whole
  const R = 0.34

  const makeWheel = () => {
    const w = new THREE.Group()
    add(w, new THREE.TorusGeometry(R, 0.075, 10, 28), rubber, 0, 0, 0, 0, Math.PI / 2, 0)
    add(w, new THREE.TorusGeometry(R - 0.07, 0.018, 6, 28), chrome, 0, 0, 0, 0, Math.PI / 2, 0)
    add(w, new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), chrome, 0, 0, 0, 0, 0, Math.PI / 2)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      add(w, new THREE.CylinderGeometry(0.006, 0.006, R - 0.08, 4), chrome, 0, Math.cos(a) * (R - 0.08) / 2, Math.sin(a) * (R - 0.08) / 2, a, 0, 0)
    }
    return w
  }

  // rear wheel + fender
  const rear = makeWheel()
  rear.position.set(0, R, 0.72)
  bike.add(rear)
  add(bike, new THREE.TorusGeometry(R + 0.06, 0.05, 6, 16, Math.PI * 0.95), black, 0, R, 0.72, 0, Math.PI / 2, Math.PI * 0.1)
  add(bike, new THREE.BoxGeometry(0.12, 0.05, 0.08), tailLamp, 0, 0.83, 1.12)

  // steering assembly (fork, front wheel, headlamp, bars)
  const front = new THREE.Group()
  front.position.set(0, 0, -0.72)
  bike.add(front)
  const fw = makeWheel()
  fw.position.set(0, R, 0)
  front.add(fw)
  add(front, new THREE.TorusGeometry(R + 0.06, 0.045, 6, 16, Math.PI * 0.7), black, 0, R, 0, 0, Math.PI / 2, Math.PI * 0.2)
  for (const x of [-0.09, 0.09]) add(front, new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), chrome, x, 0.72, 0.1, -0.32, 0, 0)
  add(front, new THREE.SphereGeometry(0.15, 16, 12), gloss, 0, 1.02, 0.2)
  add(front, new THREE.TorusGeometry(0.13, 0.02, 8, 24), chrome, 0, 1.02, 0.07)
  add(front, new THREE.CircleGeometry(0.12, 20), lamp, 0, 1.02, 0.06, Math.PI, 0, 0)
  add(front, new THREE.CylinderGeometry(0.016, 0.016, 0.82, 8), chrome, 0, 1.2, 0.3, 0, 0, Math.PI / 2)
  for (const x of [-0.4, 0.4]) add(front, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), rubber, x, 1.2, 0.3, 0, 0, Math.PI / 2)
  for (const x of [-0.1, 0.1]) add(front, new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), chrome, x, 1.25, 0.34, Math.PI / 2, 0, 0)

  // frame
  add(bike, new THREE.CylinderGeometry(0.035, 0.035, 1.25, 8), black, 0, 0.62, -0.05, Math.PI / 2 - 0.25, 0, 0)
  add(bike, new THREE.CylinderGeometry(0.035, 0.035, 0.9, 8), black, 0, 0.55, 0.45, Math.PI / 2 + 0.55, 0, 0)

  // engine: crankcase, finned barrel, chrome covers
  add(bike, new THREE.BoxGeometry(0.28, 0.3, 0.46), engineMat, 0, 0.42, 0.02)
  for (let i = 0; i < 6; i++) add(bike, new THREE.CylinderGeometry(0.14, 0.14, 0.025, 14), engineMat, 0, 0.6 + i * 0.045, -0.12)
  add(bike, new THREE.CylinderGeometry(0.15, 0.15, 0.08, 18), chrome, 0.16, 0.42, 0.05, 0, 0, Math.PI / 2)
  add(bike, new THREE.CylinderGeometry(0.12, 0.12, 0.06, 18), chrome, -0.16, 0.4, -0.05, 0, 0, Math.PI / 2)

  // exhaust: header + long peashooter silencer on the right
  add(bike, new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8), chrome, 0.12, 0.45, -0.3, Math.PI / 2 - 0.5, 0, 0)
  add(bike, new THREE.CylinderGeometry(0.04, 0.04, 0.6, 10), chrome, 0.18, 0.3, 0.2, Math.PI / 2, 0, 0)
  add(bike, new THREE.CylinderGeometry(0.055, 0.045, 0.62, 12), chrome, 0.2, 0.36, 0.78, Math.PI / 2 - 0.12, 0, 0)

  // tank (teardrop), with a chrome strip and a small copper badge (no logo)
  const tank = add(bike, new THREE.SphereGeometry(0.2, 20, 14), black, 0, 0.92, -0.25)
  tank.scale.set(1.15, 0.95, 2.1)
  add(bike, new THREE.BoxGeometry(0.03, 0.03, 0.7), chrome, 0, 1.11, -0.26)
  for (const x of [-0.235, 0.235]) add(bike, new THREE.CircleGeometry(0.05, 14), copper, x, 0.94, -0.26, 0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0)

  // sprung single seat + pillion
  add(bike, new THREE.BoxGeometry(0.3, 0.08, 0.36), leather, 0, 0.97, 0.18)
  for (const x of [-0.08, 0.08]) add(bike, new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), chrome, x, 0.88, 0.3)
  add(bike, new THREE.BoxGeometry(0.26, 0.07, 0.3), leather, 0, 0.92, 0.6)

  // side boxes / battery cover
  add(bike, new THREE.BoxGeometry(0.06, 0.18, 0.22), black, 0.15, 0.72, 0.32)
  add(bike, new THREE.BoxGeometry(0.06, 0.18, 0.22), black, -0.15, 0.72, 0.32)

  // rider
  const rider = new THREE.Group()
  const jacket = new THREE.MeshStandardMaterial({ color: '#3F4A2F', roughness: 0.85 })
  const jeans = new THREE.MeshStandardMaterial({ color: '#2B3A55', roughness: 0.85 })
  const helmet = new THREE.MeshStandardMaterial({ color: '#F2EFE6', roughness: 0.35, metalness: 0.1 })
  const visor = new THREE.MeshStandardMaterial({ color: '#0D0D0F', roughness: 0.1, metalness: 0.6 })
  const skin = new THREE.MeshStandardMaterial({ color: '#8D5B3C', roughness: 0.8 })
  add(rider, new THREE.BoxGeometry(0.38, 0.5, 0.26), jacket, 0, 1.33, 0.18, -0.25, 0, 0)
  add(rider, new THREE.SphereGeometry(0.16, 16, 12), helmet, 0, 1.72, 0.08)
  add(rider, new THREE.BoxGeometry(0.2, 0.08, 0.04), visor, 0, 1.71, -0.07)
  add(rider, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), skin, 0, 1.58, 0.12)
  for (const s of [-1, 1]) {
    add(rider, new THREE.BoxGeometry(0.09, 0.09, 0.5), jacket, s * 0.23, 1.33, -0.12, -0.35, s * 0.15, 0)
    add(rider, new THREE.SphereGeometry(0.05, 8, 6), skin, s * 0.38, 1.2, -0.42)
    add(rider, new THREE.BoxGeometry(0.13, 0.13, 0.48), jeans, s * 0.14, 1.0, 0.02, 0.15, 0, 0)
    add(rider, new THREE.BoxGeometry(0.11, 0.42, 0.12), jeans, s * 0.17, 0.74, -0.2, 0.2, 0, 0)
    add(rider, new THREE.BoxGeometry(0.12, 0.08, 0.22), rubber, s * 0.17, 0.5, -0.28)
  }
  bike.add(rider)

  const root = new THREE.Group() // position + heading + pitch; bike inside leans
  root.add(bike)
  return { root, bike, front, wheels: [fw, rear], R, exhaustTip: new THREE.Vector3(0.2, 0.33, 1.1), headlamp: lamp }
}
