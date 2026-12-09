import type { Opening, Point, Rect, RoomShape, Scene } from '../types.ts'
import { boundsOf, getEdge, roomArea, signedArea } from './polygon.ts'

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function shapeScene(scene: Scene, shape: RoomShape): Scene {
  const built = buildShape(shape)
  return {
    ...scene,
    room: { ...scene.room, outline: built.outline, holes: built.holes, shape: built.shape },
    openings: built.openings,
    keepOut: built.keepOut,
  }
}

export function buildShape(shape: RoomShape): {
  outline: Point[]
  holes: Point[][]
  shape: RoomShape
  openings: Opening[]
  keepOut: Rect[]
} {
  if (shape.kind === 'rect') return rectangle(shape.width, shape.depth)
  if (shape.kind === 'l') return lShape(shape)
  if (shape.kind === 'u') return uShape(shape)
  return courtyard(shape)
}

function rectangle(width: number, depth: number) {
  const w = clamp(width, 200, 2000)
  const d = clamp(depth, 200, 2000)
  const outline = ring(0, 0, w, d)
  return {
    outline,
    holes: [] as Point[][],
    shape: { kind: 'rect' as const, width: w, depth: d },
    openings: [
      door(0, 40, 90),
      window(2, Math.max(20, w / 2 - 80), Math.min(160, w - 80)),
    ],
    keepOut: [] as Rect[],
  }
}

function lShape(shape: Extract<RoomShape, { kind: 'l' }>) {
  const width = clamp(shape.width, 360, 2000)
  const depth = clamp(shape.depth, 360, 2000)
  const notchW = clamp(shape.notchW, 100, width - 140)
  const notchD = clamp(shape.notchD, 100, depth - 140)
  const foot = depth - notchD
  const innerX = width - notchW
  let outline: Point[] = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: foot },
    { x: innerX, y: foot },
    { x: innerX, y: depth },
    { x: 0, y: depth },
  ]
  if (shape.flip) outline = mirrorX(outline, width)
  const corner = shape.flip ? { x: notchW, y: foot } : { x: innerX, y: foot }
  const keepOut = [
    { x: corner.x - (shape.flip ? 0 : 90), y: corner.y - 90, w: 90, d: 90 },
    { x: corner.x - (shape.flip ? 0 : 90), y: corner.y, w: 90, d: 90 },
  ].filter((zone) => zoneInside(zone, outline))
  const openings = [
    door(longestFacing(outline, 'south'), 30, 90),
    ...innerEdges(outline).filter((index) => (getEdge(outline, index)?.length ?? 0) >= 100).slice(0, 2).map((index) => window(index, 20, 120)),
  ]
  return {
    outline,
    holes: [] as Point[][],
    shape: { kind: 'l' as const, width, depth, notchW, notchD, flip: shape.flip },
    openings,
    keepOut,
  }
}

function uShape(shape: Extract<RoomShape, { kind: 'u' }>) {
  const width = clamp(shape.width, 420, 2000)
  const depth = clamp(shape.depth, 320, 2000)
  const wing = clamp(shape.wing, 110, width / 2 - 50)
  const courtD = clamp(shape.courtD, 100, depth - 110)
  const outline: Point[] = [
    { x: 0, y: 0 },
    { x: wing, y: 0 },
    { x: wing, y: courtD },
    { x: width - wing, y: courtD },
    { x: width - wing, y: 0 },
    { x: width, y: 0 },
    { x: width, y: depth },
    { x: 0, y: depth },
  ]
  const inner = innerEdges(outline)
  const keepOut = [
    { x: 0, y: courtD, w: width, d: 60 },
    { x: wing - 60, y: 0, w: 60, d: courtD },
    { x: width - wing, y: 0, w: 60, d: courtD },
  ].filter((zone) => zoneInside(zone, outline))
  return {
    outline,
    holes: [] as Point[][],
    shape: { kind: 'u' as const, width, depth, wing, courtD },
    openings: [
      door(longestFacing(outline, 'west'), 40, 90),
      ...inner.map((index) => window(index, 16, Math.min(140, (getEdge(outline, index)?.length ?? 140) - 32))),
    ],
    keepOut,
  }
}

