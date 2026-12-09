import { CAD_PRESET, cadLayerOf, formatArchMm, presetLayers } from './preset.ts'
import { MM_PER_APP_UNIT } from './coordinates.ts'
import { extractSectionSlice } from './extractSection.ts'
import { DEFAULT_SECTION_SPEC, roofLevelOf, sectionLabel, type SectionCut, type SectionHit, type SectionSlice, type SectionSpec } from './sectionTypes.ts'
import { buildTitleBlock } from './titleBlock.ts'
import { boundsOf } from '../polygon.ts'
import { planBounds } from '../unitPlan.ts'
import { clippedSectionCut } from './cutMarks.ts'
import type { CadDocument, CadHatch, CadSource, CadStroke, CadText, CadWall } from './types.ts'
import type { CadDimension } from './types.ts'
import type { CadPoint } from './coordinates.ts'

type Acc = {
  walls: CadWall[]
  hatches: CadHatch[]
  fixtures: CadStroke[]
  texts: CadText[]
  dimensions: CadDimension[]
}

type Levels = {
  found: number
  gl: number
  floors: number[]
  rfl: number
  parapet: number
}

export function buildSectionDocument(
  source: CadSource,
  cut: SectionCut,
  spec: SectionSpec = DEFAULT_SECTION_SPEC,
  title?: string,
  sheetExtra?: { drawingNo?: string; project?: string },
): CadDocument {
  const used = { ...DEFAULT_SECTION_SPEC, ...spec }
  const slice = extractSectionSlice(source, cut)
  const levels = levelsOf(used)
  const acc: Acc = { walls: [], hatches: [], fixtures: [], texts: [], dimensions: [] }
  const face = facesOf(slice)
  drawGround(acc, slice, levels)
  drawFoundation(acc, slice, used, levels, face)
  drawWalls(acc, slice, used, levels, face)
  drawSlabs(acc, slice, used, levels, face)
  drawRoof(acc, slice, used, levels, face)
  drawInsulation(acc, slice, used, levels, face)
  drawOpenings(acc, slice, used, levels)
  drawStairs(acc, slice, used, levels)
  drawCeiling(acc, slice, used, levels, face)
  drawSpaceNames(acc, slice, used, levels)
  drawProjection(acc, slice, used, levels)
  drawDims(acc, slice, used, levels, face)
  drawLevelMarks(acc, slice, used, levels, face)
  drawLeaders(acc, slice, used, levels, face)
  drawGridBubbles(acc, slice, levels, face)
  const keyBox = drawKeyMap(acc, source, cut, { x: slice.along0, y: levels.found - 3200 })
  const sheet = buildTitleBlock({
    minX: Math.min(slice.along0 - 4200, keyBox.minX - 400),
    minY: Math.min(levels.found - 2800, keyBox.minY - 400),
    maxX: Math.max(slice.along1 + 3200, keyBox.maxX + 400),
    maxY: levels.parapet + 2800,
  }, title?.trim() || `① ${sectionLabel(cut)} 단면도`, { drawingNo: 'A-201', project: '건축 단면도', ...sheetExtra })
  return {
    unit: 'mm',
    origin: 'bottom-left',
    yAxis: 'up',
    scale: { appUnit: 'cm', millimetresPerAppUnit: MM_PER_APP_UNIT },
    layers: presetLayers(),
    walls: acc.walls,
    doors: [],
    windows: [],
    furniture: [],
    fixtures: [...acc.fixtures, ...sheet.strokes],
    hatches: acc.hatches,
    texts: [...acc.texts, ...sheet.texts],
    dimensions: acc.dimensions,
  }
}

function levelsOf(spec: SectionSpec): Levels {
  const stories = Math.max(1, Math.round(spec.stories) || 1)
  const floors = Array.from({ length: stories }, (_, i) => spec.fl1 + i * spec.storyHeight)
  const rfl = roofLevelOf({ ...spec, stories })
  return { found: -spec.foundation, gl: spec.gl, floors, rfl, parapet: rfl + spec.parapet }
}

