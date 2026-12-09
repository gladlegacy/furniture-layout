import { boundsOf, edgeOf, getEdge, pointInRoom } from '../polygon.ts'
import { doorSwingPoints, passageSpans, planBounds, roomDoors, roomWindows, wallSegments, type UnitOpening, type UnitPlan, type UnitRoom } from '../unitPlan.ts'
import { CAD_PRESET } from './preset.ts'
import type { SectionAxis, SectionBehind, SectionCut, SectionHit, SectionSlice } from './sectionTypes.ts'
import type { CadSource } from './types.ts'
import type { Placed, Scene } from '../../types.ts'

const MM = 10
const TOUCH = 6

export function defaultSectionCut(source: CadSource, mark = 'A'): SectionCut {
  if (source.kind === 'unit') return planSectionCut(source.plan, mark)
  const box = boundsOf(source.scene.room.outline)
  return { id: `cut-${mark}`, mark, axis: 'h', at: Math.round((box.minY + box.maxY) / 2), look: 1 }
}

/** Horizontal A-A' and vertical B-B' through the main space of a 배치시안. */
export function planSectionCuts(plan: UnitPlan): SectionCut[] {
  const rooms = plan.rooms
  const box = planBounds(rooms)
  const host = rooms.find((room) => room.kind === 'living')
    ?? [...rooms].sort((a, b) => b.w * b.d - a.w * a.d)[0]
  const y = host ? host.y + host.d / 2 : box.depth / 2
  const x = host ? host.x + host.w / 2 : box.width / 2
  return [
    { id: 'cut-A', mark: 'A', axis: 'h', at: Math.round(y), look: 1 },
    { id: 'cut-B', mark: 'B', axis: 'v', at: Math.round(x), look: 1 },
  ]
}

export function planSectionCut(plan: UnitPlan, mark = 'A'): SectionCut {
  const pair = planSectionCuts(plan)
  return pair.find((cut) => cut.mark === mark) ?? pair[0]!
}

const H_MARKS = ['A', 'C', 'E', 'G', 'I', 'K', 'M', 'O']
const V_MARKS = ['B', 'D', 'F', 'H', 'J', 'L', 'N', 'P']
export const MAX_CUTS_PER_AXIS = H_MARKS.length

export function nextCutMark(cuts: SectionCut[], axis: SectionAxis): string | null {
  const pool = axis === 'h' ? H_MARKS : V_MARKS
  const used = new Set(cuts.map((cut) => cut.mark))
  return pool.find((mark) => !used.has(mark)) ?? null
}

export function nextCutAt(plan: UnitPlan, cuts: SectionCut[], axis: SectionAxis): number {
  const box = planBounds(plan.rooms)
  const max = axis === 'h' ? box.depth : box.width
  const used = cuts.filter((cut) => cut.axis === axis).map((cut) => cut.at)
  const gap = Math.max(36, max * 0.08)
  for (const t of [0.5, 0.28, 0.72, 0.4, 0.6, 0.18, 0.82, 0.35]) {
    const at = Math.round(max * t)
    if (used.every((value) => Math.abs(value - at) > gap)) return Math.max(0, Math.min(max, at))
  }
  return Math.round(max / 2)
}

export function extractSectionSlice(source: CadSource, cut: SectionCut): SectionSlice {
  if (source.kind === 'unit') return sliceUnit(source.plan, source.furnitureByRoom ?? {}, cut)
  return sliceScene(source.scene, source.placed ?? [], cut)
}

