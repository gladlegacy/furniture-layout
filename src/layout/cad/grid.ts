import { toCadCoordinates, toCadScale } from './coordinates.ts'
import { CAD_PRESET, cadLayerOf, formatArchMm } from './preset.ts'
import type { CadDimension, CadStroke, CadText } from './types.ts'

export type GridSeg = { x1: number; y1: number; x2: number; y2: number; kind: 'structure' | 'partition' }
export type GridOpening = { hinge: { x: number; y: number }; closed: { x: number; y: number } }
export type GridBounds = { minX: number; minY: number; maxX: number; maxY: number }

const SNAP = 8

export function buildGridAnnotation(
  segs: GridSeg[],
  openings: GridOpening[],
  bounds: GridBounds,
): { strokes: CadStroke[]; texts: CadText[]; dimensions: CadDimension[] } {
  const xs = unique([bounds.minX, bounds.maxX, ...segs.filter((seg) => Math.abs(seg.x1 - seg.x2) <= SNAP).map((seg) => (seg.x1 + seg.x2) / 2)])
  const ys = unique([bounds.minY, bounds.maxY, ...segs.filter((seg) => Math.abs(seg.y1 - seg.y2) <= SNAP).map((seg) => (seg.y1 + seg.y2) / 2)])
  const min = toCadCoordinates({ x: bounds.minX, y: bounds.minY })
  const max = toCadCoordinates({ x: bounds.maxX, y: bounds.maxY })
  const overrun = CAD_PRESET.dim.gridOverrun
  const bubble = CAD_PRESET.dim.bubble
  const strokes: CadStroke[] = []
  const texts: CadText[] = []
  const dimensions: CadDimension[] = []

  xs.forEach((xCm, index) => {
    const x = toCadScale(xCm)
    const label = `X${index + 1}`
    strokes.push(...centerLine({ x, y: min.y - overrun }, { x, y: max.y + overrun }))
    addBubble(strokes, texts, { x, y: max.y + overrun + bubble }, label)
    addBubble(strokes, texts, { x, y: min.y - overrun - bubble }, label)
  })
  ;[...ys].reverse().forEach((yCm, index) => {
    const y = toCadScale(yCm)
    const label = `Y${index + 1}`
    strokes.push(...centerLine({ x: min.x - overrun, y }, { x: max.x + overrun, y }))
    addBubble(strokes, texts, { x: max.x + overrun + bubble, y }, label)
    addBubble(strokes, texts, { x: min.x - overrun - bubble, y }, label)
  })

  const sides: { axis: 'x' | 'y'; from: number; to: number; at: number; normal: { x: number; y: number }; prefix: string }[] = [
    { axis: 'x', from: bounds.minX, to: bounds.maxX, at: bounds.minY, normal: { x: 0, y: -1 }, prefix: 's' },
    { axis: 'x', from: bounds.minX, to: bounds.maxX, at: bounds.maxY, normal: { x: 0, y: 1 }, prefix: 'n' },
    { axis: 'y', from: bounds.minY, to: bounds.maxY, at: bounds.minX, normal: { x: -1, y: 0 }, prefix: 'w' },
    { axis: 'y', from: bounds.minY, to: bounds.maxY, at: bounds.maxX, normal: { x: 1, y: 0 }, prefix: 'e' },
  ]
  for (const side of sides) {
    const chain = chainAlong(side.axis, side.from, side.to, openings, side.at)
    const grid = side.axis === 'x' ? xs : ys
    const overall = Math.round(Math.abs(side.to - side.from) * 10)
    const inner = reconcile(chain.tier1, overall)
    const spans = reconcile(gridSpans(grid), overall)
    inner.forEach((span, i) => dimensions.push(dimOf(`${side.prefix}1-${i}`, span, side, 1)))
    spans.forEach((span, i) => dimensions.push(dimOf(`${side.prefix}2-${i}`, span, side, 2)))
    dimensions.push(dimOf(`${side.prefix}3`, { a: side.from, b: side.to, mm: overall }, side, 3))
  }
  for (const dim of dimensions) strokes.push(...ticksOf(dim))
  return { strokes, texts, dimensions }
}