function facesOf(slice: SectionSlice): { left: number; right: number; leftT: number; rightT: number } {
  const walls = slice.hits.filter((hit): hit is SectionHit & { kind: 'wall' } => hit.kind === 'wall').sort((a, b) => a.along - b.along)
  const left = walls[0]
  const right = walls[walls.length - 1]
  if (!left || !right) {
    return { left: slice.along0 + 200, right: slice.along1 - 200, leftT: 200, rightT: 200 }
  }
  return { left: left.along, right: right.along, leftT: left.thick, rightT: right.thick }
}

function drawGround(acc: Acc, slice: SectionSlice, levels: Levels): void {
  const pad = 800
  acc.fixtures.push({
    layer: 'A-GRID',
    kind: 'line',
    a: { x: slice.along0 - pad, y: levels.gl },
    b: { x: slice.along1 + pad, y: levels.gl },
  })
  acc.texts.push(label('gl-line', slice.along0 - pad + 40, levels.gl + 80, 'GL', 140))
}

function drawFoundation(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const walls = slice.hits.filter((hit): hit is SectionHit & { kind: 'wall' } => hit.kind === 'wall' && hit.structure)
  const posts = walls.length ? walls : [{ along: face.left, thick: face.leftT, structure: true as const, kind: 'wall' as const }]
  for (const wall of posts) {
    const w = Math.max(spec.footing, wall.thick + 200)
    addConc(acc, wall.along - w / 2, levels.found, w, -levels.found + spec.finishFloor, `ftg-${Math.round(wall.along)}`)
  }
  addConc(acc, face.left - face.leftT / 2, levels.found, face.right - face.left + (face.leftT + face.rightT) / 2, 150, 'grade-beam')
}

function drawWalls(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels, _face: ReturnType<typeof facesOf>): void {
  const openings = slice.hits.filter((hit): hit is SectionHit & { kind: 'opening' } => hit.kind === 'opening')
  for (const wall of slice.hits) {
    if (wall.kind !== 'wall' && wall.kind !== 'column') continue
    const along = wall.along
    const thick = wall.kind === 'column' ? wall.size : wall.thick
    const structure = wall.kind === 'column' || wall.structure
    const y0 = structure ? levels.found : levels.floors[0]!
    const y1 = levels.rfl
    const holes = openings.filter((item) => Math.abs(item.along - along) < thick).flatMap((item) => holeOf(item, spec, levels))
    addWallStack(acc, along, thick, y0, y1, holes, structure, wall.kind === 'column' ? 'col' : 'wall')
  }
}

function holeOf(opening: SectionHit & { kind: 'opening' }, spec: SectionSpec, levels: Levels): { y0: number; y1: number }[] {
  return levels.floors.map((fl) => {
    const y0 = fl + (opening.type === 'window' ? spec.sill : 0)
    const y1 = y0 + (opening.type === 'window' ? spec.windowHeight : spec.doorHeight)
    return { y0, y1 }
  })
}

function addWallStack(
  acc: Acc,
  along: number,
  thick: number,
  y0: number,
  y1: number,
  holes: { y0: number; y1: number }[],
  structure: boolean,
  tag: string,
): void {
  const cuts = [...holes].filter((hole) => hole.y1 > y0 && hole.y0 < y1).sort((a, b) => a.y0 - b.y0)
  let cursor = y0
  let index = 0
  for (const hole of cuts) {
    const top = Math.max(cursor, hole.y0)
    if (top > cursor + 8) addConcOrFin(acc, along - thick / 2, cursor, thick, top - cursor, `${tag}-${Math.round(along)}-${index++}`, structure)
    cursor = Math.max(cursor, hole.y1)
  }
  if (y1 > cursor + 8) addConcOrFin(acc, along - thick / 2, cursor, thick, y1 - cursor, `${tag}-${Math.round(along)}-${index}`, structure)
}

