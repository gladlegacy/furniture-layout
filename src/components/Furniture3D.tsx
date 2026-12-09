import { RoundedBox } from '@react-three/drei'
import type { FurnitureType } from '../types.ts'
import { CERAMIC, CHROME, GLASS, WATER, fabricMap, oakMap } from './sceneMaterials.ts'

const oak = oakMap()
const cloth = fabricMap()

function Part({
  position,
  size,
  color,
  radius = 0.018,
  roughness = 0.68,
  metalness = 0,
  map,
  round = true,
}: {
  position: [number, number, number]
  size: [number, number, number]
  color: string
  radius?: number
  roughness?: number
  metalness?: number
  map?: ReturnType<typeof oakMap>
  round?: boolean
}) {
  const r = Math.min(radius, Math.min(...size) * 0.42)
  if (round && r > 0.006) {
    return (
      <RoundedBox args={size} radius={r} smoothness={3} position={position} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} map={map} />
      </RoundedBox>
    )
  }
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} map={map} />
    </mesh>
  )
}

function Post({
  position,
  radius,
  height,
  color,
  roughness = 0.55,
  metalness = 0,
}: {
  position: [number, number, number]
  radius: number
  height: number
  color: string
  roughness?: number
  metalness?: number
}) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius * 0.86, height, 12]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  )
}

