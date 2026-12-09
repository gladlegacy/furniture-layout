import type { Opening, Room, Wall } from '../types.ts'
import { edgeOf, pointInRoom } from './polygon.ts'
import { roomWindows, type UnitRoom } from './unitPlan.ts'

/** Clock time plus calendar date. Solar position is computed for Seoul. */
export type SunTime = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export const SEOUL = { lat: 37.5665, lng: 126.9780, tz: 9 }

export const DEFAULT_SUN: SunTime = { year: 2026, month: 3, day: 21, hour: 12, minute: 0 }

const BEARINGS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'] as const

export function pad2(value: number): string {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0')
}

export function formatSunClock(sun: SunTime): string {
  return `${pad2(sun.hour)}:${pad2(sun.minute)}`
}

export function minutesOfDay(sun: SunTime): number {
  const next = clampSunTime(sun)
  return next.hour * 60 + next.minute
}

export function sunAtMinutes(sun: SunTime, minutes: number): SunTime {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440
  return clampSunTime({ ...sun, hour: Math.floor(wrapped / 60), minute: wrapped % 60 })
}

export function formatSunDate(sun: SunTime): string {
  return `${sun.year}-${pad2(sun.month)}-${pad2(sun.day)}`
}

export function parseSunClock(value: string, sun: SunTime): SunTime {
  const match = /^(\d{1,2})(?::(\d{1,2}))?$/.exec(value.trim())
  if (!match) return sun
  return clampSunTime({ ...sun, hour: Number(match[1]), minute: match[2] == null ? 0 : Number(match[2]) })
}

export function parseSunDate(value: string, sun: SunTime): SunTime {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return sun
  return clampSunTime({ ...sun, year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) })
}

export function clampSunTime(sun: SunTime): SunTime {
  const year = Number.isFinite(sun.year) ? Math.min(2100, Math.max(1900, Math.round(sun.year))) : 2026
  const month = Math.min(12, Math.max(1, Math.round(sun.month) || 1))
  const last = new Date(year, month, 0).getDate()
  const day = Math.min(last, Math.max(1, Math.round(sun.day) || 1))
  const hour = Math.min(23, Math.max(0, Math.round(sun.hour) || 0))
  const minute = Math.min(59, Math.max(0, Math.round(sun.minute) || 0))
  return { year, month, day, hour, minute }
}

export type SolarPosition = { azimuth: number; altitude: number }

/** NOAA solar geometry. Azimuth is degrees clockwise from north. */
export function solarPosition(sun: SunTime): SolarPosition {
  const { year, month, day, hour, minute } = clampSunTime(sun)
  const start = Date.UTC(year, 0, 0)
  const now = Date.UTC(year, month - 1, day)
  const n = (now - start) / 86400000
  const clock = hour + minute / 60
  const gamma = (2 * Math.PI / 365) * (n - 1 + (clock - 12) / 24)
  const eqTime = 229.18 * (
    0.000075
    + 0.001868 * Math.cos(gamma)
    - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma)
    - 0.040849 * Math.sin(2 * gamma)
  )
  const decl = (
    0.006918
    - 0.399912 * Math.cos(gamma)
    + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma)
    + 0.00148 * Math.sin(3 * gamma)
  )
  const timeOffset = eqTime + 4 * SEOUL.lng - 60 * SEOUL.tz
  const trueSolar = clock * 60 + timeOffset
  const hourAngle = trueSolar / 4 - 180
  const lat = (SEOUL.lat * Math.PI) / 180
  const ha = (hourAngle * Math.PI) / 180
  const sinAlt = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha)
  const altitude = Math.asin(clamp(sinAlt, -1, 1))
  const cosAz = (Math.sin(decl) - Math.sin(lat) * Math.sin(altitude)) / Math.max(1e-6, Math.cos(lat) * Math.cos(altitude))
  let azimuth = Math.acos(clamp(cosAz, -1, 1))
  if (hourAngle > 0) azimuth = 2 * Math.PI - azimuth
  return {
    azimuth: (azimuth * 180) / Math.PI,
    altitude: (altitude * 180) / Math.PI,
  }
}

export function sunAzimuth(sun: SunTime): number {
  return solarPosition(sun).azimuth
}

export function sunAltitude(sun: SunTime): number {
  return solarPosition(sun).altitude
}

export function sunUp(sun: SunTime): boolean {
  return solarPosition(sun).altitude > 0
}

export function sunBearingParts(sun: SunTime): { dir: string; altitude: string } {
  const { azimuth, altitude } = solarPosition(sun)
  if (altitude <= 0) return { dir: '일몰', altitude: '' }
  const index = Math.round(azimuth / 45) % 8
  return { dir: BEARINGS[index] ?? '남', altitude: `${Math.round(altitude)}°` }
}