function drawSlabs(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const x0 = face.left - face.leftT / 2
  const x1 = face.right + face.rightT / 2
  const spaces = slice.hits.filter((hit): hit is SectionHit & { kind: 'space' } => hit.kind === 'space')
  const hang = Math.max(0, spec.beam - spec.slab)
  const floorSlabs = levels.floors
  for (const fl of floorSlabs) {
    const slabTop = fl - spec.finishFloor
    const slabBot = slabTop - spec.slab
    addConc(acc, x0, slabBot, x1 - x0, spec.slab, `slab-${fl}`)
    addConc(acc, face.left - face.leftT / 2, slabBot - hang, Math.max(face.leftT, 400), hang, `beam-l-${fl}`)
    addConc(acc, face.right - Math.max(face.rightT, 400) / 2, slabBot - hang, Math.max(face.rightT, 400), hang, `beam-r-${fl}`)
    for (const space of spaces) {
      const drop = space.drop
      const y = fl - drop
      acc.fixtures.push({
        layer: 'A-SECT-FIN',
        kind: 'line',
        a: { x: space.along0 + 20, y },
        b: { x: space.along1 - 20, y },
      })
      if (drop >= 40) {
        addConc(acc, space.along0, slabBot - drop, space.along1 - space.along0, drop, `down-${space.name}-${fl}`)
        acc.fixtures.push({
          layer: 'A-SECT-FIN',
          kind: 'line',
          a: { x: space.along0 + 40, y: y + 20 },
          b: { x: space.along1 - 40, y: y + 20 },
        })
      }
    }
  }
}

function drawRoof(acc: Acc, _slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const x0 = face.left - face.leftT / 2
  const x1 = face.right + face.rightT / 2
  addConc(acc, x0, levels.rfl - spec.slab, x1 - x0, spec.slab, 'roof-slab')
  addConc(acc, x0, levels.rfl, face.leftT, spec.parapet, 'parapet-l')
  addConc(acc, x1 - face.rightT, levels.rfl, face.rightT, spec.parapet, 'parapet-r')
  acc.fixtures.push({
    layer: 'A-SECT-FIN',
    kind: 'line',
    a: { x: x0, y: levels.parapet },
    b: { x: x1, y: levels.parapet },
  })
}

function drawInsulation(acc: Acc, _slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const t = spec.insulation
  const y0 = levels.found + 100
  const y1 = levels.parapet
  addInsul(acc, face.left - face.leftT / 2 - t, y0, t, y1 - y0, 'ins-l')
  addInsul(acc, face.right + face.rightT / 2, y0, t, y1 - y0, 'ins-r')
  addInsul(acc, face.left - face.leftT / 2 - t, levels.parapet, face.right - face.left + (face.leftT + face.rightT) / 2 + t * 2, t, 'ins-roof')
}

function drawOpenings(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels): void {
  const openings = slice.hits.filter((hit): hit is SectionHit & { kind: 'opening' } => hit.kind === 'opening')
  for (const opening of openings) {
    for (const fl of levels.floors) {
      const sill = opening.type === 'window' ? spec.sill : 0
      const height = opening.type === 'window' ? spec.windowHeight : spec.doorHeight
      const y0 = fl + sill
      const y1 = y0 + height
      const x = opening.along
      const frame = CAD_PRESET.frame
      const thick = opening.width
      addBoxStroke(acc, 'A-DOOR', x - thick / 2, y0, thick, y1 - y0)
      addBoxStroke(acc, 'A-DOOR', x - thick / 2, y0, frame, y1 - y0)
      addBoxStroke(acc, 'A-DOOR', x + thick / 2 - frame, y0, frame, y1 - y0)
      if (opening.type === 'window') {
        const g = CAD_PRESET.glassGap
        acc.fixtures.push({ layer: 'A-WIND', kind: 'line', a: { x: x - g, y: y0 + frame }, b: { x: x - g, y: y1 - frame } })
        acc.fixtures.push({ layer: 'A-WIND', kind: 'line', a: { x: x + g, y: y0 + frame }, b: { x: x + g, y: y1 - frame } })
        acc.fixtures.push({ layer: 'A-SECT-FIN', kind: 'line', a: { x: x - thick / 2 - 40, y: y0 }, b: { x: x + thick / 2 + 80, y: y0 - 30 } })
        addConc(acc, x - thick / 2 - 40, y1, thick + 80, spec.lintel, `lintel-${Math.round(x)}-${fl}`)
      } else {
        addConc(acc, x - thick / 2 - 40, y1, thick + 80, spec.lintel, `lintel-d-${Math.round(x)}-${fl}`)
      }
    }
  }
}