function Dome({
  position,
  radius,
  color,
  roughness = 0.35,
}: {
  position: [number, number, number]
  radius: number
  color: string
  roughness?: number
}) {
  return (
    <mesh position={position} rotation={[Math.PI, 0, 0]} castShadow receiveShadow>
      <sphereGeometry args={[radius, 12, 8, 0, Math.PI]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={0.8} />
    </mesh>
  )
}

function TvStand({ w, d, h }: { w: number; d: number; h: number }) {
  const wood = '#c4a574'
  const cabinet = Math.max(0.28, h * 0.72)
  return (
    <group>
      <Part position={[0, cabinet / 2, 0]} size={[w, cabinet, d]} color={wood} map={oak} radius={0.012} roughness={0.58} />
      <Part position={[0, cabinet + 0.012, -d * 0.08]} size={[w * 0.72, 0.02, 0.04]} color="#2a2a2a" radius={0.004} roughness={0.4} />
      <Part position={[0, cabinet + 0.22, -d * 0.12]} size={[w * 0.62, 0.36, 0.03]} color="#1c1c1c" radius={0.006} roughness={0.35} />
    </group>
  )
}

export function FurnitureModel({ type, w, d, h }: { type: FurnitureType; w: number; d: number; h: number }) {
  if (type === 'bed') return <Bed w={w} d={d} h={h} />
  if (type === 'desk') return <Desk w={w} d={d} h={h} />
  if (type === 'chair') return <Chair w={w} d={d} h={h} />
  if (type === 'sofa') return <Sofa w={w} d={d} h={h} />
  if (type === 'table') return <Table w={w} d={d} h={h} />
  if (type === 'wardrobe') return <Wardrobe w={w} d={d} h={h} />
  if (type === 'bookshelf') return <Shelf w={w} d={d} h={h} />
  if (type === 'dresser') return <Dresser w={w} d={d} h={h} drawers={3} />
  if (type === 'tvStand') return <TvStand w={w} d={d} h={h} />
  if (type === 'nightstand') return <Dresser w={w} d={d} h={h} drawers={2} />
  if (type === 'shower') return <Shower w={w} d={d} h={h} />
  if (type === 'bathtub') return <Bathtub w={w} d={d} h={h} />
  if (type === 'sink') return <Sink w={w} d={d} h={h} />
  if (type === 'toilet') return <Toilet w={w} d={d} h={h} />
  if (type === 'shoeCabinet') return <ShoeCabinet w={w} d={d} h={h} />
  return <Dresser w={w} d={d} h={Math.max(h, 0.2)} drawers={2} />
}

function Bed({ w, d, h }: { w: number; d: number; h: number }) {
  const mattress = Math.min(Math.max(h * 0.42, 0.18), 0.28)
  const frame = 0.12
  const wood = '#b08958'
  const linen = '#efe8dc'
  const duvet = '#e7ddd0'
  return (
    <group>
      <Part position={[0, frame / 2, 0]} size={[w, frame, d]} color={wood} map={oak} radius={0.02} roughness={0.62} />
      <Post position={[-w / 2 + 0.06, 0.05, -d / 2 + 0.06]} radius={0.028} height={0.1} color={wood} />
      <Post position={[w / 2 - 0.06, 0.05, -d / 2 + 0.06]} radius={0.028} height={0.1} color={wood} />
      <Post position={[-w / 2 + 0.06, 0.05, d / 2 - 0.06]} radius={0.028} height={0.1} color={wood} />
      <Post position={[w / 2 - 0.06, 0.05, d / 2 - 0.06]} radius={0.028} height={0.1} color={wood} />
      <Part position={[0, h / 2, d / 2 - 0.04]} size={[w + 0.02, h, 0.08]} color={wood} map={oak} radius={0.02} roughness={0.6} />
      <Part position={[0, frame + mattress / 2, -0.02]} size={[w * 0.94, mattress, d * 0.88]} color={linen} radius={0.045} roughness={0.88} />
      <Part position={[0, frame + mattress + 0.035, -d * 0.06]} size={[w * 0.9, 0.07, d * 0.7]} color={duvet} radius={0.04} roughness={0.9} />
      <Part position={[-w * 0.18, frame + mattress + 0.09, d * 0.28]} size={[w * 0.34, 0.12, d * 0.18]} color="#f6f1e8" radius={0.05} roughness={0.9} />
      <Part position={[w * 0.18, frame + mattress + 0.09, d * 0.28]} size={[w * 0.34, 0.12, d * 0.18]} color="#f3eee4" radius={0.05} roughness={0.9} />
    </group>
  )
}

function Desk({ w, d, h }: { w: number; d: number; h: number }) {
  const top = 0.045
  const wood = '#c4a06a'
  return (
    <group>
      <Part position={[0, h - top / 2, 0]} size={[w, top, d]} color={wood} map={oak} radius={0.02} roughness={0.55} />
      <Part position={[-w / 2 + 0.16, (h - top) / 2, 0]} size={[0.28, h - top, d * 0.88]} color="#b48a55" map={oak} radius={0.012} roughness={0.58} />
      <Post position={[w / 2 - 0.05, (h - top) / 2, -d / 2 + 0.05]} radius={0.028} height={h - top} color="#8d6a3e" />
      <Post position={[w / 2 - 0.05, (h - top) / 2, d / 2 - 0.05]} radius={0.028} height={h - top} color="#8d6a3e" />
    </group>
  )
}

function Chair({ w, d, h }: { w: number; d: number; h: number }) {
  const seat = Math.min(h * 0.46, 0.45)
  const wood = '#b8894c'
  return (
    <group>
      <Part position={[0, seat, 0]} size={[w * 0.82, 0.055, d * 0.78]} color="#d9c3a0" map={oak} radius={0.02} roughness={0.7} />
      <Part position={[0, seat + 0.035, 0]} size={[w * 0.78, 0.04, d * 0.72]} color="#cfc6b4" radius={0.03} roughness={0.88} map={cloth} />
      <Part position={[0, (seat + h) / 2 + 0.02, d / 2 - 0.04]} size={[w * 0.8, h - seat, 0.05]} color="#cfc6b4" radius={0.03} roughness={0.86} map={cloth} />
      <Post position={[-w / 2 + 0.07, seat / 2, -d / 2 + 0.07]} radius={0.022} height={seat} color={wood} />
      <Post position={[w / 2 - 0.07, seat / 2, -d / 2 + 0.07]} radius={0.022} height={seat} color={wood} />
      <Post position={[-w / 2 + 0.07, seat / 2, d / 2 - 0.07]} radius={0.022} height={seat} color={wood} />
      <Post position={[w / 2 - 0.07, seat / 2, d / 2 - 0.07]} radius={0.022} height={seat} color={wood} />
    </group>
  )
}

function Sofa({ w, d, h }: { w: number; d: number; h: number }) {
  const fabric = '#c5ccc0'
  const seats = w > 1.6 ? 3 : 2
  const cushionW = (w * 0.72) / seats
  return (
    <group>
      <Part position={[0, 0.08, 0]} size={[w * 0.96, 0.1, d * 0.78]} color="#9aa194" radius={0.02} roughness={0.75} />
      <Post position={[-w / 2 + 0.1, 0.04, -d / 2 + 0.1]} radius={0.03} height={0.08} color="#6f675c" />
      <Post position={[w / 2 - 0.1, 0.04, -d / 2 + 0.1]} radius={0.03} height={0.08} color="#6f675c" />
      <Post position={[-w / 2 + 0.1, 0.04, d / 2 - 0.1]} radius={0.03} height={0.08} color="#6f675c" />
      <Post position={[w / 2 - 0.1, 0.04, d / 2 - 0.1]} radius={0.03} height={0.08} color="#6f675c" />
      <Part position={[0, h * 0.48, d / 2 - d * 0.09]} size={[w * 0.92, h * 0.78, d * 0.16]} color={fabric} radius={0.05} roughness={0.9} map={cloth} />
      {Array.from({ length: seats }, (_, index) => {
        const x = -((seats - 1) / 2) * (cushionW + 0.02) + index * (cushionW + 0.02)
        return (
          <Part
            key={index}
            position={[x, h * 0.28, -d * 0.06]}
            size={[cushionW, h * 0.28, d * 0.52]}
            color={index % 2 ? '#ced4c8' : fabric}
            radius={0.045}
            roughness={0.9}
            map={cloth}
          />
        )
      })}
      <mesh position={[-w / 2 + 0.09, h * 0.34, -d * 0.02]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[d * 0.18, d * 0.18, w * 0.14, 16]} />
        <meshStandardMaterial color="#d5dbd2" roughness={0.9} map={cloth} />
      </mesh>
      <mesh position={[w / 2 - 0.09, h * 0.34, -d * 0.02]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[d * 0.18, d * 0.18, w * 0.14, 16]} />
        <meshStandardMaterial color="#d5dbd2" roughness={0.9} map={cloth} />
      </mesh>
    </group>
  )
}

function Table({ w, d, h }: { w: number; d: number; h: number }) {
  const top = Math.min(0.045, h * 0.18)
  const round = Math.abs(w - d) < 0.25
  return (
    <group>
      {round ? (
        <mesh position={[0, h - top / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(w, d) / 2, Math.min(w, d) / 2, top, 28]} />
          <meshStandardMaterial color="#c9a36b" roughness={0.48} map={oak} />
        </mesh>
      ) : (
        <Part position={[0, h - top / 2, 0]} size={[w, top, d]} color="#c9a36b" map={oak} radius={0.03} roughness={0.48} />
      )}
      <Post position={[0, (h - top) / 2, 0]} radius={0.055} height={h - top} color="#8d6a3e" />
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[Math.min(w, d) * 0.18, Math.min(w, d) * 0.18, 0.03, 20]} />
        <meshStandardMaterial color="#8d6a3e" roughness={0.55} />
      </mesh>
    </group>
  )
}