export function dimSumMm(dimensions: CadDimension[], prefix: string, tier: 1 | 2 | 3): number {
  return dimensions.filter((item) => item.id.startsWith(prefix) && item.tier === tier).reduce((sum, item) => {
    const value = Number(item.content.replace(/,/g, ''))
    return sum + (Number.isFinite(value) ? value : 0)
  }, 0)
}

function occupiesFootprint(rooms: { x: number; y: number; w: number; d: number }[], x: number, y: number): boolean {
  const eps = 2
  return rooms.some((room) => x >= room.x - eps && x <= room.x + room.w + eps && y >= room.y - eps && y <= room.y + room.d + eps)
}

export function columnMarks(
  bounds: GridBounds,
  rooms: { x: number; y: number; w: number; d: number }[],
): { hatches: { x: number; y: number; w: number; d: number }[]; strokes: CadStroke[] } {
  const size = CAD_PRESET.columnSize
  const hatches = [
    { x: bounds.minX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.minY },
    { x: bounds.maxX, y: bounds.maxY },
    { x: bounds.minX, y: bounds.maxY },
  ]
    .filter((corner) => occupiesFootprint(rooms, corner.x, corner.y))
    .map((corner) => ({
      x: toCadScale(corner.x) - size / 2,
      y: toCadScale(corner.y) - size / 2,
      w: size,
      d: size,
    }))
  const strokes = hatches.flatMap((box) => [
    {
      layer: 'A-COL' as const,
      kind: 'polyline' as const,
      points: [
        { x: box.x, y: box.y },
        { x: box.x + box.w, y: box.y },
        { x: box.x + box.w, y: box.y + box.d },
        { x: box.x, y: box.y + box.d },
      ],
      closed: true,
    },
  ])
  return { hatches, strokes }
}

function unique(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const out: number[] = []
  for (const value of sorted) {
    if (!out.length || Math.abs(value - out[out.length - 1]!) > SNAP) out.push(value)
  }
  return out
}

function gridSpans(values: number[]): { a: number; b: number }[] {
  const spans: { a: number; b: number }[] = []
  for (let i = 0; i < values.length - 1; i++) {
    const a = values[i]!
    const b = values[i + 1]!
    if (b - a >= SNAP) spans.push({ a, b })
  }
  return spans
}

function chainAlong(
  axis: 'x' | 'y',
  from: number,
  to: number,
  openings: GridOpening[],
  at: number,
): { tier1: { a: number; b: number }[] } {
  const cuts = [from, to]
  for (const opening of openings) {
    const hinge = axis === 'x' ? opening.hinge.x : opening.hinge.y
    const closed = axis === 'x' ? opening.closed.x : opening.closed.y
    const pos = axis === 'x' ? opening.hinge.y : opening.hinge.x
    if (Math.abs(pos - at) > SNAP) continue
    cuts.push(hinge, closed)
  }
  const marks = unique(cuts)
  const tier1: { a: number; b: number }[] = []
  for (let i = 0; i < marks.length - 1; i++) {
    const a = marks[i]!
    const b = marks[i + 1]!
    if (b - a >= 5) tier1.push({ a, b })
  }
  return { tier1 }
}

function reconcile(spans: { a: number; b: number }[], totalMm: number): { a: number; b: number; mm: number }[] {
  if (!spans.length) return [{ a: 0, b: 0, mm: totalMm }].filter((span) => span.mm > 0)
  const raw = spans.map((span) => Math.max(1, Math.round(Math.abs(span.b - span.a) * 10)))
  let gap = totalMm - raw.reduce((sum, value) => sum + value, 0)
  for (let i = raw.length - 1; i >= 0 && gap !== 0; i--) {
    const step = gap > 0 ? 1 : -1
    if (raw[i]! + step < 1) continue
    raw[i]! += step
    gap -= step
  }
  if (gap !== 0 && raw.length) raw[raw.length - 1]! += gap
  return spans.map((span, index) => ({ a: span.a, b: span.b, mm: raw[index]! }))
}

