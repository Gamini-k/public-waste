import { Canvas } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import { Recycle } from 'lucide-react'

function RecycleMark() {
  const segments = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]

  return (
    <group>
      {segments.map((angle) => (
        <group key={angle} rotation={[0, 0, angle]}>
          <mesh>
            <torusGeometry args={[0.62, 0.045, 7, 24, 1.64]} />
            <meshStandardMaterial
              color="#c4ff4d"
              emissive="#79c332"
              emissiveIntensity={0.28}
              metalness={0.35}
              roughness={0.3}
            />
          </mesh>
          <mesh
            position={[Math.cos(1.64) * 0.62, Math.sin(1.64) * 0.62, 0]}
            rotation={[0, 0, 2.45]}
          >
            <coneGeometry args={[0.11, 0.18, 3]} />
            <meshStandardMaterial color="#d5ff83" metalness={0.2} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Planet() {
  return (
    <Float floatIntensity={0.38} rotationIntensity={0.12} speed={0.7}>
      <group>
        <mesh>
          <sphereGeometry args={[1.18, 32, 24]} />
          <meshStandardMaterial
            color="#0a3827"
            emissive="#073a25"
            emissiveIntensity={0.45}
            metalness={0.38}
            roughness={0.48}
          />
        </mesh>
        <mesh rotation={[0.72, 0.35, -0.5]}>
          <torusGeometry args={[1.5, 0.018, 6, 72]} />
          <meshBasicMaterial color="#729d48" transparent opacity={0.48} />
        </mesh>
        <group position={[0, 0, 1.19]} scale={0.72}>
          <RecycleMark />
        </group>
        <mesh position={[1.55, 0.85, 0.2]}>
          <icosahedronGeometry args={[0.12, 0]} />
          <meshBasicMaterial color="#c4ff4d" />
        </mesh>
        <mesh position={[-1.7, -0.55, 0.1]}>
          <icosahedronGeometry args={[0.075, 0]} />
          <meshBasicMaterial color="#70bd57" />
        </mesh>
      </group>
    </Float>
  )
}

function WebGLFallback() {
  return (
    <div
      aria-hidden="true"
      className="text-neon/80 absolute inset-0 grid place-items-center"
    >
      <div className="border-neon/20 bg-emerald/10 flex size-64 items-center justify-center rounded-full border shadow-[0_0_80px_rgb(110_221_88/12%)]">
        <div className="border-neon/20 flex size-48 items-center justify-center rounded-full border">
          <Recycle aria-hidden="true" size={76} strokeWidth={1.2} />
        </div>
      </div>
    </div>
  )
}

export default function EnvironmentCanvas() {
  return (
    <Canvas
      camera={{ position: [0, 0, 5.2], fov: 40 }}
      dpr={[1, 1.35]}
      fallback={<WebGLFallback />}
      gl={{ antialias: false, powerPreference: 'low-power' }}
      frameloop="always"
    >
      <ambientLight intensity={1.5} />
      <directionalLight color="#c4ffb0" intensity={2} position={[3, 3, 5]} />
      <pointLight color="#b4ff4d" distance={7} intensity={14} position={[-3, 1, 3]} />
      <Planet />
    </Canvas>
  )
}
