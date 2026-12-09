import type { Furniture, FurnitureType, GoalId, LayoutResult, Opening, Placed, Rect, Scene } from '../types.ts'
import { clearanceQuads, footprint, isValid, makePlaced, placeInFront, rectsOverlap } from './geometry.ts'
import { largestEmpty } from './openArea.ts'
import { boundsOf } from './polygon.ts'
import { sceneFromUnitRoom, type UnitPlan, type UnitRoom } from './unitPlan.ts'

const AISLE = 80

function sizeOf(scene: Scene): { w: number; d: number } {
  const box = boundsOf(scene.room.outline)
  return { w: box.maxX, d: box.maxY }
}

function windowsOf(scene: Scene): Opening[] {
  return scene.openings.filter((opening) => opening.kind === 'window')
}

function doorsOf(scene: Scene): Opening[] {
  return scene.openings.filter((opening) => opening.kind === 'door')
}

function fits(scene: Scene, placed: Placed, existing: Placed[]): boolean {
  return isValid(placed, scene.room, clearanceQuads(scene.room, scene.openings, scene.keepOut ?? []), windowsOf(scene), existing, scene.keepOut ?? [])
}

function done(goal: GoalId, scene: Scene, placed: Placed[], why: string): LayoutResult {
  const open = largestEmpty(scene.room, placed)
  return { goal, ok: true, message: why, why, placed, openAreaCm2: open.area, openRect: open.rect }
}

function take(pool: Furniture[], type: FurnitureType): Furniture | undefined {
  const index = pool.findIndex((item) => item.type === type)
  if (index < 0) return undefined
  return pool.splice(index, 1)[0]
}

type Side = 0 | 1 | 2 | 3

function opposite(side: Side): Side {
  return ((side + 2) % 4) as Side
}

function perp(side: Side): [Side, Side] {
  if (side === 0 || side === 2) return [3, 1]
  return [0, 2]
}

function mainWindow(scene: Scene): Opening | null {
  const windows = windowsOf(scene)
  const floor = windows.filter((opening) => opening.sill <= 1 && opening.height >= 180)
  const pool = floor.length > 0 ? floor : windows
  return [...pool].sort((a, b) => b.width - a.width)[0] ?? null
}

function against(item: Furniture, side: Side, along: number, roomW: number, roomD: number): Placed {
  if (side === 0) return makePlaced(item, along, 0, 180)
  if (side === 2) {
    const footprintD = footprint(item.width, item.depth, 0).d
    return makePlaced(item, along, roomD - footprintD, 0)
  }
  if (side === 3) return makePlaced(item, 0, along, 270)
  const footprintW = footprint(item.width, item.depth, 90).w
  return makePlaced(item, roomW - footprintW, along, 90)
}

function alongLimit(item: Furniture, side: Side, roomW: number, roomD: number): number {
  const rotation = side === 0 ? 180 : side === 2 ? 0 : side === 3 ? 270 : 90
  const box = footprint(item.width, item.depth, rotation)
  const limit = side === 0 || side === 2 ? roomW : roomD
  const used = side === 0 || side === 2 ? box.w : box.d
  return Math.max(0, limit - used)
}

function samples(span: number): number[] {
  const out: number[] = []
  for (let value = 0; value <= span + 0.01; value += 10) out.push(Math.min(span, Math.round(value)))
  const end = Math.round(span)
  if (!out.includes(end)) out.push(end)
  return out
}

function aisleClear(rect: Rect, existing: Placed[], roomW: number, roomD: number): boolean {
  if (rect.w < 8 || rect.d < 8) return false
  if (rect.x < -0.5 || rect.y < -0.5 || rect.x + rect.w > roomW + 0.5 || rect.y + rect.d > roomD + 0.5) return false
  return !existing.some((item) => rectsOverlap(rect, item))
}

function withBand(scene: Scene, band: Rect | null): Scene {
  if (!band) return scene
  return { ...scene, keepOut: [...(scene.keepOut ?? []), band] }
}

function kitchenBand(side: Side, roomW: number, roomD: number): Rect {
  if (side === 2) return { x: 0, y: roomD - AISLE, w: roomW, d: AISLE }
  if (side === 0) return { x: 0, y: 0, w: roomW, d: AISLE }
  if (side === 1) return { x: roomW - AISLE, y: 0, w: AISLE, d: roomD }
  return { x: 0, y: 0, w: AISLE, d: roomD }
}

