import { toCadScale } from './coordinates.ts'
import { cadLayerOf } from './preset.ts'
import type { SectionCut } from './sectionTypes.ts'
import type { CadStroke, CadText } from './types.ts'

const LAYER = 'A-SECT-MARK' as const
const PART_HALF = 5
const STRUCT_HALF = 10
const GAP = 28
const TICK = 110
const ARROW = 32
const ARROW_HALF = 14

type Box = { id: string; x: number; y: number; w: number; d: number }
type Passage = { a: string; b: string }
type Span = { axis: 'x' | 'y'; at: number; from: number; to: number }

export type ClippedCut = {
  at: number
  spans: { a: number; b: number }[]
  startOuter: number
  endOuter: number
}

/** Open-space runs of a section cut, in centimetres. Wall thickness is left empty. */
export function clippedSectionCut(cut: SectionCut, rooms: Box[], passages: Passage[] = []): ClippedCut | null {
  const hit = rooms.filter((room) => crosses(cut, room))
  if (!hit.length) return null
  const spans: { a: number; b: number }[] = []
  for (const room of hit) {
    if (cut.axis === 'h') {
      const y0 = room.y + half(room, 'south', rooms)
      const y1 = room.y + room.d - half(room, 'north', rooms)
      if (cut.at <= y0 || cut.at >= y1) continue
      const a = room.x + half(room, 'west', rooms)
      const b = room.x + room.w - half(room, 'east', rooms)
      if (b - a > 2) spans.push({ a, b })
    } else {
      const x0 = room.x + half(room, 'west', rooms)
      const x1 = room.x + room.w - half(room, 'east', rooms)
      if (cut.at <= x0 || cut.at >= x1) continue
      const a = room.y + half(room, 'south', rooms)
      const b = room.y + room.d - half(room, 'north', rooms)
      if (b - a > 2) spans.push({ a, b })
    }
  }
  for (const passage of passages) {
    const left = rooms.find((room) => room.id === passage.a)
    const right = rooms.find((room) => room.id === passage.b)
    if (!left || !right) continue
    const shared = abut(left, right)
    if (!shared || !cutCrossesOpening(cut, shared)) continue
    const bridge = bridgeSpan(cut, left, right, rooms)
    if (bridge) spans.push(bridge)
  }
  const merged = mergeSpans(spans)
  if (!merged.length) return null
  const startOuter = cut.axis === 'h'
    ? Math.min(...hit.map((room) => room.x - half(room, 'west', rooms)))
    : Math.min(...hit.map((room) => room.y - half(room, 'south', rooms)))
  const endOuter = cut.axis === 'h'
    ? Math.max(...hit.map((room) => room.x + room.w + half(room, 'east', rooms)))
    : Math.max(...hit.map((room) => room.y + room.d + half(room, 'north', rooms)))
  return { at: cut.at, spans: merged, startOuter, endOuter }
}

export function sectionCutGraphics(
  cuts: SectionCut[],
  rooms: Box[],
  passages: Passage[] = [],
): { strokes: CadStroke[]; texts: CadText[] } {
  const strokes: CadStroke[] = []
  const texts: CadText[] = []
  for (const cut of cuts) {
    const clipped = clippedSectionCut(cut, rooms, passages)
    if (!clipped) continue
    const look = cut.look >= 0 ? 1 : -1
    for (const span of clipped.spans) {
      strokes.push(cut.axis === 'h'
        ? seg(span.a, clipped.at, span.b, clipped.at)
        : seg(clipped.at, span.a, clipped.at, span.b))
    }
    const start = clipped.startOuter
    const end = clipped.endOuter
    if (cut.axis === 'h') {
      strokes.push(seg(start - GAP - TICK, clipped.at, start - GAP, clipped.at))
      strokes.push(seg(end + GAP, clipped.at, end + GAP + TICK, clipped.at))
      strokes.push(arrowH(start - GAP, clipped.at, look), arrowH(end + GAP, clipped.at, look))
      texts.push(markText(`cut-${cut.mark}-a`, start - GAP - TICK - 28, clipped.at + 4, cut.mark))
      texts.push(markText(`cut-${cut.mark}-b`, end + GAP + TICK + 4, clipped.at + 4, `${cut.mark}'`))
    } else {
      strokes.push(seg(clipped.at, start - GAP - TICK, clipped.at, start - GAP))
      strokes.push(seg(clipped.at, end + GAP, clipped.at, end + GAP + TICK))
      strokes.push(arrowV(clipped.at, start - GAP, look), arrowV(clipped.at, end + GAP, look))
      texts.push(markText(`cut-${cut.mark}-a`, clipped.at + 4, start - GAP - TICK - 8, cut.mark))
      texts.push(markText(`cut-${cut.mark}-b`, clipped.at + 4, end + GAP + TICK + 4, `${cut.mark}'`))
    }
  }
  return { strokes, texts }
}

