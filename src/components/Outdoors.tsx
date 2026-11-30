import { useMemo } from 'react'
import { Sky, Stars } from '@react-three/drei'
import { sunAltitude, sunUp, sunVector, type SunTime } from '../layout/sunlight.ts'
import { asphaltMap, facadeMap, grassMap, pavementMap } from './sceneMaterials.ts'

const BUILDING_TONES = ['#d8d2c8', '#cfc8bc', '#e2ddd4', '#c4bdb2', '#ddd6cc']
const TREE_TONES = ['#3f6b38', '#4a7a40', '#355c30', '#507c45']

function hash(seed: number) {
  const value = Math.sin(seed * 127.1) * 43758.5453
  return value - Math.floor(value)
}

function skyPalette(sun: SunTime) {
  const alt = sunAltitude(sun)
  if (alt <= -4) return { fog: '#121820', horizon: '#1a2436', ground: '#243022' }
  if (alt <= 0) return { fog: '#c97a58', horizon: '#e08a55', ground: '#2c3328' }
  if (alt < 10) return { fog: '#e8c9a0', horizon: '#ffc48a', ground: '#4d6b3c' }
  if (alt < 22) return { fog: '#c5dceb', horizon: '#d7ecff', ground: '#5a7a45' }
  return { fog: '#c8dce8', horizon: '#d4e8f7', ground: '#5c7d46' }
}

function Tree({ x, z, scale, tone }: { x: number; z: number; scale: number; tone: string }) {
  const h = 2.55 * scale
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h * 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.07 * scale, 0.11 * scale, h * 0.42, 6]} />
        <meshStandardMaterial color="#5c4332" roughness={0.9} />
      </mesh>
      <mesh position={[0, h * 0.58, 0]} castShadow>
        <coneGeometry args={[0.82 * scale, h * 0.62, 7]} />
        <meshStandardMaterial color={tone} roughness={0.82} />
      </mesh>
      <mesh position={[0, h * 0.82, 0]} castShadow>
        <coneGeometry args={[0.58 * scale, h * 0.42, 7]} />
        <meshStandardMaterial color={tone} roughness={0.8} />
      </mesh>
    </group>
  )
}

function Block({
  x,
  z,
  w,
  d,
  h,
  color,
  night,
}: {
  x: number
  z: number
  w: number
  d: number
  h: number
  color: string
  night: boolean
}) {
  const windows = useMemo(() => facadeMap(w * 0.55, h * 0.45), [h, w])
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          map={windows}
          color={night ? '#4a5360' : color}
          roughness={0.88}
          emissive={night ? '#c9a35a' : '#000000'}
          emissiveIntensity={night ? 0.22 : 0}
        />
      </mesh>
      <mesh position={[0, h + 0.08, 0]}>
        <boxGeometry args={[w * 0.92, 0.16, d * 0.92]} />
        <meshStandardMaterial color={night ? '#2a3038' : '#b7b0a6'} roughness={0.9} />
      </mesh>
    </group>
  )
}