function courtyard(shape: Extract<RoomShape, { kind: 'courtyard' }>) {
  const width = clamp(shape.width, 480, 2000)
  const depth = clamp(shape.depth, 420, 2000)
  const holeW = clamp(shape.holeW, 100, width - 180)
  const holeD = clamp(shape.holeD, 100, depth - 180)
  const mx = (width - holeW) / 2
  const my = (depth - holeD) / 2
  const outline = ring(0, 0, width, depth)
  const hole: Point[] = [
    { x: mx, y: my },
    { x: mx + holeW, y: my },
    { x: mx + holeW, y: my + holeD },
    { x: mx, y: my + holeD },
  ]
  const keepOut = [
    { x: mx, y: my - 60, w: holeW, d: 60 },
    { x: mx, y: my + holeD, w: holeW, d: 60 },
    { x: mx - 60, y: my, w: 60, d: holeD },
    { x: mx + holeW, y: my, w: 60, d: holeD },
  ]
  return {
    outline,
    holes: [hole],
    shape: { kind: 'courtyard' as const, width, depth, holeW, holeD },
    openings: [
      door(0, 40, 90),
      window(4, 20, Math.min(140, holeW - 40)),
      window(5, 20, Math.min(120, holeD - 40)),
      window(6, 20, Math.min(140, holeW - 40)),
      window(7, 20, Math.min(120, holeD - 40)),
    ],
    keepOut,
  }
}

function ring(x: number, y: number, w: number, d: number): Point[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + d },
    { x, y: y + d },
  ]
}

function door(edge: number, offset: number, width: number): Opening {
  return { id: `door-${edge}`, kind: 'door', edge, offset, width, sill: 0, height: 200 }
}

function window(edge: number, offset: number, width: number): Opening {
  return { id: `window-${edge}`, kind: 'window', edge, offset, width: Math.max(40, width), sill: 90, height: 120 }
}

function mirrorX(outline: Point[], width: number): Point[] {
  return outline.map((point) => ({ x: width - point.x, y: point.y })).reverse()
}

function longestFacing(outline: Point[], side: 'south' | 'west'): number {
  const wantY = side === 'south'
  let best = 0
  let bestLen = -1
  for (let index = 0; index < outline.length; index++) {
    const edge = getEdge(outline, index)
    if (!edge) continue
    const horizontal = Math.abs(edge.dy) < 1
    if (wantY !== horizontal) continue
    const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
    const into = wantY ? mid.y + 8 : mid.x + 8
    const probe = wantY ? { x: mid.x, y: into } : { x: into, y: mid.y }
    if (!insideOutline(probe, outline)) continue
    if (edge.length > bestLen) {
      bestLen = edge.length
      best = index
    }
  }
  return best
}

function innerEdges(outline: Point[]): number[] {
  const box = boundsOf(outline)
  const found: number[] = []
  for (let index = 0; index < outline.length; index++) {
    const edge = getEdge(outline, index)
    if (!edge || edge.length < 80) continue
    const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
    const onBox = Math.abs(mid.x - box.minX) < 1.5 || Math.abs(mid.x - box.maxX) < 1.5 || Math.abs(mid.y - box.minY) < 1.5 || Math.abs(mid.y - box.maxY) < 1.5
    if (!onBox) found.push(index)
  }
  return found
}

function zoneInside(zone: Rect, outline: Point[]): boolean {
  const samples = [
    { x: zone.x + 2, y: zone.y + 2 },
    { x: zone.x + zone.w - 2, y: zone.y + 2 },
    { x: zone.x + zone.w - 2, y: zone.y + zone.d - 2 },
    { x: zone.x + 2, y: zone.y + zone.d - 2 },
  ]
  return samples.every((point) => insideOutline(point, outline))
}

function insideOutline(point: Point, outline: Point[]): boolean {
  if (signedArea(outline) === 0) return false
  return roomArea(outline) > 0 && pointInOutline(point, outline)
}

function pointInOutline(point: Point, outline: Point[]): boolean {
  let inside = false
  for (let index = 0, prev = outline.length - 1; index < outline.length; prev = index++) {
    const a = outline[index]!
    const b = outline[prev]!
    const crosses = (a.y > point.y) !== (b.y > point.y)
    if (!crosses) continue
    const x = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    if (point.x < x) inside = !inside
  }
  return inside
}
