import type { Wall } from '../types.ts'
import type { UnitOpening, UnitPassage, UnitPlan, UnitProgram, UnitRoom, UnitRoomKind, UnitWindow } from './unitPlan.ts'

function door(wall: Wall, offset: number, width: number, hinge: 'start' | 'end' = 'start', swing: 'in' | 'out' = 'in'): UnitOpening {
  return { wall, offset, width, hinge, swing }
}

function win(wall: Wall, offset: number, width: number, sill = 90, height = 110): UnitWindow {
  return { wall, offset, width, sill, height }
}

function sash(wall: Wall, offset: number, width: number): UnitWindow {
  return win(wall, offset, width, 0, 210)
}

function room(
  id: string,
  kind: UnitRoomKind,
  name: string,
  x: number,
  y: number,
  w: number,
  d: number,
  openings: {
    door?: UnitOpening | null
    extraDoors?: UnitOpening[]
    window?: UnitWindow | null
    extraWindows?: UnitWindow[]
  } = {},
): UnitRoom {
  return {
    id,
    kind,
    name,
    x,
    y,
    w,
    d,
    door: openings.door ?? null,
    extraDoors: openings.extraDoors,
    window: openings.window ?? null,
    extraWindows: openings.extraWindows,
  }
}

function pass(a: string, b: string): UnitPassage {
  return { a, b }
}

function plate59(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  return {
    id: 'kr-59-plate',
    label: '전용 59㎡ 판상형',
    note: '남측 3베이(침실2·거실·안방)에 직접 채광을 두고, 북측에 현관·공용욕실·주방·다용도실·드레스·부부욕실을 모았습니다. 현관 전이 복도 뒤에서 맞통풍 축이 열립니다.',
    passages: [pass('entrance', 'hall'), pass('hall', 'hall2'), ...livingKitchen],
    rooms: [
      room('bed-2', 'bedroom', '침실2', 0, 0, 290, 360, {
        door: door('north', 165, 90, 'end'),
        window: win('south', 50, 180),
      }),
      room('living', 'living', '거실', 290, 0, 430, 360, {
        door: door('north', 135, 90, 'end'),
        window: win('south', 180, 200),
      }),
      room('master', 'bedroom', '안방', 720, 130, 430, 230, {
        door: door('west', 50, 90),
        window: sash('south', 20, 230),
      }),
      room('balcony', 'balcony', '발코니', 720, 0, 270, 130, {
        window: win('south', 40, 190),
      }),
      room('refuge', 'refuge', '대피공간', 990, 0, 160, 130, {
        door: door('west', 20, 90),
        window: win('south', 40, 80),
      }),
      room('entrance', 'entrance', '현관', 0, 360, 150, 280, {
        door: door('north', 25, 100),
      }),
      room('hall', 'corridor', '복도', 150, 360, 110, 280),
      room('bath', 'bathroom', '공용욕실', 260, 360, 150, 280, {
        door: door('west', 40, 75),
        window: win('north', 45, 60),
      }),
      room('hall2', 'corridor', '복도', 410, 360, 110, 280),
      room('kitchen', 'kitchen', '주방', 520, 360, 230, 280, {
        door: door('west', 50, 90),
        window: win('north', 35, 160),
      }),
      room('utility', 'utility', '다용도실', 750, 360, 130, 280, {
        door: door('west', 70, 150),
        window: win('north', 25, 80),
      }),
      room('dress', 'dress', '드레스룸', 880, 360, 120, 280, {
        door: door('south', 20, 80),
      }),
      room('ensuite', 'bathroom', '부부욕실', 1000, 360, 150, 280, {
        door: door('south', 40, 75),
        window: win('north', 45, 60),
      }),
    ],
  }
}

