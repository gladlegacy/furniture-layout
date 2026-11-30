import type { Point } from '../../types.ts'
import { CAD_PRESET } from './preset.ts'

export type WallBox = { x: number; y: number; w: number; d: number; kind: 'structure' | 'partition' }
export type WallEdge = { a: Point; b: Point; kind: WallBox['kind'] }

const SNAP = 1

export function snapBox(box: WallBox): WallBox {
  const x = snap(box.x)
  const y = snap(box.y)
  return { x, y, w: Math.max(SNAP, snap(box.x + box.w) - x), d: Math.max(SNAP, snap(box.y + box.d) - y), kind: box.kind }
}

/** Occupancy-grid union of axis-aligned wall boxes. Interior T/L/cross edges disappear. */
export function unionEdges(walls: WallBox[]): WallEdge[] {
  const boxes = walls.map(snapBox).filter((box) => box.w > SNAP && box.d > SNAP)
  if (!boxes.length) return []
  const xs = unique(boxes.flatMap((box) => [box.x, box.x + box.w]))
  const ys = unique(boxes.flatMap((box) => [box.y, box.y + box.d]))
  const filled = new Map<string, WallBox['kind']>()
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const cx = (xs[i]! + xs[i + 1]!) / 2
      const cy = (ys[j]! + ys[j + 1]!) / 2
      const hit = boxes.find((box) => cx > box.x + 0.2 && cx < box.x + box.w - 0.2 && cy > box.y + 0.2 && cy < box.y + box.d - 0.2)
      if (hit) filled.set(`${i},${j}`, hit.kind)
    }
  }
  const raw: WallEdge[] = []
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const kind = filled.get(`${i},${j}`)
      if (!kind) continue
      const x0 = xs[i]!
      const x1 = xs[i + 1]!
      const y0 = ys[j]!
      const y1 = ys[j + 1]!
      if (!filled.has(`${i},${j - 1}`)) raw.push({ a: { x: x0, y: y0 }, b: { x: x1, y: y0 }, kind })
      if (!filled.has(`${i},${j + 1}`)) raw.push({ a: { x: x1, y: y1 }, b: { x: x0, y: y1 }, kind })
      if (!filled.has(`${i - 1},${j}`)) raw.push({ a: { x: x0, y: y1 }, b: { x: x0, y: y0 }, kind })
      if (!filled.has(`${i + 1},${j}`)) raw.push({ a: { x: x1, y: y0 }, b: { x: x1, y: y1 }, kind })
    }
  }
  return mergeCollinear(raw.filter((edge) => Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y) > 2))
}

/** Finish faces sit on the empty side of each structure outline, 40mm off the RC face. */
export function finishFaces(edges: WallEdge[], boxes: WallBox[]): { a: Point; b: Point }[] {
  const o = CAD_PRESET.finishOffset
  const out: { a: Point; b: Point }[] = []
  for (const edge of edges) {
    if (edge.kind !== 'structure') continue
    const dx = edge.b.x - edge.a.x
    const dy = edge.b.y - edge.a.y
    const len = Math.hypot(dx, dy)
    if (len < 8) continue
    const ux = dx / len
    const uy = dy / len
    const nx = -uy
    const ny = ux
    const mid = { x: (edge.a.x + edge.b.x) / 2, y: (edge.a.y + edge.b.y) / 2 }
    const inward = boxes.some((box) => inside(mid.x + nx * 4, mid.y + ny * 4, box))
    const sx = inward ? -nx : nx
    const sy = inward ? -ny : ny
    const trim = Math.min(o, len / 3)
    out.push({
      a: { x: edge.a.x + ux * trim + sx * o, y: edge.a.y + uy * trim + sy * o },
      b: { x: edge.b.x - ux * trim + sx * o, y: edge.b.y - uy * trim + sy * o },
    })
  }
  return out
}

export function mergeCollinear(edges: WallEdge[]): WallEdge[] {
  const used = new Array(edges.length).fill(false)
  const out: WallEdge[] = []
  for (let i = 0; i < edges.length; i++) {
    if (used[i]) continue
    let cur = edges[i]!
    used[i] = true
    let grew = true
    while (grew) {
      grew = false
      for (let j = 0; j < edges.length; j++) {
        if (used[j]) continue
        const other = edges[j]!
        if (other.kind !== cur.kind || !sameAxis(cur, other)) continue
        if (near(cur.b, other.a)) {
          cur = { a: cur.a, b: other.b, kind: cur.kind }
          used[j] = true
          grew = true
        } else if (near(cur.a, other.b)) {
          cur = { a: other.a, b: cur.b, kind: cur.kind }
          used[j] = true
          grew = true
        } else if (near(cur.b, other.b)) {
          cur = { a: cur.a, b: other.a, kind: cur.kind }
          used[j] = true
          grew = true
        } else if (near(cur.a, other.a)) {
          cur = { a: cur.b, b: other.b, kind: cur.kind }
          used[j] = true
          grew = true
        }
      }
    }
    out.push(cur)
  }
  return out
}

function unique(values: number[]): number[] {
  const sorted = [...values].map(snap).sort((a, b) => a - b)
  const out: number[] = []
  for (const value of sorted) {
    if (!out.length || Math.abs(value - out[out.length - 1]!) > 0.4) out.push(value)
  }
  return out
}

function snap(value: number): number {
  return Math.round(value / SNAP) * SNAP
}

function inside(x: number, y: number, box: WallBox): boolean {
  return x > box.x + 0.4 && x < box.x + box.w - 0.4 && y > box.y + 0.4 && y < box.y + box.d - 0.4
}

function sameAxis(a: WallEdge, b: WallEdge): boolean {
  const ah = Math.abs(a.a.y - a.b.y) < 0.6
  const bh = Math.abs(b.a.y - b.b.y) < 0.6
  if (ah && bh) return Math.abs(a.a.y - b.a.y) < 0.6
  const av = Math.abs(a.a.x - a.b.x) < 0.6
  const bv = Math.abs(b.a.x - b.b.x) < 0.6
  return av && bv && Math.abs(a.a.x - b.a.x) < 0.6
}

function near(a: Point, b: Point): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < 1.2
}
