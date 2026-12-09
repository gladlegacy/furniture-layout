export type Wall = 'north' | 'south' | 'east' | 'west'

export type Point = { x: number; y: number }

export type FurnitureType =
  | 'bed'
  | 'desk'
  | 'chair'
  | 'sofa'
  | 'table'
  | 'wardrobe'
  | 'bookshelf'
  | 'dresser'
  | 'tvStand'
  | 'nightstand'
  | 'shower'
  | 'bathtub'
  | 'sink'
  | 'toilet'
  | 'shoeCabinet'

export type GoalId = 'sleep' | 'study' | 'living' | 'storage' | 'open'

export type RoomShape =
  | { kind: 'rect'; width: number; depth: number }
  | { kind: 'l'; width: number; depth: number; notchW: number; notchD: number; flip: boolean }
  | { kind: 'u'; width: number; depth: number; wing: number; courtD: number }
  | { kind: 'courtyard'; width: number; depth: number; holeW: number; holeD: number }

export type Room = {
  height: number
  outline: Point[]
  holes?: Point[][]
  shape?: RoomShape
}

export type Opening = {
  id: string
  kind: 'door' | 'window'
  edge: number
  offset: number
  width: number
  sill: number
  height: number
}

export type Furniture = {
  id: string
  type: FurnitureType
  width: number
  depth: number
  height: number
}

export type Scene = {
  room: Room
  openings: Opening[]
  furniture: Furniture[]
  keepOut?: Rect[]
}

export type Rect = {
  x: number
  y: number
  w: number
  d: number
}

export type Placed = Rect & {
  id: string
  type: FurnitureType
  h: number
  rotation: number
  nominalWidth: number
  nominalDepth: number
}

export type LayoutResult = {
  goal: GoalId
  ok: boolean
  message: string
  why: string
  placed: Placed[]
  openAreaCm2: number
  openRect: Rect | null
}

export const GOALS: GoalId[] = ['sleep', 'study', 'living', 'storage', 'open']

export const ROTATIONS = [0, 90, 180, 270] as const

export const FURNITURE_LABEL: Record<FurnitureType, string> = {
  bed: '침대',
  desk: '책상',
  chair: '의자',
  sofa: '소파',
  table: '테이블',
  wardrobe: '옷장',
  bookshelf: '책장',
  dresser: '서랍장',
  tvStand: '거실장',
  nightstand: '협탁',
  shower: '샤워기',
  bathtub: '욕조',
  sink: '세면대',
  toilet: '변기',
  shoeCabinet: '신발장',
}

export const FURNITURE_SUBJECT: Record<FurnitureType, string> = {
  bed: '침대가',
  desk: '책상이',
  chair: '의자가',
  sofa: '소파가',
  table: '테이블이',
  wardrobe: '옷장이',
  bookshelf: '책장이',
  dresser: '서랍장이',
  tvStand: '거실장이',
  nightstand: '협탁이',
  shower: '샤워기가',
  bathtub: '욕조가',
  sink: '세면대가',
  toilet: '변기가',
  shoeCabinet: '신발장이',
}

export const FURNITURE_OBJECT: Record<FurnitureType, string> = {
  bed: '침대를',
  desk: '책상을',
  chair: '의자를',
  sofa: '소파를',
  table: '테이블을',
  wardrobe: '옷장을',
  bookshelf: '책장을',
  dresser: '서랍장을',
  tvStand: '거실장을',
  nightstand: '협탁을',
  shower: '샤워기를',
  bathtub: '욕조를',
  sink: '세면대를',
  toilet: '변기를',
  shoeCabinet: '신발장을',
}

export const GOAL_LABEL: Record<GoalId, string> = {
  sleep: '수면 중심',
  study: '공부/작업 중심',
  living: '거실/휴식 중심',
  storage: '수납 중심',
  open: '가장 넓은 공간',
}

