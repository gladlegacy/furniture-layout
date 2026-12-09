import { FURNITURE_LABEL, type Opening, type Placed, type Point, type Scene } from '../../types.ts'
import { boundsOf, edgeOf, getEdge, pointAt, pointInRoom, signedArea } from '../polygon.ts'
import { doorSwingPoints, isSlidingLeaf, passageSpans, roomDoors, roomWindows, wallSegments, type UnitPlan, type UnitRoom } from '../unitPlan.ts'
import { cadAngleDeg, MM_PER_APP_UNIT, toCadCoordinates, toCadScale } from './coordinates.ts'
import { CAD_PRESET, cadLayerOf, formatArchCm, presetLayers } from './preset.ts'
import { buildGridAnnotation, columnMarks } from './grid.ts'
import { coreDetails, shaftBox } from './cores.ts'
import { buildTitleBlock } from './titleBlock.ts'
import { finishFaces, unionEdges, type WallBox } from './walls.ts'
import type { CadDocument, CadDoor, CadFurniture, CadHatch, CadSource, CadStroke, CadText, CadWall, CadWindow } from './types.ts'

type Aabb = { x: number; y: number; w: number; d: number; kind: 'structure' | 'partition' }
type Seg = { x1: number; y1: number; x2: number; y2: number }

const EPS = 2

export function buildWorkingPlan(source: CadSource): CadDocument {
  if (source.kind === 'unit') return buildUnit(source.plan, source.furnitureByRoom ?? {}, source.name)
  return buildScene(source.scene, source.placed ?? [], source.name)
}

function buildScene(scene: Scene, placed: Placed[], title?: string): CadDocument {
  const outline = scene.room.outline
  const ccw = signedArea(outline) >= 0
  const bounds = boundsOf(outline)
  const segs: (Seg & { kind: Aabb['kind'] })[] = []
  outline.forEach((_, index) => {
    const edge = getEdge(outline, index)
    if (!edge) return
    segs.push({ x1: edge.a.x, y1: edge.a.y, x2: edge.b.x, y2: edge.b.y, kind: 'structure' })
  })
  const holes = scene.room.holes ?? []
  for (const hole of holes) {
    hole.forEach((_, index) => {
      const edge = getEdge(hole, index)
      if (!edge) return
      segs.push({ x1: edge.a.x, y1: edge.a.y, x2: edge.b.x, y2: edge.b.y, kind: 'structure' })
    })
  }
  const openings = scene.openings.map((opening, index) => openingOnEdge(scene.room, opening, ccw, index))
  const rooms = [{ name: '방', kind: 'living', x: bounds.minX, y: bounds.minY, w: bounds.width, d: bounds.depth, wet: false }]
  const doc = finish(
    segs,
    openings,
    placed.filter((item) => item.type !== 'toilet' && item.type !== 'sink' && item.type !== 'shower' && item.type !== 'bathtub').map((item, index) => furnitureOf(item, item.id || `furn-${index}`)),
    roomLabels(rooms),
    fixtureStrokesFromPlaced(placed),
    bounds,
    rooms,
    title?.trim() || '가구 배치 평면도',
    false,
  )
  doc.walls.push(closedRing('outer-ring', outline))
  holes.forEach((hole, index) => doc.walls.push(closedRing(`inner-ring-${index}`, hole)))
  return doc
}

function closedRing(id: string, ring: Point[]): CadWall {
  const vertices = ring.map((point) => toCadCoordinates(point))
  const first = vertices[0] ?? { x: 0, y: 0 }
  const next = vertices[1] ?? first
  return {
    id,
    layer: cadLayerOf('structure'),
    kind: 'structure',
    x1: first.x,
    y1: first.y,
    x2: next.x,
    y2: next.y,
    thickness: CAD_PRESET.structureThickness,
    vertices,
  }
}