function plate84(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  const livingDoor = openKitchen ? undefined : door('north', 80, 90, 'end')
  return {
    id: 'kr-84-plate',
    label: '전용 84㎡ 4-Bay 판상형',
    note: '남측 전면에 침실3·침실2·거실·안방을 4베이로 두고, 북측에 현관·공용욕실·주방·다용도실·드레스·부부욕실을 붙였습니다. 거실과 주방 창이 맞통풍 축을 이룹니다.',
    passages: [pass('entrance', 'hall'), pass('hall', 'hall2'), ...livingKitchen],
    rooms: [
      room('bed-3', 'bedroom', '침실3', 0, 0, 270, 430, {
        door: door('north', 165, 90, 'end'),
        window: win('south', 45, 180),
      }),
      room('bed-2', 'bedroom', '침실2', 270, 0, 280, 430, {
        door: door('north', 175, 90, 'end'),
        window: win('south', 50, 180),
      }),
      room('living', 'living', '거실', 550, 0, 400, 430, {
        door: livingDoor ?? null,
        window: win('south', 40, 240),
      }),
      room('master', 'bedroom', '안방', 950, 140, 360, 290, {
        door: door('west', 60, 90),
        window: sash('south', 20, 190),
      }),
      room('balcony', 'balcony', '발코니', 950, 0, 210, 140, {
        window: win('south', 20, 170),
      }),
      room('refuge', 'refuge', '대피공간', 1160, 0, 150, 140, {
        door: door('west', 25, 90),
        window: win('south', 35, 80),
      }),
      room('entrance', 'entrance', '현관', 0, 430, 150, 330, {
        door: door('north', 25, 100),
      }),
      room('hall', 'corridor', '복도', 150, 430, 130, 330),
      room('bath', 'bathroom', '공용욕실', 280, 430, 150, 330, {
        door: door('west', 50, 75),
        window: win('north', 45, 60),
      }),
      room('hall2', 'corridor', '복도', 430, 430, 120, 330),
      room('kitchen', 'kitchen', '주방', 550, 430, 250, 330, {
        door: door('west', 40, 90),
        window: win('north', 50, 160),
      }),
      room('utility', 'utility', '다용도실', 800, 430, 150, 330, {
        door: door('west', 90, 150),
        window: win('north', 35, 80),
      }),
      room('dress', 'dress', '드레스룸', 950, 430, 210, 330, {
        door: door('south', 60, 80),
      }),
      room('ensuite', 'bathroom', '부부욕실', 1160, 430, 150, 330, {
        door: door('south', 35, 75),
        window: win('north', 45, 60),
      }),
    ],
  }
}

function tower84(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  const kitchenDoor = openKitchen ? undefined : door('east', 80, 90)
  return {
    id: 'kr-84-tower',
    label: '전용 84㎡ 타워형 B',
    note: '남·동 2면 개방 코너 거실을 중심으로 L자 복도가 이어지고, 복도 서측에 침실2·3과 공용욕실, 거실 안쪽에 안방·드레스·부부욕실이 모입니다.',
    passages: [pass('entrance', 'hall-wing'), pass('hall-wing', 'hall'), pass('hall', 'hall-east'), ...livingKitchen],
    rooms: [
      room('bed-2', 'bedroom', '침실2', 0, 0, 300, 330, {
        door: door('east', 80, 90),
        window: win('west', 70, 160),
      }),
      room('bed-3', 'bedroom', '침실3', 0, 330, 300, 280, {
        door: door('east', 60, 90),
        window: win('west', 60, 150),
      }),
      room('bath', 'bathroom', '공용욕실', 0, 610, 180, 220, {
        door: door('east', 50, 75),
        window: win('west', 70, 60),
      }),
      room('entrance', 'entrance', '현관', 0, 830, 180, 150, {
        door: door('north', 40, 100),
      }),
      room('hall-wing', 'corridor', '복도', 180, 610, 120, 370),
      room('hall', 'corridor', '복도', 300, 0, 120, 980),
      room('kitchen', 'kitchen', '주방', 420, 0, 280, 330, {
        door: door('west', 80, 90),
        extraDoors: kitchenDoor ? [kitchenDoor] : undefined,
        window: win('south', 40, 180),
      }),
      room('utility', 'utility', '다용도실', 420, 330, 280, 120, {
        door: door('south', 65, 150),
      }),
      room('living', 'living', '거실', 700, 0, 560, 450, {
        door: openKitchen ? null : door('west', 80, 110, 'end'),
        window: win('south', 80, 320),
        extraWindows: [win('east', 80, 280)],
      }),
      room('hall-east', 'corridor', '복도', 420, 450, 180, 530),
      room('master', 'bedroom', '안방', 600, 450, 360, 310, {
        door: door('south', 80, 90),
        window: sash('east', 40, 220),
      }),
      room('ensuite', 'bathroom', '부부욕실', 600, 760, 150, 220, {
        door: door('south', 35, 75),
        window: win('north', 45, 60),
      }),
      room('dress', 'dress', '드레스룸', 750, 760, 210, 220, {
        door: door('south', 50, 80),
      }),
      room('balcony', 'balcony', '발코니', 960, 450, 300, 310, {
        window: win('east', 40, 200),
      }),
      room('refuge', 'refuge', '대피공간', 960, 760, 300, 220, {
        door: door('south', 40, 90),
        window: win('east', 60, 100),
      }),
    ],
  }
}

