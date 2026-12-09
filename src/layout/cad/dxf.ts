import type { CadPoint } from './coordinates.ts'
import { boundsFrom, cleanRing, isUsefulLine, prepareDocument } from './cleanGeometry.ts'
import { CAD_LINETYPES, CAD_PRESET, presetLayers } from './preset.ts'
import type { CadDimension, CadDocument, CadDoor, CadHatch, CadStroke, CadText, CadWall, CadWindow, CadSource } from './types.ts'

type Pair = [number, string | number]
type Box = { minX: number; minY: number; maxX: number; maxY: number }
const CORE_BLOCKS = ['CORE-EV', 'CORE-STAIR', 'CORE-WC', 'CORE-SHAFT'] as const

class Handles {
  private value = 0x100
  next(): string {
    this.value += 1
    return this.value.toString(16).toUpperCase()
  }
}

export function writeDxf(document: CadDocument): string {
  const clean = prepareDocument(document)
  const handles = new Handles()
  const layers = clean.layers.length ? clean.layers : presetLayers()
  const view = viewOf(boundsOf(clean))
  const model = handles.next()
  const paper = handles.next()
  const dict = handles.next()
  const group = handles.next()
  const body: Pair[] = [
    ...header(view),
    ...tables(layers, handles, model, paper, view),
    ...blocks(handles, model, paper),
    [0, 'SECTION'],
    [2, 'ENTITIES'],
    ...clean.walls.flatMap((wall) => wallEntities(wall, handles)),
    ...clean.hatches.flatMap((hatch) => hatchEntities(hatch, handles)),
    ...clean.doors.flatMap((door) => doorEntities(door, handles)),
    ...clean.windows.flatMap((window) => windowEntities(window, handles)),
    ...clean.furniture.flatMap((item) => (
      closedLines(item.layer.name, orientedRect(item.x, item.y, item.width, item.depth, item.rotation), handles)
    )),
    ...clean.fixtures.flatMap((stroke) => strokeEntities(stroke, handles)),
    ...clean.texts.flatMap((text) => textEntities(text, handles)),
    ...clean.dimensions.flatMap((dim) => dimensionEntities(dim, handles)),
    [0, 'ENDSEC'],
    ...objects(dict, group),
    [0, 'EOF'],
  ]
  const text = stripPointEntities(body).map(([code, value]) => `${String(code).padStart(3, ' ')}\n${value}`).join('\n') + '\n'
  return text
}

function stripPointEntities(body: Pair[]): Pair[] {
  const out: Pair[] = []
  let skip = false
  for (const pair of body) {
    if (pair[0] === 0 && pair[1] === 'POINT') {
      skip = true
      continue
    }
    if (skip) {
      if (pair[0] === 0) skip = false
      else continue
    }
    if (!skip) out.push(pair)
  }
  return out
}

export function downloadDxf(source: CadSource, filename = 'plan.dwg'): void {
  void import('./download.ts').then((mod) => {
    void mod.downloadDwg(source, filename)
  })
}

type View = { minX: number; minY: number; maxX: number; maxY: number; cx: number; cy: number; viewHeight: number; aspect: number }

function viewOf(box: Box): View {
  const pad = 4000
  const minX = box.minX - pad
  const minY = box.minY - pad
  const maxX = box.maxX + pad
  const maxY = box.maxY + pad
  const width = Math.max(maxX - minX, 1)
  const height = Math.max(maxY - minY, 1)
  return {
    minX,
    minY,
    maxX,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    viewHeight: Math.max(width, height) * 1.25,
    aspect: 1.4,
  }
}

