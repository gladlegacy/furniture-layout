import { toCadCoordinates } from './coordinates.ts'
import { CAD_PRESET, cadLayerOf, type CadLayerName } from './preset.ts'
import type { CadHatch, CadStroke } from './types.ts'

export function coreDetails(rooms: { name: string; kind: string; x: number; y: number; w: number; d: number }[]): { strokes: CadStroke[]; hatches: CadHatch[] } {
  const strokes: CadStroke[] = []
  const hatches: CadHatch[] = []
  rooms.forEach((room, index) => {
    const title = `${room.name}${room.kind}`
    if (room.kind === 'bathroom' || title.includes('화장실') || title.includes('WC')) {
      const built = toiletModule(room, index)
      strokes.push(...built.strokes)
      hatches.push(...built.hatches)
      return
    }
    if (title.includes('발코니') || title.includes('balcony')) {
      hatches.push(tileHatch(room, `tile-balc-${index}`))
      return
    }
    if (title.includes('계단') || title.includes('ST')) {
      strokes.push(...stairBlock(room, 'UP'))
      return
    }
    if (title.includes('엘리베이터') || title.includes('승강') || title.includes('EV')) {
      strokes.push(...elevatorShaft(room))
      return
    }
    if (room.kind === 'utility' || title.includes('샤프트') || title.includes('EPS')) {
      strokes.push(...shaftBox(room.x + 8, room.y + 8, Math.min(60, room.w - 16), Math.min(60, room.d - 16), title.includes('EPS') ? 'EPS' : 'PD'))
    }
  })
  return { strokes, hatches }
}

export function toiletModule(room: { x: number; y: number; w: number; d: number }, index: number): { strokes: CadStroke[]; hatches: CadHatch[] } {
  const strokes: CadStroke[] = []
  const hatches: CadHatch[] = [tileHatch(room, `tile-${index}`)]
  const stallW = Math.min(90, Math.max(70, room.w * 0.38))
  const stallD = Math.min(150, room.d - 50)
  if (room.w >= 150 && room.d >= 160) {
    strokes.push(closed('A-FIXT', box(room.x + 8, room.y + 8, stallW, stallD)))
    strokes.push(closed('A-FIXT', box(room.x + 10, room.y + 12, 40, 70)))
    strokes.push({ layer: 'A-FIXT', kind: 'circle', center: toCadCoordinates({ x: room.x + 30, y: room.y + 55 }), radius: 150 })
    strokes.push(label(room.x + stallW / 2, room.y + 18, 'WC'))
    if (room.w > stallW + 90) {
      strokes.push(closed('A-FIXT', box(room.x + stallW + 16, room.y + 8, 50, 40)))
      strokes.push({ layer: 'A-FIXT', kind: 'circle', center: toCadCoordinates({ x: room.x + stallW + 41, y: room.y + 28 }), radius: 90 })
      strokes.push(label(room.x + stallW + 41, room.y + 12, 'LAV'))
    }
    if (room.d > 200) {
      strokes.push(closed('A-FIXT', box(room.x + room.w - 100, room.y + room.d - 100, 90, 90)))
      strokes.push(label(room.x + room.w - 55, room.y + room.d - 88, 'SH'))
    }
    if (room.w > 240) {
      strokes.push(closed('A-FIXT', box(room.x + stallW + 80, room.y + 8, 36, 28)))
      strokes.push({ layer: 'A-FIXT', kind: 'circle', center: toCadCoordinates({ x: room.x + stallW + 98, y: room.y + 22 }), radius: 70 })
      strokes.push(label(room.x + stallW + 98, room.y + 40, 'UR'))
    }
  }
  return { strokes, hatches }
}

export function elevatorShaft(room: { x: number; y: number; w: number; d: number }): CadStroke[] {
  const p = box(room.x + 6, room.y + 6, room.w - 12, room.d - 12)
  const doorW = Math.min(110, room.w * 0.45)
  const doorX = room.x + (room.w - doorW) / 2
  return [
    closed('A-SHAFT', p),
    { layer: 'A-SHAFT', kind: 'line', a: p[0]!, b: p[2]! },
    { layer: 'A-SHAFT', kind: 'line', a: p[1]!, b: p[3]! },
    closed('A-DOOR', box(doorX, room.y + 2, doorW, 12)),
    label(room.x + room.w / 2, room.y + room.d / 2, 'EV'),
  ]
}