function placeFacing(scene: Scene, sofaItem: Furniture, tvItem: Furniture, windowSide: Side): { sofa: Placed; tv: Placed } | null {
  const { w, d } = sizeOf(scene)
  const [left, right] = perp(windowSide)
  let best: { sofa: Placed; tv: Placed; score: number } | null = null
  for (const [sofaSide, tvSide] of [[left, right], [right, left]] as Array<[Side, Side]>) {
    for (const sofaAt of samples(alongLimit(sofaItem, sofaSide, w, d))) {
      const sofa = against(sofaItem, sofaSide, sofaAt, w, d)
      if (!fits(scene, sofa, [])) continue
      for (const tvAt of samples(alongLimit(tvItem, tvSide, w, d))) {
        const tv = against(tvItem, tvSide, tvAt, w, d)
        if (!fits(scene, tv, [sofa])) continue
        const separatedX = Math.min(sofa.x + sofa.w, tv.x + tv.w) - Math.max(sofa.x, tv.x) < 1
        const separatedY = Math.min(sofa.y + sofa.d, tv.y + tv.d) - Math.max(sofa.y, tv.y) < 1
        const overlapY = sofa.y < tv.y + tv.d - 20 && tv.y < sofa.y + sofa.d - 20
        const overlapX = sofa.x < tv.x + tv.w - 20 && tv.x < sofa.x + sofa.w - 20
        const gap = separatedX && overlapY
          ? Math.max(tv.x - (sofa.x + sofa.w), sofa.x - (tv.x + tv.w))
          : separatedY && overlapX
            ? Math.max(tv.y - (sofa.y + sofa.d), sofa.y - (tv.y + tv.d))
            : -1
        if (gap < 160) continue
        const score = gap - Math.abs(sofaAt - alongLimit(sofaItem, sofaSide, w, d) / 2) * 0.05
        if (!best || score > best.score) best = { sofa, tv, score }
      }
    }
  }
  return best ? { sofa: best.sofa, tv: best.tv } : null
}

function placeDining(scene: Scene, tableItem: Furniture, chairs: Furniture[], kitchenSide: Side, existing: Placed[]): Placed[] {
  const { w, d } = sizeOf(scene)
  const depth = footprint(tableItem.width, tableItem.depth, 0).d
  const width = footprint(tableItem.width, tableItem.depth, 0).w
  let origin = { x: Math.round((w - width) / 2), y: Math.round((d - depth) / 2) }
  if (kitchenSide === 2) origin = { x: origin.x, y: d - AISLE - depth }
  if (kitchenSide === 0) origin = { x: origin.x, y: AISLE }
  if (kitchenSide === 1) origin = { x: w - AISLE - width, y: origin.y }
  if (kitchenSide === 3) origin = { x: AISLE, y: origin.y }
  const shifts = [0, -20, 20, -40, 40, -80, 80, -120, 120]
  for (const shift of shifts) {
    const table = kitchenSide === 0 || kitchenSide === 2
      ? makePlaced(tableItem, origin.x + shift, origin.y, 0)
      : makePlaced(tableItem, origin.x, origin.y + shift, 0)
    if (!fits(scene, table, existing)) continue
    const placed = [table]
    const spots: Array<{ x: number; y: number }> = []
    if (kitchenSide === 2 || kitchenSide === 0) {
      const inner = kitchenSide === 2 ? table.y - 50 : table.y + table.d
      spots.push({ x: table.x + 12, y: inner }, { x: table.x + table.w - 62, y: inner })
      spots.push({ x: table.x - 54, y: table.y + table.d / 2 - 25 }, { x: table.x + table.w + 4, y: table.y + table.d / 2 - 25 })
    } else {
      const inner = kitchenSide === 1 ? table.x - 50 : table.x + table.w
      spots.push({ x: inner, y: table.y + 8 }, { x: inner, y: table.y + table.d - 58 })
    }
    for (const chair of chairs) {
      let seated: Placed | null = null
      for (const spot of spots) {
        const next = makePlaced(chair, spot.x, spot.y, 0)
        if (!fits(scene, next, [...existing, ...placed])) continue
        const behind = kitchenSide === 2
          ? { x: next.x, y: next.y - AISLE, w: next.w, d: AISLE }
          : kitchenSide === 0
            ? { x: next.x, y: next.y + next.d, w: next.w, d: AISLE }
            : kitchenSide === 1
              ? { x: next.x - AISLE, y: next.y, w: AISLE, d: next.d }
              : { x: next.x + next.w, y: next.y, w: AISLE, d: next.d }
        const besideTable = rectsOverlap(
          { x: next.x - 8, y: next.y - 8, w: next.w + 16, d: next.d + 16 },
          table,
        )
        if (!besideTable) continue
        if (!aisleClear(behind, [...existing, ...placed, next], w, d) && next.y > 4 && next.x > 4) continue
        seated = next
        break
      }
      if (seated) placed.push(seated)
      if (placed.length >= 3) break
    }
    if (placed.length >= 2) return placed
  }
  return []
}

