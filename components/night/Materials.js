// Material study for the moodboard: the world's materials on spheres under one key light.
import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { MATERIALS } from './materialsData'
import { HEX } from './palette'


export default function Materials({ grid = false }) {
  const cols = grid ? 3 : MATERIALS.length
  return (
    <Canvas dpr={[1, 1.75]} frameloop="demand" camera={{ position: [0, 0, grid ? 9 : 19], fov: grid ? 30 : 12 }} gl={{ antialias: true }}>
      <color attach="background" args={[HEX.navy]} />
      <ambientLight intensity={0.15} />
      <directionalLight position={[-6, 5, 6]} intensity={2.2} color="#FFE6C2" />
      <directionalLight position={[6, -2, 3]} intensity={0.4} color="#9DB8FF" />
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={3} color={HEX.flood} position={[-4, 3, 4]} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#9DB8FF" position={[5, 0, 3]} scale={[3, 6, 1]} />
        <Lightformer form="circle" intensity={2} color="#FFB868" position={[0, 6, -2]} scale={3} />
      </Environment>
      {MATERIALS.map((m, i) => (
        <mesh key={m.name} position={[((i % cols) - (cols - 1) / 2) * (grid ? 1.55 : 1.62), grid ? (1 - Math.floor(i / cols)) * 1.55 : 0, 0]}>
          <sphereGeometry args={[0.62, 48, 32]} />
          <meshStandardMaterial color={m.color} roughness={m.roughness} metalness={m.metalness || 0} emissive={m.emissive || '#000'} emissiveIntensity={m.emissiveIntensity || 0} />
        </mesh>
      ))}
    </Canvas>
  )
}