function sliceUnit(plan: UnitPlan, furnitureByRoom: Record<string, Placed[]>, cut: SectionCut): SectionSlice {
  const box = planBounds(plan.rooms)
  const minX = 0
  const minY = 0
  const maxX = box.width
  const maxY = box.depth
  const along0 = 0
  const along1 = (cut.axis === 'h' ? maxX : maxY) * MM
  const at = clamp(cut.at, cut.axis === 'h' ? minY : minX, cut.axis === 'h' ? maxY : maxX)
  const alongOf = (x: number, y: number) => {
    const raw = cut.axis === 'h' ? x : y
    const span = cut.axis === 'h' ? maxX : maxY
    return (cut.look >= 0 ? raw : span - raw) * MM
  }
  const hits: SectionHit[] = []
  const behind: SectionBehind[] = []
  const spans = passageSpans(plan.rooms, plan.passages ?? [])
  const seenWall = new Map<number, SectionHit & { kind: 'wall' }>()

  for (const room of plan.rooms) {
    if (!crossesRoom(room, cut.axis, at)) continue
    const a = alongOf(room.x, room.y)
    const b = alongOf(room.x + room.w, room.y + room.d)
    hits.push({
      kind: 'space',
      along0: Math.min(a, b),
      along1: Math.max(a, b),
      name: room.name,
      roomKind: room.kind,
      drop: dropOf(room),
    })
    if (room.name.includes('계단') || room.name.includes('ST')) {
      hits.push({ kind: 'stair', along0: Math.min(a, b), along1: Math.max(a, b) })
    }
    wallSegments(room, spans).forEach((segment) => {
      const hit = wallHit(segment, cut.axis, at, alongOf, envelope(segment, minX, minY, maxX, maxY))
      if (!hit) return
      const key = Math.round(hit.along / 40)
      const prev = seenWall.get(key)
      if (!prev || (hit.structure && !prev.structure) || hit.thick > prev.thick) seenWall.set(key, hit)
    })
    for (const opening of roomDoors(room)) {
      const punched = openingHit(room, opening, 'door', cut, at, alongOf)
      if (punched) hits.push(punched)
      const elev = elevationOpening(room, opening, 'door', cut, at, alongOf)
      if (elev) behind.push(elev)
    }
    for (const window of roomWindows(room)) {
      const punched = openingHit(room, window, 'window', cut, at, alongOf)
      if (punched) hits.push(punched)
      const elev = elevationOpening(room, window, 'window', cut, at, alongOf)
      if (elev) behind.push(elev)
    }
    const items = furnitureByRoom[room.id] ?? []
    for (const item of items) {
      const wx = room.x + item.x + item.w / 2
      const wy = room.y + item.y + item.d / 2
      if (!onLookSide(cut.axis, at, cut.look, wx, wy)) continue
      const width = (cut.axis === 'h' ? item.w : item.d) * MM
      behind.push({
        along: alongOf(wx, wy) - width / 2,
        width,
        height: Math.max(400, (item.h || 80) * MM),
        label: item.type,
        kind: 'furniture',
      })
    }
  }

  hits.push(...seenWall.values())
  const size = CAD_PRESET.columnSize
  const corners = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ]
  for (const corner of corners) {
    const pos = cut.axis === 'h' ? corner.y : corner.x
    if (Math.abs(pos - at) > size / MM / 2 + 4) continue
    hits.push({ kind: 'column', along: alongOf(corner.x, corner.y), size })
  }

  hits.sort((a, b) => startOf(a) - startOf(b))
  return { cut: { ...cut, at }, along0, along1, hits, behind }
}

function interiorSpans(room: Scene['room'], axis: SectionCut['axis'], at: number): { a: number; b: number }[] {
  const events: number[] = []
  const rings = [room.outline, ...(room.holes ?? [])]
  for (const ring of rings) {
    for (let index = 0; index < ring.length; index++) {
      const a = ring[index]!
      const b = ring[(index + 1) % ring.length]!
      if (axis === 'h') {
        if (Math.abs(a.y - b.y) <= 1) continue
        if ((at - a.y) * (at - b.y) > 1) continue
        const t = (at - a.y) / (b.y - a.y || 1)
        if (t < -0.02 || t > 1.02) continue
        events.push(a.x + (b.x - a.x) * t)
      } else {
        if (Math.abs(a.x - b.x) <= 1) continue
        if ((at - a.x) * (at - b.x) > 1) continue
        const t = (at - a.x) / (b.x - a.x || 1)
        if (t < -0.02 || t > 1.02) continue
        events.push(a.y + (b.y - a.y) * t)
      }
    }
  }
  const marks = [...events].sort((a, b) => a - b).filter((value, index, all) => index === 0 || Math.abs(value - all[index - 1]!) > 0.8)
  const spans: { a: number; b: number }[] = []
  for (let index = 0; index < marks.length - 1; index++) {
    const a = marks[index]!
    const b = marks[index + 1]!
    if (b - a < 2) continue
    const mid = (a + b) / 2
    const point = axis === 'h' ? { x: mid, y: at } : { x: at, y: mid }
    if (pointInRoom(point, room.outline, room.holes ?? [])) spans.push({ a, b })
  }
  return spans
}

