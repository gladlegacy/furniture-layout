import type { Furniture, FurnitureType, GoalId, LayoutResult, Opening, Placed, Scene } from '../types.ts'
import { formatMm } from './dimensions.ts'
import { FURNITURE_LABEL, FURNITURE_OBJECT, FURNITURE_SUBJECT, GOALS, ROTATIONS } from '../types.ts'
import {
  backEdge,
  beside,
  centrality,
  clearanceQuads,
  doorCenters,
  flushPlacements,
  gridCandidates,
  isFlush,
  isValid,
  makePlaced,
  minWindowDistance,
  nearestDoorDistance,
  placeInFront,
  spanOverlap,
  wallCandidates,
  centerOf,
} from './geometry.ts'
import { largestEmpty } from './openArea.ts'
import { boundsOf, edgeOf, edgeTitle, getEdge, oppositeEdge, roomArea, selfIntersects, type Quad } from './polygon.ts'

const BEAM = 8
const KEEP = 12

type Beam = { placed: Placed[]; score: number }
type Option = { placed: Placed[]; score: number }
type Step =
  | { kind: 'bed'; bed: Furniture }
  | { kind: 'desk'; desk: Furniture; chair?: Furniture }
  | { kind: 'sofa'; sofa: Furniture; table?: Furniture }
  | { kind: 'single'; item: Furniture }

type Expansion = { options: Option[]; deferred: Furniture[] }

const STORAGE = new Set<FurnitureType>(['wardrobe', 'bookshelf', 'dresser', 'shoeCabinet'])

function isStorage(type: FurnitureType): boolean {
  return STORAGE.has(type)
}

function windowsOf(openings: Opening[]): Opening[] {
  return openings.filter((opening) => opening.kind === 'window')
}