function drawStairs(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels): void {
  if (levels.floors.length < 2) return
  const stairs = slice.hits.filter((hit): hit is SectionHit & { kind: 'stair' } => hit.kind === 'stair')
  const rise = levels.floors[1]! - levels.floors[0]!
  for (const stair of stairs) {
    const count = Math.max(8, Math.round(rise / spec.riser))
    const riser = rise / count
    const span = stair.along1 - stair.along0
    const tread = Math.min(spec.tread, span / count)
    const start = levels.floors[0]!
    let x = stair.along0
    let y = start
    const nosing: CadPoint[] = [{ x, y }]
    for (let i = 0; i < count; i++) {
      const nx = x + tread
      const ny = y + riser
      acc.fixtures.push({ layer: 'A-SECT-STR', kind: 'line', a: { x, y }, b: { x: nx, y } })
      acc.fixtures.push({ layer: 'A-SECT-STR', kind: 'line', a: { x: nx, y }, b: { x: nx, y: ny } })
      nosing.push({ x: nx, y }, { x: nx, y: ny })
      x = nx
      y = ny
    }
    for (let i = 1; i < nosing.length; i++) {
      const a = nosing[i - 1]!
      const b = nosing[i]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len = Math.hypot(dx, dy) || 1
      acc.fixtures.push({
        layer: 'A-SECT-STR',
        kind: 'line',
        a: { x: a.x + (dy / len) * 150, y: a.y - (dx / len) * 150 },
        b: { x: b.x + (dy / len) * 150, y: b.y - (dx / len) * 150 },
      })
    }
    const rail = spec.rail
    acc.fixtures.push({
      layer: 'A-SECT-ELEV',
      kind: 'line',
      a: { x: stair.along0, y: start + rail },
      b: { x: stair.along0 + tread * count, y: start + rise + rail },
    })
    const land = Math.min(900, span * 0.22)
    addConc(acc, stair.along1 - land, start + rise - spec.slab, land, spec.slab, 'landing')
  }
}

function drawCeiling(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const spaces = slice.hits.filter((hit): hit is SectionHit & { kind: 'space' } => hit.kind === 'space')
  const openings = slice.hits.filter((hit): hit is SectionHit & { kind: 'opening' } => hit.kind === 'opening' && hit.type === 'window')
  for (const fl of levels.floors) {
    const ch = fl + spec.ceilingHeight
    for (const space of spaces) {
      acc.fixtures.push({
        layer: 'A-SECT-FIN',
        kind: 'line',
        a: { x: Math.max(space.along0, face.left + face.leftT / 2), y: ch },
        b: { x: Math.min(space.along1, face.right - face.rightT / 2), y: ch },
      })
    }
    for (const opening of openings) {
      const box = spec.curtainBox
      acc.fixtures.push({
        layer: 'A-SECT-FIN',
        kind: 'polyline',
        closed: true,
        points: [
          { x: opening.along - 120, y: ch },
          { x: opening.along + 120, y: ch },
          { x: opening.along + 120, y: ch - box },
          { x: opening.along - 120, y: ch - box },
        ],
      })
    }
  }
}

function drawSpaceNames(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels): void {
  const spaces = slice.hits.filter((hit): hit is SectionHit & { kind: 'space' } => hit.kind === 'space')
  const fl = levels.floors[0]!
  for (const space of spaces) {
    const mid = (space.along0 + space.along1) / 2
    const span = space.along1 - space.along0
    if (span < 600) continue
    acc.texts.push(label(`space-${space.name}-${Math.round(mid)}`, mid, fl + Math.min(1200, spec.ceilingHeight * 0.45), space.name, 200))
  }
}

