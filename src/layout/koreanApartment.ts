import type { Wall } from '../types.ts'
import type { UnitOpening, UnitPassage, UnitPlan, UnitProgram, UnitRoom, UnitRoomKind, UnitWindow, UnitZone } from './unitPlan.ts'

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

function zones(items: UnitZone[]): UnitZone[] {
  return items
}

function plate59(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  return {
    id: 'kr-59-plate',
    label: '전용 59㎡ 판상형',
    note: '현관에서 폭 1100mm 복도를 지나면 거실·다이닝·주방이 벽 없이 이어집니다. 침실과 욕실은 복도·거실의 여닫이문으로 나뉩니다.',
    passages: [pass('entrance', 'hall'), pass('hall', 'living'), ...livingKitchen],
    zones: zones([
      { id: 'zone-living', role: 'living', name: '거실', x: 330, y: 30, w: 420, d: 240 },
      { id: 'zone-dining', role: 'dining', name: '다이닝', x: 340, y: 300, w: 280, d: 180 },
      { id: 'zone-kitchen', role: 'kitchen', name: '주방', x: 320, y: 520, w: 420, d: 110 },
    ]),
    rooms: [
      room('bed-2', 'bedroom', '침실2', 0, 0, 300, 400, {
        door: door('north', 40, 90, 'end'),
        window: win('south', 50, 180),
      }),
      room('living', 'living', '거실', 300, 0, 480, 510, {
        window: sash('south', 80, 280),
      }),
      room('master', 'bedroom', '안방', 780, 130, 370, 380, {
        door: door('west', 80, 90),
        window: sash('east', 40, 180),
      }),
      room('balcony', 'balcony', '발코니', 780, 0, 220, 130, {
        window: win('south', 20, 170),
      }),
      room('refuge', 'refuge', '대피공간', 1000, 0, 150, 130, {
        door: door('west', 20, 90),
        window: win('south', 30, 80),
      }),
      room('hall', 'corridor', '복도', 0, 400, 300, 110),
      room('entrance', 'entrance', '현관', 0, 510, 150, 130, {
        door: door('north', 25, 100),
      }),
      room('bath', 'bathroom', '공용욕실', 150, 510, 150, 130, {
        door: door('south', 30, 75),
        window: win('north', 40, 60),
      }),
      room('kitchen', 'kitchen', '주방', 300, 510, 480, 130, {
        door: openKitchen ? null : door('south', 160, 90),
        window: win('north', 140, 200),
      }),
      room('dress', 'dress', '드레스룸', 780, 510, 200, 130, {
        door: door('south', 40, 80),
      }),
      room('ensuite', 'bathroom', '부부욕실', 980, 510, 170, 130, {
        door: door('south', 40, 75),
        window: win('north', 50, 60),
      }),
    ],
  }
}

function plate84(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  return {
    id: 'kr-84-plate',
    label: '전용 84㎡ 4-Bay 판상형',
    note: '남측 4베이 뒤로 폭 1100mm 복도가 침실 문을 받고, 복도 끝에서 거실·다이닝·주방이 칸막이 없이 열립니다. 안방과 욕실은 여닫이문으로 분리됩니다.',
    passages: [pass('entrance', 'hall'), pass('hall', 'living'), ...livingKitchen],
    zones: zones([
      { id: 'zone-living', role: 'living', name: '거실', x: 580, y: 40, w: 360, d: 260 },
      { id: 'zone-dining', role: 'dining', name: '다이닝', x: 590, y: 340, w: 240, d: 200 },
      { id: 'zone-kitchen', role: 'kitchen', name: '주방', x: 560, y: 570, w: 280, d: 180 },
    ]),
    rooms: [
      room('bed-3', 'bedroom', '침실3', 0, 0, 280, 450, {
        door: door('north', 40, 90, 'end'),
        window: win('south', 40, 180),
      }),
      room('bed-2', 'bedroom', '침실2', 280, 0, 270, 450, {
        door: door('north', 30, 90, 'end'),
        window: win('south', 40, 180),
      }),
      room('living', 'living', '거실', 550, 0, 430, 560, {
        window: sash('south', 70, 280),
      }),
      room('master', 'bedroom', '안방', 980, 130, 330, 300, {
        door: door('west', 40, 90),
        window: sash('east', 40, 160),
      }),
      room('balcony', 'balcony', '발코니', 980, 0, 180, 130, {
        window: win('south', 15, 150),
      }),
      room('refuge', 'refuge', '대피공간', 1160, 0, 150, 130, {
        door: door('west', 20, 90),
        window: win('south', 30, 80),
      }),
      room('hall', 'corridor', '복도', 0, 450, 550, 110),
      room('entrance', 'entrance', '현관', 0, 560, 170, 200, {
        door: door('north', 30, 100),
      }),
      room('bath', 'bathroom', '공용욕실', 170, 560, 180, 200, {
        door: door('south', 40, 75),
        window: win('north', 50, 60),
      }),
      room('kitchen', 'kitchen', '주방', 350, 560, 500, 200, {
        door: openKitchen ? null : door('south', 180, 90),
        window: win('north', 270, 200),
      }),
      room('utility', 'utility', '다용도실', 850, 560, 130, 200, {
        door: door('west', 20, 90),
        window: win('north', 20, 80),
      }),
      room('dress', 'dress', '드레스룸', 980, 430, 180, 330, {
        door: door('south', 40, 80),
      }),
      room('ensuite', 'bathroom', '부부욕실', 1160, 430, 150, 330, {
        door: door('south', 40, 75),
        window: win('north', 40, 60),
      }),
    ],
  }
}