function buildUnit(plan: UnitPlan, furnitureByRoom: Record<string, Placed[]>, title?: string): CadDocument {
  const spans = passageSpans(plan.rooms, plan.passages ?? [])
  const bounds = planBounds(plan.rooms)
  const seen = new Set<string>()
  const segs: (Seg & { kind: Aabb['kind'] })[] = []
  const openings: OpeningGeom[] = []
  const furniture: CadFurniture[] = []
  const fixtures: CadStroke[] = []
  const labels: { name: string; kind?: string; x: number; y: number; w: number; d: number; wet: boolean }[] = []
  let doorN = 1
  let windowN = 1
  let slidingN = 1

  plan.rooms.forEach((room) => {
    wallSegments(room, spans).forEach((segment) => {
      const key = lineKey(segment.x1, segment.y1, segment.x2, segment.y2)
      if (seen.has(key)) return
      seen.add(key)
      const kind = envelopeKind(segment, bounds)
      segs.push({ x1: segment.x1, y1: segment.y1, x2: segment.x2, y2: segment.y2, kind })
    })
    roomDoors(room).forEach((opening) => {
      const swing = doorSwingPoints(room, opening)
      const key = `door:${Math.round(swing.hinge.x)}:${Math.round(swing.hinge.y)}:${Math.round(opening.width)}`
      if (seen.has(key)) return
      seen.add(key)
      const sliding = isSlidingLeaf(opening)
      const tag = sliding ? `SD${slidingN++}` : `D${doorN++}`
      openings.push({
        kind: sliding ? 'sliding' : 'door',
        tag,
        width: opening.width,
        rotation: wallRotation(opening.wall),
        hingeSide: opening.hinge ?? 'start',
        swing: opening.swing ?? 'in',
        hinge: swing.hinge,
        closed: swing.closed,
        open: swing.open,
      })
    })
    for (const window of roomWindows(room)) {
      const along = midpoint(doorSwingPoints(room, window).hinge, doorSwingPoints(room, window).closed)
      const key = `win:${Math.round(along.x)}:${Math.round(along.y)}:${Math.round(window.width)}`
      if (seen.has(key)) continue
      seen.add(key)
      const swing = doorSwingPoints(room, window)
      openings.push({
        kind: 'window',
        tag: `W${windowN++}`,
        width: window.width,
        rotation: wallRotation(window.wall),
        hingeSide: 'start',
        swing: 'in',
        hinge: swing.hinge,
        closed: swing.closed,
        open: swing.open,
      })
    }
    const local = furnitureByRoom[room.id] ?? []
    local.forEach((item, index) => {
      if (item.type === 'toilet' || item.type === 'sink' || item.type === 'shower' || item.type === 'bathtub') return
      const world = { ...item, x: room.x + item.x, y: room.y + item.y }
      furniture.push(furnitureOf(world, `${room.id}-${item.id || index}`))
    })
    labels.push({
      name: room.name,
      kind: room.kind,
      x: room.x,
      y: room.y,
      w: room.w,
      d: room.d,
      wet:
        room.kind === 'bathroom' ||
        room.kind === 'utility' ||
        room.kind === 'balcony' ||
        room.kind === 'refuge' ||
        room.name.includes('발코니') ||
        room.name.includes('대피'),
    })
    fixtures.push(...autoFixtures(room, local))
  })

  const zoneTexts = (plan.zones ?? []).map((zone, index) => textOf(
    `zone-${index}`,
    { x: toCadScale(zone.x + 24), y: toCadScale(zone.y + zone.d - 28) },
    `${zone.name} ${((zone.w * zone.d) / 10000).toFixed(1)}㎡`,
    'area',
    CAD_PRESET.text.sub,
  ))
  return finish(segs, openings, furniture, [...roomLabels(labels), ...zoneTexts], fixtures, bounds, labels, title?.trim() || '평면 시안')
}

type OpeningGeom = {
  kind: 'door' | 'window' | 'sliding'
  tag: string
  width: number
  rotation: number
  hingeSide: 'start' | 'end'
  swing: 'in' | 'out'
  hinge: Point
  closed: Point
  open: Point
  warnings?: CadText[]
}