function header(view: View): Pair[] {
  return [
    [0, 'SECTION'],
    [2, 'HEADER'],
    [9, '$ACADVER'],
    [1, 'AC1015'],
    [9, '$DWGCODEPAGE'],
    [3, 'ANSI_949'],
    [9, '$TEXTSTYLE'],
    [7, 'STANDARD'],
    [9, '$INSBASE'],
    [10, 0],
    [20, 0],
    [30, 0],
    [9, '$EXTMIN'],
    [10, n(view.minX)],
    [20, n(view.minY)],
    [30, 0],
    [9, '$EXTMAX'],
    [10, n(view.maxX)],
    [20, n(view.maxY)],
    [30, 0],
    [9, '$LIMMIN'],
    [10, n(view.minX)],
    [20, n(view.minY)],
    [9, '$LIMMAX'],
    [10, n(view.maxX)],
    [20, n(view.maxY)],
    [9, '$VIEWCTR'],
    [10, n(view.cx)],
    [20, n(view.cy)],
    [9, '$VIEWSIZE'],
    [40, n(view.viewHeight)],
    [9, '$ORTHOMODE'],
    [70, 0],
    [9, '$REGENMODE'],
    [70, 1],
    [9, '$FILLMODE'],
    [70, 1],
    [9, '$QTEXTMODE'],
    [70, 0],
    [9, '$LTSCALE'],
    [40, 1],
    [9, '$ATTMODE'],
    [70, 1],
    [9, '$TEXTSIZE'],
    [40, 180],
    [9, '$HANDSEED'],
    [5, 'FFFFF'],
    [9, '$INSUNITS'],
    [70, 4],
    [9, '$MEASUREMENT'],
    [70, 1],
    [9, '$TILEMODE'],
    [70, 1],
    [0, 'ENDSEC'],
  ]
}

function activeVport(view: View, handles: Handles): Pair[] {
  return [
    [0, 'VPORT'],
    [5, handles.next()],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbViewportTableRecord'],
    [2, '*Active'],
    [70, 0],
    [10, 0],
    [20, 0],
    [11, 1],
    [21, 1],
    [12, n(view.cx)],
    [22, n(view.cy)],
    [13, 0],
    [23, 0],
    [14, 10],
    [24, 10],
    [15, 10],
    [25, 10],
    [16, 0],
    [26, 0],
    [36, 1],
    [17, 0],
    [27, 0],
    [37, 0],
    [40, n(view.viewHeight)],
    [41, n(view.aspect)],
    [42, 50],
    [43, 0],
    [44, 0],
    [50, 0],
    [51, 0],
    [71, 0],
    [72, 100],
    [73, 1],
    [74, 3],
    [75, 0],
    [76, 0],
    [77, 0],
    [78, 0],
  ]
}

function tables(layers: CadDocument['layers'], handles: Handles, model: string, paper: string, view: View): Pair[] {
  const dimId = handles.next()
  return [
    [0, 'SECTION'],
    [2, 'TABLES'],
    [0, 'TABLE'],
    [2, 'VPORT'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 1],
    ...activeVport(view, handles),
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'LTYPE'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 1],
    [0, 'LTYPE'],
    [5, handles.next()],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbLinetypeTableRecord'],
    [2, 'CONTINUOUS'],
    [70, 0],
    [3, 'Solid line'],
    [72, 65],
    [73, 0],
    [40, 0],
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'LAYER'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, layers.length + 1],
    ...layerRecord({ name: '0', color: 7, linetype: 'CONTINUOUS', lineweight: 25 }, handles),
    ...layers.flatMap((layer) => layerRecord(layer, handles)),
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'STYLE'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 1],
    [0, 'STYLE'],
    [5, handles.next()],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbTextStyleTableRecord'],
    [2, 'STANDARD'],
    [70, 0],
    [40, 0],
    [41, 1],
    [50, 0],
    [71, 0],
    [42, 2.5],
    [3, 'malgun.ttf'],
    [4, ''],
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'VIEW'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 0],
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'UCS'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 0],
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'APPID'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 1],
    [0, 'APPID'],
    [5, handles.next()],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbRegAppTableRecord'],
    [2, 'ACAD'],
    [70, 0],
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'DIMSTYLE'],
    [5, dimId],
    [105, dimId],
    [100, 'AcDbSymbolTable'],
    [70, 0],
    [0, 'ENDTAB'],
    [0, 'TABLE'],
    [2, 'BLOCK_RECORD'],
    [5, handles.next()],
    [100, 'AcDbSymbolTable'],
    [70, 2 + CORE_BLOCKS.length],
    [0, 'BLOCK_RECORD'],
    [5, model],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbBlockTableRecord'],
    [2, '*MODEL_SPACE'],
    [0, 'BLOCK_RECORD'],
    [5, paper],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbBlockTableRecord'],
    [2, '*PAPER_SPACE'],
    ...CORE_BLOCKS.flatMap((name) => blockRecord(name, handles.next())),
    [0, 'ENDTAB'],
    [0, 'ENDSEC'],
  ]
}