function tower84(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('hall', 'kitchen'), pass('living', 'kitchen')] : []
  const kitchenDoor = openKitchen ? null : door('east', 80, 90)
  return {
    id: 'kr-84-tower',
    label: '전용 84㎡ 타워형 B',
    note: '폭 1200mm L자 복도를 따라 침실로 들어가고, 복도 끝 주방에서 다이닝·코너 거실이 벽 없이 이어집니다. 안방과 욕실은 여닫이문으로 분리됩니다.',
    passages: [pass('entrance', 'hall-wing'), pass('hall-wing', 'hall'), pass('hall', 'hall-east'), ...livingKitchen],
    zones: zones([
      { id: 'zone-living', role: 'living', name: '거실', x: 980, y: 40, w: 240, d: 360 },
      { id: 'zone-dining', role: 'dining', name: '다이닝', x: 730, y: 40, w: 220, d: 280 },
      { id: 'zone-kitchen', role: 'kitchen', name: '주방', x: 440, y: 20, w: 240, d: 280 },
    ]),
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
        door: openKitchen ? null : door('west', 80, 90),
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
      room('hall-east', 'corridor', '복도', 420, 450, 120, 530),
      room('master', 'bedroom', '안방', 540, 450, 420, 310, {
        door: door('south', 200, 90),
        window: sash('east', 40, 180),
      }),
      room('ensuite', 'bathroom', '부부욕실', 540, 760, 210, 220, {
        door: door('south', 50, 75),
        window: win('north', 60, 60),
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

function lShape(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  return {
    id: 'kr-l',
    label: 'ㄱ자형',
    note: '남측 긴 날개와 북서측 짧은 날개가 복도에서 만납니다. 북동쪽 꺾임은 비워 두어 두 날개 사이 이동 폭을 남깁니다.',
    passages: [pass('entrance', 'hall'), pass('hall', 'kitchen'), pass('hall', 'living'), ...livingKitchen],
    zones: zones([
      { id: 'zone-living', role: 'living', name: '거실', x: 540, y: 40, w: 300, d: 240 },
      { id: 'zone-dining', role: 'dining', name: '다이닝', x: 560, y: 320, w: 240, d: 160 },
      { id: 'zone-kitchen', role: 'kitchen', name: '주방', x: 960, y: 430, w: 200, d: 90 },
    ]),
    rooms: [
      room('balcony', 'balcony', '발코니', 0, 0, 250, 130, { window: win('south', 30, 160) }),
      room('bed-2', 'bedroom', '침실2', 0, 130, 250, 410, {
        door: door('north', 40, 90),
        window: win('west', 80, 160),
      }),
      room('bed-3', 'bedroom', '침실3', 250, 0, 250, 540, {
        door: door('north', 40, 90),
        window: win('south', 40, 150),
      }),
      room('living', 'living', '거실', 500, 0, 420, 540, {
        window: sash('south', 70, 260),
      }),
      room('master', 'bedroom', '안방', 920, 0, 280, 420, {
        door: door('west', 80, 90),
        window: sash('south', 40, 180),
      }),
      room('kitchen', 'kitchen', '주방', 920, 420, 280, 120, {
        door: openKitchen ? null : door('west', 20, 80),
        window: win('east', 15, 80),
      }),
      room('hall', 'corridor', '복도', 0, 540, 1200, 110),
      room('entrance', 'entrance', '현관', 0, 650, 160, 250, { door: door('north', 30, 100) }),
      room('refuge', 'refuge', '대피공간', 160, 650, 120, 250, {
        door: door('south', 15, 80),
        window: win('north', 20, 70),
      }),
      room('bath', 'bathroom', '공용욕실', 280, 650, 110, 250, {
        door: door('south', 15, 75),
        window: win('north', 15, 60),
      }),
      room('ensuite', 'bathroom', '부부욕실', 390, 650, 110, 250, {
        door: door('south', 15, 75),
        window: win('north', 15, 60),
      }),
    ],
  }
}

function uShape(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  return {
    id: 'kr-u',
    label: 'ㄷ자형',
    note: '북쪽 복도를 등지고 양쪽 날개가 남쪽으로 열린 마당을 마주 봅니다. 날개 안쪽은 통행 폭을 남기고 가구가 마당으로 나가지 않습니다.',
    passages: [pass('entrance', 'hall'), pass('hall', 'living'), pass('hall', 'kitchen'), ...livingKitchen],
    zones: zones([
      { id: 'zone-living', role: 'living', name: '거실', x: 30, y: 40, w: 220, d: 280 },
      { id: 'zone-dining', role: 'dining', name: '다이닝', x: 40, y: 340, w: 200, d: 140 },
      { id: 'zone-kitchen', role: 'kitchen', name: '주방', x: 300, y: 40, w: 160, d: 280 },
    ]),
    rooms: [
      room('living', 'living', '거실', 0, 0, 280, 520, {
        door: door('north', 40, 90),
        window: sash('south', 30, 200),
        extraWindows: [win('west', 80, 180)],
      }),
      room('kitchen', 'kitchen', '주방', 280, 0, 200, 520, {
        door: openKitchen ? null : door('west', 80, 90),
        window: win('south', 30, 120),
        extraWindows: [win('east', 80, 180)],
      }),
      room('hall', 'corridor', '복도', 0, 520, 1300, 110),
      room('entrance', 'entrance', '현관', 0, 630, 180, 270, { door: door('north', 40, 100) }),
      room('bath', 'bathroom', '공용욕실', 180, 630, 160, 270, {
        door: door('south', 30, 75),
        window: win('north', 40, 60),
      }),
      room('ensuite', 'bathroom', '부부욕실', 340, 630, 140, 270, {
        door: door('south', 25, 75),
        window: win('north', 30, 60),
      }),
      room('bed-2', 'bedroom', '침실2', 480, 630, 280, 270, {
        door: door('south', 40, 90),
        window: win('north', 50, 160),
      }),
      room('dress', 'dress', '드레스룸', 760, 630, 240, 270, { door: door('south', 40, 80) }),
      room('utility', 'utility', '다용도실', 1000, 630, 300, 270, {
        door: door('south', 40, 90),
        window: win('north', 60, 120),
      }),
      room('refuge', 'refuge', '대피공간', 980, 0, 160, 140, { window: win('south', 30, 90) }),
      room('balcony', 'balcony', '발코니', 1140, 0, 160, 140, { window: win('south', 20, 110) }),
      room('master', 'bedroom', '안방', 980, 140, 320, 380, {
        door: door('north', 40, 90),
        window: sash('east', 50, 180),
      }),
    ],
  }
}

function courtShape(openKitchen: boolean): UnitPlan {
  const livingKitchen = openKitchen ? [pass('living', 'kitchen')] : []
  return {
    id: 'kr-court',
    label: 'ㅁ자형',
    note: '거실·안방·복도가 중앙 중정을 한 바퀴 두릅니다. 중정은 바닥이 없는 코어이고, 안쪽 창은 그 마당을 바라봅니다.',
    passages: [pass('entrance', 'hall-north'), pass('hall-north', 'kitchen'), pass('hall', 'living'), pass('hall', 'master'), ...livingKitchen],
    zones: zones([
      { id: 'zone-living', role: 'living', name: '거실', x: 30, y: 420, w: 280, d: 240 },
      { id: 'zone-dining', role: 'dining', name: '다이닝', x: 40, y: 800, w: 240, d: 140 },
      { id: 'zone-kitchen', role: 'kitchen', name: '주방', x: 40, y: 960, w: 280, d: 100 },
    ]),
    rooms: [
      room('bed-2', 'bedroom', '침실2', 0, 0, 340, 250, {
        door: door('north', 40, 90),
        window: win('south', 50, 180),
      }),
      room('bed-3', 'bedroom', '침실3', 340, 0, 300, 250, {
        door: door('north', 40, 90),
        window: win('south', 40, 160),
      }),
      room('balcony', 'balcony', '발코니', 640, 0, 220, 250, { window: win('south', 30, 140) }),
      room('refuge', 'refuge', '대피공간', 860, 0, 220, 250, {
        door: door('north', 30, 80),
        window: win('south', 40, 100),
      }),
      room('utility', 'utility', '다용도실', 1080, 0, 320, 250, {
        door: door('north', 40, 90),
        window: win('south', 60, 140),
      }),
      room('hall', 'corridor', '복도', 0, 250, 1400, 110),
      room('living', 'living', '거실', 0, 360, 400, 400, {
        door: door('south', 40, 90),
        window: win('west', 60, 180),
        extraWindows: [win('east', 60, 160)],
      }),
      room('master', 'bedroom', '안방', 1000, 360, 400, 400, {
        door: door('south', 40, 90),
        window: sash('east', 50, 180),
        extraWindows: [win('west', 60, 160)],
      }),
      room('kitchen', 'kitchen', '주방', 0, 760, 400, 340, {
        door: openKitchen ? null : door('south', 40, 90),
        window: win('north', 60, 180),
      }),
      room('hall-north', 'corridor', '북측 복도', 400, 760, 1000, 110, {
        window: win('south', 200, 240),
      }),
      room('entrance', 'entrance', '현관', 400, 870, 240, 230, { door: door('north', 40, 100) }),
      room('bath', 'bathroom', '공용욕실', 640, 870, 200, 230, {
        door: door('south', 40, 75),
        window: win('north', 50, 60),
      }),
      room('ensuite', 'bathroom', '부부욕실', 840, 870, 200, 230, {
        door: door('south', 40, 75),
        window: win('north', 50, 60),
      }),
      room('dress', 'dress', '드레스룸', 1040, 870, 360, 230, { door: door('south', 40, 80) }),
    ],
  }
}

export function koreanApartmentPresets(program: UnitProgram): UnitPlan[] {
  const open = program.openKitchen !== false
  const plate = plate84(open)
  const compact = plate59(open)
  const tower = tower84(open)
  const shaped = [lShape(open), uShape(open), courtShape(open)]
  if (program.bedrooms <= 2) return [compact, plate, tower, ...shaped]
  return [plate, tower, compact, ...shaped]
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

function scaleBox(box: { x: number; y: number; w: number; d: number }, xs: Map<number, number>, ys: Map<number, number>) {
  const x = xs.get(Math.round(box.x))
  const y = ys.get(Math.round(box.y))
  const x2 = xs.get(Math.round(box.x + box.w))
  const y2 = ys.get(Math.round(box.y + box.d))
  if (x == null || y == null || x2 == null || y2 == null) return null
  const w = x2 - x
  const d = y2 - y
  if (w < 8 || d < 8) return null
  return { x, y, w, d }
}

export function scaleUnitPlan(plan: UnitPlan, width: number, depth: number): UnitPlan | null {
  const xs = [
    ...plan.rooms.flatMap((room) => [room.x, room.x + room.w]),
    ...(plan.zones ?? []).flatMap((zone) => [zone.x, zone.x + zone.w]),
  ]
  const ys = [
    ...plan.rooms.flatMap((room) => [room.y, room.y + room.d]),
    ...(plan.zones ?? []).flatMap((zone) => [zone.y, zone.y + zone.d]),
  ]
  const nativeW = Math.max(...xs)
  const nativeD = Math.max(...ys)
  if (nativeW === width && nativeD === depth) return plan
  const xMap = axisMap(xs, width)
  const yMap = axisMap(ys, depth)
  const rooms = plan.rooms.map((room) => scaleRoom(room, xMap, yMap))
  if (rooms.some((room) => room === null)) return null
  const scaled = rooms as UnitRoom[]
  if (tooTight(scaled)) return null
  const zones = (plan.zones ?? []).flatMap((zone) => {
    const next = scaleBox(zone, xMap, yMap)
    return next ? [{ ...zone, ...next }] : []
  })
  return { ...plan, rooms: scaled, zones }
}