export function koreanApartmentPresets(program: UnitProgram): UnitPlan[] {
  const open = program.openKitchen !== false
  const plate = plate84(open)
  const compact = plate59(open)
  const tower = tower84(open)
  if (program.bedrooms <= 2) return [compact, plate, tower]
  return [plate, tower, compact]
}

function axisMap(values: number[], target: number): Map<number, number> {
  const unique = [...new Set(values.map((value) => Math.round(value)))].sort((a, b) => a - b)
  const mapped = new Map<number, number>()
  if (unique.length === 0) return mapped
  const min = unique[0]!
  const max = unique[unique.length - 1]!
  const span = Math.max(1, max - min)
  const next = unique.map((value) => Math.round(((value - min) / span) * target))
  next[0] = 0
  next[next.length - 1] = target
  for (let i = 1; i < next.length; i++) next[i] = Math.max(next[i]!, next[i - 1]! + 4)
  next[next.length - 1] = target
  for (let i = next.length - 2; i >= 0; i--) next[i] = Math.min(next[i]!, next[i + 1]! - 4)
  next[0] = 0
  unique.forEach((value, index) => mapped.set(value, next[index]!))
  return mapped
}

function scaleOpening<T extends UnitOpening>(opening: T, oldSpan: number, newSpan: number): T {
  const ratio = newSpan / Math.max(1, oldSpan)
  const width = Math.max(60, Math.min(newSpan - 8, Math.round(opening.width * ratio)))
  const offset = Math.max(0, Math.min(newSpan - width, Math.round(opening.offset * ratio)))
  return { ...opening, offset, width }
}

function wallSpan(room: { w: number; d: number }, wall: Wall): number {
  return wall === 'north' || wall === 'south' ? room.w : room.d
}

function scaleRoom(room: UnitRoom, xs: Map<number, number>, ys: Map<number, number>): UnitRoom | null {
  const x = xs.get(Math.round(room.x))
  const y = ys.get(Math.round(room.y))
  const x2 = xs.get(Math.round(room.x + room.w))
  const y2 = ys.get(Math.round(room.y + room.d))
  if (x == null || y == null || x2 == null || y2 == null) return null
  const w = x2 - x
  const d = y2 - y
  if (w < 8 || d < 8) return null
  const next: UnitRoom = { ...room, x, y, w, d }
  if (room.door) next.door = scaleOpening(room.door, wallSpan(room, room.door.wall), wallSpan(next, room.door.wall))
  if (room.window) next.window = scaleOpening(room.window, wallSpan(room, room.window.wall), wallSpan(next, room.window.wall))
  if (room.extraDoors) {
    next.extraDoors = room.extraDoors.map((opening) => scaleOpening(opening, wallSpan(room, opening.wall), wallSpan(next, opening.wall)))
  }
  if (room.extraWindows) {
    next.extraWindows = room.extraWindows.map((opening) => scaleOpening(opening, wallSpan(room, opening.wall), wallSpan(next, opening.wall)))
  }
  return next
}

function tooTight(rooms: UnitRoom[]): boolean {
  return rooms.some((room) => {
    if (room.kind === 'corridor') return Math.min(room.w, room.d) < 50
    if (room.kind === 'entrance') return Math.min(room.w, room.d) < 70
    if (room.kind === 'bedroom' || room.kind === 'living' || room.kind === 'kitchen') return Math.min(room.w, room.d) < 90
    return Math.min(room.w, room.d) < 40
  })
}

export function scaleUnitPlan(plan: UnitPlan, width: number, depth: number): UnitPlan | null {
  const xs = plan.rooms.flatMap((room) => [room.x, room.x + room.w])
  const ys = plan.rooms.flatMap((room) => [room.y, room.y + room.d])
  const nativeW = Math.max(...xs)
  const nativeD = Math.max(...ys)
  if (nativeW === width && nativeD === depth) return plan
  const xMap = axisMap(xs, width)
  const yMap = axisMap(ys, depth)
  const rooms = plan.rooms.map((room) => scaleRoom(room, xMap, yMap))
  if (rooms.some((room) => room === null)) return null
  const scaled = rooms as UnitRoom[]
  if (tooTight(scaled)) return null
  return { ...plan, rooms: scaled }
}