function placeLiving(scene: Scene): LayoutResult | null {
  const pool = [...scene.furniture]
  const sofaItem = take(pool, 'sofa')
  const tvItem = take(pool, 'tvStand')
  const tableItem = take(pool, 'table')
  const chairs = pool.filter((item) => item.type === 'chair')
  if (!sofaItem || !tvItem) return null
  const window = mainWindow(scene)
  const windowSide = (window?.edge ?? 0) as Side
  const band = kitchenBand(opposite(windowSide), sizeOf(scene).w, sizeOf(scene).d)
  const guarded = withBand(scene, band)
  const pair = placeFacing(guarded, sofaItem, tvItem, windowSide)
  if (!pair) return null
  const dining = tableItem ? placeDining(guarded, tableItem, chairs, opposite(windowSide), [pair.sofa, pair.tv]) : []
  const placed = [pair.sofa, pair.tv, ...dining]
  return done(
    'living',
    scene,
    placed,
    '채광창과 수직인 양 벽에 소파와 거실장을 마주 두고, 식탁은 주방 라인 옆에 두되 의자 뒤로 800mm 통행을 남겼습니다.',
  )
}

function searchWall(scene: Scene, item: Furniture, sides: Side[], existing: Placed[], prefer: number): Placed | null {
  const { w, d } = sizeOf(scene)
  let best: { placed: Placed; score: number } | null = null
  for (const side of sides) {
    const limit = alongLimit(item, side, w, d)
    for (const at of samples(limit)) {
      const placed = against(item, side, at, w, d)
      if (!fits(scene, placed, existing)) continue
      const score = (side === prefer ? 400 : 0) - Math.abs(at - limit / 2)
      if (!best || score > best.score) best = { placed, score }
    }
  }
  return best?.placed ?? null
}

function placeMaster(scene: Scene): LayoutResult | null {
  const pool = [...scene.furniture]
  const bedItem = take(pool, 'bed')
  if (!bedItem) return null
  const windowSide = mainWindow(scene)?.edge
  const doorSide = doorsOf(scene)[0]?.edge
  const blocked = new Set<number>([windowSide, doorSide].filter((side): side is number => side !== undefined))
  const preferred = doorSide === undefined ? [2, 0, 3, 1] : perp(doorSide as Side)
  const sides = [...preferred, 0, 1, 2, 3].filter((side, index, list) => list.indexOf(side) === index && !blocked.has(side)) as Side[]
  const fallback = [0, 1, 2, 3].filter((side) => side !== windowSide) as Side[]
  const bed = searchWall(scene, bedItem, sides.length > 0 ? sides : fallback, [], sides[0] ?? 2)
  if (!bed) return null
  const placed = [bed]
  const night = take(pool, 'nightstand')
  if (night) {
    const beside = placeInFront(bed, night, scene.room, clearanceQuads(scene.room, scene.openings, scene.keepOut ?? []), windowsOf(scene), placed, 4)
      ?? searchWall(scene, night, [0, 1, 2, 3], placed, (doorSide as Side | undefined) ?? 0)
    if (beside) placed.push(beside)
  }
  for (const type of ['wardrobe', 'dresser'] as const) {
    const item = take(pool, type)
    if (!item) continue
    const stored = searchWall(scene, item, [0, 1, 2, 3].filter((side) => side !== windowSide) as Side[], placed, opposite((windowSide as Side | undefined) ?? 0))
    if (stored) placed.push(stored)
  }
  if (!placed.some((item) => item.type === 'wardrobe' || item.type === 'dresser')) return null
  return done('sleep', scene, placed, '침대 머리는 방문 시선과 창문을 피한 벽에 두고, 남은 벽에 옷장이나 화장대를 붙였습니다.')
}

