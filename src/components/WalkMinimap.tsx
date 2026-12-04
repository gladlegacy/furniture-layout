import { useMemo } from 'react'
import type { UnitRoomKind } from '../layout/unitPlan.ts'

export type WalkPose = { x: number; y: number; yaw: number }

export type WalkMinimapRoom = {
  id: string
  name: string
  x: number
  y: number
  w: number
  d: number
  kind?: UnitRoomKind
}

export type WalkMinimapItem = {
  id: string
  x: number
  y: number
  w: number
  d: number
}

const LONG = 200
const PAD = 8

const KIND_FILL: Record<UnitRoomKind, string> = {
  bedroom: '#cbb89a',
  bathroom: '#9eb0a6',
  living: '#c5cc9e',
  entrance: '#d2b48a',
  corridor: '#e0d8c6',
  kitchen: '#d4b090',
  utility: '#c8b79a',
  dress: '#b9ae9c',
  balcony: '#9db8c9',
  refuge: '#a8adb8',
}

export function poseMoved(prev: WalkPose | null, next: WalkPose): boolean {
  if (!prev) return true
  return Math.hypot(next.x - prev.x, next.y - prev.y) > 1.2 || Math.abs(next.yaw - prev.yaw) > 0.02
}

export function WalkMinimap({
  rooms = [],
  outline,
  items = [],
  pose,
  bounds,
  place,
}: {
  rooms?: WalkMinimapRoom[]
  outline?: Array<{ x: number; y: number }>
  items?: WalkMinimapItem[]
  pose: WalkPose | null
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
  place: string
}) {
  const mapW = Math.max(bounds.maxX - bounds.minX, 80)
  const mapD = Math.max(bounds.maxY - bounds.minY, 80)
  const scale = (LONG - PAD * 2) / Math.max(mapW, mapD)
  const viewW = mapW * scale + PAD * 2
  const viewH = mapD * scale + PAD * 2
  const at = (x: number, y: number) => ({
    x: PAD + (x - bounds.minX) * scale,
    y: PAD + (bounds.maxY - y) * scale,
  })
  const current = useMemo(() => {
    if (!pose) return null
    return rooms.find((room) => pose.x >= room.x && pose.x <= room.x + room.w && pose.y >= room.y && pose.y <= room.y + room.d) ?? null
  }, [pose, rooms])
  const player = pose ? at(pose.x, pose.y) : null
  const heading = pose ? (pose.yaw * 180) / Math.PI : 0
  const cone = player && pose
    ? (() => {
        const reach = Math.max(mapW, mapD) * 0.16
        const spread = 0.46
        const left = at(pose.x + Math.sin(pose.yaw - spread) * reach, pose.y + Math.cos(pose.yaw - spread) * reach)
        const right = at(pose.x + Math.sin(pose.yaw + spread) * reach, pose.y + Math.cos(pose.yaw + spread) * reach)
        return `${player.x},${player.y} ${left.x},${left.y} ${right.x},${right.y}`
      })()
    : ''

  return (
    <div className="walk-minimap" aria-hidden="true">
      <svg className="walk-minimap-frame" viewBox={`0 0 ${viewW} ${viewH}`} role="img">
        {outline && outline.length > 2 && (
          <polygon
            className="walk-minimap-room"
            points={outline.map((point) => {
              const next = at(point.x, point.y)
              return `${next.x},${next.y}`
            }).join(' ')}
          />
        )}
        {rooms.map((room) => {
          const nw = at(room.x, room.y + room.d)
          return (
            <rect
              key={room.id}
              className={current?.id === room.id ? 'walk-minimap-room is-here' : 'walk-minimap-room'}
              x={nw.x}
              y={nw.y}
              width={room.w * scale}
              height={room.d * scale}
              fill={room.kind ? KIND_FILL[room.kind] : '#cbb89a'}
            />
          )
        })}
        {items.map((item) => {
          const nw = at(item.x, item.y + item.d)
          return (
            <rect
              key={item.id}
              className="walk-minimap-item"
              x={nw.x}
              y={nw.y}
              width={item.w * scale}
              height={item.d * scale}
            />
          )
        })}
        {cone && <polygon className="walk-minimap-cone" points={cone} />}
        {player && (
          <g transform={`translate(${player.x} ${player.y}) rotate(${heading})`}>
            <polygon className="walk-minimap-you" points="0,-8 -5.5,7 5.5,7" />
          </g>
        )}
      </svg>
      <span className="walk-minimap-place">현재 위치 · {place}</span>
    </div>
  )
}