export function sunBearingLabel(sun: SunTime): string {
  const { dir, altitude } = sunBearingParts(sun)
  return altitude ? `${dir} ${altitude}` : dir
}

export function sunVector(sun: SunTime): { x: number; y: number; z: number } {
  const { azimuth, altitude } = solarPosition(sun)
  const az = (azimuth * Math.PI) / 180
  const alt = (Math.max(altitude, 0) * Math.PI) / 180
  const reach = Math.cos(alt)
  return { x: Math.sin(az) * reach, y: Math.sin(alt), z: Math.cos(az) * reach }
}

export function sunPosition(cx: number, cz: number, span: number, sun: SunTime): [number, number, number] {
  const v = sunVector(sun)
  const dist = Math.max(span * 1.85, 6)
  const height = sunUp(sun) ? v.y * dist : -Math.abs(dist * 0.15)
  return [cx + v.x * dist, height, cz + v.z * dist]
}

export function sunColor(sun: SunTime): string {
  const { azimuth, altitude } = solarPosition(sun)
  if (altitude <= 0) return '#9aa7b8'
  if (altitude < 10) return '#ff8a3a'
  if (altitude < 22) return '#ffb56a'
  const east = Math.sin((azimuth * Math.PI) / 180)
  if (east > 0.35) return '#ffe3a3'
  if (east < -0.35) return '#ffb56a'
  return '#ffd89a'
}

export function windowFacesSun(outwardX: number, outwardZ: number, sun: SunTime): boolean {
  if (!sunUp(sun)) return false
  const v = sunVector(sun)
  return outwardX * v.x + outwardZ * v.z > 0.18
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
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

export function sunBands(minX: number, minY: number, width: number, depth: number, sun: SunTime): SunBand[] {
  const { azimuth, altitude } = solarPosition(sun)
  if (altitude <= 0) return []
  const alt = (altitude * Math.PI) / 180
  const floorReach = 250 / Math.max(Math.tan(alt), 0.22)
  const reach = Math.min(Math.min(width, depth) * 0.42, Math.max(28, floorReach))
  const east = Math.sin((azimuth * Math.PI) / 180)
  const north = Math.cos((azimuth * Math.PI) / 180)
  const bands: SunBand[] = []
  const thick = (weight: number) => Math.max(18, reach * Math.min(1, 0.35 + Math.abs(weight)))
  if (north < -0.12) bands.push({ x: minX, y: minY, w: width, d: thick(-north) })
  if (north > 0.12) bands.push({ x: minX, y: minY + depth - thick(north), w: width, d: thick(north) })
  if (east < -0.12) bands.push({ x: minX, y: minY, w: thick(-east), d: depth })
  if (east > 0.12) bands.push({ x: minX + width - thick(east), y: minY, w: thick(east), d: depth })
  return bands
}

const OUTWARD: Record<Wall, { x: number; z: number }> = {
  south: { x: 0, z: -1 },
  north: { x: 0, z: 1 },
  east: { x: 1, z: 0 },
  west: { x: -1, z: 0 },
}

export function lightsFromUnitRooms(rooms: UnitRoom[]): WindowLight[] {
  return rooms.flatMap((room) =>
    roomWindows(room).map((opening) => {
      const along = opening.wall === 'north' || opening.wall === 'south'
      const mid = opening.offset + opening.width / 2
      const x = (along ? room.x + mid : opening.wall === 'west' ? room.x : room.x + room.w) / 100
      const z = (along ? (opening.wall === 'south' ? room.y : room.y + room.d) : room.y + mid) / 100
      const face = OUTWARD[opening.wall]
      return {
        x,
        y: (opening.sill + opening.height / 2) / 100,
        z,
        width: opening.width / 100,
        height: opening.height / 100,
        outwardX: face.x,
        outwardZ: face.z,
      }
    }),
  )
}

export function lightsFromOpenings(room: Room, openings: Opening[]): WindowLight[] {
  return openings.flatMap((opening) => {
    if (opening.kind !== 'window') return []
    const edge = edgeOf(room, opening.edge)
    if (!edge) return []
    const t = (opening.offset + opening.width / 2) / (edge.length || 1)
    const len = edge.length || 1
    const left = { x: -edge.dy / len, y: edge.dx / len }
    const mid = { x: edge.a.x + edge.dx * t, y: edge.a.y + edge.dy * t }
    const probe = { x: mid.x + left.x * 12, y: mid.y + left.y * 12 }
    const inward = pointInRoom(probe, room.outline, room.holes ?? []) ? left : { x: -left.x, y: -left.y }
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