function finish(
  segs: (Seg & { kind: Aabb['kind'] })[],
  openings: OpeningGeom[],
  furniture: CadFurniture[],
  texts: CadText[],
  fixtures: CadStroke[],
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  rooms: { name: string; kind?: string; x: number; y: number; w: number; d: number; wet: boolean }[],
  title: string,
  decorateColumns = true,
): CadDocument {
  const placedDoors = clearOpenings(openings, segs, furniture, fixtures)
  const wallsMm = segs.map((seg) => thicken(seg, seg.kind === 'structure' ? CAD_PRESET.structureThickness : CAD_PRESET.partitionThickness, seg.kind))
  const cuts = placedDoors.map(openingCut)
  const cutWalls = wallsMm.flatMap((wall) => cutAabb(wall, cuts))
  const columns = decorateColumns ? columnMarks(bounds, rooms) : { hatches: [], strokes: [] }
  const bodies: WallBox[] = [
    ...cutWalls,
    ...columns.hatches.map((col) => ({ x: col.x, y: col.y, w: col.w, d: col.d, kind: 'structure' as const })),
  ]
  const outlines = unionEdges(bodies)
  const walls: CadWall[] = outlines.map((edge, index) => wallFromEdge(edge, index))
  const hatches: CadHatch[] = cutWalls.filter((wall) => wall.kind === 'structure').map((wall, index) => hatchOf(wall, index, 'SOLID'))
  const finishLines: CadStroke[] = finishFaces(outlines, bodies).map((edge) => ({
    layer: 'A-WALL-FIN' as const,
    kind: 'line' as const,
    a: edge.a,
    b: edge.b,
  }))
  const doors: CadDoor[] = []
  const windows: CadWindow[] = []
  const tags: CadText[] = [...placedDoors.flatMap((opening) => opening.warnings ?? [])]
  placedDoors.forEach((opening) => {
    if (opening.kind === 'window') {
      const built = windowBlock(opening)
      windows.push(built.window)
      tags.push(built.tag)
      return
    }
    const built = doorBlock(opening)
    doors.push(built.door)
    tags.push(built.tag)
  })
  const grid = buildGridAnnotation(segs, placedDoors, bounds)
  for (const col of columns.hatches) {
    hatches.push({
      id: `col-${Math.round(col.x)}-${Math.round(col.y)}`,
      layer: cadLayerOf('hatch'),
      pattern: 'SOLID',
      angle: 0,
      spacing: CAD_PRESET.hatch.spacing,
      points: [
        { x: col.x, y: col.y },
        { x: col.x + col.w, y: col.y },
        { x: col.x + col.w, y: col.y + col.d },
        { x: col.x, y: col.y + col.d },
      ],
    })
  }
  const cores = coreDetails(rooms.map((room) => ({ ...room, kind: room.kind ?? 'living' })))
  hatches.push(...cores.hatches)
  const site = siteMarks(rooms)
  const sheet = buildTitleBlock({
    minX: toCadScale(bounds.minX) - CAD_PRESET.dim.gridOverrun - 900,
    minY: toCadScale(bounds.minY) - CAD_PRESET.dim.gridOverrun - 900,
    maxX: toCadScale(bounds.maxX) + CAD_PRESET.dim.gridOverrun + 900,
    maxY: toCadScale(bounds.maxY) + CAD_PRESET.dim.gridOverrun + 900,
  }, title)
  return {
    unit: 'mm',
    origin: 'bottom-left',
    yAxis: 'up',
    scale: { appUnit: 'cm', millimetresPerAppUnit: MM_PER_APP_UNIT },
    layers: presetLayers(),
    walls,
    doors,
    windows,
    furniture,
    fixtures: [...fixtures, ...finishLines, ...grid.strokes, ...columns.strokes, ...cores.strokes, ...site, ...sheet.strokes],
    hatches,
    texts: [...texts, ...tags, ...grid.texts, ...sheet.texts],
    dimensions: grid.dimensions,
  }
}

function thicken(seg: Seg, thicknessMm: number, kind: Aabb['kind']): Aabb {
  const a = toCadCoordinates({ x: seg.x1, y: seg.y1 })
  const b = toCadCoordinates({ x: seg.x2, y: seg.y2 })
  const horizontal = Math.abs(a.y - b.y) <= EPS
  if (horizontal) {
    return { x: Math.min(a.x, b.x), y: a.y - thicknessMm / 2, w: Math.abs(b.x - a.x), d: thicknessMm, kind }
  }
  return { x: a.x - thicknessMm / 2, y: Math.min(a.y, b.y), w: thicknessMm, d: Math.abs(b.y - a.y), kind }
}

function openingCut(opening: OpeningGeom): Aabb {
  const a = toCadCoordinates(opening.hinge)
  const b = toCadCoordinates(opening.closed)
  const thickness = CAD_PRESET.structureThickness + 40
  const horizontal = Math.abs(a.y - b.y) <= EPS
  if (horizontal) {
    return { x: Math.min(a.x, b.x), y: a.y - thickness / 2, w: Math.abs(b.x - a.x), d: thickness, kind: 'structure' }
  }
  return { x: a.x - thickness / 2, y: Math.min(a.y, b.y), w: thickness, d: Math.abs(b.y - a.y), kind: 'structure' }
}

function cutAabb(wall: Aabb, cuts: Aabb[]): Aabb[] {
  let parts = [wall]
  for (const cut of cuts) {
    parts = parts.flatMap((part) => splitAabb(part, cut))
  }
  return parts.filter((part) => part.w > 8 && part.d > 8)
}

function splitAabb(wall: Aabb, cut: Aabb): Aabb[] {
  if (!overlap(wall, cut, 1)) return [wall]
  if (wall.w >= wall.d) {
    const left = cut.x - wall.x
    const right = wall.x + wall.w - (cut.x + cut.w)
    const next: Aabb[] = []
    if (left > 8) next.push({ ...wall, w: left })
    if (right > 8) next.push({ ...wall, x: cut.x + cut.w, w: right })
    return next.length ? next : []
  }
  const bottom = cut.y - wall.y
  const top = wall.y + wall.d - (cut.y + cut.d)
  const next: Aabb[] = []
  if (bottom > 8) next.push({ ...wall, d: bottom })
  if (top > 8) next.push({ ...wall, y: cut.y + cut.d, d: top })
  return next.length ? next : []
}