export const GOAL_CRITERIA: Record<GoalId, string> = {
  sleep:
    '침대 머리맡 벽면 밀착(+700)을 우선하고, 창문과 겹치면 감점(-240)합니다. 문과의 거리로 동선을 벌리며(×0.9), 협탁은 침대 옆 16cm 이내(+560)에 둡니다. 여유 면적은 배치 후 가장 큰 빈 직사각형으로 계산합니다.',
  study:
    '책상을 창문에 가깝게 두고(기본 980, 거리×2.4 감점), 창과 같은 벽에 붙으면 +480입니다. 의자는 책상 앞 30cm(+320), 침대는 창문 반대편 벽(+420)과 거리(×0.45)를 봅니다.',
  living:
    '소파 등을 벽에 붙이고(+760) 테이블을 소파 앞에 둡니다(+520). 가구가 방 한가운데이면 중심도 감점(×80~380)해 가운데 동선을 남깁니다.',
  storage:
    '옷장·책장·서랍을 벽에 붙이면 +740, 수납끼리 붙으면 개당 +200입니다. 나머지 가구는 벽에 모아 여유 바닥을 한쪽으로 만듭니다.',
  open:
    '큰 가구부터 벽에 붙여, 가장 큰 빈 직사각형 면적(여유 공간 비율)이 최대가 되는 배치를 고릅니다. 개별 가중치 대신 개방 면적만 비교합니다.',
}

export const GOAL_WHY: Record<GoalId, string> = {
  sleep:
    '잠자리는 등 뒤를 벽에 맡기고 문·창에서 거리를 둡니다. 보호된 영역이 생기면 경계가 낮아져 이완하기 쉽습니다.',
  study:
    '작업 자리는 낮빛을 받고, 휴식 자리와 경계를 나눕니다. 앉아 일할 자리가 분명하면 집중으로 전환하기 쉽습니다.',
  living:
    '쉬는 자리는 등을 벽에 붙이고 가운데 통행을 남깁니다. 뒤를 가린 채 방을 바라보면 긴장이 줄고, 함께 앉는 거리도 생깁니다.',
  storage:
    '물건을 벽 쪽으로 모아 바닥을 한쪽에 남깁니다. 시야가 정리되면 어수선함이 줄고, 남은 빈 바닥이 여유로 읽힙니다.',
  open:
    '가장 큰 빈 바닥을 남깁니다. 시선이 막히지 않는 면적이 클수록 방이 덜 답답하고, 움직이는 자유가 커집니다.',
}

export const WALL_LABEL: Record<Wall, string> = {
  north: '북쪽',
  south: '남쪽',
  east: '동쪽',
  west: '서쪽',
}

export const FURNITURE_TYPES: FurnitureType[] = [
  'bed',
  'desk',
  'chair',
  'sofa',
  'table',
  'wardrobe',
  'bookshelf',
  'dresser',
  'tvStand',
  'nightstand',
  'shower',
  'bathtub',
  'sink',
  'toilet',
  'shoeCabinet',
]

export const DEFAULT_SIZE: Record<FurnitureType, Pick<Furniture, 'width' | 'depth' | 'height'>> = {
  bed: { width: 160, depth: 200, height: 50 },
  desk: { width: 120, depth: 60, height: 74 },
  chair: { width: 50, depth: 50, height: 90 },
  sofa: { width: 200, depth: 90, height: 80 },
  table: { width: 100, depth: 60, height: 40 },
  wardrobe: { width: 100, depth: 60, height: 200 },
  bookshelf: { width: 80, depth: 35, height: 180 },
  dresser: { width: 80, depth: 45, height: 80 },
  tvStand: { width: 180, depth: 45, height: 48 },
  nightstand: { width: 40, depth: 40, height: 50 },
  shower: { width: 90, depth: 90, height: 200 },
  bathtub: { width: 160, depth: 75, height: 55 },
  sink: { width: 60, depth: 45, height: 85 },
  toilet: { width: 40, depth: 70, height: 78 },
  shoeCabinet: { width: 100, depth: 35, height: 110 },
}

export const WALLS: Wall[] = ['north', 'south', 'east', 'west']

const OPPOSITE: Record<Wall, Wall> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
}

export function oppositeWall(wall: Wall): Wall {
  return OPPOSITE[wall]
}

let seq = 0

export function uid(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}-${seq}`
}