function sliceScene(scene: Scene, placed: Placed[], cut: SectionCut): SectionSlice {
  const box = boundsOf(scene.room.outline)
  const along1 = (cut.axis === 'h' ? box.maxX - box.minX : box.maxY - box.minY) * MM
  const at = clamp(cut.at, cut.axis === 'h' ? box.minY : box.minX, cut.axis === 'h' ? box.maxY : box.maxX)
  const alongOf = (x: number, y: number) => {
    const raw = cut.axis === 'h' ? x - box.minX : y - box.minY
    const span = cut.axis === 'h' ? box.maxX - box.minX : box.maxY - box.minY
    return (cut.look >= 0 ? raw : span - raw) * MM
  }
  const hits: SectionHit[] = []
  for (const span of interiorSpans(scene.room, cut.axis, at)) {
    const a = alongOf(cut.axis === 'h' ? span.a : at, cut.axis === 'h' ? at : span.a)
    const b = alongOf(cut.axis === 'h' ? span.b : at, cut.axis === 'h' ? at : span.b)
    hits.push({ kind: 'space', along0: Math.min(a, b), along1: Math.max(a, b), name: '방', roomKind: 'living', drop: 0 })
  }
  const rings = [scene.room.outline, ...(scene.room.holes ?? [])]
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const edge = getEdge(ring, i)
      if (!edge) continue
      const hit = wallHit({ x1: edge.a.x, y1: edge.a.y, x2: edge.b.x, y2: edge.b.y }, cut.axis, at, alongOf, true)
      if (hit) hits.push(hit)
    }
  }
  for (const opening of scene.openings) {
    const host = edgeOf(scene.room, opening.edge)
    const edge = host?.a
    const next = host?.b
    if (!edge || !next) continue
    const horizontal = Math.abs(edge.y - next.y) < TOUCH
    const wallAlong = horizontal ? edge.y : edge.x
    const from = horizontal ? Math.min(edge.x, next.x) : Math.min(edge.y, next.y)
    const perpendicular = cut.axis === 'h' ? !horizontal : horizontal
    if (perpendicular) {
      if (at < from - TOUCH || at > from + Math.abs((horizontal ? next.x - edge.x : next.y - edge.y)) + TOUCH) continue
      if (cut.axis === 'h' ? horizontal : !horizontal) continue
      hits.push({
        kind: 'opening',
        along: alongOf(horizontal ? from + opening.offset : wallAlong, horizontal ? wallAlong : from + opening.offset),
        width: CAD_PRESET.structureThickness,
        type: opening.kind,
        sill: (opening.sill || 90) * MM,
        height: (opening.height || (opening.kind === 'door' ? 210 : 110)) * MM,
      })
    }
  }
  const behind: SectionBehind[] = placed
    .filter((item) => onLookSide(cut.axis, at, cut.look, item.x + item.w / 2, item.y + item.d / 2))
    .map((item) => ({
      along: alongOf(item.x, item.y),
      width: (cut.axis === 'h' ? item.w : item.d) * MM,
      height: Math.max(400, (item.h || 80) * MM),
      label: item.type,
      kind: 'furniture' as const,
    }))
  return { cut: { ...cut, at }, along0: 0, along1, hits, behind }
}

function wallHit(
  segment: { x1: number; y1: number; x2: number; y2: number },
  axis: SectionCut['axis'],
  at: number,
  alongOf: (x: number, y: number) => number,
  structure: boolean,
): (SectionHit & { kind: 'wall' }) | null {
  const horizontal = Math.abs(segment.y1 - segment.y2) <= TOUCH
  const vertical = Math.abs(segment.x1 - segment.x2) <= TOUCH
  const thick = structure ? CAD_PRESET.structureThickness : CAD_PRESET.partitionThickness
  if (axis === 'h' && vertical) {
    const y0 = Math.min(segment.y1, segment.y2)
    const y1 = Math.max(segment.y1, segment.y2)
    if (at < y0 - 1 || at > y1 + 1) return null
    return { kind: 'wall', along: alongOf(segment.x1, at), thick, structure }
  }
  if (axis === 'v' && horizontal) {
    const x0 = Math.min(segment.x1, segment.x2)
    const x1 = Math.max(segment.x1, segment.x2)
    if (at < x0 - 1 || at > x1 + 1) return null
    return { kind: 'wall', along: alongOf(at, segment.y1), thick, structure }
  }
  return null
}

