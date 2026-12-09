import {
  ACadVersion,
  Arc,
  CadDocument as DwgFile,
  Circle,
  Color,
  DwgWriter,
  Layer,
  Line,
  LineWeightType,
  MeasurementUnits,
  Point,
  TextEntity,
  TextStyle,
  UnitsType,
  ViewModeType,
  XY,
  XYZ,
} from '@node-projects/acad-ts'
import type { CadPoint } from './coordinates.ts'
import { boundsFrom, cleanRing, isUsefulLine, prepareDocument } from './cleanGeometry.ts'
import { CAD_LINETYPES, CAD_PRESET, presetLayers } from './preset.ts'
import type { CadDimension, CadDocument, CadDoor, CadHatch, CadStroke, CadText, CadWall, CadWindow } from './types.ts'

type Box = { minX: number; minY: number; maxX: number; maxY: number }

type Ctx = {
  model: NonNullable<DwgFile['modelSpace']>
  layerOf: (name: string) => Layer
  textStyle: TextStyle
}

const KOREAN_FONT = 'malgun.ttf'

export function writeDwg(document: CadDocument): Uint8Array {
  const clean = prepareDocument(document)
  const dwg = new DwgFile(ACadVersion.AC1032)
  const header = dwg.header
  const layerTable = dwg.layers
  const lineTypes = dwg.lineTypes
  const model = dwg.modelSpace
  if (!header || !layerTable || !lineTypes || !model) throw new Error('CAD 문서를 만들지 못했습니다.')

  const box = boundsOf(clean)
  header.insUnits = UnitsType.Millimeters
  header.measurementUnits = MeasurementUnits.Metric
  header.splineType = 6
  header.textSize = 180
  header.tileModeEnabled = true
  header.showModelSpace = true
  header.worldView = true
  header.regenMode = true
  header.quickTextMode = false
  header.codePage = 'ANSI_949'
  model.units = UnitsType.Millimeters
  const textStyle = koreanTextStyle(dwg)
  header.currentTextStyleName = textStyle.name
  fitView(dwg, box)

  const continuous = lineTypes.continuous
  const layers = new Map<string, Layer>()
  for (const spec of clean.layers.length ? clean.layers : presetLayers()) {
    const layer = layerTable.tryGetValue(spec.name) ?? new Layer(spec.name)
    layer.color = new Color(spec.color)
    layer.lineWeight = weightOf(spec.lineweight)
    layer.lineType = continuous
    if (!layerTable.contains(spec.name)) layerTable.add(layer)
    layers.set(spec.name, layer)
  }
  header.currentLayerName = layers.get('A-WALL-STR')?.name ?? layers.get('A-WALL-STRU')?.name ?? '0'

  const ctx: Ctx = {
    model,
    layerOf: (name) => layers.get(name) ?? layerTable.get('0'),
    textStyle,
  }

  for (const wall of clean.walls) addWall(ctx, wall)
  for (const hatch of clean.hatches) addHatch(ctx, hatch)
  for (const door of clean.doors) addDoor(ctx, door)
  for (const window of clean.windows) addWindow(ctx, window)
  for (const item of clean.furniture) {
    addClosed(ctx, item.layer.name, orientedRect(item.x, item.y, item.width, item.depth, item.rotation))
  }
  for (const stroke of clean.fixtures) addStroke(ctx, stroke)
  for (const text of clean.texts) addTextItem(ctx, text)
  for (const dim of clean.dimensions) addDimension(ctx, dim)
  for (const entity of [...model.entities]) {
    if (entity instanceof Point) model.entities.remove(entity)
  }

  fitView(dwg, box)
  return DwgWriter.writeToBuffer(dwg)
}