function blockRecord(name: string, id: string): Pair[] {
  return [
    [0, 'BLOCK_RECORD'],
    [5, id],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbBlockTableRecord'],
    [2, name],
  ]
}

function layerRecord(layer: { name: string; color: number; linetype: string; lineweight: number }, handles: Handles): Pair[] {
  return [
    [0, 'LAYER'],
    [5, handles.next()],
    [100, 'AcDbSymbolTableRecord'],
    [100, 'AcDbLayerTableRecord'],
    [2, layer.name],
    [70, 0],
    [62, layer.color],
    [6, 'CONTINUOUS'],
    [370, layer.lineweight],
  ]
}

function blocks(handles: Handles, model: string, paper: string): Pair[] {
  return [
    [0, 'SECTION'],
    [2, 'BLOCKS'],
    ...spaceBlock('*MODEL_SPACE', model, handles),
    ...spaceBlock('*PAPER_SPACE', paper, handles),
    ...coreLibraryBlocks(handles),
    [0, 'ENDSEC'],
  ]
}

function coreLibraryBlocks(handles: Handles): Pair[] {
  return [
    ...namedBlock('CORE-EV', handles, [
      ...rectLines('A-SHAFT', 0, 0, 1800, 1800, handles),
      ...line('A-SHAFT', { x: 0, y: 0 }, { x: 1800, y: 1800 }, handles),
      ...line('A-SHAFT', { x: 1800, y: 0 }, { x: 0, y: 1800 }, handles),
      ...rectLines('A-DOOR', 450, 0, 900, 120, handles),
      ...textEntity('A-SHAFT', 900, 820, 180, 0, 'EV', handles),
    ]),
    ...namedBlock('CORE-STAIR', handles, [
      ...rectLines('A-FIXT', 0, 0, 2400, 4800, handles),
      ...Array.from({ length: 12 }, (_, i) => line('A-FIXT', { x: 80, y: 350 * (i + 1) }, { x: 2320, y: 350 * (i + 1) }, handles)).flat(),
      ...line('A-FIXT', { x: 1200, y: 200 }, { x: 1200, y: 4200 }, handles),
      ...line('A-FIXT', { x: 1200, y: 3400 }, { x: 1080, y: 3180 }, handles),
      ...line('A-FIXT', { x: 1200, y: 3400 }, { x: 1320, y: 3180 }, handles),
      ...rectLines('A-FIXT', 80, 4000, 2240, 700, handles),
      ...textEntity('A-FIXT', 1680, 2500, 180, 0, 'UP', handles),
    ]),
    ...namedBlock('CORE-WC', handles, [
      ...rectLines('A-FIXT', 0, 0, 900, 1500, handles),
      ...rectLines('A-FIXT', 80, 80, 400, 700, handles),
      ...circle('A-FIXT', { x: 280, y: 520 }, 150, handles),
      ...textEntity('A-FIXT', 280, 180, 120, 0, 'WC', handles),
    ]),
    ...namedBlock('CORE-SHAFT', handles, [
      ...rectLines('A-SHAFT', 0, 0, 600, 600, handles),
      ...line('A-SHAFT', { x: 0, y: 0 }, { x: 600, y: 600 }, handles),
      ...line('A-SHAFT', { x: 600, y: 0 }, { x: 0, y: 600 }, handles),
      ...textEntity('A-SHAFT', 300, 240, 140, 0, 'PD', handles),
    ]),
  ]
}

function namedBlock(name: string, handles: Handles, entities: Pair[]): Pair[] {
  const owner = handles.next()
  return [
    [0, 'BLOCK'],
    [5, owner],
    [100, 'AcDbEntity'],
    [8, '0'],
    [100, 'AcDbBlockBegin'],
    [2, name],
    [70, 0],
    [10, 0],
    [20, 0],
    [30, 0],
    [3, name],
    ...entities,
    [0, 'ENDBLK'],
    [5, handles.next()],
    [100, 'AcDbEntity'],
    [8, '0'],
    [100, 'AcDbBlockEnd'],
  ]
}

function rectLines(layer: string, x: number, y: number, w: number, d: number, handles: Handles): Pair[] {
  return closedLines(layer, [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + d },
    { x, y: y + d },
  ], handles)
}