export function Outdoors({
  cx,
  cz,
  span,
  sun,
  lotW,
  lotD,
  wide = false,
}: {
  cx: number
  cz: number
  span: number
  sun: SunTime
  lotW: number
  lotD: number
  wide?: boolean
}) {
  const up = sunUp(sun)
  const alt = sunAltitude(sun)
  const palette = skyPalette(sun)
  const dir = useMemo(() => sunVector(sun), [sun])
  const ground = wide ? 88 : Math.max(28, span * 2.4)
  const grass = useMemo(() => grassMap(wide ? 22 : 10, wide ? 22 : 10), [wide])
  const pavement = useMemo(() => pavementMap(lotW * 1.4, lotD * 1.4), [lotD, lotW])
  const asphalt = useMemo(() => asphaltMap(12, 3), [])
  const trees = useMemo(() => {
    const radius = Math.max(lotW, lotD) * 0.62 + 3.4
    return Array.from({ length: wide ? 16 : 12 }, (_, index) => {
      const turn = (index / (wide ? 16 : 12)) * Math.PI * 2 + 0.4
      const push = 0.4 + hash(index + 3) * 2.1
      return {
        x: cx + Math.cos(turn) * (radius + push),
        z: cz + Math.sin(turn) * (radius * 0.9 + push),
        scale: 0.78 + hash(index + 9) * 0.55,
        tone: TREE_TONES[index % TREE_TONES.length]!,
      }
    }).filter((tree) => Math.abs(tree.x - cx) > lotW * 0.52 + 1.1 || Math.abs(tree.z - cz) > lotD * 0.52 + 1.1)
  }, [cx, cz, lotD, lotW, wide])
  const blocks = useMemo(() => {
    if (!wide) return []
    const keepOut = Math.max(lotW, lotD) * 0.7 + 16
    return Array.from({ length: 10 }, (_, index) => {
      const turn = (index / 10) * Math.PI * 2 + 0.72
      const dist = 24 + hash(index + 21) * 18
      return {
        x: cx + Math.cos(turn) * dist,
        z: cz + Math.sin(turn) * dist,
        w: 6.2 + hash(index + 4) * 3.4,
        d: 5.4 + hash(index + 8) * 2.8,
        h: 8 + hash(index + 11) * 14,
        color: BUILDING_TONES[index % BUILDING_TONES.length]!,
      }
    }).filter((block) => Math.hypot(block.x - cx, block.z - cz) > keepOut)
  }, [cx, cz, lotD, lotW, wide])
  const clouds = useMemo(() => {
    if (!up || !wide) return []
    return Array.from({ length: 4 }, (_, index) => ({
      x: cx + (hash(index + 31) - 0.5) * 56,
      y: 16 + hash(index + 41) * 7,
      z: cz + (hash(index + 37) - 0.5) * 56,
      sx: 3.2 + hash(index + 44) * 3.4,
      sz: 1.8 + hash(index + 48) * 1.6,
    }))
  }, [cx, cz, up, wide])
  const sunDir: [number, number, number] = [dir.x, up ? Math.max(dir.y, 0.04) : -0.18, dir.z]
  const fogFar = wide ? Math.max(78, span * 9) : Math.max(42, span * 5)
  const fogNear = wide ? Math.max(16, span * 1.8) : Math.max(18, span * 2.2)

  return (
    <>
      <color attach="background" args={[palette.horizon]} />
      <fog attach="fog" args={[palette.fog, fogNear, fogFar]} />
      <Sky
        distance={150}
        sunPosition={sunDir}
        turbidity={alt < 8 ? 12 : alt < 20 ? 5.5 : 2.8}
        rayleigh={up ? (alt < 10 ? 2.4 : 0.55) : 0.12}
        mieCoefficient={0.005}
        mieDirectionalG={0.8}
      />
      {!up && <Stars radius={80} depth={40} count={700} factor={2.4} saturation={0} fade speed={0.4} />}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.08, cz]} receiveShadow>
        <planeGeometry args={[ground, ground]} />
        <meshStandardMaterial map={grass} color={palette.ground} roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.045, cz]} receiveShadow>
        <planeGeometry args={[lotW + 3.2, lotD + 3.2]} />
        <meshStandardMaterial map={pavement} roughness={0.86} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.05, -2.4]} receiveShadow>
        <planeGeometry args={[Math.max(22, lotW + 14), 5.2]} />
        <meshStandardMaterial map={asphalt} roughness={0.94} />
      </mesh>
      {trees.map((tree, index) => (
        <Tree key={`tree-${index}`} x={tree.x} z={tree.z} scale={tree.scale} tone={tree.tone} />
      ))}
      {blocks.map((block, index) => (
        <Block key={`block-${index}`} {...block} night={!up} />
      ))}
      {clouds.map((cloud, index) => (
        <mesh key={`cloud-${index}`} position={[cloud.x, cloud.y, cloud.z]} scale={[cloud.sx, 0.72, cloud.sz]}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshStandardMaterial color="#f4f7fb" roughness={1} transparent opacity={0.78} />
        </mesh>
      ))}
    </>
  )
}