function Wardrobe({ w, d, h }: { w: number; d: number; h: number }) {
  const wood = '#d8c4a4'
  return (
    <group>
      <Part position={[0, h / 2, 0]} size={[w, h, d]} color={wood} map={oak} radius={0.015} roughness={0.62} />
      <Part position={[-w * 0.24, h / 2, -d / 2 + 0.012]} size={[w * 0.44, h * 0.9, 0.02]} color="#cbb28c" map={oak} radius={0.01} roughness={0.58} />
      <Part position={[w * 0.24, h / 2, -d / 2 + 0.012]} size={[w * 0.44, h * 0.9, 0.02]} color="#cbb28c" map={oak} radius={0.01} roughness={0.58} />
      <Knob x={-0.04} y={h * 0.5} z={-d / 2 - 0.01} />
      <Knob x={0.04} y={h * 0.5} z={-d / 2 - 0.01} />
    </group>
  )
}

function Knob({ x, y, z }: { x: number; y: number; z: number }) {
  return (
    <mesh position={[x, y, z]} castShadow>
      <sphereGeometry args={[0.014, 10, 10]} />
      <meshStandardMaterial color={CHROME} metalness={0.82} roughness={0.22} />
    </mesh>
  )
}

function Dresser({ w, d, h, drawers }: { w: number; d: number; h: number; drawers: number }) {
  const wood = '#d2b48c'
  return (
    <group>
      <Part position={[0, h / 2, 0]} size={[w, h, d]} color={wood} map={oak} radius={0.014} roughness={0.6} />
      {Array.from({ length: drawers }, (_, index) => {
        const y = h * (1 - (index + 0.55) / drawers)
        return (
          <group key={index}>
            <Part position={[0, y, -d / 2 + 0.012]} size={[w * 0.86, h / drawers * 0.72, 0.018]} color="#c4a574" map={oak} radius={0.01} roughness={0.55} />
            <Knob x={0} y={y} z={-d / 2 - 0.008} />
          </group>
        )
      })}
    </group>
  )
}