function circle(layer: string, center: CadPoint, radius: number, handles: Handles): Pair[] {
  return [
    [0, 'CIRCLE'],
    [5, handles.next()],
    [100, 'AcDbEntity'],
    [8, layer],
    [100, 'AcDbCircle'],
    [10, n(center.x)],
    [20, n(center.y)],
    [30, 0],
    [40, n(radius)],
  ]
}

function spaceBlock(name: string, owner: string, handles: Handles): Pair[] {
  return [
    [0, 'BLOCK'],
    [5, handles.next()],
    [330, owner],
    [100, 'AcDbEntity'],
    [8, '0'],
    [100, 'AcDbBlockBegin'],
    [2, name],
    [70, 0],
    [10, 0],
    [20, 0],
    [30, 0],
    [3, name],
    [0, 'ENDBLK'],
    [5, handles.next()],
    [330, owner],
    [100, 'AcDbEntity'],
    [8, '0'],
    [100, 'AcDbBlockEnd'],
  ]
}

function objects(dict: string, group: string): Pair[] {
  return [
    [0, 'SECTION'],
    [2, 'OBJECTS'],
    [0, 'DICTIONARY'],
    [5, dict],
    [330, '0'],
    [100, 'AcDbDictionary'],
    [281, 1],
    [3, 'ACAD_GROUP'],
    [350, group],
    [0, 'DICTIONARY'],
    [5, group],
    [330, dict],
    [100, 'AcDbDictionary'],
    [281, 1],
    [0, 'ENDSEC'],
  ]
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

function wallEntities(wall: CadWall, handles: Handles): Pair[] {
  if (wall.vertices.length >= 3) return closedLines(wall.layer.name, wall.vertices, handles)
  return line(wall.layer.name, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }, handles)
}

function hatchEntities(hatch: CadHatch, handles: Handles): Pair[] {
  const outline = cleanRing(hatch.points)
  const xs = outline.map((point) => point.x)
  const ys = outline.map((point) => point.y)
  if (!xs.length || !ys.length) return []
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  if (![minX, maxX, minY, maxY].every(Number.isFinite)) return []
  if (hatch.pattern === 'NET') {
    const step = Math.max(hatch.spacing || 300, 150)
    const strokes: Pair[] = []
    for (let x = minX; x <= maxX; x += step) strokes.push(...line(hatch.layer.name, { x, y: minY }, { x, y: maxY }, handles))
    for (let y = minY; y <= maxY; y += step) strokes.push(...line(hatch.layer.name, { x: minX, y }, { x: maxX, y }, handles))
    return strokes
  }
  if (hatch.pattern === 'BATTING') {
    const step = Math.max(hatch.spacing || 80, 50)
    const strokes: Pair[] = []
    let count = 0
    for (let x = minX; x < maxX && count < 64; x += step) {
      const mid = Math.min(maxX, x + step / 2)
      const end = Math.min(maxX, x + step)
      strokes.push(...line(hatch.layer.name, { x, y: minY }, { x: mid, y: maxY }, handles))
      strokes.push(...line(hatch.layer.name, { x: mid, y: maxY }, { x: end, y: minY }, handles))
      count += 1
    }
    return strokes
  }
  const spacing = Math.max(hatch.spacing || 50, 40)
  const strokes: Pair[] = []
  let count = 0
  for (let s = minX + minY; s <= maxX + maxY && count < 48; s += spacing) {
    const clipped = clipDiag(minX, minY, maxX, maxY, s)
    if (!clipped) continue
    strokes.push(...line(hatch.layer.name, clipped[0], clipped[1], handles))
    count += 1
  }
  return strokes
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

function doorEntities(door: CadDoor, handles: Handles): Pair[] {
  const body = [
    ...door.frame.flatMap((poly) => closedLines('A-DOOR', poly, handles)),
    ...closedLines('A-DOOR', door.leaf, handles),
    ...line('A-DOOR', door.hinge, door.closed, handles),
  ]
  if (door.sliding) return body
  const radius = Math.hypot(door.closed.x - door.hinge.x, door.closed.y - door.hinge.y) || door.width
  const sweep = minorArc(door.startAngle, door.endAngle)
  return [
    ...body,
    ...arc('A-DOOR-SWING', door.hinge, radius, sweep.start, sweep.end, handles),
    ...line('A-DOOR-SWING', door.hinge, door.open, handles),
  ]
}

function windowEntities(window: CadWindow, handles: Handles): Pair[] {
  return [
    ...closedLines(window.layer.name, window.frame, handles),
    ...window.glass.flatMap(([a, b]) => line(window.layer.name, a, b, handles)),
  ]
}

function textEntities(text: CadText, handles: Handles): Pair[] {
  return textEntity(text.layer.name, text.x, text.y, text.textHeight, text.rotation, text.content, handles)
}

function dimensionEntities(dim: CadDimension, handles: Handles): Pair[] {
  const shift = { x: dim.offsetPoint.x - (dim.p1.x + dim.p2.x) / 2, y: dim.offsetPoint.y - (dim.p1.y + dim.p2.y) / 2 }
  const a = { x: dim.p1.x + shift.x, y: dim.p1.y + shift.y }
  const b = { x: dim.p2.x + shift.x, y: dim.p2.y + shift.y }
  return [
    ...line(dim.layer.name, exoPoint(dim.p1, a), a, handles),
    ...line(dim.layer.name, exoPoint(dim.p2, b), b, handles),
    ...line(dim.layer.name, a, b, handles),
    ...textEntity(dim.layer.name, dim.x, dim.y, dim.textHeight, dim.rotation, dim.content, handles),
  ]
}

function exoPoint(from: CadPoint, to: CadPoint): CadPoint {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy)
  const exo = CAD_PRESET.dim.exo
  if (len <= exo + 1) return from
  return { x: from.x + (dx / len) * exo, y: from.y + (dy / len) * exo }
}