function fitView(dwg: DwgFile, box: Box): void {
  const pad = 4000
  const minX = n(box.minX - pad)
  const minY = n(box.minY - pad)
  const maxX = n(box.maxX + pad)
  const maxY = n(box.maxY + pad)
  const width = Math.max(maxX - minX, 1)
  const height = Math.max(maxY - minY, 1)
  const cx = n((minX + maxX) / 2)
  const cy = n((minY + maxY) / 2)
  const viewHeight = Math.max(width, height) * 1.25

  const header = dwg.header
  if (header) {
    header.modelSpaceExtMin = new XYZ(minX, minY, 0)
    header.modelSpaceExtMax = new XYZ(maxX, maxY, 0)
    header.modelSpaceLimitsMin = new XY(minX, minY)
    header.modelSpaceLimitsMax = new XY(maxX, maxY)
    header.tileModeEnabled = true
    header.showModelSpace = true
  }

  for (const vport of dwg.vPorts ?? []) {
    vport.center = new XY(cx, cy)
    vport.viewHeight = viewHeight
    vport.aspectRatio = 1.4
    vport.viewMode = ViewModeType.Off
    vport.frontClippingPlane = 0
    vport.backClippingPlane = 0
    vport.target = new XYZ(0, 0, 0)
    vport.direction = new XYZ(0, 0, 1)
    vport.gridSpacing = new XY(1000, 1000)
    vport.showGrid = false
    vport.snapOn = false
  }

  const layout = dwg.modelSpace?.layout
  if (layout) {
    layout.minExtents = new XYZ(minX, minY, 0)
    layout.maxExtents = new XYZ(maxX, maxY, 0)
    layout.minLimits = new XY(minX, minY)
    layout.maxLimits = new XY(maxX, maxY)
    layout.tabOrder = 1
  }
}

function addWall(ctx: Ctx, wall: CadWall): void {
  if (wall.vertices.length >= 3) {
    addClosed(ctx, wall.layer.name, wall.vertices)
    return
  }
  addLine(ctx, wall.layer.name, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 })
}

function addHatch(ctx: Ctx, hatch: CadHatch): void {
  const outline = cleanRing(hatch.points)
  const xs = outline.map((point) => point.x)
  const ys = outline.map((point) => point.y)
  if (!xs.length || !ys.length) return
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  if (![minX, maxX, minY, maxY].every(Number.isFinite)) return
  if (hatch.pattern === 'NET') {
    const step = Math.max(hatch.spacing || 300, 150)
    for (let x = minX; x <= maxX; x += step) addLine(ctx, hatch.layer.name, { x, y: minY }, { x, y: maxY })
    for (let y = minY; y <= maxY; y += step) addLine(ctx, hatch.layer.name, { x: minX, y }, { x: maxX, y })
    return
  }
  if (hatch.pattern === 'BATTING') {
    const step = Math.max(hatch.spacing || 80, 50)
    let count = 0
    for (let x = minX; x < maxX && count < 64; x += step) {
      const mid = Math.min(maxX, x + step / 2)
      const end = Math.min(maxX, x + step)
      addLine(ctx, hatch.layer.name, { x, y: minY }, { x: mid, y: maxY })
      addLine(ctx, hatch.layer.name, { x: mid, y: maxY }, { x: end, y: minY })
      count += 1
    }
    return
  }
  const spacing = hatch.pattern === 'SOLID' ? Math.max(hatch.spacing || 50, 40) : Math.max(hatch.spacing || 50, 40)
  let count = 0
  for (let s = minX + minY; s <= maxX + maxY && count < 48; s += spacing) {
    const clipped = clipDiag(minX, minY, maxX, maxY, s)
    if (!clipped) continue
    addLine(ctx, hatch.layer.name, clipped[0], clipped[1])
    count += 1
  }
  if (hatch.pattern === 'SOLID') {
    let cross = 0
    for (let s = minX - maxY; s <= maxX - minY && cross < 48; s += spacing) {
      const a = { x: minX, y: minX - s }
      const b = { x: maxX, y: maxX - s }
      const y1 = Math.max(minY, Math.min(maxY, a.y))
      const y2 = Math.max(minY, Math.min(maxY, b.y))
      const x1 = a.x + (y1 - a.y)
      const x2 = b.x + (y2 - b.y)
      if (x1 >= minX - 0.1 && x1 <= maxX + 0.1 && x2 >= minX - 0.1 && x2 <= maxX + 0.1) {
        addLine(ctx, hatch.layer.name, { x: x1, y: y1 }, { x: x2, y: y2 })
        cross += 1
      }
    }
  }
}