function crosses(cut: SectionCut, room: Box): boolean {
  if (cut.axis === 'h') return cut.at > room.y - 1 && cut.at < room.y + room.d + 1
  return cut.at > room.x - 1 && cut.at < room.x + room.w + 1
}

function half(room: Box, side: 'north' | 'south' | 'east' | 'west', rooms: Box[]): number {
  return shares(room, side, rooms) ? PART_HALF : STRUCT_HALF
}

function shares(room: Box, side: 'north' | 'south' | 'east' | 'west', rooms: Box[]): boolean {
  return rooms.some((other) => other.id !== room.id && abutSide(room, other, side))
}

function abutSide(room: Box, other: Box, side: 'north' | 'south' | 'east' | 'west'): boolean {
  const span = abut(room, other)
  if (!span) return false
  if (side === 'west' || side === 'east') {
    if (span.axis !== 'y') return false
    const at = side === 'west' ? room.x : room.x + room.w
    return Math.abs(span.at - at) <= 3
  }
  if (span.axis !== 'x') return false
  const at = side === 'south' ? room.y : room.y + room.d
  return Math.abs(span.at - at) <= 3
}

function abut(a: Box, b: Box): Span | null {
  const pairs: [number, number, number, number, 'x' | 'y'][] = [
    [a.y, b.y + b.d, a.x, a.x + a.w, 'x'],
    [a.y + a.d, b.y, a.x, a.x + a.w, 'x'],
    [a.x, b.x + b.w, a.y, a.y + a.d, 'y'],
    [a.x + a.w, b.x, a.y, a.y + a.d, 'y'],
  ]
  for (const [at, otherAt, from, to, axis] of pairs) {
    if (Math.abs(at - otherAt) > 3) continue
    const bFrom = axis === 'x' ? b.x : b.y
    const bTo = axis === 'x' ? b.x + b.w : b.y + b.d
    const lo = Math.max(from, bFrom)
    const hi = Math.min(to, bTo)
    if (hi - lo < 20) continue
    return { axis, at: (at + otherAt) / 2, from: lo, to: hi }
  }
  return null
}

function cutCrossesOpening(cut: SectionCut, opening: Span): boolean {
  if (cut.axis === 'h') return opening.axis === 'y' && cut.at > opening.from + 1 && cut.at < opening.to - 1
  return opening.axis === 'x' && cut.at > opening.from + 1 && cut.at < opening.to - 1
}

function bridgeSpan(cut: SectionCut, a: Box, b: Box, rooms: Box[]): { a: number; b: number } | null {
  if (cut.axis === 'h') {
    const left = a.x <= b.x ? a : b
    const right = left === a ? b : a
    const from = left.x + left.w - half(left, 'east', rooms)
    const to = right.x + half(right, 'west', rooms)
    return to > from ? { a: from, b: to } : null
  }
  const south = a.y <= b.y ? a : b
  const north = south === a ? b : a
  const from = south.y + south.d - half(south, 'north', rooms)
  const to = north.y + half(north, 'south', rooms)
  return to > from ? { a: from, b: to } : null
}

function mergeSpans(spans: { a: number; b: number }[]): { a: number; b: number }[] {
  const sorted = spans.filter((span) => span.b - span.a > 1).sort((p, q) => p.a - q.a)
  const out: { a: number; b: number }[] = []
  for (const span of sorted) {
    const last = out[out.length - 1]
    if (last && span.a <= last.b + 1) last.b = Math.max(last.b, span.b)
    else out.push({ a: span.a, b: span.b })
  }
  return out
}

function seg(x1: number, y1: number, x2: number, y2: number): CadStroke {
  return {
    layer: LAYER,
    kind: 'line',
    a: { x: toCadScale(x1), y: toCadScale(y1) },
    b: { x: toCadScale(x2), y: toCadScale(y2) },
  }
}

function arrowH(x: number, y: number, look: 1 | -1): CadStroke {
  return {
    layer: LAYER,
    kind: 'polyline',
    closed: true,
    points: [
      { x: toCadScale(x), y: toCadScale(y + look * ARROW) },
      { x: toCadScale(x - ARROW_HALF), y: toCadScale(y + look * 4) },
      { x: toCadScale(x + ARROW_HALF), y: toCadScale(y + look * 4) },
    ],
  }
}

function arrowV(x: number, y: number, look: 1 | -1): CadStroke {
  return {
    layer: LAYER,
    kind: 'polyline',
    closed: true,
    points: [
      { x: toCadScale(x + look * ARROW), y: toCadScale(y) },
      { x: toCadScale(x + look * 4), y: toCadScale(y - ARROW_HALF) },
      { x: toCadScale(x + look * 4), y: toCadScale(y + ARROW_HALF) },
    ],
  }
}

function markText(id: string, x: number, y: number, content: string): CadText {
  return {
    id,
    layer: cadLayerOf('sectionMark'),
    x: toCadScale(x),
    y: toCadScale(y),
    content,
    textHeight: 220,
    rotation: 0,
    kind: 'tag',
  }
}