function strokeEntities(stroke: CadStroke, handles: Handles): Pair[] {
  if (stroke.kind === 'line' && stroke.a && stroke.b) return line(stroke.layer, stroke.a, stroke.b, handles)
  if (stroke.kind === 'arc' && stroke.center && stroke.radius != null && stroke.startAngle != null && stroke.endAngle != null) {
    return arc(stroke.layer, stroke.center, stroke.radius, stroke.startAngle, stroke.endAngle, handles)
  }
  if (stroke.kind === 'circle' && stroke.center && stroke.radius != null && stroke.radius > 0.5) {
    return [
      [0, 'CIRCLE'],
      [5, handles.next()],
      [100, 'AcDbEntity'],
      [8, stroke.layer],
      [100, 'AcDbCircle'],
      [10, n(stroke.center.x)],
      [20, n(stroke.center.y)],
      [30, 0],
      [40, n(stroke.radius)],
    ]
  }
  if (stroke.kind === 'polyline' && stroke.points) return closedLines(stroke.layer, stroke.points, handles, stroke.closed ?? false)
  if (stroke.kind === 'text' && stroke.content?.trim()) {
    return textEntity(stroke.layer, stroke.x ?? 0, stroke.y ?? 0, stroke.textHeight ?? 180, stroke.rotation ?? 0, stroke.content, handles)
  }
  return []
}

function closedLines(layer: string, points: CadPoint[], handles: Handles, closed = true): Pair[] {
  const clean = cleanRing(points, closed)
  if (clean.length < 2) return []
  if (closed && clean.length >= 3) return lwPolyline(layer, clean, handles)
  const ring = closed ? [...clean, clean[0]!] : clean
  const out: Pair[] = []
  for (let i = 1; i < ring.length; i++) out.push(...line(layer, ring[i - 1]!, ring[i]!, handles))
  return out
}

function lwPolyline(layer: string, points: CadPoint[], handles: Handles): Pair[] {
  return [
    [0, 'LWPOLYLINE'],
    [5, handles.next()],
    [100, 'AcDbEntity'],
    [8, layer],
    [100, 'AcDbPolyline'],
    [90, points.length],
    [70, 1],
    ...points.flatMap((point): Pair[] => [
      [10, n(point.x)],
      [20, n(point.y)],
    ]),
  ]
}

function line(layer: string, a: CadPoint, b: CadPoint, handles: Handles): Pair[] {
  if (!isUsefulLine(a, b)) return []
  if (layer === 'A-DOOR-SWING' || (layer === 'A-SECT-MARK' && Math.hypot(b.x - a.x, b.y - a.y) > 400)) return dashedLine(layer, a, b, handles)
  return rawLine(layer, a, b, handles)
}