function addDoor(ctx: Ctx, door: CadDoor): void {
  for (const poly of door.frame) addClosed(ctx, 'A-DOOR', poly)
  addClosed(ctx, 'A-DOOR', door.leaf)
  addLine(ctx, 'A-DOOR', door.hinge, door.closed)
  if (door.sliding) return
  const radius = Math.hypot(door.closed.x - door.hinge.x, door.closed.y - door.hinge.y) || door.width
  const sweep = minorArc(door.startAngle, door.endAngle)
  addArc(ctx, 'A-DOOR-SWING', door.hinge, radius, sweep.start, sweep.end)
  addLine(ctx, 'A-DOOR-SWING', door.hinge, door.open)
}

function addWindow(ctx: Ctx, window: CadWindow): void {
  addClosed(ctx, window.layer.name, window.frame)
  for (const [a, b] of window.glass) addLine(ctx, window.layer.name, a, b)
}

function addTextItem(ctx: Ctx, text: CadText): void {
  addText(ctx, text.layer.name, text.x, text.y, text.textHeight, text.rotation, text.content)
}

function addDimension(ctx: Ctx, dim: CadDimension): void {
  const shift = { x: dim.offsetPoint.x - (dim.p1.x + dim.p2.x) / 2, y: dim.offsetPoint.y - (dim.p1.y + dim.p2.y) / 2 }
  const a = { x: dim.p1.x + shift.x, y: dim.p1.y + shift.y }
  const b = { x: dim.p2.x + shift.x, y: dim.p2.y + shift.y }
  addLine(ctx, dim.layer.name, exoPoint(dim.p1, a), a)
  addLine(ctx, dim.layer.name, exoPoint(dim.p2, b), b)
  addLine(ctx, dim.layer.name, a, b)
  addText(ctx, dim.layer.name, dim.x, dim.y, dim.textHeight, dim.rotation, dim.content)
}

function exoPoint(from: CadPoint, to: CadPoint): CadPoint {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  const exo = CAD_PRESET.dim.exo
  if (len <= exo + 1) return from
  return { x: from.x + (dx / len) * exo, y: from.y + (dy / len) * exo }
}

function addStroke(ctx: Ctx, stroke: CadStroke): void {
  if (stroke.kind === 'line' && stroke.a && stroke.b) {
    addLine(ctx, stroke.layer, stroke.a, stroke.b)
    return
  }
  if (stroke.kind === 'arc' && stroke.center && stroke.radius != null && stroke.startAngle != null && stroke.endAngle != null) {
    addArc(ctx, stroke.layer, stroke.center, stroke.radius, stroke.startAngle, stroke.endAngle)
    return
  }
  if (stroke.kind === 'circle' && stroke.center && stroke.radius != null && stroke.radius > 0.5) {
    const circle = new Circle(pt(stroke.center), n(stroke.radius))
    circle.layer = ctx.layerOf(stroke.layer)
    ctx.model.entities.add(circle)
    return
  }
  if (stroke.kind === 'polyline' && stroke.points) {
    addClosed(ctx, stroke.layer, stroke.points, stroke.closed ?? false)
    return
  }
  if (stroke.kind === 'text' && stroke.content?.trim()) {
    addText(ctx, stroke.layer, stroke.x ?? 0, stroke.y ?? 0, stroke.textHeight ?? 180, stroke.rotation ?? 0, stroke.content)
  }
}

function addClosed(ctx: Ctx, layer: string, points: CadPoint[], closed = true): void {
  const clean = cleanRing(points, closed)
  if (clean.length < 2) return
  const ring = closed ? [...clean, clean[0]!] : clean
  for (let i = 1; i < ring.length; i++) addLine(ctx, layer, ring[i - 1]!, ring[i]!)
}

