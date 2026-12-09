import { cadLayerOf, presetLayers } from './preset.ts'
import { serializeForCad } from './serialize.ts'
import { buildSectionDocument } from './sectionDrawing.ts'
import { planSectionCuts } from './extractSection.ts'
import { DEFAULT_SECTION_SPEC, sectionLabel, type SectionCut, type SectionSpec } from './sectionTypes.ts'
import type { CadDimension, CadDocument, CadDoor, CadFurniture, CadHatch, CadSource, CadStroke, CadText, CadWall, CadWindow } from './types.ts'
import type { CadPoint } from './coordinates.ts'
import { boundsFrom } from './cleanGeometry.ts'
import { sectionCutGraphics } from './cutMarks.ts'

const SHEET_GAP = 12000

type Box = { minX: number; minY: number; maxX: number; maxY: number }

/** Floor plan, A–A′ section, and B–B′ section as separate titled sheets in one model space. */
export function buildPlanSectionSet(
  source: CadSource,
  cuts: SectionCut[] = [],
  spec: SectionSpec = DEFAULT_SECTION_SPEC,
  title?: string,
): CadDocument {
  const base = (title ?? source.name ?? '').trim() || (source.kind === 'unit' ? source.plan.label : '도면')
  const planDoc = serializeForCad({ ...source, name: `${base} 평면도` })
  if (source.kind !== 'unit') return planDoc

  const pair = cutsForSet(source, cuts)
  const marks = sectionCutGraphics(pair, source.plan.rooms, source.plan.passages ?? [])
  planDoc.fixtures.push(...marks.strokes)
  planDoc.texts.push(...marks.texts)
  const figures = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯'
  const sheetOf = (cut: SectionCut, n: number) => {
    const way = cut.axis === 'h' ? '가로' : '세로'
    const caption = `${figures[n] ?? String(n + 1)} ${way} ${sectionLabel(cut)} 단면도`
    return taggedSheet(
      buildSectionDocument(
        source,
        cut,
        spec,
        `${base} ${way} ${sectionLabel(cut)} 단면도`,
        { drawingNo: `A-${200 + n}`, project: base },
      ),
      `sect-${cut.mark}-`,
      caption,
    )
  }
  const horizontals = pair.filter((cut) => cut.axis === 'h')
  const verticals = pair.filter((cut) => cut.axis === 'v')
  let n = 1
  const hSheets = horizontals.map((cut) => sheetOf(cut, n++))
  const vSheets = verticals.map((cut) => sheetOf(cut, n++))
  const placed = placePlanAndSections(
    taggedSheet(planDoc, 'plan-', `${figures[0] ?? '1'} 평면도`),
    hSheets,
    vSheets,
  )
  return {
    unit: 'mm',
    origin: 'bottom-left',
    yAxis: 'up',
    scale: planDoc.scale,
    layers: presetLayers(),
    walls: placed.flatMap((sheet) => sheet.walls),
    doors: placed.flatMap((sheet) => sheet.doors),
    windows: placed.flatMap((sheet) => sheet.windows),
    furniture: placed.flatMap((sheet) => sheet.furniture),
    fixtures: placed.flatMap((sheet) => sheet.fixtures),
    hatches: placed.flatMap((sheet) => sheet.hatches),
    texts: placed.flatMap((sheet) => sheet.texts),
    dimensions: placed.flatMap((sheet) => sheet.dimensions),
  }
}

export function cutsForSet(source: CadSource, current: SectionCut[] = []): SectionCut[] {
  if (source.kind !== 'unit') return current
  return current.length ? current : planSectionCuts(source.plan)
}

function taggedSheet(doc: CadDocument, prefix: string, caption: string): CadDocument {
  const shifted = shiftDocument(doc, 0, 0, prefix)
  const box = boundsOf(shifted)
  const label: CadText = {
    id: `${prefix}figure`,
    layer: cadLayerOf('title'),
    x: box.minX + 400,
    y: box.maxY + 520,
    content: caption,
    textHeight: 360,
    rotation: 0,
    kind: 'title',
  }
  return { ...shifted, texts: [...shifted.texts, label] }
}

function placePlanAndSections(plan: CadDocument, horizontals: CadDocument[], verticals: CadDocument[]): CadDocument[] {
  const planBox = boundsOf(plan)
  const placed = [plan]
  const x0 = planBox.maxX + SHEET_GAP
  const hRow = placeRow(horizontals, x0, planBox.maxY)
  placed.push(...hRow.sheets)
  const vTop = hRow.sheets.length ? hRow.bottom - SHEET_GAP : planBox.maxY
  const vRow = placeRow(verticals, x0, vTop)
  placed.push(...vRow.sheets)
  return placed
}