function overlap(a: Aabb, b: Aabb, pad: number): boolean {
  return a.x < b.x + b.w - pad && a.x + a.w > b.x + pad && a.y < b.y + b.d - pad && a.y + a.d > b.y + pad
}

function wallFromEdge(edge: { a: Point; b: Point; kind: Aabb['kind'] }, index: number): CadWall {
  const layer = cadLayerOf(edge.kind === 'structure' ? 'structure' : 'partition')
  return {
    id: `wall-${index}`,
    layer,
    kind: edge.kind,
    x1: edge.a.x,
    y1: edge.a.y,
    x2: edge.b.x,
    y2: edge.b.y,
    thickness: edge.kind === 'structure' ? CAD_PRESET.structureThickness : CAD_PRESET.partitionThickness,
    vertices: [edge.a, edge.b],
  }
}

function hatchOf(wall: Aabb, index: number, pattern: CadHatch['pattern'] = 'SOLID'): CadHatch {
  return {
    id: `hatch-${index}`,
    layer: cadLayerOf('hatch'),
    pattern,
    angle: CAD_PRESET.hatch.angle,
    spacing: pattern === 'SOLID' ? CAD_PRESET.hatch.spacing : CAD_PRESET.tile,
    points: [
      { x: wall.x, y: wall.y },
      { x: wall.x + wall.w, y: wall.y },
      { x: wall.x + wall.w, y: wall.y + wall.d },
      { x: wall.x, y: wall.y + wall.d },
    ],
  }
}

function doorBlock(opening: OpeningGeom): { door: CadDoor; tag: CadText } {
  const hinge = toCadCoordinates(opening.hinge)
  const closed = toCadCoordinates(opening.closed)
  const open = toCadCoordinates(opening.open)
  const insert = midpoint(opening.hinge, opening.closed)
  const at = toCadCoordinates(insert)
  const ux = closed.x - hinge.x
  const uy = closed.y - hinge.y
  const len = Math.hypot(ux, uy) || 1
  const tx = ux / len
  const ty = uy / len
  const nx = -ty
  const ny = tx
  const inward = opening.swing === 'out' ? -1 : 1
  const frame = CAD_PRESET.frame
  const leaf = CAD_PRESET.leaf
  const thick = CAD_PRESET.structureThickness
  const jamb = (along: number) => rectPoly(
    hinge.x + tx * along + nx * inward * 0,
    hinge.y + ty * along + ny * inward * 0,
    tx, ty, nx * inward, ny * inward, frame, thick,
  )
  const leafPoly = rectPoly(hinge.x, hinge.y, nx * inward, ny * inward, tx, ty, opening.width * 10 - frame, leaf)
  const sliding = opening.kind === 'sliding'
  const panelSpan = len * 0.58
  const panelA = rectPoly(hinge.x + nx * inward * 20, hinge.y + ny * inward * 20, tx, ty, nx * inward, ny * inward, panelSpan, 40)
  const panelB = rectPoly(hinge.x + tx * (len - panelSpan) + nx * inward * 70, hinge.y + ty * (len - panelSpan) + ny * inward * 70, tx, ty, nx * inward, ny * inward, panelSpan, 40)
  const tagAt = { x: at.x + nx * inward * (thick / 2 + 220), y: at.y + ny * inward * (thick / 2 + 220) }
  return {
    door: {
      id: opening.tag,
      layer: cadLayerOf('door'),
      tag: opening.tag,
      x: at.x,
      y: at.y,
      width: toCadScale(opening.width),
      rotation: opening.rotation,
      hingeSide: opening.hingeSide,
      swingDirection: opening.swing,
      startAngle: cadAngleDeg(opening.hinge, opening.closed),
      endAngle: cadAngleDeg(opening.hinge, opening.open),
      hinge,
      closed,
      open,
      frame: sliding ? [jamb(0), jamb(len - frame), panelB] : [jamb(0), jamb(len - frame)],
      leaf: sliding ? panelA : leafPoly,
      sliding,
    },
    tag: textOf(`${opening.tag}-tag`, tagAt, opening.tag, 'tag', CAD_PRESET.text.tag),
  }
}