function ShoeCabinet({ w, d, h }: { w: number; d: number; h: number }) {
  const rows = 3
  return (
    <group>
      <Part position={[0, h / 2, d / 2 - 0.02]} size={[w, h, 0.04]} color="#c4a06a" map={oak} radius={0.01} roughness={0.6} />
      <Part position={[-w / 2 + 0.02, h / 2, 0]} size={[0.04, h, d]} color="#c4a06a" map={oak} radius={0.01} roughness={0.6} />
      <Part position={[w / 2 - 0.02, h / 2, 0]} size={[0.04, h, d]} color="#c4a06a" map={oak} radius={0.01} roughness={0.6} />
      {Array.from({ length: rows + 1 }, (_, index) => (
        <Part
          key={index}
          position={[0, (h * index) / rows, 0]}
          size={[w - 0.06, 0.025, d * 0.92]}
          color="#e2c48f"
          map={oak}
          radius={0.006}
          roughness={0.58}
        />
      ))}
    </group>
  )
}

function Shelf({ w, d, h }: { w: number; d: number; h: number }) {
  const shelves = [0.06, 0.3, 0.54, 0.78]
  const books = [
    ['#8c4a3a', '#3d5a4c', '#c4a15a', '#5a4a6e', '#a0673a'],
    ['#4a5e72', '#b07050', '#6e5a3a', '#2f4f4f', '#c9b896'],
    ['#704214', '#4a6741', '#8b4513', '#556b2f', '#a52a2a'],
  ]
  return (
    <group>
      <Part position={[0, h / 2, d / 2 - 0.02]} size={[w, h, 0.04]} color="#c4a06a" map={oak} radius={0.01} roughness={0.58} />
      <Part position={[-w / 2 + 0.02, h / 2, 0]} size={[0.04, h, d]} color="#c4a06a" map={oak} radius={0.01} roughness={0.58} />
      <Part position={[w / 2 - 0.02, h / 2, 0]} size={[0.04, h, d]} color="#c4a06a" map={oak} radius={0.01} roughness={0.58} />
      {shelves.map((ratio, row) => (
        <group key={ratio}>
          <Part position={[0, h * ratio, 0]} size={[w - 0.06, 0.025, d * 0.9]} color="#e6d3b0" map={oak} radius={0.006} roughness={0.55} />
          {row < books.length &&
            books[row]!.map((color, index) => {
              const bw = (w - 0.16) / books[row]!.length
              return (
                <Part
                  key={`${row}-${index}`}
                  position={[-w / 2 + 0.1 + bw * (index + 0.5), h * ratio + 0.09, 0]}
                  size={[bw * 0.72, 0.16 + (index % 3) * 0.03, d * 0.62]}
                  color={color}
                  radius={0.004}
                  roughness={0.78}
                  round={false}
                />
              )
            })}
        </group>
      ))}
    </group>
  )
}

function Shower({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group>
      <Part position={[0, 0.04, 0]} size={[w, 0.08, d]} color={CERAMIC} radius={0.02} roughness={0.28} />
      <mesh position={[-w / 2 + 0.012, h / 2, 0]} castShadow>
        <boxGeometry args={[0.016, h, d]} />
        <meshPhysicalMaterial color={GLASS} roughness={0.04} transmission={0.72} thickness={0.02} transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, h / 2, d / 2 - 0.012]} castShadow>
        <boxGeometry args={[w, h, 0.016]} />
        <meshPhysicalMaterial color={GLASS} roughness={0.04} transmission={0.72} thickness={0.02} transparent opacity={0.35} />
      </mesh>
      <mesh position={[w / 2 - 0.08, h * 0.78, d / 2 - 0.1]} rotation={[0.6, 0, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.22, 8]} />
        <meshStandardMaterial color={CHROME} metalness={0.85} roughness={0.2} />
      </mesh>
      <Dome position={[w / 2 - 0.08, h * 0.68, d / 2 - 0.18]} radius={0.045} color={CHROME} roughness={0.2} />
    </group>
  )
}