function addLine(ctx: Ctx, layer: string, a: CadPoint, b: CadPoint): void {
  if (!isUsefulLine(a, b)) return
  if (layer === 'A-DOOR-SWING' || (layer === 'A-SECT-MARK' && Math.hypot(b.x - a.x, b.y - a.y) > 400)) {
    addDashedLine(ctx, layer, a, b)
    return
  }
  rawLine(ctx, layer, a, b)
}

function addArc(ctx: Ctx, layer: string, center: CadPoint, radius: number, startDeg: number, endDeg: number): void {
  if (radius < 0.5) return
  if (layer === 'A-DOOR-SWING') {
    addDashedArc(ctx, layer, center, radius, startDeg, endDeg)
    return
  }
  const arc = new Arc(pt(center), n(radius), toRad(startDeg), toRad(endDeg))
  arc.layer = ctx.layerOf(layer)
  ctx.model.entities.add(arc)
}

function rawLine(ctx: Ctx, layer: string, a: CadPoint, b: CadPoint): void {
  const line = new Line(pt(a), pt(b))
  line.layer = ctx.layerOf(layer)
  ctx.model.entities.add(line)
}

function addDashedLine(ctx: Ctx, layer: string, a: CadPoint, b: CadPoint): void {
  const pattern = CAD_LINETYPES.HIDDEN.pattern
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 2) return
  const ux = dx / len
  const uy = dy / len
  let t = 0
  let i = 0
  while (t < len - 0.5) {
    const dash = pattern[i % pattern.length]!
    const next = Math.min(len, t + Math.abs(dash))
    if (dash > 0) rawLine(ctx, layer, { x: a.x + ux * t, y: a.y + uy * t }, { x: a.x + ux * next, y: a.y + uy * next })
    t = next
    i += 1
  }
}

function addDashedArc(ctx: Ctx, layer: string, center: CadPoint, radius: number, startDeg: number, endDeg: number): void {
  const pattern = CAD_LINETYPES.HIDDEN.pattern
  const sweep = ((endDeg - startDeg) + 360) % 360 || 90
  const arcLen = (sweep * Math.PI / 180) * radius
  let t = 0
  let i = 0
  while (t < arcLen - 0.5) {
    const dash = pattern[i % pattern.length]!
    const next = Math.min(arcLen, t + Math.abs(dash))
    if (dash > 0) {
      const a0 = startDeg + (t / arcLen) * sweep
      const a1 = startDeg + (next / arcLen) * sweep
      const steps = Math.max(1, Math.round((next - t) / 60))
      for (let s = 0; s < steps; s++) {
        const u0 = a0 + ((a1 - a0) * s) / steps
        const u1 = a0 + ((a1 - a0) * (s + 1)) / steps
        rawLine(ctx, layer, polar(center, radius, u0), polar(center, radius, u1))
      }
    }
    t = next
    i += 1
  }
}

function polar(center: CadPoint, radius: number, deg: number): CadPoint {
  const rad = (deg * Math.PI) / 180
  return { x: center.x + Math.cos(rad) * radius, y: center.y + Math.sin(rad) * radius }
}

function koreanTextStyle(dwg: DwgFile): TextStyle {
  const table = dwg.textStyles
  const existing = table?.tryGetValue('Standard') ?? table?.tryGetValue('STANDARD')
  const style = existing ?? new TextStyle('Standard')
  style.filename = KOREAN_FONT
  style.bigFontFilename = ''
  if (table && !table.contains(style.name)) table.add(style)
  return style
}

function addText(ctx: Ctx, layer: string, x: number, y: number, height: number, rotationDeg: number, content: string): void {
  const text = new TextEntity(content.replace(/[\r\n]/g, ' '))
  text.insertPoint = new XYZ(n(x), n(y), 0)
  text.height = Math.max(50, Math.min(height, 400))
  text.rotation = toRad(rotationDeg)
  text.layer = ctx.layerOf(layer)
  text.style = ctx.textStyle
  ctx.model.entities.add(text)
}