function windowBlock(opening: OpeningGeom): { window: CadWindow; tag: CadText } {
  const a = toCadCoordinates(opening.hinge)
  const b = toCadCoordinates(opening.closed)
  const at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  const ux = b.x - a.x
  const uy = b.y - a.y
  const len = Math.hypot(ux, uy) || 1
  const tx = ux / len
  const ty = uy / len
  const nx = -ty
  const ny = tx
  const thick = CAD_PRESET.structureThickness
  const framePts = rectPoly(a.x, a.y, tx, ty, nx, ny, len, thick)
  const inset = CAD_PRESET.frame
  const g = CAD_PRESET.glassGap
  const glass: [CadPoint, CadPoint][] = [
    [{ x: a.x + tx * inset - nx * g, y: a.y + ty * inset - ny * g }, { x: b.x - tx * inset - nx * g, y: b.y - ty * inset - ny * g }],
    [{ x: a.x + tx * inset + nx * g, y: a.y + ty * inset + ny * g }, { x: b.x - tx * inset + nx * g, y: b.y - ty * inset + ny * g }],
  ]
  const tagAt = { x: at.x + nx * (thick / 2 + 220), y: at.y + ny * (thick / 2 + 220) }
  return {
    window: {
      id: opening.tag,
      layer: cadLayerOf('window'),
      tag: opening.tag,
      x: at.x,
      y: at.y,
      width: toCadScale(opening.width),
      depth: thick,
      rotation: opening.rotation,
      frame: framePts,
      glass,
    },
    tag: textOf(`${opening.tag}-tag`, tagAt, opening.tag, 'tag', CAD_PRESET.text.tag),
  }
}

function rectPoly(x: number, y: number, tx: number, ty: number, nx: number, ny: number, along: number, across: number): CadPoint[] {
  return [
    { x, y },
    { x: x + tx * along, y: y + ty * along },
    { x: x + tx * along + nx * across, y: y + ty * along + ny * across },
    { x: x + nx * across, y: y + ny * across },
  ]
}

function furnitureOf(item: Placed, id: string): CadFurniture {
  const center = toCadCoordinates({ x: item.x + item.w / 2, y: item.y + item.d / 2 })
  return {
    id,
    layer: cadLayerOf('furniture'),
    x: center.x,
    y: center.y,
    width: toCadScale(item.nominalWidth),
    depth: toCadScale(item.nominalDepth),
    rotation: item.rotation,
    name: FURNITURE_LABEL[item.type],
  }
}

function roomLabels(rooms: { name: string; kind?: string; x: number; y: number; w: number; d: number; wet: boolean }[]): CadText[] {
  return rooms.flatMap((room, index) => {
    const cx = toCadScale(room.x + room.w / 2)
    const cy = toCadScale(room.y + room.d / 2)
    const size = `(${formatArchCm(room.w)}×${formatArchCm(room.d)})`
    const level = floorLevel(room) ?? size
    return [
      textOf(`room-${index}-name`, { x: cx, y: cy + 140 }, room.name, 'space', CAD_PRESET.text.room),
      textOf(`room-${index}-size`, { x: cx, y: cy - 180 }, level, floorLevel(room) ? 'level' : 'area', CAD_PRESET.text.sub),
    ]
  })
}

function textOf(id: string, point: Point, content: string, kind: CadText['kind'], height: number): CadText {
  return {
    id,
    layer: cadLayerOf(kind === 'tag' ? 'anno' : 'text'),
    x: point.x,
    y: point.y,
    content,
    textHeight: height,
    rotation: 0,
    kind,
  }
}

function floorLevel(room: { name: string; kind?: string; wet?: boolean }): string | null {
  const title = `${room.kind ?? ''}${room.name}`
  if (title.includes('bathroom') || title.includes('화장실')) return 'FL -50'
  if (title.includes('entrance') || title.includes('현관')) return 'FL -30'
  if (title.includes('발코니') || title.includes('balcony') || title.includes('refuge') || title.includes('대피')) return 'FL -100'
  if (title.includes('corridor') || title.includes('복도') || title.includes('living') || title.includes('거실')) return 'FL ±0'
  if (room.wet) return 'FL -50'
  return null
}

function clearOpenings(
  openings: OpeningGeom[],
  segs: (Seg & { kind: Aabb['kind'] })[],
  furniture: CadFurniture[],
  fixtures: CadStroke[],
): OpeningGeom[] {
  const jamb = CAD_PRESET.jamb / 10
  const hits = [
    ...furniture.map((item) => ({ x: item.x / 10, y: item.y / 10, r: Math.max(item.width, item.depth) / 20 })),
    ...fixtures.flatMap((stroke) => stroke.kind === 'circle' && stroke.center
      ? [{ x: stroke.center.x / 10, y: stroke.center.y / 10, r: (stroke.radius ?? 100) / 10 }]
      : []),
  ]
  return openings.map((opening, index) => {
    let next = nudgeJamb(opening, segs, jamb)
    const warnings: CadText[] = [...(next.warnings ?? [])]
    if (next.kind === 'door' && swingHits(next, hits, openings, index)) {
      next = flipSwing(next)
      if (swingHits(next, hits, openings, index)) {
        const at = toCadCoordinates(midpoint(next.hinge, next.closed))
        warnings.push(textOf(`${next.tag}-swing`, { x: at.x, y: at.y + 240 }, 'SWING', 'tag', 140))
      }
    }
    return { ...next, warnings }
  })
}