function Bathtub({ w, d, h }: { w: number; d: number; h: number }) {
  const tub = Math.min(h, 0.55)
  return (
    <group>
      <Part position={[0, tub * 0.46, 0]} size={[w, tub * 0.92, d]} color={CERAMIC} radius={0.06} roughness={0.22} />
      <mesh position={[0, tub * 0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.72, d * 0.58]} />
        <meshStandardMaterial color={WATER} roughness={0.08} metalness={0.15} />
      </mesh>
      <Post position={[w * 0.32, tub * 0.92, d * 0.12]} radius={0.012} height={0.12} color={CHROME} roughness={0.2} metalness={0.85} />
    </group>
  )
}

function Sink({ w, d, h }: { w: number; d: number; h: number }) {
  return (
    <group>
      <Part position={[0, h * 0.32, 0]} size={[w * 0.92, h * 0.64, d * 0.88]} color="#e8eef0" radius={0.02} roughness={0.45} />
      <Part position={[0, h * 0.66, 0]} size={[w, 0.05, d]} color={CERAMIC} radius={0.02} roughness={0.25} />
      <mesh position={[0, h * 0.7, -d * 0.04]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[Math.min(w, d) * 0.22, Math.min(w, d) * 0.22, 0.04, 20]} />
        <meshStandardMaterial color="#d5e0e4" roughness={0.2} />
      </mesh>
      <Post position={[0, h * 0.82, d * 0.12]} radius={0.012} height={0.16} color={CHROME} roughness={0.18} metalness={0.88} />
      <mesh position={[0, h * 0.9, 0.02]} rotation={[0.9, 0, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.12, 8]} />
        <meshStandardMaterial color={CHROME} metalness={0.88} roughness={0.18} />
      </mesh>
    </group>
  )
}

function Toilet({ w, d, h }: { w: number; d: number; h: number }) {
  const bowlR = Math.min(w, d) * 0.28
  return (
    <group>
      <Part position={[0, h * 0.42, d * 0.28]} size={[w * 0.62, h * 0.72, d * 0.22]} color={CERAMIC} radius={0.03} roughness={0.22} />
      <mesh position={[0, h * 0.22, -d * 0.08]} castShadow receiveShadow>
        <cylinderGeometry args={[bowlR, bowlR * 0.82, h * 0.28, 18]} />
        <meshStandardMaterial color={CERAMIC} roughness={0.22} />
      </mesh>
      <mesh position={[0, h * 0.38, -d * 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[bowlR * 0.78, 0.028, 10, 20]} />
        <meshStandardMaterial color="#e8eef0" roughness={0.3} />
      </mesh>
      <mesh position={[0, h * 0.78, d * 0.28]}>
        <cylinderGeometry args={[0.018, 0.018, 0.02, 10]} />
        <meshStandardMaterial color={CHROME} metalness={0.8} roughness={0.22} />
      </mesh>
    </group>
  )
}

export function DoorModel({ width, height }: { width: number; height: number }) {
  const w = Math.max(0.3, width * 0.96)
  const t = 0.038
  return (
    <group>
      <Part position={[0, height / 2, 0]} size={[w, height, t]} color="#c19a6b" map={oak} radius={0.012} roughness={0.55} />
      <Part position={[0, height * 0.7, t * 0.55]} size={[w * 0.68, height * 0.26, 0.01]} color="#b08958" map={oak} radius={0.008} roughness={0.52} />
      <Part position={[0, height * 0.28, t * 0.55]} size={[w * 0.68, height * 0.32, 0.01]} color="#b08958" map={oak} radius={0.008} roughness={0.52} />
      <Knob x={w / 2 - 0.05} y={height * 0.48} z={t / 2 + 0.012} />
    </group>
  )
}