function drawProjection(acc: Acc, slice: SectionSlice, spec: SectionSpec, levels: Levels): void {
  for (const item of slice.behind) {
    const fl = levels.floors[0]!
    const y0 = item.kind === 'door' && item.label === 'W' ? fl + spec.sill : fl
    addBoxStroke(acc, 'A-SECT-ELEV', item.along, y0, item.width, item.height)
    if (item.label) {
      acc.texts.push(label(`elev-${item.label}-${Math.round(item.along)}`, item.along + item.width / 2, y0 + item.height + 80, item.label, 120))
    }
  }
}

function drawDims(acc: Acc, _slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const left = face.left - face.leftT / 2
  const fl1 = levels.floors[0]!
  const next = levels.floors[1] ?? levels.rfl
  const sill = fl1 + spec.sill
  const head = sill + spec.windowHeight
  const ch = fl1 + spec.ceilingHeight
  const slabTop = next === levels.rfl ? levels.rfl : next - spec.finishFloor
  const slabBot = slabTop - spec.slab
  const inner = uniqueY([fl1, sill, head, ch, slabBot, slabTop, next])
  const mid = uniqueY([levels.found, levels.gl, ...levels.floors, levels.rfl, levels.parapet])
  const outer = uniqueY([levels.found, levels.parapet])
  inner.forEach((pair, i) => acc.dimensions.push(vdim(`v1-${i}`, left, pair[0], pair[1], 1)))
  mid.forEach((pair, i) => acc.dimensions.push(vdim(`v2-${i}`, left, pair[0], pair[1], 2)))
  outer.forEach((pair, i) => acc.dimensions.push(vdim(`v3-${i}`, left, pair[0], pair[1], 3)))
  reconcile(acc.dimensions, 'v1', innerTotal(inner), next - fl1)
  acc.fixtures.push(...acc.dimensions.flatMap(ticksOf))
}

function innerTotal(pairs: [number, number][]): number {
  return pairs.reduce((sum, [a, b]) => sum + Math.round(Math.abs(b - a)), 0)
}

function reconcile(dims: CadDimension[], prefix: string, _sum: number, target: number): void {
  const group = dims.filter((item) => item.id.startsWith(prefix) && item.tier === 1)
  if (!group.length) return
  const values = group.map((item) => Number(item.content.replace(/,/g, '')) || 0)
  let gap = target - values.reduce((sum, value) => sum + value, 0)
  for (let i = values.length - 1; i >= 0 && gap !== 0; i--) {
    const step = gap > 0 ? 1 : -1
    if (values[i]! + step < 1) continue
    values[i]! += step
    gap -= step
  }
  if (gap !== 0 && values.length) values[values.length - 1]! += gap
  group.forEach((item, i) => {
    item.content = formatArchMm(values[i]!)
  })
}

function drawLevelMarks(acc: Acc, _slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const x = face.right + face.rightT / 2 + 220
  const marks: [string, number][] = [
    ['GL ±0', levels.gl],
    [`1FL +${formatArchMm(levels.floors[0]!)}`, levels.floors[0]!],
  ]
  if (levels.floors[1]) marks.push([`2FL +${formatArchMm(levels.floors[1]!)}`, levels.floors[1]!])
  marks.push([`RFL +${formatArchMm(levels.rfl)}`, levels.rfl])
  marks.push([`CH ${formatArchMm(spec.ceilingHeight)}`, levels.floors[0]! + spec.ceilingHeight])
  for (const [text, y] of marks) {
    acc.fixtures.push({
      layer: 'A-DIM',
      kind: 'polyline',
      closed: true,
      points: [
        { x, y },
        { x: x + 140, y: y + 70 },
        { x: x + 140, y: y - 70 },
      ],
    })
    acc.texts.push(label(`lv-${text}`, x + 180, y - 40, text, 150))
  }
}

function drawLeaders(acc: Acc, _slice: SectionSlice, spec: SectionSpec, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const mid = (face.left + face.right) / 2
  leader(acc, 'lead-slab', mid, levels.rfl - spec.slab / 2, mid, levels.parapet + 900, `THK${spec.slab} 철근콘크리트 슬래브`)
  leader(acc, 'lead-ins', face.right + face.rightT / 2 + spec.insulation / 2, levels.floors[0]! + 1800, face.right + 1400, levels.floors[0]! + 2600, `THK${spec.insulation} 비드법 보온판 2종1호`)
  leader(acc, 'lead-fl', mid - 400, levels.floors[0]!, mid - 400, levels.floors[0]! - 700, `THK${spec.finishFloor} 온돌마감`)
  leader(acc, 'lead-ch', face.left + 600, levels.floors[0]! + spec.ceilingHeight, face.left + 600, levels.floors[0]! + spec.ceilingHeight - 500, 'THK9.5 석고보드 2겹 위 수성페인트')
}