function nudgeJamb(opening: OpeningGeom, segs: Seg[], jamb: number): OpeningGeom {
  if (opening.kind === 'window') return opening
  const host = segs.find((seg) => onSeg(opening.hinge, seg) && onSeg(opening.closed, seg))
  if (!host) return opening
  const start = { x: host.x1, y: host.y1 }
  const end = { x: host.x2, y: host.y2 }
  const along = Math.hypot(end.x - start.x, end.y - start.y) || 1
  const ux = (end.x - start.x) / along
  const uy = (end.y - start.y) / along
  let shift = 0
  const hingeDist = Math.hypot(opening.hinge.x - start.x, opening.hinge.y - start.y)
  const closedDist = Math.hypot(opening.closed.x - end.x, opening.closed.y - end.y)
  if (hingeDist < jamb) shift += jamb - hingeDist
  if (closedDist < jamb) shift -= jamb - closedDist
  if (Math.abs(shift) < 0.5) {
    if (hingeDist < jamb - 0.5 || closedDist < jamb - 0.5) {
      const at = toCadCoordinates(midpoint(opening.hinge, opening.closed))
      return { ...opening, warnings: [textOf(`${opening.tag}-jamb`, { x: at.x, y: at.y + 240 }, 'JAMB', 'tag', 140)] }
    }
    return opening
  }
  return shiftOpening(opening, ux * shift, uy * shift)
}

function shiftOpening(opening: OpeningGeom, dx: number, dy: number): OpeningGeom {
  return {
    ...opening,
    hinge: { x: opening.hinge.x + dx, y: opening.hinge.y + dy },
    closed: { x: opening.closed.x + dx, y: opening.closed.y + dy },
    open: { x: opening.open.x + dx, y: opening.open.y + dy },
  }
}

function flipSwing(opening: OpeningGeom): OpeningGeom {
  return {
    ...opening,
    swing: opening.swing === 'in' ? 'out' : 'in',
    open: { x: 2 * opening.hinge.x - opening.open.x, y: 2 * opening.hinge.y - opening.open.y },
  }
}

function swingHits(
  opening: OpeningGeom,
  hits: { x: number; y: number; r: number }[],
  others: OpeningGeom[],
  index: number,
): boolean {
  const radius = opening.width
  const start = Math.atan2(opening.closed.y - opening.hinge.y, opening.closed.x - opening.hinge.x)
  const end = Math.atan2(opening.open.y - opening.hinge.y, opening.open.x - opening.hinge.x)
  const inSweep = (x: number, y: number, pad: number) => {
    const dx = x - opening.hinge.x
    const dy = y - opening.hinge.y
    const dist = Math.hypot(dx, dy)
    if (dist > radius + pad || dist < 4) return false
    const ang = Math.atan2(dy, dx)
    return angleBetween(start, end, ang)
  }
  if (hits.some((hit) => inSweep(hit.x, hit.y, hit.r))) return true
  return others.some((other, i) => i !== index && other.kind !== 'window' && inSweep(other.hinge.x, other.hinge.y, other.width * 0.35))
}

function angleBetween(start: number, end: number, value: number): boolean {
  const span = (end - start + Math.PI * 6) % (Math.PI * 2)
  const off = (value - start + Math.PI * 6) % (Math.PI * 2)
  return off <= span + 0.08 || span > Math.PI * 2 - 0.08
}

function onSeg(point: Point, seg: Seg): boolean {
  const dx = seg.x2 - seg.x1
  const dy = seg.y2 - seg.y1
  const len = Math.hypot(dx, dy) || 1
  const t = ((point.x - seg.x1) * dx + (point.y - seg.y1) * dy) / (len * len)
  if (t < -0.02 || t > 1.02) return false
  const px = seg.x1 + dx * t
  const py = seg.y1 + dy * t
  return Math.hypot(point.x - px, point.y - py) < 8
}

function siteMarks(rooms: { name: string; kind?: string; x: number; y: number; w: number; d: number; wet: boolean }[]): CadStroke[] {
  const strokes: CadStroke[] = []
  for (const room of rooms) {
    const level = floorLevel(room)
    if (!level || level === 'FL ±0') continue
    const inset = 6
    const doorW = Math.min(90, room.w - 16)
    const x = room.x + (room.w - doorW) / 2
    const y = room.kind === 'entrance' || room.name.includes('현관') ? room.y + inset : room.y + room.d - inset - 4
    strokes.push({
      layer: 'A-WALL-FIN',
      kind: 'line',
      a: toCadCoordinates({ x, y }),
      b: toCadCoordinates({ x: x + doorW, y }),
    })
    strokes.push({
      layer: 'A-WALL-FIN',
      kind: 'line',
      a: toCadCoordinates({ x, y: y + 3 }),
      b: toCadCoordinates({ x: x + doorW, y: y + 3 }),
    })
    if (room.wet || room.name.includes('발코니')) {
      const drain = { x: room.x + room.w / 2, y: room.y + 40 }
      strokes.push(...slopeArrows(room, drain))
    }
  }
  return strokes
}