function rawLine(layer: string, a: CadPoint, b: CadPoint, handles: Handles): Pair[] {
  return [
    [0, 'LINE'],
    [5, handles.next()],
    [100, 'AcDbEntity'],
    [8, layer],
    [100, 'AcDbLine'],
    [10, n(a.x)],
    [20, n(a.y)],
    [30, 0],
    [11, n(b.x)],
    [21, n(b.y)],
    [31, 0],
  ]
}

function dashedLine(layer: string, a: CadPoint, b: CadPoint, handles: Handles): Pair[] {
  const pattern = CAD_LINETYPES.HIDDEN.pattern
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 2) return []
  const ux = dx / len
  const uy = dy / len
  const out: Pair[] = []
  let t = 0
  let i = 0
  while (t < len - 0.5) {
    const dash = pattern[i % pattern.length]!
    const next = Math.min(len, t + Math.abs(dash))
    if (dash > 0) {
      out.push(...rawLine(layer, { x: a.x + ux * t, y: a.y + uy * t }, { x: a.x + ux * next, y: a.y + uy * next }, handles))
    }
    t = next
    i += 1
  }
  return out
}

function dashedArc(layer: string, center: CadPoint, radius: number, start: number, end: number, handles: Handles): Pair[] {
  const pattern = CAD_LINETYPES.HIDDEN.pattern
  const sweep = ((end - start) + 360) % 360 || 90
  const arcLen = (sweep * Math.PI / 180) * radius
  const out: Pair[] = []
  let t = 0
  let i = 0
  while (t < arcLen - 0.5) {
    const dash = pattern[i % pattern.length]!
    const next = Math.min(arcLen, t + Math.abs(dash))
    if (dash > 0) {
      const a0 = start + (t / arcLen) * sweep
      const a1 = start + (next / arcLen) * sweep
      const steps = Math.max(1, Math.round((next - t) / 60))
      for (let s = 0; s < steps; s++) {
        const u0 = a0 + ((a1 - a0) * s) / steps
        const u1 = a0 + ((a1 - a0) * (s + 1)) / steps
        out.push(...rawLine(layer, polar(center, radius, u0), polar(center, radius, u1), handles))
      }
    }
    t = next
    i += 1
  }
  return out
}

function polar(center: CadPoint, radius: number, deg: number): CadPoint {
  const rad = (deg * Math.PI) / 180
  return { x: center.x + Math.cos(rad) * radius, y: center.y + Math.sin(rad) * radius }
}

function arc(layer: string, center: CadPoint, radius: number, start: number, end: number, handles: Handles): Pair[] {
  if (radius < 0.5) return []
  if (layer === 'A-DOOR-SWING') return dashedArc(layer, center, radius, start, end, handles)
  return [
    [0, 'ARC'],
    [5, handles.next()],
    [100, 'AcDbEntity'],
    [8, layer],
    [100, 'AcDbCircle'],
    [10, n(center.x)],
    [20, n(center.y)],
    [30, 0],
    [40, n(radius)],
    [100, 'AcDbArc'],
    [50, n(start)],
    [51, n(end)],
  ]
}

function textEntity(layer: string, x: number, y: number, height: number, rotation: number, content: string, handles: Handles): Pair[] {
  const size = Math.max(50, Math.min(height, 400))
  return [
    [0, 'TEXT'],
    [5, handles.next()],
    [100, 'AcDbEntity'],
    [8, layer],
    [100, 'AcDbText'],
    [10, n(x)],
    [20, n(y)],
    [30, 0],
    [40, n(size)],
    [1, dxfString(content)],
    [50, n(rotation)],
    [7, 'STANDARD'],
    [100, 'AcDbText'],
  ]
}

function orientedRect(cx: number, cy: number, width: number, depth: number, rotation: number): CadPoint[] {
  const rad = (rotation * Math.PI) / 180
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

function n(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round(value * 1000) / 1000
}

function dxfString(value: string): string {
  return [...value.replace(/[\r\n]/g, ' ')].map((char) => {
    const code = char.codePointAt(0) ?? 0
    if (code >= 32 && code < 127 && char !== '\\') return char
    return `\\U+${code.toString(16).toUpperCase().padStart(4, '0')}`
  }).join('')
}