function drawGridBubbles(acc: Acc, slice: SectionSlice, levels: Levels, face: ReturnType<typeof facesOf>): void {
  const walls = slice.hits.filter((hit): hit is SectionHit & { kind: 'wall' } => hit.kind === 'wall' && hit.structure)
  const xs = unique(walls.map((wall) => wall.along))
  if (!xs.length) xs.push(face.left, face.right)
  const r = CAD_PRESET.dim.bubble
  xs.forEach((x, index) => {
    const tag = `X${index + 1}`
    for (const y of [levels.parapet + 900, levels.found - 900]) {
      acc.fixtures.push({ layer: 'A-GRID', kind: 'circle', center: { x, y }, radius: r })
      acc.texts.push(label(`bub-${tag}-${y}`, x, y - 70, tag, 200))
    }
    acc.fixtures.push({ layer: 'A-GRID', kind: 'line', a: { x, y: levels.found - 520 }, b: { x, y: levels.parapet + 520 } })
  })
}

function drawKeyMap(
  acc: Acc,
  source: CadSource,
  cut: SectionCut,
  origin: { x: number; y: number },
): { minX: number; minY: number; maxX: number; maxY: number } {
  const pad = 220
  const titleH = 340
  let minX = 0
  let minY = 0
  let width = 100
  let depth = 100
  const rooms: { x: number; y: number; w: number; d: number; name: string }[] = []
  let outline: { x: number; y: number }[] | null = null
  if (source.kind === 'unit') {
    const box = planBounds(source.plan.rooms)
    width = Math.max(1, box.width)
    depth = Math.max(1, box.depth)
    for (const room of source.plan.rooms) rooms.push({ x: room.x, y: room.y, w: room.w, d: room.d, name: room.name })
  } else {
    const box = boundsOf(source.scene.room.outline)
    minX = box.minX
    minY = box.minY
    width = Math.max(1, box.width)
    depth = Math.max(1, box.depth)
    outline = source.scene.room.outline
  }
  const inner = 2600
  const scale = Math.min(inner / width, inner / depth)
  const usedW = width * scale
  const usedH = depth * scale
  const frameW = usedW + pad * 2
  const frameH = usedH + pad * 2 + titleH
  const ox = origin.x + pad
  const oy = origin.y + pad
  const sx = (x: number) => ox + (x - minX) * scale
  const sy = (y: number) => oy + (y - minY) * scale
  acc.fixtures.push({
    layer: 'A-ANNO-TTLB',
    kind: 'polyline',
    closed: true,
    points: boxPts(origin.x, origin.y, frameW, frameH),
  })
  acc.fixtures.push({
    layer: 'A-ANNO-TTLB',
    kind: 'line',
    a: { x: origin.x, y: origin.y + frameH - titleH },
    b: { x: origin.x + frameW, y: origin.y + frameH - titleH },
  })
  acc.texts.push(label('keymap-title', origin.x + 80, origin.y + frameH - 240, '키맵', 180))
  acc.texts.push(label('keymap-cut', origin.x + 720, origin.y + frameH - 240, sectionLabel(cut), 180))
  if (outline) {
    acc.fixtures.push({
      layer: 'A-WALL-PART',
      kind: 'polyline',
      closed: true,
      points: outline.map((point) => ({ x: sx(point.x), y: sy(point.y) })),
    })
  } else {
    for (const room of rooms) {
      acc.fixtures.push({
        layer: 'A-WALL-PART',
        kind: 'polyline',
        closed: true,
        points: boxPts(sx(room.x), sy(room.y), room.w * scale, room.d * scale),
      })
      if (room.w * scale > 420 && room.d * scale > 220) {
        acc.texts.push(label(`keymap-${room.name}-${Math.round(room.x)}`, sx(room.x + room.w / 2) - 80, sy(room.y + room.d / 2) - 40, room.name, 90))
      }
    }
  }
  const look = cut.look >= 0 ? 1 : -1
  const clipped = source.kind === 'unit'
    ? clippedSectionCut(cut, source.plan.rooms, source.plan.passages ?? [])
    : null
  if (clipped && cut.axis === 'h') {
    const y = sy(clipped.at)
    for (const span of clipped.spans) {
      acc.fixtures.push({ layer: 'A-SECT-MARK', kind: 'line', a: { x: sx(span.a), y }, b: { x: sx(span.b), y } })
    }
    acc.fixtures.push({ layer: 'A-SECT-MARK', kind: 'line', a: { x: sx(clipped.startOuter - 18), y }, b: { x: sx(clipped.startOuter - 6), y } })
    acc.fixtures.push({ layer: 'A-SECT-MARK', kind: 'line', a: { x: sx(clipped.endOuter + 6), y }, b: { x: sx(clipped.endOuter + 18), y } })
    keymapArrow(acc, sx(clipped.startOuter - 6), y, 'h', look)
    keymapArrow(acc, sx(clipped.endOuter + 6), y, 'h', look)
    acc.texts.push(label('keymap-mark-a', sx(clipped.startOuter - 18) - 80, y + 30, cut.mark, 140))
    acc.texts.push(label('keymap-mark-b', sx(clipped.endOuter + 18) + 16, y + 30, `${cut.mark}'`, 140))
  } else if (clipped) {
    const x = sx(clipped.at)
    for (const span of clipped.spans) {
      acc.fixtures.push({ layer: 'A-SECT-MARK', kind: 'line', a: { x, y: sy(span.a) }, b: { x, y: sy(span.b) } })
    }
    acc.fixtures.push({ layer: 'A-SECT-MARK', kind: 'line', a: { x, y: sy(clipped.startOuter - 18) }, b: { x, y: sy(clipped.startOuter - 6) } })
    acc.fixtures.push({ layer: 'A-SECT-MARK', kind: 'line', a: { x, y: sy(clipped.endOuter + 6) }, b: { x, y: sy(clipped.endOuter + 18) } })
    keymapArrow(acc, x, sy(clipped.startOuter - 6), 'v', look)
    keymapArrow(acc, x, sy(clipped.endOuter + 6), 'v', look)
    acc.texts.push(label('keymap-mark-a', x + 16, sy(clipped.startOuter - 18) - 20, cut.mark, 140))
    acc.texts.push(label('keymap-mark-b', x + 16, sy(clipped.endOuter + 18) + 8, `${cut.mark}'`, 140))
  }
  return { minX: origin.x, minY: origin.y, maxX: origin.x + frameW, maxY: origin.y + frameH }
}