function openingHit(
  room: UnitRoom,
  opening: UnitOpening & { sill?: number; height?: number },
  type: 'door' | 'window',
  cut: SectionCut,
  at: number,
  alongOf: (x: number, y: number) => number,
): (SectionHit & { kind: 'opening' }) | null {
  const swing = doorSwingPoints(room, opening)
  const mid = { x: (swing.hinge.x + swing.closed.x) / 2, y: (swing.hinge.y + swing.closed.y) / 2 }
  const wallPerp = cut.axis === 'h' ? opening.wall === 'east' || opening.wall === 'west' : opening.wall === 'north' || opening.wall === 'south'
  if (!wallPerp) return null
  const range0 = cut.axis === 'h' ? Math.min(swing.hinge.y, swing.closed.y) : Math.min(swing.hinge.x, swing.closed.x)
  const range1 = cut.axis === 'h' ? Math.max(swing.hinge.y, swing.closed.y) : Math.max(swing.hinge.x, swing.closed.x)
  if (at < range0 - 2 || at > range1 + 2) return null
  return {
    kind: 'opening',
    along: alongOf(mid.x, mid.y),
    width: CAD_PRESET.structureThickness,
    type,
    sill: type === 'window' ? (opening.sill ?? 90) * MM : 0,
    height: type === 'window' ? (opening.height ?? 110) * MM : 2100,
  }
}

function elevationOpening(
  room: UnitRoom,
  opening: { wall: 'north' | 'south' | 'east' | 'west'; offset: number; width: number; sill?: number; height?: number },
  type: 'door' | 'window',
  cut: SectionCut,
  at: number,
  alongOf: (x: number, y: number) => number,
): SectionBehind | null {
  const far = cut.axis === 'h' ? (cut.look >= 0 ? 'north' : 'south') : cut.look >= 0 ? 'east' : 'west'
  if (opening.wall !== far) return null
  if (!crossesRoom(room, cut.axis, at)) return null
  const swing = doorSwingPoints(room, opening)
  const a = alongOf(swing.hinge.x, swing.hinge.y)
  const b = alongOf(swing.closed.x, swing.closed.y)
  return {
    along: Math.min(a, b),
    width: Math.abs(b - a),
    height: type === 'window' ? (opening.height ?? 110) * MM : 2100,
    label: type === 'window' ? 'W' : 'D',
    kind: 'door',
  }
}

function crossesRoom(room: UnitRoom, axis: SectionCut['axis'], at: number): boolean {
  if (axis === 'h') return at >= room.y - 1 && at <= room.y + room.d + 1
  return at >= room.x - 1 && at <= room.x + room.w + 1
}

function onLookSide(axis: SectionCut['axis'], at: number, look: 1 | -1, x: number, y: number): boolean {
  const pos = axis === 'h' ? y : x
  return look >= 0 ? pos > at + 2 : pos < at - 2
}

function envelope(segment: { x1: number; y1: number; x2: number; y2: number }, minX: number, minY: number, maxX: number, maxY: number): boolean {
  const mx = (segment.x1 + segment.x2) / 2
  const my = (segment.y1 + segment.y2) / 2
  return Math.abs(mx - minX) <= 2 || Math.abs(mx - maxX) <= 2 || Math.abs(my - minY) <= 2 || Math.abs(my - maxY) <= 2
}

function dropOf(room: UnitRoom): number {
  const title = `${room.kind}${room.name}`
  if (title.includes('bathroom') || title.includes('화장실')) return 50
  if (title.includes('entrance') || title.includes('현관')) return 30
  if (title.includes('발코니') || title.includes('balcony') || title.includes('refuge') || title.includes('대피')) return 100
  return 0
}

function startOf(hit: SectionHit): number {
  if (hit.kind === 'space' || hit.kind === 'stair') return hit.along0
  return hit.along
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