function boundsOf(document: CadDocument): Box {
  const xs: number[] = []
  const ys: number[] = []
  const add = (x?: number, y?: number) => {
    if (x != null && Number.isFinite(x)) xs.push(x)
    if (y != null && Number.isFinite(y)) ys.push(y)
  }
  for (const wall of document.walls) {
    add(wall.x1, wall.y1)
    add(wall.x2, wall.y2)
    wall.vertices.forEach((point) => add(point.x, point.y))
  }
  for (const door of document.doors) {
    add(door.hinge.x, door.hinge.y)
    add(door.closed.x, door.closed.y)
    add(door.open.x, door.open.y)
  }
  for (const window of document.windows) add(window.x, window.y)
  for (const item of document.furniture) add(item.x, item.y)
  for (const text of document.texts) add(text.x, text.y)
  for (const dim of document.dimensions) {
    add(dim.p1.x, dim.p1.y)
    add(dim.p2.x, dim.p2.y)
    add(dim.x, dim.y)
  }
  for (const hatch of document.hatches) hatch.points.forEach((point) => add(point.x, point.y))
  for (const stroke of document.fixtures) {
    if (stroke.kind === 'text') add(stroke.x, stroke.y)
    add(stroke.a?.x, stroke.a?.y)
    add(stroke.b?.x, stroke.b?.y)
    add(stroke.center?.x, stroke.center?.y)
    stroke.points?.forEach((point) => add(point.x, point.y))
  }
  return boundsFrom(xs, ys)
}

function clipDiag(minX: number, minY: number, maxX: number, maxY: number, sum: number): [CadPoint, CadPoint] | null {
  const hits: CadPoint[] = []
  const push = (x: number, y: number) => {
    if (x >= minX - 0.1 && x <= maxX + 0.1 && y >= minY - 0.1 && y <= maxY + 0.1) hits.push({ x, y })
  }
  push(minX, sum - minX)
  push(maxX, sum - maxX)
  push(sum - minY, minY)
  push(sum - maxY, maxY)
  const unique = hits.filter((point, index) => hits.findIndex((other) => Math.hypot(other.x - point.x, other.y - point.y) < 0.5) === index)
  if (unique.length < 2) return null
  return [unique[0]!, unique[1]!]
}

function orientedRect(cx: number, cy: number, width: number, depth: number, rotation: number): CadPoint[] {
  const rad = toRad(rotation)
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const vx = -uy
  const vy = ux
  const hw = width / 2
  const hd = depth / 2
  return [
    { x: cx - ux * hw - vx * hd, y: cy - uy * hw - vy * hd },
    { x: cx + ux * hw - vx * hd, y: cy + uy * hw - vy * hd },
    { x: cx + ux * hw + vx * hd, y: cy + uy * hw + vy * hd },
    { x: cx - ux * hw + vx * hd, y: cy - uy * hw + vy * hd },
  ]
}

function minorArc(start: number, end: number): { start: number; end: number } {
  const ccw = (end - start + 360) % 360
  if (ccw <= 180) return { start, end }
  return { start: end, end: start }
}

function weightOf(value: number): LineWeightType {
  if (value >= 50) return LineWeightType.W50
  if (value >= 45) return LineWeightType.W50
  if (value >= 40) return LineWeightType.W40
  if (value >= 25) return LineWeightType.W25
  if (value >= 18) return LineWeightType.W18
  if (value >= 15) return LineWeightType.W15
  if (value >= 13) return LineWeightType.W13
  if (value >= 9) return LineWeightType.W9
  return LineWeightType.W5
}

function pt(point: CadPoint): XYZ {
  return new XYZ(n(point.x), n(point.y), 0)
}

function toRad(degrees: number): number {
  return (n(degrees) * Math.PI) / 180
}

function n(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round(value * 1000) / 1000
}
