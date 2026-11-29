import type { Opening, Room, Wall } from '../types.ts'
import { getEdge, inwardNormal, signedArea } from './polygon.ts'
import type { UnitRoom } from './unitPlan.ts'

export type SunWay = 'east' | 'southeast' | 'south' | 'southwest' | 'west' | 'northwest' | 'north' | 'northeast'

export const SUN_WAYS: { id: SunWay; label: string; azimuth: number }[] = [
  { id: 'east', label: '동', azimuth: 90 },
  { id: 'southeast', label: '남동', azimuth: 135 },
  { id: 'south', label: '남', azimuth: 180 },
  { id: 'southwest', label: '남서', azimuth: 225 },
  { id: 'west', label: '서', azimuth: 270 },
  { id: 'northwest', label: '북서', azimuth: 315 },
  { id: 'north', label: '북', azimuth: 0 },
  { id: 'northeast', label: '북동', azimuth: 45 },
]

export const DEFAULT_SUN: SunWay = 'south'

export function sunAzimuth(way: SunWay): number {
  return SUN_WAYS.find((item) => item.id === way)?.azimuth ?? 180
}

export function sunAltitude(way: SunWay): number {
  if (way === 'south') return 46
  if (way === 'southeast' || way === 'southwest') return 40
  if (way === 'east' || way === 'west') return 34
  if (way === 'northeast' || way === 'northwest') return 30
  return 28
}

export function sunVector(way: SunWay): { x: number; y: number; z: number } {
  const az = (sunAzimuth(way) * Math.PI) / 180
  const alt = (sunAltitude(way) * Math.PI) / 180
  const reach = Math.cos(alt)
  return { x: Math.sin(az) * reach, y: Math.sin(alt), z: Math.cos(az) * reach }
}

export function sunPosition(cx: number, cz: number, span: number, way: SunWay): [number, number, number] {
  const v = sunVector(way)
  const dist = Math.max(span * 1.85, 6)
  return [cx + v.x * dist, v.y * dist, cz + v.z * dist]
}

export function sunColor(way: SunWay): string {
  if (way === 'west' || way === 'southwest') return '#ffb56a'
  if (way === 'east' || way === 'southeast') return '#ffe3a3'
  if (way === 'north' || way === 'northeast' || way === 'northwest') return '#dbe7f4'
  return '#ffd89a'
}

export function windowFacesSun(outwardX: number, outwardZ: number, way: SunWay): boolean {
  const v = sunVector(way)
  return outwardX * v.x + outwardZ * v.z > 0.18
}

export type WindowLight = {
  x: number
  y: number
  z: number
  width: number
  height: number
  outwardX: number
  outwardZ: number
}

export type CeilingSlab = {
  x: number
  z: number
  w: number
  d: number
  height: number
}

export type SunBand = { x: number; y: number; w: number; d: number }

export function sunBands(minX: number, minY: number, width: number, depth: number, way: SunWay): SunBand[] {
  const reach = Math.min(110, Math.max(36, Math.min(width, depth) * 0.16))
  const east = way.includes('east')
  const west = way.includes('west')
  const north = way === 'north' || way === 'northeast' || way === 'northwest'
  const south = way === 'south' || way === 'southeast' || way === 'southwest'
  const bands: SunBand[] = []
  if (south) bands.push({ x: minX, y: minY, w: width, d: reach })
  if (north) bands.push({ x: minX, y: minY + depth - reach, w: width, d: reach })
  if (west) bands.push({ x: minX, y: minY, w: reach, d: depth })
  if (east) bands.push({ x: minX + width - reach, y: minY, w: reach, d: depth })
  return bands
}

const OUTWARD: Record<Wall, { x: number; z: number }> = {
  south: { x: 0, z: -1 },
  north: { x: 0, z: 1 },
  east: { x: 1, z: 0 },
  west: { x: -1, z: 0 },
}

export function lightsFromUnitRooms(rooms: UnitRoom[]): WindowLight[] {
  return rooms.flatMap((room) => {
    if (!room.window) return []
    const opening = room.window
    const along = opening.wall === 'north' || opening.wall === 'south'
    const mid = opening.offset + opening.width / 2
    const x = (along ? room.x + mid : opening.wall === 'west' ? room.x : room.x + room.w) / 100
    const z = (along ? (opening.wall === 'south' ? room.y : room.y + room.d) : room.y + mid) / 100
    const face = OUTWARD[opening.wall]
    return [{
      x,
      y: (opening.sill + opening.height / 2) / 100,
      z,
      width: opening.width / 100,
      height: opening.height / 100,
      outwardX: face.x,
      outwardZ: face.z,
    }]
  })
}

export function lightsFromOpenings(room: Room, openings: Opening[]): WindowLight[] {
  const ccw = signedArea(room.outline) >= 0
  return openings.flatMap((opening) => {
    if (opening.kind !== 'window') return []
    const edge = getEdge(room.outline, opening.edge)
    if (!edge) return []
    const t = (opening.offset + opening.width / 2) / (edge.length || 1)
    const inward = inwardNormal(edge.a, edge.b, ccw)
    return [{
      x: (edge.a.x + edge.dx * t) / 100,
      y: (opening.sill + opening.height / 2) / 100,
      z: (edge.a.y + edge.dy * t) / 100,
      width: opening.width / 100,
      height: opening.height / 100,
      outwardX: -inward.x,
      outwardZ: -inward.y,
    }]
  })
}

export function ceilingsFromRooms(rooms: UnitRoom[], height = 2.5): CeilingSlab[] {
  return rooms.map((room) => ({
    x: (room.x + room.w / 2) / 100,
    z: (room.y + room.d / 2) / 100,
    w: room.w / 100,
    d: room.d / 100,
    height,
  }))
}