function slopeArrows(room: { x: number; y: number; w: number; d: number }, drain: Point): CadStroke[] {
  const starts = [
    { x: room.x + 20, y: room.y + 20 },
    { x: room.x + room.w - 20, y: room.y + 20 },
    { x: room.x + 20, y: room.y + room.d - 20 },
    { x: room.x + room.w - 20, y: room.y + room.d - 20 },
  ]
  return starts.flatMap((start) => {
    const a = toCadCoordinates(start)
    const b = toCadCoordinates({ x: (start.x + drain.x) / 2, y: (start.y + drain.y) / 2 })
    return [
      { layer: 'A-FIXT' as const, kind: 'line' as const, a, b },
      { layer: 'A-FIXT' as const, kind: 'line' as const, a: b, b: { x: b.x - 40, y: b.y + 40 } },
      { layer: 'A-FIXT' as const, kind: 'line' as const, a: b, b: { x: b.x + 40, y: b.y + 40 } },
    ]
  })
}

function openingOnEdge(room: Scene['room'], opening: Opening, _ccw: boolean, index: number): OpeningGeom {
  const edge = edgeOf(room, opening.edge)!
  const start = pointAt(edge, opening.offset)
  const end = pointAt(edge, opening.offset + opening.width)
  const len = edge.length || 1
  const left = { x: -edge.dy / len, y: edge.dx / len }
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
  const probe = { x: mid.x + left.x * 12, y: mid.y + left.y * 12 }
  const inward = pointInRoom(probe, room.outline, room.holes ?? []) ? left : { x: -left.x, y: -left.y }
  const hinge = opening.kind === 'door' ? start : start
  const closed = end
  const open = { x: hinge.x + inward.x * opening.width, y: hinge.y + inward.y * opening.width }
  return {
    kind: opening.kind,
    tag: opening.kind === 'door' ? `D${index + 1}` : `W${index + 1}`,
    width: opening.width,
    rotation: cadAngleDeg(start, end),
    hingeSide: 'start',
    swing: 'in',
    hinge,
    closed,
    open,
  }
}

function autoFixtures(room: UnitRoom, placed: Placed[]): CadStroke[] {
  const strokes: CadStroke[] = []
  if (room.kind === 'bathroom') {
    strokes.push(...drainAt(room.x + room.w / 2, room.y + 40))
    strokes.push(...shaftBox(room.x + 8, room.y + room.d - 68, 60, 60, 'PD'))
  }
  if (room.kind === 'kitchen' || (room.kind === 'living' && room.name.includes('주방'))) {
    strokes.push(...shaftAt(room.x + room.w - 52, room.y + room.d - 52, 40, 40, 'AD'))
  }
  if (room.kind === 'utility') {
    strokes.push(...drainAt(room.x + room.w / 2, room.y + 30))
  }
  const kitchen = room.kind === 'kitchen' || room.name.includes('주방')
  for (const item of placed) {
    const x = room.x + item.x
    const y = room.y + item.y
    if (item.type === 'toilet') strokes.push(...toiletAt(x, y, item.rotation))
    if (item.type === 'sink') strokes.push(...(kitchen ? sinkAt(x, y, item.rotation) : lavatoryAt(x, y, item.rotation)))
    if (item.type === 'shower' || item.type === 'bathtub') strokes.push(...showerAt(x, y, item.rotation))
  }
  return strokes
}

function fixtureStrokesFromPlaced(placed: Placed[]): CadStroke[] {
  return placed.flatMap((item) => {
    if (item.type === 'toilet') return toiletAt(item.x, item.y, item.rotation)
    if (item.type === 'sink') return lavatoryAt(item.x, item.y, item.rotation)
    if (item.type === 'shower' || item.type === 'bathtub') return showerAt(item.x, item.y, item.rotation)
    return []
  })
}

function toiletAt(x: number, y: number, rot: number): CadStroke[] {
  const p = box(x, y, 40, 70, rot)
  const bowl = { x: toCadScale(x + 20), y: toCadScale(y + 42) }
  return [
    poly('A-FIXT', p),
    { layer: 'A-FIXT', kind: 'circle', center: bowl, radius: 160 },
    { layer: 'A-ANNO-TEXT', kind: 'text', x: toCadScale(x + 20), y: toCadScale(y + 12), content: 'WC', textHeight: 120, rotation: 0 },
  ]
}