function dimOf(
  id: string,
  span: { a: number; b: number; mm?: number },
  side: { axis: 'x' | 'y'; at: number; normal: { x: number; y: number } },
  tier: 1 | 2 | 3,
): CadDimension {
  const offsetCm = CAD_PRESET.dim[`tier${tier}`] / 10
  const liftCm = CAD_PRESET.dim.textLift / 10
  const nx = side.normal.x
  const ny = side.normal.y
  const a = side.axis === 'x' ? { x: span.a, y: side.at } : { x: side.at, y: span.a }
  const b = side.axis === 'x' ? { x: span.b, y: side.at } : { x: side.at, y: span.b }
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const offsetPoint = { x: mid.x + nx * offsetCm, y: mid.y + ny * offsetCm }
  const textAt = { x: offsetPoint.x + nx * liftCm, y: offsetPoint.y + ny * liftCm }
  const p1 = toCadCoordinates(a)
  const p2 = toCadCoordinates(b)
  const off = toCadCoordinates(offsetPoint)
  const text = toCadCoordinates(textAt)
  const lengthMm = span.mm ?? Math.round(Math.abs(span.b - span.a) * 10)
  return {
    id,
    layer: cadLayerOf('dim'),
    tier,
    p1,
    p2,
    offset: toCadScale(offsetCm),
    offsetPoint: off,
    content: formatArchMm(lengthMm),
    textHeight: CAD_PRESET.dim.textHeight,
    rotation: side.axis === 'x' ? 0 : 90,
    x: text.x,
    y: text.y,
  }
}

function ticksOf(dim: CadDimension): CadStroke[] {
  const shift = { x: dim.offsetPoint.x - (dim.p1.x + dim.p2.x) / 2, y: dim.offsetPoint.y - (dim.p1.y + dim.p2.y) / 2 }
  const a = { x: dim.p1.x + shift.x, y: dim.p1.y + shift.y }
  const b = { x: dim.p2.x + shift.x, y: dim.p2.y + shift.y }
  return [...tickAt(a), ...tickAt(b)]
}

function tickAt(point: { x: number; y: number }): CadStroke[] {
  const s = CAD_PRESET.dim.tick / 2
  return [{
    layer: 'A-DIM',
    kind: 'line',
    a: { x: point.x - s, y: point.y - s },
    b: { x: point.x + s, y: point.y + s },
  }]
}

function addBubble(strokes: CadStroke[], texts: CadText[], center: { x: number; y: number }, label: string): void {
  const r = CAD_PRESET.dim.bubble
  strokes.push({ layer: 'A-GRID', kind: 'circle', center, radius: r })
  texts.push({
    id: `bubble-${label}-${Math.round(center.x)}-${Math.round(center.y)}`,
    layer: cadLayerOf('grid'),
    x: center.x,
    y: center.y - 70,
    content: label,
    textHeight: 200,
    rotation: 0,
    kind: 'tag',
  })
}

function centerLine(a: { x: number; y: number }, b: { x: number; y: number }): CadStroke[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 2) return []
  const ux = dx / len
  const uy = dy / len
  const dashes = [800, -150, 120, -150]
  const out: CadStroke[] = []
  let t = 0
  let i = 0
  while (t < len - 1) {
    const piece = dashes[i % dashes.length]!
    const next = Math.min(len, t + Math.abs(piece))
    if (piece > 0) {
      out.push({
        layer: 'A-GRID',
        linetype: 'CENTER',
        kind: 'line',
        a: { x: a.x + ux * t, y: a.y + uy * t },
        b: { x: a.x + ux * next, y: a.y + uy * next },
      })
    }
    t = next
    i += 1
  }
  return out
}