function keymapArrow(acc: Acc, x: number, y: number, axis: 'h' | 'v', look: 1 | -1): void {
  const tip = 90
  const half = 36
  acc.fixtures.push(axis === 'h'
    ? {
        layer: 'A-SECT-MARK',
        kind: 'polyline',
        closed: true,
        points: [
          { x, y: y + look * tip },
          { x: x - half, y: y + look * 16 },
          { x: x + half, y: y + look * 16 },
        ],
      }
    : {
        layer: 'A-SECT-MARK',
        kind: 'polyline',
        closed: true,
        points: [
          { x: x + look * tip, y },
          { x: x + look * 16, y: y - half },
          { x: x + look * 16, y: y + half },
        ],
      })
}

function addConc(acc: Acc, x: number, y: number, w: number, h: number, id: string): void {
  if (w < 4 || h < 4) return
  const points = boxPts(x, y, w, h)
  acc.walls.push({
    id,
    layer: cadLayerOf('sectionCut'),
    kind: 'structure',
    x1: x,
    y1: y,
    x2: x + w,
    y2: y + h,
    thickness: Math.min(w, h),
    vertices: points,
  })
  acc.hatches.push({
    id: `h-${id}`,
    layer: cadLayerOf('hatch'),
    pattern: 'ANSI31',
    angle: 45,
    spacing: 90,
    points,
  })
}