function lavatoryAt(x: number, y: number, rot: number): CadStroke[] {
  const p = box(x, y, 50, 40, rot)
  return [
    poly('A-FIXT', p),
    { layer: 'A-FIXT', kind: 'circle', center: { x: toCadScale(x + 25), y: toCadScale(y + 20) }, radius: 90 },
    { layer: 'A-ANNO-TEXT', kind: 'text', x: toCadScale(x + 25), y: toCadScale(y + 8), content: 'LAV', textHeight: 110, rotation: 0 },
  ]
}

function showerAt(x: number, y: number, _rot: number): CadStroke[] {
  const p = box(x, y, 90, 90, 0)
  return [
    poly('A-FIXT', p),
    ...drainAt(x + 45, y + 45),
    { layer: 'A-ANNO-TEXT', kind: 'text', x: toCadScale(x + 45), y: toCadScale(y + 12), content: 'SH', textHeight: 120, rotation: 0 },
  ]
}

function sinkAt(x: number, y: number, _rot: number): CadStroke[] {
  const p = box(x, y, 90, 55, 0)
  return [
    poly('A-FIXT', p),
    poly('A-FIXT', box(x + 8, y + 10, 32, 32, 0)),
    poly('A-FIXT', box(x + 48, y + 10, 32, 32, 0)),
    { layer: 'A-ANNO-TEXT', kind: 'text', x: toCadScale(x + 45), y: toCadScale(y + 6), content: 'SINK', textHeight: 110, rotation: 0 },
  ]
}

function drainAt(x: number, y: number): CadStroke[] {
  const c = toCadCoordinates({ x, y })
  return [
    { layer: 'A-FIXT', kind: 'circle', center: c, radius: 75 },
    { layer: 'A-FIXT', kind: 'line', a: { x: c.x - 70, y: c.y - 70 }, b: { x: c.x + 70, y: c.y + 70 } },
    { layer: 'A-FIXT', kind: 'line', a: { x: c.x - 70, y: c.y + 70 }, b: { x: c.x + 70, y: c.y - 70 } },
  ]
}

function shaftAt(x: number, y: number, w: number, d: number, tag: string): CadStroke[] {
  const p = box(x, y, w, d, 0)
  const c = { x: toCadScale(x + w / 2), y: toCadScale(y + d / 2) }
  return [
    poly('A-SHAFT', p),
    { layer: 'A-SHAFT', kind: 'line', a: p[0]!, b: p[2]! },
    { layer: 'A-SHAFT', kind: 'line', a: p[1]!, b: p[3]! },
    { layer: 'A-ANNO-TEXT', kind: 'text', x: c.x, y: c.y, content: tag, textHeight: 140, rotation: 0 },
  ]
}

function box(x: number, y: number, w: number, d: number, _rot: number): CadPoint[] {
  return [
    toCadCoordinates({ x, y }),
    toCadCoordinates({ x: x + w, y }),
    toCadCoordinates({ x: x + w, y: y + d }),
    toCadCoordinates({ x, y: y + d }),
  ]
}

function poly(layer: CadStroke['layer'], points: CadPoint[]): CadStroke {
  return { layer, kind: 'polyline', points, closed: true }
}

function envelopeKind(segment: Seg, bounds: { minX: number; minY: number; maxX: number; maxY: number }): Aabb['kind'] {
  const mx = (segment.x1 + segment.x2) / 2
  const my = (segment.y1 + segment.y2) / 2
  if (Math.abs(mx - bounds.minX) <= 2 || Math.abs(mx - bounds.maxX) <= 2 || Math.abs(my - bounds.minY) <= 2 || Math.abs(my - bounds.maxY) <= 2) {
    return 'structure'
  }
  return 'partition'
}

function planBounds(rooms: UnitRoom[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const minX = Math.min(...rooms.map((room) => room.x), 0)
  const minY = Math.min(...rooms.map((room) => room.y), 0)
  const maxX = Math.max(...rooms.map((room) => room.x + room.w), 0)
  const maxY = Math.max(...rooms.map((room) => room.y + room.d), 0)
  return { minX, minY, maxX, maxY }
}

function wallRotation(wall: 'north' | 'south' | 'east' | 'west'): number {
  if (wall === 'south') return 0
  if (wall === 'east') return 90
  if (wall === 'north') return 180
  return 270
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

function lineKey(x1: number, y1: number, x2: number, y2: number): string {
  const a = `${Math.round(x1)},${Math.round(y1)}`
  const b = `${Math.round(x2)},${Math.round(y2)}`
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

type CadPoint = { x: number; y: number }