export function validate(scene: Scene): string | null {
  const { room, openings, furniture } = scene
  const outline = room.outline
  if (!Array.isArray(outline) || outline.length < 3 || outline.length > 12) {
    return '방 모양은 점 3개 이상 12개 이하여야 합니다.'
  }
  if (outline.some((point) => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
    return '방 모양의 점 좌표를 확인해 주세요.'
  }
  const box = boundsOf(outline)
  if (![box.width, box.depth, room.height].every((value) => Number.isFinite(value) && value >= 100 && value <= 2000)) {
    return '방의 가로, 세로, 층고는 1000mm 이상 20000mm 이하여야 합니다.'
  }
  for (let index = 0; index < outline.length; index++) {
    const edge = getEdge(outline, index)
    if (!edge || edge.length < 40) return '방 모양의 각 변은 400mm 이상이어야 합니다.'
  }
  if (selfIntersects(outline)) return '방 모양이 서로 교차합니다.'
  if (roomArea(outline, room.holes ?? []) < 500) return '방 넓이가 너무 작습니다.'
  const edgeCount = outline.length + (room.holes ?? []).reduce((sum, hole) => sum + hole.length, 0)

  const grouped = new Map<number, Opening[]>()
  for (const opening of openings) {
    if (!Number.isInteger(opening.edge) || opening.edge < 0 || opening.edge >= edgeCount) {
      return '문이나 창문이 없는 변을 가리킵니다.'
    }
    if (!Number.isFinite(opening.offset) || !Number.isFinite(opening.width) || opening.width <= 0 || opening.offset < 0) {
      return '문과 창문의 위치와 폭을 확인해 주세요.'
    }
    const length = edgeOf(room, opening.edge)?.length ?? 0
    if (opening.offset + opening.width > length + 0.1) return '문이나 창문이 벽 길이를 벗어났습니다.'
    if (opening.kind === 'window') {
      if (opening.sill < 0 || opening.height <= 0) return '창문 높이를 확인해 주세요.'
      if (opening.sill + opening.height > room.height + 0.1) return '창문 아래와 창문 높이를 더하면 층고를 넘습니다.'
    }
    const list = grouped.get(opening.edge) ?? []
    list.push(opening)
    grouped.set(opening.edge, list)
  }
  for (const list of grouped.values()) {
    const sorted = [...list].sort((a, b) => a.offset - b.offset)
    for (let index = 1; index < sorted.length; index++) {
      const prev = sorted[index - 1]!
      const next = sorted[index]!
      if (next.offset < prev.offset + prev.width - 0.1) return '같은 변에서 문과 창문이 겹칩니다.'
    }
  }

  for (const item of furniture) {
    if (![item.width, item.depth, item.height].every((value) => Number.isFinite(value) && value > 0)) {
      return '가구 크기는 0보다 커야 합니다.'
    }
    if (item.height > room.height) return `${FURNITURE_LABEL[item.type]} 높이가 층고보다 큽니다.`
    const fits =
      (item.width <= box.width && item.depth <= box.depth) ||
      (item.depth <= box.width && item.width <= box.depth)
    if (!fits) return `${FURNITURE_SUBJECT[item.type]} 방보다 커서 들어가지 않습니다.`
  }
  return null
}

function fail(goal: GoalId, message: string): LayoutResult {
  return { goal, ok: false, message, why: '', placed: [], openAreaCm2: 0, openRect: null }
}

function cannotPlace(type: FurnitureType): string {
  return `${FURNITURE_OBJECT[type]} 문 앞을 비우고 겹치지 않게 둘 자리가 없습니다.`
}

function take(pool: Furniture[], type: FurnitureType): Furniture | undefined {
  const index = pool.findIndex((item) => item.type === type)
  if (index < 0) return undefined
  return pool.splice(index, 1)[0]
}

function takeAll(pool: Furniture[], type: FurnitureType): Furniture[] {
  const found = pool.filter((item) => item.type === type)
  for (const item of found) pool.splice(pool.indexOf(item), 1)
  return found
}

function buildSteps(goal: GoalId, furniture: Furniture[]): Step[] {
  const pool = [...furniture]
  const pullBeds = () => {
    const steps: Array<{ kind: 'bed'; bed: Furniture }> = []
    let bed = take(pool, 'bed')
    while (bed) {
      steps.push({ kind: 'bed', bed })
      bed = take(pool, 'bed')
    }
    return steps
  }
  const pullDesks = () => {
    const steps: Array<{ kind: 'desk'; desk: Furniture; chair?: Furniture }> = []
    let desk = take(pool, 'desk')
    while (desk) {
      steps.push({ kind: 'desk', desk, chair: take(pool, 'chair') })
      desk = take(pool, 'desk')
    }
    return steps
  }
  const pullSofas = () => {
    const steps: Array<{ kind: 'sofa'; sofa: Furniture; table?: Furniture }> = []
    let sofa = take(pool, 'sofa')
    while (sofa) {
      steps.push({ kind: 'sofa', sofa, table: take(pool, 'table') })
      sofa = take(pool, 'sofa')
    }
    return steps
  }
  const pullStorage = () => {
    const steps: Array<{ kind: 'single'; item: Furniture }> = []
    for (const type of ['wardrobe', 'bookshelf', 'dresser', 'shoeCabinet'] as const) {
      for (const item of takeAll(pool, type)) steps.push({ kind: 'single', item })
    }
    return steps
  }
  const pullNightstands = () => takeAll(pool, 'nightstand').map((item) => ({ kind: 'single' as const, item }))
  const pullRest = () => {
    pool.sort((a, b) => b.width * b.depth - a.width * a.depth)
    const steps = pool.map((item) => ({ kind: 'single' as const, item }))
    pool.length = 0
    return steps
  }

  if (goal === 'open') {
    const weighted: Array<{ step: Step; weight: number }> = [
      ...pullBeds().map((step) => ({ step, weight: step.bed.width * step.bed.depth }) as { step: Step; weight: number }),
      ...pullSofas().map((step) => ({ step, weight: step.sofa.width * step.sofa.depth }) as { step: Step; weight: number }),
      ...pullDesks().map((step) => ({ step, weight: step.desk.width * step.desk.depth }) as { step: Step; weight: number }),
      ...pullStorage().map((step) => ({ step, weight: step.item.width * step.item.depth })),
      ...pullRest().map((step) => ({ step, weight: step.item.width * step.item.depth })),
    ]
    weighted.sort((a, b) => b.weight - a.weight)
    return weighted.map((entry) => entry.step)
  }
  if (goal === 'sleep') return [...pullBeds(), ...pullNightstands(), ...pullStorage(), ...pullDesks(), ...pullSofas(), ...pullRest()]
  if (goal === 'study') return [...pullDesks(), ...pullBeds(), ...pullNightstands(), ...pullStorage(), ...pullSofas(), ...pullRest()]
  if (goal === 'living') return [...pullSofas(), ...pullStorage(), ...pullBeds(), ...pullNightstands(), ...pullDesks(), ...pullRest()]
  return [...pullStorage(), ...pullBeds(), ...pullNightstands(), ...pullDesks(), ...pullSofas(), ...pullRest()]
}

function topOptions(options: Option[], limit: number): Option[] {
  const sorted = [...options].sort((a, b) => b.score - a.score)
  const seen = new Set<string>()
  const out: Option[] = []
  for (const option of sorted) {
    const key = option.placed.map((item) => `${item.id}@${item.x},${item.y},${item.rotation}`).join('|')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(option)
    if (out.length >= limit) break
  }
  return out
}

function scoreBed(goal: GoalId, placed: Placed, room: Scene['room'], openings: Opening[]): number {
  let score = 0
  const edge = backEdge(placed, room)
  score += edge !== null ? 700 : -450
  const doors = doorCenters(room, openings)
  const distance = nearestDoorDistance(centerOf(placed), doors)
  if (goal === 'sleep') score += distance * 0.9
  const windows = windowsOf(openings)
  if (edge !== null && windows.some((win) => win.edge === edge && spanOverlap(placed, win, room)) && goal === 'sleep') score -= 240
  if (goal === 'study') {
    if (edge !== null && windows.some((win) => oppositeEdge(room.outline, win.edge) === edge)) score += 420
    score += minWindowDistance(placed, windows, room) * 0.45
  }
  if (goal === 'living') score -= centrality(placed, room) * 220
  return score
}

function scoreDesk(goal: GoalId, placed: Placed, room: Scene['room'], openings: Opening[], chairPlaced: boolean): number {
  let score = chairPlaced ? 320 : -240
  const windows = windowsOf(openings)
  const distance = minWindowDistance(placed, windows, room)
  const edge = backEdge(placed, room)
  if (goal === 'study') {
    score += 980 - distance * 2.4
    if (edge !== null && windows.some((win) => win.edge === edge && spanOverlap(placed, win, room))) score += 480
  } else if (isFlush(placed, room)) {
    score += 70
  }
  if (goal === 'living') score -= centrality(placed, room) * 180
  return score
}

function scoreSofa(goal: GoalId, placed: Placed, room: Scene['room'], tablePlaced: boolean): number {
  let score = tablePlaced ? 520 : -60
  const edge = backEdge(placed, room)
  if (edge !== null) score += goal === 'living' ? 760 : 180
  else score -= 160
  if (goal === 'living') score -= centrality(placed, room) * 80
  return score
}

function scoreSingle(goal: GoalId, item: Furniture, placed: Placed, existing: Placed[], room: Scene['room'], openings: Opening[]): number {
  let score = isFlush(placed, room) ? 90 : -40
  if (item.type === 'nightstand') {
    const bed = existing.find((other) => other.type === 'bed')
    if (bed && beside(placed, bed, 16)) score += goal === 'sleep' ? 560 : 180
    else score -= 70
  }
  if (isStorage(item.type)) {
    score += isFlush(placed, room) ? (goal === 'storage' ? 740 : 160) : -80
    const neighbors = existing.filter((other) => isStorage(other.type) && beside(placed, other, 16))
    if (goal === 'storage') score += neighbors.length * 200
  }
  if (goal === 'living') score -= centrality(placed, room) * 380
  if (goal === 'sleep') score += nearestDoorDistance(centerOf(placed), doorCenters(room, openings)) * 0.12
  if (goal === 'study' && item.type === 'bed') score += minWindowDistance(placed, windowsOf(openings), room) * 0.2
  return score
}

function positionsFor(room: Scene['room'], w: number, d: number, allowGrid: boolean): Array<{ x: number; y: number }> {
  const wall = wallCandidates(room, w, d)
  if (!allowGrid) return wall
  return gridCandidates(room, w, d)
}

function collectPlacements(
  item: Furniture,
  room: Scene['room'],
  doors: Quad[],
  windows: Opening[],
  existing: Placed[],
  goal: GoalId,
  score: (placed: Placed) => number,
  requireBack: boolean,
): Option[] {
  const options: Option[] = []
  const pushPlaced = (placed: Placed) => {
    if (requireBack && backEdge(placed, room) === null) return
    if (!isValid(placed, room, doors, windows, existing)) return
    const value = goal === 'open' ? largestEmpty(room, existing.concat(placed)).area : score(placed)
    options.push({ placed: [placed], score: value })
  }
  const consider = (grid: boolean) => {
    for (const rotation of ROTATIONS) {
      const size = rotation === 90 || rotation === 270 ? { w: item.depth, d: item.width } : { w: item.width, d: item.depth }
      for (const point of positionsFor(room, size.w, size.d, grid)) {
        pushPlaced(makePlaced(item, point.x, point.y, rotation))
      }
    }
    if (!grid) {
      for (const point of flushPlacements(item, room)) {
        pushPlaced(makePlaced(item, point.x, point.y, point.rotation))
      }
    }
  }
  consider(false)
  if (options.length === 0 && !requireBack) consider(true)
  if (options.length === 0 && requireBack) {
    return collectPlacements(item, room, doors, windows, existing, goal, score, false)
  }
  return options
}

function expandStep(
  step: Step,
  goal: GoalId,
  state: Beam,
  scene: Scene,
  doors: Quad[],
  windows: Opening[],
): Expansion {
  const { room } = scene
  if (step.kind === 'bed') {
    const options = collectPlacements(
      step.bed,
      room,
      doors,
      windows,
      state.placed,
      goal,
      (placed) => scoreBed(goal, placed, room, scene.openings),
      true,
    )
    return { options: topOptions(options, KEEP), deferred: [] }
  }

  if (step.kind === 'desk') {
    const withChair: Option[] = []
    const without: Option[] = []
    const anchors = collectPlacements(
      step.desk,
      room,
      doors,
      windows,
      state.placed,
      goal === 'open' ? 'storage' : goal,
      () => 0,
      false,
    )
    for (const anchor of anchors) {
      const desk = anchor.placed[0]!
      const chair = step.chair
        ? placeInFront(desk, step.chair, room, doors, windows, state.placed.concat(desk))
        : null
      const group = chair ? [desk, chair] : [desk]
      const base = goal === 'open' ? largestEmpty(room, state.placed.concat(group)).area : scoreDesk(goal, desk, room, scene.openings, Boolean(chair))
      const option = { placed: group, score: base }
      if (chair) withChair.push(option)
      else without.push(option)
    }
    if (step.chair && withChair.length > 0) return { options: topOptions(withChair, KEEP), deferred: [] }
    if (step.chair) return { options: topOptions(without, KEEP), deferred: [step.chair] }
    return { options: topOptions(without, KEEP), deferred: [] }
  }

  if (step.kind === 'sofa') {
    const withTable: Option[] = []
    const without: Option[] = []
    const anchors = collectPlacements(
      step.sofa,
      room,
      doors,
      windows,
      state.placed,
      goal === 'open' ? 'storage' : goal,
      () => 0,
      true,
    )
    for (const anchor of anchors) {
      const sofa = anchor.placed[0]!
      const table = step.table
        ? placeInFront(sofa, step.table, room, doors, windows, state.placed.concat(sofa), 20)
        : null
      const group = table ? [sofa, table] : [sofa]
      const base = goal === 'open' ? largestEmpty(room, state.placed.concat(group)).area : scoreSofa(goal, sofa, room, Boolean(table))
      const option = { placed: group, score: base }
      if (table) withTable.push(option)
      else without.push(option)
    }
    if (step.table && withTable.length > 0) return { options: topOptions(withTable, KEEP), deferred: [] }
    if (step.table) return { options: topOptions(without, KEEP), deferred: [step.table] }
    return { options: topOptions(without, KEEP), deferred: [] }
  }

  const options = collectPlacements(
    step.item,
    room,
    doors,
    windows,
    state.placed,
    goal,
    (placed) => scoreSingle(goal, step.item, placed, state.placed, room, scene.openings),
    false,
  )
  return { options: topOptions(options, KEEP), deferred: [] }
}

function anchorType(step: Step): FurnitureType {
  if (step.kind === 'bed') return step.bed.type
  if (step.kind === 'desk') return step.desk.type
  if (step.kind === 'sofa') return step.sofa.type
  return step.item.type
}

function describe(goal: GoalId, placed: Placed[], scene: Scene, areaM2: number): string {
  const { room, openings } = scene
  const windows = windowsOf(openings)
  const doors = doorCenters(room, openings)
  const areaText = areaM2.toFixed(1)

  if (goal === 'open') {
    return `가구를 벽 쪽으로 붙여 가장 큰 빈 직사각형이 ${areaText}㎡입니다.`
  }
  if (goal === 'sleep') {
    const bed = placed.find((item) => item.type === 'bed')
    if (!bed) return '침대가 없습니다. 나머지 가구는 벽에 붙여 두었습니다.'
    const edge = backEdge(bed, room)
    const distance = Math.round(nearestDoorDistance(centerOf(bed), doors))
    const nightstand = placed.find((item) => item.type === 'nightstand' && beside(item, bed, 16))
    const head = edge !== null
      ? `침대 머리맡이 ${edgeTitle(room.outline, edge)} 벽에 닿아 있습니다.`
      : '침대를 방 안에 두었습니다.'
    const doorText = doors.length > 0 ? ` 문과는 약 ${formatMm(distance)} 떨어져 있습니다.` : ''
    const side = nightstand ? ' 협탁은 침대 옆에 있습니다.' : ''
    return `${head}${doorText}${side}`
  }
  if (goal === 'study') {
    const desk = placed.find((item) => item.type === 'desk')
    const wantedChair = scene.furniture.some((item) => item.type === 'chair')
    const chair = placed.find((item) => item.type === 'chair')
    if (!desk) return '책상이 없습니다. 큰 가구를 창문에서 먼 쪽에 두었습니다.'
    const distance = Math.round(minWindowDistance(desk, windows, room))
    const windowText =
      windows.length === 0
        ? '창문이 없어 책상을 벽에 붙여 두었습니다.'
        : `책상을 창문에서 약 ${formatMm(distance)} 위치에 두었습니다.`
    if (!wantedChair) return windowText
    const chairOk = chair ? beside(chair, desk, 30) : false
    return chairOk ? `${windowText} 의자 공간을 책상 앞에 두었습니다.` : `${windowText} 의자 자리를 확보하지 못했습니다.`
  }
  if (goal === 'living') {
    const sofa = placed.find((item) => item.type === 'sofa')
    const table = placed.find((item) => item.type === 'table')
    if (!sofa) return '소파가 없습니다. 가구를 벽에 붙여 가운데 통행을 남겼습니다.'
    const edge = backEdge(sofa, room)
    const base = edge !== null ? `소파 등을 ${edgeTitle(room.outline, edge)} 벽에 붙였습니다.` : '소파를 방 안에 두었습니다.'
    if (table && beside(table, sofa, 40)) return `${base} 테이블을 소파 앞에 두어 마주 보는 자리를 만들었습니다.`
    return base
  }
  const storage = placed.filter((item) => isStorage(item.type))
  if (storage.length === 0) return '수납 가구가 없습니다. 나머지 가구를 벽에 모아 두었습니다.'
  return '수납 가구를 벽에 붙여 남은 바닥을 한쪽으로 모았습니다.'
}

export function placementWhy(goal: GoalId, placed: Placed[], scene: Scene, areaM2: number): string {
  const { room, openings } = scene
  const windows = windowsOf(openings)
  const doors = doorCenters(room, openings)
  const parts: string[] = []

  if (goal === 'sleep') {
    const bed = placed.find((item) => item.type === 'bed')
    if (!bed) return '침대가 없어 잠자리 영역을 만들기 어렵습니다. 잠은 등 뒤가 가려진 자리에서 긴장이 풀리기 쉽습니다.'
    const edge = backEdge(bed, room)
    if (edge !== null) {
      parts.push(
        `침대 머리맡이 ${edgeTitle(room.outline, edge)} 벽에 닿아 등 뒤를 가립니다. 잠자리에서는 뒤를 벽에 맡기면 경계가 낮아져 더 쉽게 이완됩니다.`,
      )
    } else {
      parts.push('침대를 방 안에 두었습니다. 머리맡이 벽에 닿으면 보호감이 커지므로, 가능하면 벽을 등지는 편이 편합니다.')
    }
    if (doors.length > 0) {
      const distance = Math.round(nearestDoorDistance(centerOf(bed), doors))
      parts.push(`문과는 약 ${formatMm(distance)} 떨어져 있어, 통행과 시선이 침대를 스치지 않게 개인 영역을 지킵니다.`)
    }
    if (edge !== null && windows.some((win) => win.edge === edge && spanOverlap(bed, win, room))) {
      parts.push('머리맡이 창문과 겹쳐 빛·온도 변화가 수면을 깨울 수 있습니다. 창에서 조금 떨어지면 더 안정적입니다.')
    } else if (windows.length > 0) {
      parts.push('창과 머리맡이 겹치지 않아, 빛과 바깥 소음이 잠을 깨우기 어렵습니다.')
    }
    if (placed.some((item) => item.type === 'nightstand' && beside(item, bed, 16))) {
      parts.push('협탁을 손 닿는 자리에 두어, 밤에 일어날 일을 줄이고 잠자리 영역이 완성된 느낌을 줍니다.')
    }
    return parts.join(' ')
  }

  if (goal === 'study') {
    const desk = placed.find((item) => item.type === 'desk')
    const chair = placed.find((item) => item.type === 'chair')
    if (!desk) return '책상이 없어 작업 자리를 고정하기 어렵습니다. 앉아 일할 자리가 분명해야 집중으로 전환하기 쉽습니다.'
    if (windows.length === 0) {
      parts.push('창문이 없어 책상을 벽에 붙였습니다. 시선이 벽으로 막히면 주의가 한곳으로 모이기 쉽습니다.')
    } else {
      const distance = Math.round(minWindowDistance(desk, windows, room))
      const edge = backEdge(desk, room)
      const onWindowWall = edge !== null && windows.some((win) => win.edge === edge && spanOverlap(desk, win, room))
      if (onWindowWall || distance < 80) {
        const place = distance < 8 ? '책상을 창문에 붙여' : `책상을 창문에서 약 ${formatMm(distance)} 위치에 두어`
        parts.push(
          `${place} 낮빛이 작업면을 비추게 합니다. 자연광은 각성과 집중을 돕고, 시간과 날씨를 눈으로 확인할 수 있어 고립감을 줄입니다.`,
        )
      } else {
        parts.push(`책상을 창문에서 약 ${formatMm(distance)} 떨어뜨려 두었습니다. 눈부심을 피하면서도 낮빛을 가까이 두는 자리입니다.`)
      }
    }
    if (scene.furniture.some((item) => item.type === 'chair')) {
      if (chair && beside(chair, desk, 30)) {
        parts.push('의자 앞 공간을 비워 앉아 일하는 자세를 고정합니다. 작업 자리가 분명하면 방 안에서도 공부하는 마음으로 전환하기 쉽습니다.')
      } else {
        parts.push('의자 자리를 충분히 비우지 못했습니다. 무릎 앞이 막히면 오래 앉기 불편하고 집중이 깨지기 쉽습니다.')
      }
    }
    const bed = placed.find((item) => item.type === 'bed')
    if (bed && windows.length > 0) {
      parts.push('침대는 창문에서 멀어 휴식과 일의 자리를 나눕니다. 잠자리와 책상이 섞이면 쉬기도 공부하기도 모호해집니다.')
    }
    return parts.join(' ')
  }

  if (goal === 'living') {
    const sofa = placed.find((item) => item.type === 'sofa')
    const table = placed.find((item) => item.type === 'table')
    if (!sofa) {
      return `가구를 벽에 붙여 가운데 ${areaM2.toFixed(1)}㎡를 남겼습니다. 한가운데를 비우면 답답함이 줄고, 지나다니는 스트레스가 작아집니다.`
    }
    const edge = backEdge(sofa, room)
    if (edge !== null) {
      parts.push(
        `소파 등을 ${edgeTitle(room.outline, edge)} 벽에 붙여, 등이 보호된 채 방을 바라보게 합니다. 뒤를 가리면 긴장이 줄고 쉬는 자리로 읽힙니다.`,
      )
    } else {
      parts.push('소파가 방 한가운데에 가깝습니다. 등을 벽에 붙이면 보호감이 커지고, 방이 사교 공간으로 정리됩니다.')
    }
    if (table && beside(table, sofa, 40)) {
      parts.push('테이블을 소파 앞에 두어 마주 앉는 거리를 만들었습니다. 너무 멀지도 가깝지도 않은 간격이 함께 쉬는 느낌을 줍니다.')
    }
    parts.push(`가운데 통행을 남겨 가장 큰 빈 바닥이 ${areaM2.toFixed(1)}㎡입니다. 시선이 트이면 방이 넓게 느껴집니다.`)
    return parts.join(' ')
  }

  if (goal === 'storage') {
    const storage = placed.filter((item) => isStorage(item.type))
    if (storage.length === 0) {
      return '수납 가구가 없어 물건을 시야 밖으로 모으기 어렵습니다. 바닥이 비면 방이 정돈된 느낌을 줍니다.'
    }
    const flush = storage.filter((item) => isFlush(item, room)).length
    parts.push(
      flush > 0
        ? `수납 ${flush}점을 벽에 붙여 바닥을 한쪽으로 모았습니다. 물건이 시야 가장자리에 정리되면 어수선함이 줄고, 남은 빈 바닥이 여유로 읽힙니다.`
        : '수납을 한곳에 모으려 했습니다. 벽에 붙이면 물건이 시야에서 물러나 방이 정돈되어 보입니다.',
    )
    parts.push(`가장 큰 빈 바닥은 ${areaM2.toFixed(1)}㎡입니다. 쓸 수 있는 바닥이 보이면 공간이 내 통제 안에 있다는 느낌이 납니다.`)
    return parts.join(' ')
  }

  parts.push(
    `가구를 벽 쪽으로 붙여 가장 큰 빈 직사각형이 ${areaM2.toFixed(1)}㎡입니다. 시선이 막히지 않는 면적이 클수록 방이 덜 답답하고, 움직이는 자유가 커집니다.`,
  )
  return parts.join(' ')
}

export function solve(goal: GoalId, scene: Scene): LayoutResult {
  const error = validate(scene)
  if (error) return fail(goal, error)
  const doors = clearanceQuads(scene.room, scene.openings, scene.keepOut ?? [])
  const windows = windowsOf(scene.openings)
  const steps = buildSteps(goal, scene.furniture)
  let beam: Beam[] = [{ placed: [], score: 0 }]

  for (let index = 0; index < steps.length; index++) {
    const step = steps[index]!
    const collected: Beam[] = []
    let deferred: Furniture[] = []
    for (const state of beam) {
      const expansion = expandStep(step, goal, state, scene, doors, windows)
      if (expansion.deferred.length > 0) deferred = expansion.deferred
      for (const option of expansion.options) {
        collected.push({
          placed: state.placed.concat(option.placed),
          score: goal === 'open' ? option.score : state.score + option.score,
        })
      }
    }
    if (collected.length === 0) return fail(goal, cannotPlace(anchorType(step)))
    collected.sort((a, b) => b.score - a.score)
    const seen = new Set<string>()
    beam = []
    for (const state of collected) {
      const key = state.placed
        .map((item) => `${item.id}@${Math.round(item.x)}:${Math.round(item.y)}:${item.rotation}`)
        .sort()
        .join('|')
      if (seen.has(key)) continue
      seen.add(key)
      beam.push(state)
      if (beam.length >= BEAM) break
    }
    const missing = deferred.filter((item) => !beam.some((state) => state.placed.some((placed) => placed.id === item.id)))
    if (missing.length > 0) {
      steps.splice(index + 1, 0, ...missing.map((item) => ({ kind: 'single' as const, item })))
    }
  }

  const best = beam[0]
  if (!best) return fail(goal, '배치를 만들지 못했습니다.')
  const open = largestEmpty(scene.room, best.placed)
  const areaM2 = open.area / 10000
  return {
    goal,
    ok: true,
    message: describe(goal, best.placed, scene, areaM2),
    why: placementWhy(goal, best.placed, scene, areaM2),
    placed: best.placed,
    openAreaCm2: open.area,
    openRect: open.rect,
  }
}

export function generateAll(scene: Scene): LayoutResult[] {
  const error = validate(scene)
  if (error) return GOALS.map((goal) => fail(goal, error))
  return GOALS.map((goal) => solve(goal, scene))
}