function addConcOrFin(acc: Acc, x: number, y: number, w: number, h: number, id: string, structure: boolean): void {
  if (structure) {
    addConc(acc, x, y, w, h, id)
    return
  }
  acc.fixtures.push({ layer: 'A-SECT-FIN', kind: 'polyline', points: boxPts(x, y, w, h), closed: true })
}

function addInsul(acc: Acc, x: number, y: number, w: number, h: number, id: string): void {
  if (w < 4 || h < 4) return
  const points = boxPts(x, y, w, h)
  acc.hatches.push({
    id,
    layer: cadLayerOf('sectionIns'),
    pattern: 'BATTING',
    angle: 0,
    spacing: 80,
    points,
  })
  acc.fixtures.push({ layer: 'A-SECT-INS', kind: 'polyline', points, closed: true })
}

function addBoxStroke(acc: Acc, layer: CadStroke['layer'], x: number, y: number, w: number, h: number): void {
  acc.fixtures.push({ layer, kind: 'polyline', points: boxPts(x, y, w, h), closed: true })
}

function boxPts(x: number, y: number, w: number, h: number): CadPoint[] {
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ]
}

function vdim(id: string, wallX: number, y1: number, y2: number, tier: 1 | 2 | 3): CadDimension {
  const offset = CAD_PRESET.dim[`tier${tier}`]
  const lift = CAD_PRESET.dim.textLift
  const x = wallX - offset
  const mid = (y1 + y2) / 2
  return {
    id,
    layer: cadLayerOf('dim'),
    tier,
    p1: { x: wallX, y: y1 },
    p2: { x: wallX, y: y2 },
    offset,
    offsetPoint: { x, y: mid },
    content: formatArchMm(y2 - y1),
    textHeight: CAD_PRESET.dim.textHeight,
    rotation: 90,
    x: x - lift,
    y: mid,
  }
}

function ticksOf(dim: CadDimension): CadStroke[] {
  const shift = { x: dim.offsetPoint.x - (dim.p1.x + dim.p2.x) / 2, y: dim.offsetPoint.y - (dim.p1.y + dim.p2.y) / 2 }
  const a = { x: dim.p1.x + shift.x, y: dim.p1.y + shift.y }
  const b = { x: dim.p2.x + shift.x, y: dim.p2.y + shift.y }
  const s = CAD_PRESET.dim.tick / 2
  return [
    { layer: 'A-DIM', kind: 'line', a: { x: a.x - s, y: a.y - s }, b: { x: a.x + s, y: a.y + s } },
    { layer: 'A-DIM', kind: 'line', a: { x: b.x - s, y: b.y - s }, b: { x: b.x + s, y: b.y + s } },
  ]
}

function leader(acc: Acc, id: string, x0: number, y0: number, x1: number, y1: number, text: string): void {
  acc.fixtures.push({ layer: 'A-ANNO-TEXT', kind: 'line', a: { x: x0, y: y0 }, b: { x: x1, y: y1 } })
  acc.fixtures.push({ layer: 'A-ANNO-TEXT', kind: 'line', a: { x: x1, y: y1 }, b: { x: x1 + 420, y: y1 } })
  acc.texts.push(label(id, x1 + 40, y1 + 40, text, 130))
}

function label(id: string, x: number, y: number, content: string, height: number): CadText {
  return {
    id,
    layer: cadLayerOf('text'),
    x,
    y,
    content,
    textHeight: height,
    rotation: 0,
    kind: content.includes('FL') || content.includes('GL') || content.includes('CH') ? 'level' : 'label',
  }
}

function uniqueY(values: number[]): [number, number][] {
  const sorted = unique(values)
  const pairs: [number, number][] = []
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!
    const b = sorted[i + 1]!
    if (b - a >= 20) pairs.push([a, b])
  }
  return pairs
}

function unique(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const out: number[] = []
  for (const value of sorted) {
    if (!out.length || Math.abs(value - out[out.length - 1]!) > 8) out.push(value)
  }
  return out
}