function placeStudy(scene: Scene): LayoutResult | null {
  const pool = [...scene.furniture]
  const deskItem = take(pool, 'desk')
  const chairItem = take(pool, 'chair')
  const storage = take(pool, 'wardrobe') ?? take(pool, 'dresser') ?? take(pool, 'bookshelf')
  if (!deskItem || !storage) return null
  const windowSide = (mainWindow(scene)?.edge ?? 0) as Side
  const desk = searchWall(scene, deskItem, [windowSide], [], windowSide)
  if (!desk) return null
  const placed = [desk]
  if (chairItem) {
    const chair = placeInFront(desk, chairItem, scene.room, clearanceQuads(scene.room, scene.openings, scene.keepOut ?? []), windowsOf(scene), placed, 8)
    if (chair) placed.push(chair)
  }
  const cabinet = searchWall(scene, storage, [opposite(windowSide), ...perp(windowSide)], placed, opposite(windowSide))
  if (!cabinet) return null
  placed.push(cabinet)
  return done('study', scene, placed, '창가에 책상과 의자를 두고, 맞은편 벽에 수납장을 두어 동선이 겹치지 않게 했습니다.')
}

function placeKitchen(scene: Scene): LayoutResult | null {
  const pool = [...scene.furniture]
  const sink = take(pool, 'sink')
  const tableItem = take(pool, 'table')
  const chairs = pool.filter((item) => item.type === 'chair')
  const windowSide = (mainWindow(scene)?.edge ?? opposite((doorsOf(scene)[0]?.edge ?? 0) as Side)) as Side
  const placed: Placed[] = []
  if (sink) {
    const counter = searchWall(scene, sink, [windowSide], [], windowSide)
    if (counter) placed.push(counter)
  }
  if (tableItem) placed.push(...placeDining(scene, tableItem, chairs, opposite(windowSide), placed))
  if (placed.length === 0) return null
  return done('open', scene, placed, '조리대는 창가에 두고, 식탁은 그 옆에 두되 의자 뒤로 800mm를 비웠습니다.')
}

function placeEntrance(scene: Scene): LayoutResult | null {
  const shoe = scene.furniture.find((item) => item.type === 'shoeCabinet')
  if (!shoe) return null
  const doorSide = doorsOf(scene)[0]?.edge
  const sides = [0, 1, 2, 3].filter((side) => side !== doorSide) as Side[]
  const placed = searchWall(scene, shoe, sides, [], sides[0] ?? 3)
  if (!placed) return null
  return done('storage', scene, [placed], '신발장은 현관문 개폐 반경 밖 옆벽에 두었습니다.')
}

export function apartmentLayout(scene: Scene): LayoutResult | null {
  if (scene.furniture.some((item) => item.type === 'toilet' || item.type === 'shower' || item.type === 'bathtub')) return null
  if (scene.furniture.some((item) => item.type === 'sofa') && scene.furniture.some((item) => item.type === 'tvStand')) return placeLiving(scene)
  if (scene.furniture.some((item) => item.type === 'bed')) return placeMaster(scene)
  if (scene.furniture.some((item) => item.type === 'desk')) return placeStudy(scene)
  if (scene.furniture.some((item) => item.type === 'sink') || scene.furniture.some((item) => item.type === 'table')) return placeKitchen(scene)
  if (scene.furniture.some((item) => item.type === 'shoeCabinet')) return placeEntrance(scene)
  return null
}

function opensToLiving(plan: UnitPlan, room: UnitRoom): boolean {
  return plan.rooms.some((other) => {
    if (other.kind !== 'living' || other.id === room.id) return false
    return (plan.passages ?? []).some((item) => (item.a === room.id && item.b === other.id) || (item.a === other.id && item.b === room.id))
  })
}

export function furnishUnitPlan(plan: UnitPlan): Record<string, Placed[]> {
  const placed: Record<string, Placed[]> = {}
  for (const room of plan.rooms) {
    if (room.kind === 'corridor' || room.kind === 'balcony' || room.kind === 'refuge') continue
    let scene = sceneFromUnitRoom(room, plan)
    if (room.kind === 'kitchen' && opensToLiving(plan, room)) {
      scene = { ...scene, furniture: scene.furniture.filter((item) => item.type !== 'table' && item.type !== 'chair') }
    }
    const layout = apartmentLayout(scene)
    if (layout?.ok) placed[room.id] = layout.placed
  }
  return placed
}