function placeRow(sheets: CadDocument[], startX: number, top: number): { sheets: CadDocument[]; bottom: number } {
  let x = startX
  let bottom = top
  const placed: CadDocument[] = []
  for (const sheet of sheets) {
    const box = boundsOf(sheet)
    const shifted = shiftDocument(sheet, x - box.minX, top - box.maxY, '')
    placed.push(shifted)
    const next = boundsOf(shifted)
    x = next.maxX + SHEET_GAP
    bottom = Math.min(bottom, next.minY)
  }
  return { sheets: placed, bottom }
}

function shiftDocument(doc: CadDocument, dx: number, dy: number, prefix: string): CadDocument {
  if (!dx && !dy && !prefix) return doc
  return {
    ...doc,
    walls: doc.walls.map((wall) => shiftWall(wall, dx, dy, prefix)),
    doors: doc.doors.map((door) => shiftDoor(door, dx, dy, prefix)),
    windows: doc.windows.map((window) => shiftWindow(window, dx, dy, prefix)),
    furniture: doc.furniture.map((item) => shiftFurniture(item, dx, dy, prefix)),
    fixtures: doc.fixtures.map((stroke) => shiftStroke(stroke, dx, dy)),
    hatches: doc.hatches.map((hatch) => shiftHatch(hatch, dx, dy, prefix)),
    texts: doc.texts.map((text) => shiftText(text, dx, dy, prefix)),
    dimensions: doc.dimensions.map((dim) => shiftDim(dim, dx, dy, prefix)),
  }
}

function shiftWall(wall: CadWall, dx: number, dy: number, prefix: string): CadWall {
  return {
    ...wall,
    id: prefix + wall.id,
    x1: wall.x1 + dx,
    y1: wall.y1 + dy,
    x2: wall.x2 + dx,
    y2: wall.y2 + dy,
    vertices: wall.vertices.map((point) => move(point, dx, dy)),
  }
}

function shiftDoor(door: CadDoor, dx: number, dy: number, prefix: string): CadDoor {
  return {
    ...door,
    id: prefix + door.id,
    x: door.x + dx,
    y: door.y + dy,
    hinge: move(door.hinge, dx, dy),
    closed: move(door.closed, dx, dy),
    open: move(door.open, dx, dy),
    frame: door.frame.map((ring) => ring.map((point) => move(point, dx, dy))),
    leaf: door.leaf.map((point) => move(point, dx, dy)),
  }
}

function shiftWindow(window: CadWindow, dx: number, dy: number, prefix: string): CadWindow {
  return {
    ...window,
    id: prefix + window.id,
    x: window.x + dx,
    y: window.y + dy,
    frame: window.frame.map((point) => move(point, dx, dy)),
    glass: window.glass.map(([a, b]) => [move(a, dx, dy), move(b, dx, dy)]),
  }
}

function shiftFurniture(item: CadFurniture, dx: number, dy: number, prefix: string): CadFurniture {
  return { ...item, id: prefix + item.id, x: item.x + dx, y: item.y + dy }
}

function shiftHatch(hatch: CadHatch, dx: number, dy: number, prefix: string): CadHatch {
  return { ...hatch, id: prefix + hatch.id, points: hatch.points.map((point) => move(point, dx, dy)) }
}

function shiftText(text: CadText, dx: number, dy: number, prefix: string): CadText {
  return { ...text, id: prefix + text.id, x: text.x + dx, y: text.y + dy }
}

function shiftDim(dim: CadDimension, dx: number, dy: number, prefix: string): CadDimension {
  return {
    ...dim,
    id: prefix + dim.id,
    p1: move(dim.p1, dx, dy),
    p2: move(dim.p2, dx, dy),
    offsetPoint: move(dim.offsetPoint, dx, dy),
    x: dim.x + dx,
    y: dim.y + dy,
  }
}

function shiftStroke(stroke: CadStroke, dx: number, dy: number): CadStroke {
  return {
    ...stroke,
    a: stroke.a ? move(stroke.a, dx, dy) : stroke.a,
    b: stroke.b ? move(stroke.b, dx, dy) : stroke.b,
    center: stroke.center ? move(stroke.center, dx, dy) : stroke.center,
    points: stroke.points?.map((point) => move(point, dx, dy)),
    x: stroke.x != null ? stroke.x + dx : stroke.x,
    y: stroke.y != null ? stroke.y + dy : stroke.y,
  }
}

function move(point: CadPoint, dx: number, dy: number): CadPoint {
  return { x: point.x + dx, y: point.y + dy }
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