export function stairBlock(room: { x: number; y: number; w: number; d: number }, dir: 'UP' | 'DN'): CadStroke[] {
  const strokes: CadStroke[] = []
  const treads = Math.max(8, Math.round(room.d / 28))
  const step = room.d / treads
  for (let i = 1; i < treads; i++) {
    const y = room.y + step * i
    strokes.push({
      layer: 'A-FIXT',
      kind: 'line',
      a: toCadCoordinates({ x: room.x + 8, y }),
      b: toCadCoordinates({ x: room.x + room.w - 8, y }),
    })
  }
  const midX = room.x + room.w / 2
  strokes.push({
    layer: 'A-FIXT',
    kind: 'line',
    a: toCadCoordinates({ x: midX, y: room.y + 12 }),
    b: toCadCoordinates({ x: midX, y: room.y + room.d - 12 }),
  })
  const ay = room.y + room.d * 0.72
  strokes.push({ layer: 'A-FIXT', kind: 'line', a: toCadCoordinates({ x: midX, y: room.y + room.d * 0.28 }), b: toCadCoordinates({ x: midX, y: ay }) })
  strokes.push({ layer: 'A-FIXT', kind: 'line', a: toCadCoordinates({ x: midX, y: ay }), b: toCadCoordinates({ x: midX - 12, y: ay - 18 }) })
  strokes.push({ layer: 'A-FIXT', kind: 'line', a: toCadCoordinates({ x: midX, y: ay }), b: toCadCoordinates({ x: midX + 12, y: ay - 18 }) })
  const land = Math.min(90, room.d * 0.22)
  strokes.push(closed('A-FIXT', box(room.x + 8, room.y + room.d - land - 6, room.w - 16, land)))
  strokes.push(label(midX + room.w * 0.22, room.y + room.d * 0.55, dir))
  return strokes
}

export function shaftBox(x: number, y: number, w: number, d: number, tag: string): CadStroke[] {
  const p = box(x, y, w, d)
  const c = toCadCoordinates({ x: x + w / 2, y: y + d / 2 })
  return [
    closed('A-SHAFT', p),
    { layer: 'A-SHAFT', kind: 'line', a: p[0]!, b: p[2]! },
    { layer: 'A-SHAFT', kind: 'line', a: p[1]!, b: p[3]! },
    { layer: 'A-ANNO-TEXT', kind: 'text', x: c.x, y: c.y - 50, content: tag, textHeight: 140, rotation: 0 },
  ]
}

function tileHatch(room: { x: number; y: number; w: number; d: number }, id: string): CadHatch {
  return {
    id,
    layer: cadLayerOf('hatch'),
    pattern: 'NET',
    angle: 0,
    spacing: CAD_PRESET.tile,
    points: [
      toCadCoordinates({ x: room.x + 6, y: room.y + 6 }),
      toCadCoordinates({ x: room.x + room.w - 6, y: room.y + 6 }),
      toCadCoordinates({ x: room.x + room.w - 6, y: room.y + room.d - 6 }),
      toCadCoordinates({ x: room.x + 6, y: room.y + room.d - 6 }),
    ],
  }
}

function box(x: number, y: number, w: number, d: number) {
  return [
    toCadCoordinates({ x, y }),
    toCadCoordinates({ x: x + w, y }),
    toCadCoordinates({ x: x + w, y: y + d }),
    toCadCoordinates({ x, y: y + d }),
  ]
}

function closed(layer: CadLayerName, points: ReturnType<typeof box>): CadStroke {
  return { layer, kind: 'polyline', points, closed: true }
}

function label(x: number, y: number, content: string): CadStroke {
  const p = toCadCoordinates({ x, y })
  return { layer: 'A-ANNO-TEXT', kind: 'text', x: p.x, y: p.y, content, textHeight: 120, rotation: 0 }
}
