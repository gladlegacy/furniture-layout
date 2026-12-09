import { furnishUnitPlan } from './apartmentFurnish.ts'
import { beside, blocksWindow, doorQuads, furnitureAnchor, furnitureQuad, isValid, makePlaced, rectsOverlap, resizePlaced, turnPlaced } from './geometry.ts'
import { nextWindowSize } from './pictureWindow.ts'
import { buildLayouts, sceneForChoice } from './roomLayouts.ts'
import { generateAll, solve, validate } from './generate.ts'
import { measureRoom } from './dimensions.ts'
import { DwgReader } from '@node-projects/acad-ts'
import { buildPlanSectionSet, buildSectionDocument, cadFileName, defaultSectionCut, dimSumMm, extractSectionSlice, exportSceneData, invertScreenY, planSectionCuts, serializeForCad, toCadCoordinates, toCadCoordinatesFromScreen, toCadScale, writeDwg, writeDxf } from './cad/index.ts'
import { lightsFromOpenings, minutesOfDay, parseSunClock, sunAtMinutes, sunBands, sunPosition, windowFacesSun } from './sunlight.ts'
import { setEdgeLength } from './shapeEdit.ts'
import { addRoomDoor, addRoomDoorAt, addUnitSpace, attachToWall, blankJoinPlan, closeSharedWall, DEFAULT_PROGRAM, doorSwingPoints, generateUnitPlans, isServiceSpace, isSlidingLeaf, moveRoom, neighborOnSegment, neighborsAcrossDoor, openDoorway, openLivingCorridorWalls, openSharedWall, openSpaceRatio, passageSpans, removeRoomDoor, removeRoomDoorAt, resizeJoinedRoom, resizePlanSpan, resizeRoomBox, roomDoors, roomFits, roomKeepOut, sceneFromUnitRoom, settleRoom, sharedSpan, splitLivingKitchen, toggleDoorLeaf, wallLinks, type UnitRoom } from './unitPlan.ts'
import { largestEmpty } from './openArea.ts'
import { boundsOf, quadInsideRoom, rectangleOutline, roomArea, slideOpening, type Quad } from './polygon.ts'
import { buildShape, shapeScene } from './planShapes.ts'
import { cleanRing } from './cad/cleanGeometry.ts'
import { clippedSectionCut } from './cad/cutMarks.ts'
import { createSample } from '../sample.ts'
import { backEdge } from './geometry.ts'
import { GOAL_CRITERIA, GOAL_WHY, GOALS, type Scene } from '../types.ts'
import { quadsOverlap } from './polygon.ts'

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

const box = { height: 250, outline: rectangleOutline(400, 350) }
const empty = largestEmpty(box, [])
assert(empty.area === 140000, `빈 방 면적 ${empty.area}`)

const corner = largestEmpty(box, [{ x: 0, y: 0, w: 160, d: 200 }])
assert(corner.area === 84000, `구석 침대 빈 면적 ${corner.area}`)

const sample = createSample()
const started = performance.now()
const results = generateAll(sample)
const elapsed = Math.round(performance.now() - started)
console.log(`sample ${elapsed}ms`)

for (const result of results) {
  console.log(result.goal, result.ok, (result.openAreaCm2 / 10000).toFixed(2), result.message)
  assert(result.ok, `${result.goal} 실패: ${result.message}`)
  assert(result.placed.length === sample.furniture.length, `${result.goal} 가구 수 ${result.placed.length}`)
  for (let i = 0; i < result.placed.length; i++) {
    for (let j = i + 1; j < result.placed.length; j++) {
      assert(!quadsOverlap(furnitureQuad(result.placed[i]!), furnitureQuad(result.placed[j]!)), `${result.goal} 겹침`)
    }
  }
  const doors = doorQuads(sample.room, sample.openings)
  for (const item of result.placed) {
    for (const door of doors) assert(!quadsOverlap(furnitureQuad(item), door), `${result.goal} 문 여유 침범 ${item.type}`)
    const windows = sample.openings.filter((opening) => opening.kind === 'window')
    assert(!blocksWindow(item, sample.room, windows), `${result.goal} 창문 가림 ${item.type}`)
  }
}

assert(GOALS.every((goal) => GOAL_CRITERIA[goal].length > 20), '선정 기준 문구')
assert(GOALS.every((goal) => GOAL_WHY[goal].length > 20), '배치 심리 문구')
assert(cleanRing([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]).length === 4, '연속 더미 점 제거')
assert(cleanRing([{ x: 0, y: 0 }]).length === 0, '한 점은 외곽선이 아님')

const open = results.find((result) => result.goal === 'open')!
for (const result of results) {
  assert(open.openAreaCm2 + 1 >= result.openAreaCm2, `가장 넓은 공간 ${open.openAreaCm2} < ${result.goal} ${result.openAreaCm2}`)
}

const sleep = results.find((result) => result.goal === 'sleep')!
const bed = sleep.placed.find((item) => item.type === 'bed')!
assert(backEdge(bed, sample.room) !== null, '수면 침대 머리맡')
assert(sleep.why.includes('이완') || sleep.why.includes('영역'), '수면 배치 이유')

const study = results.find((result) => result.goal === 'study')!
const desk = study.placed.find((item) => item.type === 'desk')!
const chair = study.placed.find((item) => item.type === 'chair')!
assert(beside(desk, chair, 30), '공부 의자')
assert(study.why.includes('집중') || study.why.includes('자연광'), '공부 배치 이유')

const tall: Scene = createSample()
tall.furniture = tall.furniture.map((item) => (item.type === 'wardrobe' ? { ...item, height: 300 } : item))
const tallResults = generateAll(tall)
assert(tallResults.every((result) => !result.ok && result.message.includes('층고')), tallResults[0]?.message ?? '층고 검사 실패')

const huge: Scene = createSample()
huge.furniture = huge.furniture.map((item) => (item.type === 'bed' ? { ...item, width: 500, depth: 500 } : item))
const hugeResults = generateAll(huge)
assert(hugeResults.every((result) => !result.ok && result.message.includes('방보다')), hugeResults[0]?.message ?? '크기 검사 실패')

const living = createSample()
living.furniture = [
  ...living.furniture,
  { id: 'sofa-1', type: 'sofa', width: 180, depth: 80, height: 78 },
  { id: 'table-1', type: 'table', width: 80, depth: 45, height: 40 },
  { id: 'night-1', type: 'nightstand', width: 40, depth: 40, height: 48 },
]
const livingResults = generateAll(living)
const livingGoal = livingResults.find((result) => result.goal === 'living')!
console.log('living', livingGoal.ok, livingGoal.message)
assert(livingGoal.ok, livingGoal.message)
const sofa = livingGoal.placed.find((item) => item.type === 'sofa')!
const table = livingGoal.placed.find((item) => item.type === 'table')!
assert(backEdge(sofa, living.room) !== null, '소파 등')
assert(beside(sofa, table, 40), '테이블 앞')
const night = livingResults.find((result) => result.goal === 'sleep')!
const sleepBed = night.placed.find((item) => item.type === 'bed')!
const stand = night.placed.find((item) => item.type === 'nightstand')!
assert(beside(sleepBed, stand, 16), '협탁')

const bowtie = validate({
  room: {
    height: 250,
    outline: [
      { x: 0, y: 0 },
      { x: 300, y: 200 },
      { x: 0, y: 200 },
      { x: 300, y: 0 },
    ],
  },
  openings: [],
  furniture: [],
})
assert(Boolean(bowtie?.includes('교차')), bowtie ?? '교차 검사 실패')

const lRoom = {
  height: 250,
  outline: [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
    { x: 300, y: 150 },
    { x: 150, y: 150 },
    { x: 150, y: 300 },
    { x: 0, y: 300 },
  ],
}
const outside = makePlaced({ id: 'out', type: 'nightstand', width: 80, depth: 80, height: 40 }, 200, 200, 0)
const inside = makePlaced({ id: 'in', type: 'nightstand', width: 80, depth: 80, height: 40 }, 10, 10, 0)
assert(!isValid(outside, lRoom, [], [], []), '윤곽 밖 가구')
assert(isValid(inside, lRoom, [], [], []), '윤곽 안 가구')

const unit = generateUnitPlans(DEFAULT_PROGRAM)
assert(unit.plans.length >= 3, unit.message || `시안 ${unit.plans.length}`)
assert(unit.plans.some((plan) => plan.id.includes('84-plate')), '84㎡ 4-Bay 판상형')
assert(unit.plans.some((plan) => plan.id.includes('59-plate')), '59㎡ 판상형')
assert(unit.plans.some((plan) => plan.id.includes('84-tower')), '84㎡ 타워형')
assert(unit.plans.some((plan) => plan.id === 'kr-l'), 'ㄱ자형')
assert(unit.plans.some((plan) => plan.id === 'kr-u'), 'ㄷ자형')
assert(unit.plans.some((plan) => plan.id === 'kr-court'), 'ㅁ자형')
for (const plan of unit.plans) {
  assert(plan.note.length > 0, plan.label)
  assert(plan.rooms.filter((room) => room.kind === 'bathroom').length === 2, `${plan.label} 화장실`)
  const depth = Math.max(...plan.rooms.map((room) => room.y + room.d))
  const width = Math.max(...plan.rooms.map((room) => room.x + room.w))
  assert(plan.rooms.some((room) => room.kind === 'entrance' && Math.abs(room.y + room.d - depth) <= 1 && room.door?.wall === 'north'), `${plan.label} 현관`)
  assert(plan.rooms.some((room) => room.kind === 'living'), `${plan.label} 거실`)
  assert(plan.rooms.some((room) => room.kind === 'corridor'), `${plan.label} 복도`)
  assert(plan.rooms.some((room) => room.kind === 'kitchen'), `${plan.label} 주방`)
  assert(plan.rooms.some((room) => room.kind === 'balcony'), `${plan.label} 발코니`)
  assert(plan.rooms.some((room) => room.kind === 'refuge'), `${plan.label} 대피공간`)
  const living = plan.rooms.find((room) => room.kind === 'living')!
  const master = plan.rooms.find((room) => room.id === 'master')!
  const kitchen = plan.rooms.find((room) => room.kind === 'kitchen')!
  for (const room of plan.rooms.filter((item) => item.kind === 'bedroom')) {
    assert(room.window !== null, `${plan.label} ${room.name} 창`)
    assert(room.w * room.d <= living.w * living.d, `${plan.label} 거실이 더 큼`)
    assert(room.w <= master.w + 1, `${plan.label} 큰방`)
  }
  assert(living.window !== null, `${plan.label} 거실 창`)
  assert(kitchen.window !== null, `${plan.label} 주방 창`)
  const openToKitchen = (plan.passages ?? []).some((item) => (item.a === living.id && item.b === kitchen.id) || (item.a === kitchen.id && item.b === living.id))
  assert(openToKitchen, `${plan.label} 거실·주방 개방`)
  for (const hall of plan.rooms.filter((room) => room.kind === 'corridor')) {
    const span = Math.min(hall.w, hall.d)
    assert(span >= 100 && span <= 120, `${plan.label} 복도 폭 ${span}`)
  }
  const ldkOpen = plan.rooms.some((hall) => {
    if (hall.kind !== 'corridor') return false
    return plan.rooms.some((other) => {
      if (other.kind !== 'living' && other.kind !== 'kitchen') return false
      if (!sharedSpan(hall, other)) return false
      return (plan.passages ?? []).some((item) => (item.a === hall.id && item.b === other.id) || (item.a === other.id && item.b === hall.id))
    })
  })
  assert(ldkOpen, `${plan.label} 복도에서 LDK로 열림`)
  const roles = new Set((plan.zones ?? []).map((zone) => zone.role))
  assert(roles.has('living') && roles.has('dining') && roles.has('kitchen'), `${plan.label} LDK 존`)
  for (const bed of plan.rooms.filter((room) => room.kind === 'bedroom')) {
    const linked = neighborsAcrossDoor(plan.rooms, bed)
    assert(linked.some((other) => other.kind === 'corridor' || other.kind === 'living'), `${plan.label} ${bed.name} 문`)
  }
  const habitable = plan.rooms.filter((room) => !isServiceSpace(room.kind) && room.kind !== 'entrance' && room.kind !== 'corridor' && room.kind !== 'dress')
  const service = plan.rooms.filter((room) => isServiceSpace(room.kind))
  assert(service.length >= 3, `${plan.label} 서비스 공간`)
  const ratio = openSpaceRatio(plan.rooms)
  const livingKitchen = living.w * living.d + kitchen.w * kitchen.d
  const habitableArea = habitable.reduce((sum, room) => sum + room.w * room.d, 0)
  assert(Math.abs(ratio - livingKitchen / habitableArea) < 1e-9, `${plan.label} 개방감`)
  assert(ratio > 0.3 && ratio < 0.85, `${plan.label} 개방감 범위`)
  const covered = plan.rooms.reduce((sum, room) => sum + room.w * room.d, 0)
  const shaped = plan.id === 'kr-l' || plan.id === 'kr-u' || plan.id === 'kr-court'
  if (shaped) assert(covered < width * depth && covered > width * depth * 0.55, `${plan.label} 빈 영역 ${covered}`)
  else assert(covered === width * depth, `${plan.label} 면적 ${covered}`)
  for (let i = 0; i < plan.rooms.length; i++) {
    for (let j = i + 1; j < plan.rooms.length; j++) {
      const a = plan.rooms[i]!
      const b = plan.rooms[j]!
      const hit = a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.d - 0.5 && b.y < a.y + a.d - 0.5
      assert(!hit, `${plan.label} 겹침`)
    }
  }
}
const plate = unit.plans.find((plan) => plan.id.includes('84-plate'))!
assert(plate.rooms.filter((room) => room.kind === 'bedroom').length === 3, '84㎡ 침실 3')
assert(plate.rooms.some((room) => room.name === '침실3'), '4-Bay 침실3')
const plateLiving = plate.rooms.find((room) => room.kind === 'living')!
const plateKitchen = plate.rooms.find((room) => room.kind === 'kitchen')!
assert(plateLiving.window?.wall === 'south' && plateKitchen.window?.wall === 'north', '맞통풍 창 방향')
const livingWin0 = plateLiving.x + (plateLiving.window?.offset ?? 0)
const livingWin1 = livingWin0 + (plateLiving.window?.width ?? 0)
const kitchenWin0 = plateKitchen.x + (plateKitchen.window?.offset ?? 0)
const kitchenWin1 = kitchenWin0 + (plateKitchen.window?.width ?? 0)
assert(Math.min(livingWin1, kitchenWin1) - Math.max(livingWin0, kitchenWin0) > 80, '맞통풍 축')
const plateMaster = plate.rooms.find((room) => room.id === 'master')!
assert((plateMaster.window?.sill ?? 90) === 0, '안방 분합창')
const furnished = furnishUnitPlan(plate)
const livePlaced = furnished[plateLiving.id] ?? []
const liveSofa = livePlaced.find((item) => item.type === 'sofa')
const liveTv = livePlaced.find((item) => item.type === 'tvStand')
if (!liveSofa || !liveTv) throw new Error('거실 소파와 거실장')
const viewGap = Math.max(liveTv.x - (liveSofa.x + liveSofa.w), liveSofa.x - (liveTv.x + liveTv.w))
assert(viewGap >= 160, `시청 거리 ${viewGap}`)
assert(livePlaced.some((item) => item.type === 'table'), '다이닝 식탁')
for (const item of livePlaced) {
  for (const mask of roomKeepOut(plate, plateLiving)) assert(!rectsOverlap(item, mask), `거실 동선 ${item.type}`)
}
assert((furnished[plateMaster.id] ?? []).some((item) => item.type === 'bed'), '안방 침대')
assert((furnished[plateMaster.id] ?? []).some((item) => item.type === 'wardrobe' || item.type === 'dresser'), '안방 수납')
const smallBed = plate.rooms.find((room) => room.id === 'bed-2')!
const smallPlaced = furnished[smallBed.id] ?? []
const smallDesk = smallPlaced.find((item) => item.type === 'desk')
const smallStore = smallPlaced.find((item) => item.type === 'wardrobe')
if (!smallDesk || !smallPlaced.some((item) => item.type === 'chair')) throw new Error('작은방 책상')
if (!smallStore || smallDesk.y + smallDesk.d / 2 >= smallStore.y + smallStore.d / 2) throw new Error('작은방은 창가 책상, 안쪽 수납')
assert((furnished[plateKitchen.id] ?? []).some((item) => item.type === 'sink'), '주방 싱크')
const turned = generateUnitPlans({ ...DEFAULT_PROGRAM, width: 1180, depth: 775, entrance: 'east' })
const turnedEntrance = turned.plans[0]?.rooms.find((room) => room.kind === 'entrance')
assert(turnedEntrance !== undefined && Math.abs(turnedEntrance.x + turnedEntrance.w - 1180) <= 2, '현관이 동쪽에 붙음')
assert(turnedEntrance?.door?.wall === 'east', '현관 문이 동쪽')
const scaled = generateUnitPlans({ width: 1200, depth: 900, bedrooms: 3, bathrooms: 2, living: true, openKitchen: true, entrance: 'north' })
assert(scaled.plans.length >= 2, scaled.message || '늘린 시안')
const scaledArea = scaled.plans[0]?.rooms.reduce((sum, room) => sum + room.w * room.d, 0) ?? 0
assert(scaledArea === 1200 * 900, `비율 면적 ${scaledArea}`)
assert(scaled.plans.some((plan) => plan.rooms.filter((room) => room.kind === 'bedroom').length === 3), '방 3개')
const tight = generateUnitPlans({ width: 400, depth: 400, bedrooms: 3, bathrooms: 2, living: true, openKitchen: true, entrance: 'north' })
assert(tight.plans.length === 0 && tight.message.length > 0, '좁은 외곽')
const separated = generateUnitPlans({ ...DEFAULT_PROGRAM, openKitchen: false })
assert(separated.plans.length >= 3 && separated.plans.every((plan) => plan.rooms.some((room) => room.kind === 'kitchen') && plan.rooms.every((room) => room.name !== '거실·주방')), '주방 분리')
assert(unit.plans.map((plan) => plan.id).join() === separated.plans.map((plan) => plan.id).join(), '같은 배치 종류')
console.log('unit', unit.plans.map((plan) => plan.label).join(', '))

const triangle = measureRoom([
  { x: 0, y: 0 },
  { x: 400, y: 0 },
  { x: 0, y: 300 },
])
assert(triangle.triangle !== null, '삼각형')
assert(Math.abs(triangle.triangle!.base - 400) < 1, `밑변 ${triangle.triangle?.base}`)
assert(Math.abs(triangle.triangle!.height - 300) < 1, `높이 ${triangle.triangle?.height}`)
assert(triangle.edges.some((edge) => edge.diagonal && Math.abs(edge.run - 400) < 1 && Math.abs(edge.rise - 300) < 1), '대각 성분')
const bend = triangle.corners.find((corner) => corner.index === 1)
assert(bend !== undefined && Math.abs(bend.angle - 36.87) < 0.2, `꺽인 각도 ${bend?.angle}`)
assert(bend !== undefined && Math.abs(bend.lengthToPoint - 400) < 1, `점까지 ${bend?.lengthToPoint}`)
assert(!triangle.rectangle, '삼각형은 직사각형이 아님')
const spun = turnPlaced(makePlaced({ id: 'bed', type: 'bed', width: 160, depth: 200, height: 50 }, 10, 20, 0))
assert(spun.rotation === 90 && spun.w === 200 && spun.d === 160 && spun.x === -10 && spun.y === 40, `가구 회전 ${spun.rotation} ${spun.x},${spun.y} ${spun.w}×${spun.d}`)
const slid = slideOpening(rectangleOutline(400, 350), 90, { x: 220, y: 8 }, 40)
assert(slid?.edge === 0 && slid.offset === 180, `문 이동 ${slid?.edge} ${slid?.offset}`)
const sampleDims = measureRoom(rectangleOutline(400, 350))
assert(sampleDims.rectangle, '예시 방은 직사각형')
assert(sampleDims.triangle === null, '직사각형 높이')

const blank = blankJoinPlan()
assert(blank.rooms.length === 1 && blank.rooms[0]?.kind === 'entrance', '현관만 있는 시작')
const hall = attachToWall(blank.rooms, 'entrance', 'north', 40, 240, 130, 'corridor')
assert(hall !== null, '복도를 현관에 붙임')
const hallAgain = attachToWall(hall!.rooms, hall!.id, 'east', 10, 120, 200, 'corridor')
assert(hallAgain !== null && hallAgain.rooms.filter((room) => room.kind === 'corridor').length === 2, '복도를 이어서 두 개')
const roomAdded = attachToWall(hallAgain!.rooms, hall!.id, 'north', 20, 200, 280, 'bedroom')
assert(roomAdded !== null && roomAdded.rooms.some((room) => room.kind === 'bedroom'), '방을 복도에 붙임')
assert((roomAdded!.rooms.find((room) => room.kind === 'bedroom')?.door?.width ?? 0) >= 90, '방 문은 90cm 이상')
assert(attachToWall(roomAdded!.rooms, 'entrance', 'north', 0, 400, 400, 'living') === null, '겹치는 변에는 붙이지 않음')
assert(attachToWall(blank.rooms, 'entrance', 'north', 0, 70, 200, 'bedroom') === null, '문보다 짧은 변에는 붙이지 않음')
const named = attachToWall(blank.rooms, 'entrance', 'north', 0, 360, 420, 'bedroom', '큰 방')
assert(named?.rooms.some((room) => room.name === '큰 방') === true, '큰 방을 붙임')
const dayRoom = attachToWall(named!.rooms, named!.id, 'east', 0, 420, 400, 'living', '거실·주방')
assert(dayRoom?.rooms.some((room) => room.name === '거실·주방') === true, '거실·주방을 붙임')
const day = dayRoom!.rooms.find((room) => room.name === '거실·주방')!
const splitDay = splitLivingKitchen(dayRoom!.rooms, day.id)
assert(splitDay !== null, '거실·주방을 나눔')
assert(splitDay!.rooms.some((room) => room.kind === 'living' && room.name === '거실'), '나눈 뒤 거실')
assert(splitDay!.rooms.some((room) => room.kind === 'kitchen' && room.name === '주방'), '나눈 뒤 주방')
const splitLiving = splitDay!.rooms.find((room) => room.kind === 'living')!
const splitKitchen = splitDay!.rooms.find((room) => room.kind === 'kitchen')!
assert(splitLiving.w * splitLiving.d + splitKitchen.w * splitKitchen.d === day.w * day.d, '나눈 면적이 같음')
assert(splitLivingKitchen([{ ...day, w: 300, d: 300 }], day.id) === null, '작은 거실·주방은 나누지 않음')
const bath = attachToWall(named!.rooms, 'entrance', 'east', 0, 180, 220, 'bathroom', '화장실')
assert(bath?.rooms.some((room) => room.name === '화장실') === true, '화장실을 붙임')
const porch = attachToWall(hall!.rooms, hall!.id, 'east', 0, 140, 160, 'entrance')
assert(porch !== null && porch.rooms.filter((room) => room.kind === 'entrance').length === 2, '현관을 복도에 붙임')
const addedPorch = porch!.rooms.find((room) => room.kind === 'entrance' && room.id !== 'entrance')
assert(addedPorch?.door?.wall === 'east', '붙인 현관 문은 바깥쪽')
const grown = resizeJoinedRoom(hall!.rooms, hall!.id, 300, 150)
assert(grown?.find((room) => room.id === hall!.id)?.w === 300, '붙인 칸 크기 변경')
const corridor = hall!.rooms.find((room) => room.id === hall!.id)!
const wider = resizeRoomBox(hall!.rooms, corridor.id, corridor.x - 40, corridor.y, corridor.w + 40, corridor.d)
assert(wider?.find((room) => room.id === corridor.id)?.w === corridor.w + 40, '서쪽 변을 끌어 가로를 늘림')
assert(resizeRoomBox(hall!.rooms, corridor.id, 0, 0, corridor.w, corridor.d) === null, '다른 칸 위로 늘리지 않음')
assert(resizeJoinedRoom(hall!.rooms, hall!.id, 80, 150) === null, '너무 작은 칸은 바꾸지 않음')
const shifted = roomAdded!.rooms
assert(Math.min(...shifted.map((room) => room.x)) === 0 && Math.min(...shifted.map((room) => room.y)) === 0, '붙인 뒤 원점으로 맞춤')
const relocated = moveRoom(hall!.rooms, hall!.id, 900, 20)
assert(relocated !== null && relocated.some((room) => room.id === hall!.id && room.x > 400), '칸을 빈 곳으로 옮김')
assert(moveRoom(hall!.rooms, hall!.id, 0, 0) === null, '겹치는 자리로는 옮기지 않음')
const parked = settleRoom(hall!.rooms, hall!.id, 10, 10)
assert(parked !== null && roomFits(hall!.rooms, hall!.id, parked.x, parked.y), '겹치면 빈 변으로 붙임')

const joinedLiving: UnitRoom = { id: 'living', kind: 'living', name: '거실', x: 0, y: 0, w: 400, d: 300, door: { wall: 'east', offset: 80, width: 90 }, window: null }
const kitchen: UnitRoom = { id: 'kitchen', kind: 'kitchen', name: '주방', x: 400, y: 0, w: 250, d: 300, door: { wall: 'west', offset: 70, width: 90 }, window: { wall: 'east', offset: 40, width: 80, sill: 90, height: 110 } }
assert(neighborsAcrossDoor([joinedLiving, kitchen], joinedLiving).some((room) => room.id === 'kitchen'), '거실 문은 주방과 맞닿음')
const opened = openDoorway([joinedLiving, kitchen], [], joinedLiving.id)
assert(opened !== null && opened.passages.length === 1, '맞닿은 문을 없애면 통로가 생김')
assert(opened!.rooms.every((room) => room.door === null), '양쪽 연결 문이 사라짐')
assert(opened!.rooms.find((room) => room.id === 'kitchen')?.window !== null, '바깥 창문은 남음')
const span = passageSpans(opened!.rooms, opened!.passages)[0]
assert(span !== undefined && span.to - span.from === 300, '맞닿은 벽 전체가 열림')
const exterior: UnitRoom = { ...joinedLiving, door: { wall: 'south', offset: 40, width: 100 } }
assert(openDoorway([exterior, kitchen], [], exterior.id) === null, '밖을 향한 문은 공간을 잇지 않음')
const leaf = doorSwingPoints({ x: 0, y: 0, w: 400, d: 300 }, { wall: 'south', offset: 40, width: 90 })
assert(leaf.hinge.x === 40 && leaf.open.y === 90, '문은 시작 경첩에서 안쪽으로 열림')
const otherHinge = doorSwingPoints({ x: 0, y: 0, w: 400, d: 300 }, { wall: 'south', offset: 40, width: 90, hinge: 'end' })
assert(otherHinge.hinge.x === 130 && otherHinge.open.y === 90, '경첩을 끝으로 옮김')
const outward = doorSwingPoints({ x: 0, y: 0, w: 400, d: 300 }, { wall: 'south', offset: 40, width: 90, swing: 'out' })
const swingRoom: UnitRoom = { id: 'slide-room', kind: 'bedroom', name: '방', x: 0, y: 0, w: 320, d: 280, door: { wall: 'south', offset: 40, width: 90 }, window: null }
assert(!isSlidingLeaf(swingRoom.door!), '기본 문은 여닫이')
const slidRooms = toggleDoorLeaf([swingRoom], 'slide-room', 0)
assert(slidRooms?.[0]?.door?.leaf === 'sliding' && isSlidingLeaf(slidRooms[0].door), '슬라이딩 도어로 바꿈')
const swungRooms = toggleDoorLeaf(slidRooms!, 'slide-room', 0)
assert(swungRooms?.[0]?.door?.leaf === 'swing' && !isSlidingLeaf(swungRooms[0].door), '여닫이문으로 되돌림')
assert(isSlidingLeaf({ width: 160 }), '넓은 문은 미닫이')
const slideCad = serializeForCad({
  kind: 'unit',
  plan: { id: 'slide-plan', label: '미닫이', note: '', rooms: slidRooms! },
})
assert(slideCad.doors.some((door) => door.sliding && door.tag.startsWith('SD')), '슬라이딩 도어 CAD')
assert(writeDxf(slideCad).split('A-DOOR-SWING').length === 2, '슬라이딩 도어에는 개폐 호가 없음')
assert(outward.open.y === -90, '문을 바깥으로 열음')
const addedDoor = addRoomDoor([joinedLiving, kitchen], [], joinedLiving.id)
assert(addedDoor !== null && roomDoors(addedDoor.find((room) => room.id === 'living')!).length === 2, '문을 하나 더 넣음')
const droppedDoor = removeRoomDoor(addedDoor!, 'living')
assert(droppedDoor !== null && roomDoors(droppedDoor.find((room) => room.id === 'living')!).length === 1, '추가한 문을 지움')
const atSouth = addRoomDoorAt([joinedLiving, kitchen], [], 'living', 'south', 200)
const southDoors = atSouth ? roomDoors(atSouth.find((room) => room.id === 'living')!) : []
assert(atSouth !== null && southDoors.length === 2 && southDoors.some((door) => door.wall === 'south' && Math.abs(door.offset + door.width / 2 - 200) <= 40), '우클릭한 자리에 문을 넣음')
const keptSouth = atSouth ? removeRoomDoorAt(atSouth, 'living', 0) : null
const keptDoor = keptSouth ? roomDoors(keptSouth.find((room) => room.id === 'living')!)[0] : null
assert(keptDoor?.wall === 'south', '우클릭한 첫 문만 지움')
assert(addRoomDoorAt([joinedLiving], [], 'living', 'east', 125) === null, '기존 문 위에는 문을 넣지 않음')
const addedSpace = addUnitSpace([joinedLiving, kitchen], 'bathroom', 700, 150)
const addedRoom = addedSpace?.rooms.find((room) => room.id === addedSpace.id)
const clearOfRooms = addedRoom !== undefined && addedSpace!.rooms.every((room) => room.id === addedRoom.id || room.x + room.w <= addedRoom.x + 0.5 || addedRoom.x + addedRoom.w <= room.x + 0.5 || room.y + room.d <= addedRoom.y + 0.5 || addedRoom.y + addedRoom.d <= room.y + 0.5)
assert(addedSpace !== null && addedRoom?.kind === 'bathroom' && addedRoom.name === '화장실' && clearOfRooms, '빈 자리에 화장실을 놓음')
assert(addUnitSpace([joinedLiving], 'bedroom', 200, 150) === null, '칸 안에는 공간을 새로 놓지 않음')
const hallNextToLiving: UnitRoom = { id: 'hall', kind: 'corridor', name: '복도', x: 0, y: 300, w: 400, d: 110, door: { wall: 'south', offset: 80, width: 90 }, window: null }
const autoHall = openLivingCorridorWalls([joinedLiving, hallNextToLiving], [])
assert(autoHall.passages.length === 1 && autoHall.passages[0]?.a === 'living' && autoHall.passages[0]?.b === 'hall', '거실과 복도가 맞닿으면 벽을 없앨 수 있음')
assert(closeSharedWall(autoHall.rooms, autoHall.passages, 'living', 'hall') !== null, '거실과 복도 사이 벽을 다시 넣을 수 있음')
const closed = closeSharedWall(opened!.rooms, opened!.passages, 'living', 'kitchen')
assert(closed !== null && passageSpans(closed.rooms, closed.passages).length === 0, '없앤 벽을 다시 넣음')
const reopened = openSharedWall(closed!.rooms, closed!.passages, 'living', 'kitchen')
assert(reopened !== null && passageSpans(reopened.rooms, reopened.passages).length === 1, '맞닿은 벽을 없앰')
assert(wallLinks(reopened!.rooms, reopened!.passages, reopened!.rooms[0]!).some((link) => link.open), '열린 벽을 다시 표시')
const sized = makePlaced({ id: 'piece', type: 'bed', width: 100, depth: 40, height: 50 }, 0, 0, 0)
const stretched = resizePlaced(sized, furnitureAnchor(sized, -1, 0), 1, 0, { x: 150, y: 20 })
assert(stretched.nominalWidth === 150 && stretched.nominalDepth === 40 && stretched.x === 0 && stretched.w === 150, '가구 가로를 늘림')
const picture = nextWindowSize({ offset: 40, width: 120, sill: 90, height: 110 }, 400, 250, [])
assert(picture.sill === 0 && picture.height === 250 && picture.width >= 360, '창을 통창으로')
const plain = nextWindowSize(picture, 400, 250, [])
assert(plain.sill === 90 && plain.height === 110 && plain.width === 140, '통창을 일반 창으로')
const besideDoor = nextWindowSize({ offset: 220, width: 100, sill: 90, height: 110 }, 400, 250, [{ offset: 20, width: 90 }])
assert(besideDoor.sill === 0 && besideDoor.offset >= 110, '통창이 문을 피함')
const wallLeft: UnitRoom = { id: 'left', kind: 'bedroom', name: '방', x: 0, y: 0, w: 200, d: 200, door: null, window: null }
const wallRight: UnitRoom = { id: 'right', kind: 'living', name: '거실', x: 200, y: 0, w: 200, d: 200, door: null, window: null }
assert(neighborOnSegment([wallLeft, wallRight], wallLeft, { x1: 200, y1: 0, x2: 200, y2: 200 })?.id === 'right', '가리킨 벽의 옆 칸')
assert(neighborOnSegment([wallLeft, wallRight], wallLeft, { x1: 0, y1: 0, x2: 0, y2: 200 }) === null, '바깥 벽은 옆 칸이 없음')
const bedroom: UnitRoom = { id: 'bed', kind: 'bedroom', name: '큰방', x: 0, y: 0, w: 420, d: 360, door: { wall: 'south', offset: 40, width: 90 }, window: { wall: 'north', offset: 80, width: 140, sill: 90, height: 110 } }
const bedroomScene = sceneFromUnitRoom(bedroom)
assert(bedroomScene.furniture.some((item) => item.type === 'bed'), '큰방에 침대')
assert(bedroomScene.furniture.some((item) => item.type === 'wardrobe'), '큰방에 옷장')
assert(bedroomScene.furniture.some((item) => item.type === 'desk'), '넓은 방에 책상')
const sleepPlan = generateAll(bedroomScene).find((result) => result.goal === 'sleep')
assert(sleepPlan?.ok === true && (sleepPlan.placed.some((item) => item.type === 'bed') ?? false), '큰방 가구를 배치')
const kitchenScene = sceneFromUnitRoom({ id: 'kit', kind: 'kitchen', name: '주방', x: 0, y: 0, w: 280, d: 240, door: { wall: 'west', offset: 40, width: 80 }, window: null })
assert(kitchenScene.furniture.some((item) => item.type === 'table') && kitchenScene.furniture.some((item) => item.type === 'chair'), '주방에 식탁과 의자')
const bathScene = sceneFromUnitRoom({ id: 'bath', kind: 'bathroom', name: '화장실', x: 0, y: 0, w: 180, d: 250, door: { wall: 'south', offset: 40, width: 75 }, window: null })
assert(['toilet', 'sink', 'shower', 'bathtub'].every((type) => bathScene.furniture.some((item) => item.type === type)), '화장실 설비')
const bathLayout = generateAll(bathScene).find((result) => result.goal === 'open')
assert(bathLayout?.ok === true && bathLayout.placed.length === bathScene.furniture.length, '화장실 가구를 배치')
const bathChoices = buildLayouts(bathScene, 'bathroom')
assert(bathChoices.every((choice) => !['sleep', 'study', 'living'].includes(choice.id)), '화장실에는 수면 공부 거실이 없음')
assert(bathChoices.map((choice) => choice.label).join(',') === '기본,샤워,욕조,세면', '화장실 배치 목록')
const showerChoice = bathChoices.find((choice) => choice.label === '샤워')
const showerPlan = showerChoice ? solve(showerChoice.choice.goal, sceneForChoice(bathScene, showerChoice.choice)) : null
assert(showerPlan?.ok === true && showerPlan.placed.some((item) => item.type === 'shower') && !showerPlan.placed.some((item) => item.type === 'bathtub'), '샤워 배치에는 욕조가 없음')
const bedroomChoices = buildLayouts(bedroomScene, 'bedroom')
assert(bedroomChoices.some((choice) => choice.id === 'sleep') && bedroomChoices.some((choice) => choice.id === 'study') && !bedroomChoices.some((choice) => choice.id === 'living'), '큰방은 수면과 공부')
const entranceScene = sceneFromUnitRoom({ id: 'door', kind: 'entrance', name: '현관', x: 0, y: 0, w: 180, d: 220, door: { wall: 'south', offset: 40, width: 90 }, window: null })
assert(entranceScene.furniture.some((item) => item.type === 'shoeCabinet'), '현관에 신발장')
const entranceLayout = generateAll(entranceScene).find((result) => result.goal === 'storage')
assert(entranceLayout?.ok === true && entranceLayout.placed.some((item) => item.type === 'shoeCabinet'), '신발장을 배치')
const spanDoor = { wall: 'south' as const, offset: 40, width: 90 }
const spanLeft: UnitRoom = { id: 'left', kind: 'corridor', name: '복도', x: 0, y: 0, w: 200, d: 200, door: spanDoor, window: null }
const spanRight: UnitRoom = { id: 'right', kind: 'corridor', name: '복도 2', x: 200, y: 0, w: 180, d: 200, door: spanDoor, window: null }
const grownSpan = resizePlanSpan([spanLeft, spanRight], 'x', 0, 200, 260)
const grownLeft = grownSpan?.find((room) => room.id === 'left')
const grownRight = grownSpan?.find((room) => room.id === 'right')
assert(grownLeft?.w === 260 && grownRight?.x === 260 && grownRight.w === 180, '가로 치수가 끝선을 밀고 옆 칸을 옮김')
const overallSpan = resizePlanSpan([spanLeft, spanRight], 'x', 0, 380, 460)
const overallRight = overallSpan?.find((room) => room.id === 'right')
assert(overallSpan?.find((room) => room.id === 'left')?.w === 200 && overallRight?.w === 260 && overallRight.x === 200, '전체 가로는 바깥 끝 칸만 늘림')
assert(resizePlanSpan([spanLeft, spanRight], 'x', 0, 200, 50) === null, '너무 짧은 치수는 거절')
const deeper = resizePlanSpan([spanLeft, spanRight], 'y', 0, 200, 240)
assert(deeper?.every((room) => room.d === 240) === true, '세로 치수가 두 칸을 늘림')
const crossing: UnitRoom = { id: 'wide', kind: 'corridor', name: '넓은 복도', x: 0, y: 200, w: 380, d: 120, door: null, window: null }
const across = resizePlanSpan([spanLeft, spanRight, crossing], 'x', 0, 200, 260)
assert(across?.find((room) => room.id === 'wide')?.w === 440, '치수선을 가로지르는 칸도 늘어남')
assert(across?.find((room) => room.id === 'right')?.x === 260, '치수선 너머의 칸은 같은 만큼 이동')
const sampleBox = boundsOf(createSample().room.outline)
const widerRoom = setEdgeLength(createSample(), 0, sampleBox.width + 40)
const widerBox = boundsOf(widerRoom.room.outline)
assert(Math.abs(widerBox.width - (sampleBox.width + 40)) < 1 && Math.abs(widerBox.depth - sampleBox.depth) < 1, '전체 가로 변 길이')
const bent = setEdgeLength({
  ...createSample(),
  openings: [],
  room: { height: 250, outline: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 120 }, { x: 180, y: 120 }, { x: 180, y: 220 }, { x: 0, y: 220 }] },
}, 2, 160)
assert(Math.abs((bent.room.outline[3]?.x ?? 0) - 140) < 0.1 && Math.abs((bent.room.outline[3]?.y ?? 0) - 120) < 0.1, '가로 벽 하나의 길이')
const noonSun = { year: 2026, month: 3, day: 21, hour: 12, minute: 0 }
const morningSun = { year: 2026, month: 3, day: 21, hour: 8, minute: 0 }
const nightSun = { year: 2026, month: 3, day: 21, hour: 22, minute: 0 }
const southSun = sunPosition(0, 0, 10, noonSun)
assert(southSun[2] < 0 && southSun[1] > 0, '정오 햇살은 남쪽 하늘')
const eastSun = sunPosition(0, 0, 10, morningSun)
assert(eastSun[0] > 0, '아침 햇살은 +x')
assert(windowFacesSun(0, -1, noonSun) && !windowFacesSun(0, -1, nightSun), '남쪽 창은 정오 햇살을 받음')
assert(sunBands(0, 0, 400, 300, noonSun)[0]?.y === 0, '정오 채광 띠는 남쪽 벽')
assert(sunBands(0, 0, 400, 300, morningSun).some((band) => band.x > 200), '아침 채광 띠는 동쪽 벽')
assert(sunBands(0, 0, 400, 300, nightSun).length === 0, '밤에는 채광 띠가 없음')
assert(minutesOfDay(noonSun) === 720, '정오 분')
assert(sunAtMinutes(noonSun, 24 * 60 + 5).hour === 0 && sunAtMinutes(noonSun, -5).hour === 23, '시각 스크롤 순환')
assert(parseSunClock('14:35', noonSun).hour === 14 && parseSunClock('14:35', noonSun).minute === 35, '시각 입력')
assert(parseSunClock('9:07', noonSun).hour === 9 && parseSunClock('9:07', noonSun).minute === 7, '시각 한 자리 시')
assert(parseSunClock('8', noonSun).hour === 8 && parseSunClock('8', noonSun).minute === 0, '시각 시만 입력')
const sampleLights = lightsFromOpenings(createSample().room, createSample().openings.filter((item) => item.kind === 'window'))
assert(sampleLights.length > 0, '가구 배치 창에서 채광을 만듦')

assert(cadFileName('우리집 거실', 'furniture') === '우리집 거실.dwg', '저장된 이름이 DWG 파일 이름')
assert(cadFileName('a/b:c?.dwg', 'furniture') === 'a b c.dwg', '파일 이름 금지 문자')
assert(cadFileName('', 'furniture') === 'furniture.dwg', '빈 이름은 기본 파일 이름')
assert(toCadScale(1) === 10, '1cm는 10mm')
assert(toCadCoordinates({ x: 40, y: 20 }).x === 400 && toCadCoordinates({ x: 40, y: 20 }).y === 200, 'CAD 좌표는 mm이고 Y는 상향')
assert(invertScreenY(0, { scale: 1, padLeft: 0, padTop: 0, worldDepth: 350 }) === 350, '화면 Y를 세계 Y로 뒤집음')
assert(toCadCoordinatesFromScreen(0, 0, { scale: 1, padLeft: 0, padTop: 0, worldDepth: 350 }).y === 3500, '화면 Y하향을 CAD Y상향으로 뒤집음')
const cad = serializeForCad({ kind: 'furniture', scene: sample, placed: open.placed })
const exported = exportSceneData({ kind: 'furniture', scene: sample, placed: open.placed })
assert(exported.unit === 'mm' && exported.entities.some((item) => item.type === 'wall' && (item.layer === 'A-WALL-STR' || item.layer === 'A-WALL-STRU' || item.layer === 'A-WALL')), 'exportSceneData 벽')
assert(exported.entities.some((item) => item.type === 'door' && item.layer === 'A-DOOR' && 'startAngle' in item.geometry), 'exportSceneData 문')
assert(exported.entities.some((item) => item.type === 'window' && (item.layer === 'A-GLAZ' || item.layer === 'A-WIND')), 'exportSceneData 창문')
assert(exported.entities.some((item) => item.type === 'furniture' && item.layer === 'A-FURN' && 'name' in item.geometry), 'exportSceneData 가구')
assert(exported.entities.some((item) => item.type === 'text'), 'exportSceneData 문자')
assert(exported.entities.some((item) => item.type === 'dimension' && 'p1' in item.geometry), 'exportSceneData 치수')
const dxf = writeDxf(cad)
assert(dxf.includes('EOF') && (dxf.includes('A-WALL-STR') || dxf.includes('A-WALL-STRU')) && (dxf.includes('LINE') || dxf.includes('LWPOLYLINE')), 'DXF 구조벽')
assert(!/\n\s*0\nPOINT\n/.test(`\n${dxf}`), 'DXF 더미 POINT 없음')
assert(dxf.includes('A-GRID'), 'DXF 중심선')
assert(dxf.includes('A-DOOR-SWING') && dxf.includes('AcDbLine'), 'DXF 문 개폐')
assert(dxf.includes('$INSUNITS') && dxf.includes('AC1015'), 'DXF AutoCAD 2000')
assert(dxf.includes('$EXTMIN') && dxf.includes('AcDbLine') && !dxf.includes('$LWDISPLAY'), 'DXF 화면 범위')
assert(dxf.includes('*Active') && dxf.includes('$VIEWSIZE'), 'DXF 활성 뷰포트')
assert(dxf.includes('malgun.ttf'), '한글 글꼴')
assert(dxf.includes('CORE-EV') && dxf.includes('CORE-STAIR') && dxf.includes('CORE-WC') && dxf.includes('CORE-SHAFT'), 'DXF 코어 블록')
assert(cad.unit === 'mm' && cad.origin === 'bottom-left' && cad.yAxis === 'up', 'CAD 원점')
assert(cad.walls.length > 0 && cad.walls.some((wall) => wall.thickness === 200 && wall.kind === 'structure'), 'RC 벽 200mm')
assert(cad.hatches.length > 0 && cad.hatches.some((hatch) => hatch.pattern === 'SOLID'), 'RC 솔리드 해치')
assert(cad.doors.length >= 1 && cad.windows.length >= 1, '문과 창문')
assert(cad.doors[0]?.layer.name === 'A-DOOR' && cad.doors[0]?.tag.startsWith('D'), '문 태그')
assert((cad.windows[0]?.layer.name === 'A-WIND' || cad.windows[0]?.layer.name === 'A-GLAZ') && cad.windows[0]?.glass.length >= 2, '창 유리선')
assert(cad.texts.some((item) => item.content.includes('X1')) && cad.texts.some((item) => item.content.includes('Y1')), '그리드 버블')
assert(cad.texts.some((item) => item.content.includes('A-101')), '도곽 도면번호')
assert(cad.fixtures.some((item) => item.layer === 'A-WALL-FIN'), '외벽 마감선')
assert(!cad.fixtures.some((item) => item.layer === 'A-COL'), '가구 CAD에는 바운딩 박스 더미 기둥이 없음')
assert(cad.layers.some((layer) => layer.name === 'A-GRID' && layer.lineweight === 9), '중심선 선가중치')
assert(cad.layers.some((layer) => layer.name === 'A-WALL-STR' && layer.lineweight === 40), '구조벽 선가중치')
assert(cad.layers.some((layer) => layer.name === 'A-WALL-FIN' && layer.lineweight === 18), '마감선 선가중치')
assert(cad.layers.some((layer) => layer.name === 'A-DOOR' && layer.lineweight === 13), '창호 선가중치')
assert(cad.layers.some((layer) => layer.name === 'A-HATCH' && layer.lineweight === 5), '해치 선가중치')
assert(cad.dimensions.some((item) => item.tier === 1) && cad.dimensions.some((item) => item.tier === 2) && cad.dimensions.some((item) => item.tier === 3), '3단 치수')
assert(cad.dimensions.some((item) => item.id.startsWith('n')) && cad.dimensions.some((item) => item.id.startsWith('e')), '사방 치수')
assert(dimSumMm(cad.dimensions, 's', 1) === dimSumMm(cad.dimensions, 's', 3), '남측 1단 합 = 총길이')
assert(dimSumMm(cad.dimensions, 's', 2) === dimSumMm(cad.dimensions, 's', 3), '남측 2단 합 = 총길이')
assert(dimSumMm(cad.dimensions, 'w', 1) === dimSumMm(cad.dimensions, 'w', 3), '서측 1단 합 = 총길이')
assert(typeof cad.doors[0]?.startAngle === 'number' && cad.doors[0]?.endAngle !== cad.doors[0]?.startAngle, '문 호 작도 각')
const unitCad = serializeForCad({ kind: 'unit', plan: generateUnitPlans(DEFAULT_PROGRAM).plans[0]! })
assert(unitCad.walls.length > 0 && unitCad.texts.some((item) => item.kind === 'space'), '평면 시안 CAD')
assert(unitCad.fixtures.some((item) => item.layer === 'A-COL'), '기둥')
const ellPlan = {
  id: 'ell-test',
  label: 'ㄱ자',
  note: '',
  rooms: [
    { id: 'living', kind: 'living' as const, name: '거실', x: 0, y: 0, w: 400, d: 200, door: null, window: null },
    { id: 'bed', kind: 'bedroom' as const, name: '침실', x: 0, y: 200, w: 200, d: 200, door: null, window: null },
  ],
}
const ellCad = serializeForCad({ kind: 'unit', plan: ellPlan })
const ghost = toCadScale(400) - 200
assert(
  !ellCad.fixtures.some(
    (item) => item.layer === 'A-COL' && item.points?.some((point) => Math.abs(point.x - ghost) < 2 && Math.abs(point.y - ghost) < 2),
  ),
  'ㄱ자 빈 모서리에는 기둥이 없음',
)
assert(ellCad.fixtures.filter((item) => item.layer === 'A-COL').length === 3, 'ㄱ자 실 모서리 기둥만 남김')
assert(unitCad.walls.some((wall) => wall.kind === 'partition'), '비내력벽')
assert(unitCad.fixtures.some((item) => item.content === 'PD' || item.content === 'AD' || item.layer === 'A-SHAFT'), 'PD/AD')
assert(unitCad.fixtures.some((item) => item.layer === 'A-FIXT'), '위생기구')
assert(unitCad.furniture.length === 0, '입력 없는 평면은 가구 없음')
assert(!unitCad.fixtures.some((item) => ['REF', 'COOK', 'SINK', 'WC', 'LAV', 'SH', 'UR'].includes(item.content ?? '')), '자동 가구·위생기구 없음')
const furnishedPlan = generateUnitPlans(DEFAULT_PROGRAM).plans[0]!
const furnishedRoom = furnishedPlan.rooms.find((room) => room.kind === 'bedroom')
if (!furnishedRoom) throw new Error('가구 검증용 침실')
const furnishedCad = serializeForCad({
  kind: 'unit',
  plan: furnishedPlan,
  furnitureByRoom: {
    [furnishedRoom.id]: [{
      id: 'bed-user',
      type: 'bed',
      x: 40,
      y: 40,
      w: 160,
      d: 200,
      h: 45,
      rotation: 0,
      nominalWidth: 160,
      nominalDepth: 200,
    }],
  },
})
assert(furnishedCad.furniture.some((item) => item.name === '침대'), '입력한 가구는 평면도에 남김')
assert(unitCad.hatches.some((hatch) => hatch.pattern === 'NET') || unitCad.hatches.some((hatch) => hatch.pattern === 'SOLID'), '해치 패턴')
assert(!unitCad.texts.some((item) => item.kind === 'number' || /^[0-9]{3}$/.test(item.content)), '실번호 없음')
assert(unitCad.texts.some((item) => item.content.includes('FL -30')) || unitCad.texts.some((item) => item.content.includes('FL -50')), '단차 레벨')
assert(unitCad.texts.some((item) => item.content.includes('발코니')), '발코니 라벨')
assert(unitCad.texts.some((item) => item.content.includes('대피')), '대피공간 라벨')
assert(unitCad.texts.some((item) => item.content.includes('FL -100')), '발코니 단차')
assert(unitCad.windows.length > 0, '창호 레이어')
assert(unitCad.dimensions.some((item) => item.tier === 1 && item.offset >= 1600), '치수가 외곽에서 떨어짐')
assert(unitCad.fixtures.some((item) => item.layer === 'A-WALL-FIN'), '단위평면 마감선')
const unitDxf = writeDxf(unitCad)
assert(unitDxf.includes('A-HATCH'), '단위평면 해치')
assert(unitDxf.includes('$EXTMAX') && unitDxf.includes('*MODEL_SPACE'), '단위평면 모델공간')
const dwg = writeDwg(unitCad)
const magic = new TextDecoder('ascii').decode(dwg.subarray(0, 6))
assert(magic === 'AC1032' && dwg.byteLength > 4000, 'DWG AutoCAD 2018')
const dwgBytes = new Uint8Array(dwg.byteLength)
dwgBytes.set(dwg)
const read = DwgReader.readFromStream(dwgBytes.buffer)
let entityCount = 0
for (const _entity of read.modelSpace?.entities ?? []) entityCount += 1
const vport = [...(read.vPorts ?? [])][0]
assert(entityCount > 100, 'DWG 모형공간 객체')
assert(read.header?.showModelSpace === true, 'DWG는 모형 공간에서 열림')
assert(!!vport && vport.viewHeight > 1000, 'DWG 화면이 평면 전체를 봄')
assert([...read.textStyles ?? []].some((style) => /malgun/i.test(style.filename ?? '')), 'DWG 한글 글꼴')
const unitPlan = generateUnitPlans(DEFAULT_PROGRAM).plans[0]!
const sectionSource = { kind: 'unit' as const, plan: unitPlan }
const sectionCuts = planSectionCuts(unitPlan)
const sectionCut = sectionCuts.find((cut) => cut.axis === 'h') ?? defaultSectionCut(sectionSource, 'A')
const verticalCut = sectionCuts.find((cut) => cut.axis === 'v')
assert(sectionCut.axis === 'h' && !!verticalCut && verticalCut.axis === 'v', '가로·세로 절단선')
const mainLiving = unitPlan.rooms.find((room) => room.kind === 'living')
if (mainLiving) {
  assert(Math.abs(sectionCut.at - (mainLiving.y + mainLiving.d / 2)) < 1, '가로 절단')
  assert(Math.abs(verticalCut!.at - (mainLiving.x + mainLiving.w / 2)) < 1, '세로 절단')
}
const slice = extractSectionSlice(sectionSource, sectionCut)
assert(slice.hits.some((hit) => hit.kind === 'wall'), '단면 벽체 교차')
assert(slice.hits.some((hit) => hit.kind === 'space'), '단면 실 교차')
const sectionCad = buildSectionDocument(sectionSource, sectionCut)
const roomNames = unitPlan.rooms.map((room) => room.name)
assert(sectionCad.texts.some((item) => roomNames.includes(item.content)), '단면 실 이름')
assert(!!verticalCut, '세로 절단선')
assert(extractSectionSlice(sectionSource, verticalCut!).hits.some((hit) => hit.kind === 'space'), '세로 단면 실 교차')
assert(buildSectionDocument(sectionSource, verticalCut!).texts.some((item) => item.content.includes('B-B')), '세로 단면도 제목')
assert(sectionCad.layers.some((layer) => layer.name === 'A-SECT-STR' && layer.lineweight === 45), '단면 절단 선가중치')
assert(sectionCad.layers.some((layer) => layer.name === 'A-SECT-ELEV' && layer.lineweight === 13), '단면 투영 선가중치')
assert(sectionCad.hatches.some((hatch) => hatch.pattern === 'ANSI31'), '콘크리트 해치')
assert(sectionCad.hatches.some((hatch) => hatch.pattern === 'BATTING'), '단열 해치')
assert(sectionCad.texts.some((item) => item.content.includes('1FL')), '레벨 마크')
assert(!sectionCad.texts.some((item) => item.content.includes('2FL')), '단층 단면도는 2층이 없음')
assert(sectionCad.texts.some((item) => item.content.includes('RFL')), '지붕 레벨')
assert(sectionCad.texts.some((item) => item.content.includes('A-A')), '단면도 제목')
assert(sectionCad.texts.some((item) => item.content === '키맵'), '단면도 키맵')
assert(sectionCad.texts.some((item) => item.id === 'keymap-cut' && item.content.includes('A-A')), '키맵 절단 기호')
assert(sectionCad.dimensions.some((item) => item.tier === 1) && sectionCad.dimensions.some((item) => item.tier === 3), '단면 3단 치수')
const sectionDxf = writeDxf(sectionCad)
assert(sectionDxf.includes('A-SECT-STR') && sectionDxf.includes('A-SECT-ELEV') && sectionDxf.includes('EOF'), '단면 DXF')
assert(sectionDxf.includes('*Active') && sectionDxf.includes('$VIEWSIZE') && sectionDxf.includes('$TILEMODE'), '단면 DXF 모형 뷰포트')
const sectionDwg = writeDwg(sectionCad)
const sectionBytes = new Uint8Array(sectionDwg.byteLength)
sectionBytes.set(sectionDwg)
const sectionRead = DwgReader.readFromStream(sectionBytes.buffer)
let sectionEntities = 0
for (const _entity of sectionRead.modelSpace?.entities ?? []) sectionEntities += 1
const sectionVport = [...(sectionRead.vPorts ?? [])][0]
assert(sectionEntities > 40, '단면 DWG 모형공간 객체')
assert(sectionRead.header?.showModelSpace === true, '단면 DWG는 모형 공간에서 열림')
assert(!!sectionVport && sectionVport.viewHeight > 1000, '단면 DWG 화면이 단면 전체를 봄')
const clippedCut = clippedSectionCut(sectionCut, unitPlan.rooms, unitPlan.passages ?? [])
if (!clippedCut || clippedCut.spans.length < 1) throw new Error('절단선은 열린 구간에만')
const passageGap = (at: number) => (unitPlan.passages ?? []).some((passage) => {
  const a = unitPlan.rooms.find((room) => room.id === passage.a)
  const b = unitPlan.rooms.find((room) => room.id === passage.b)
  if (!a || !b) return false
  if (sectionCut.axis === 'h') {
    const left = a.x <= b.x ? a : b
    const right = left === a ? b : a
    return Math.abs(left.x + left.w - right.x) < 4
      && at >= left.x + left.w - 6 && at <= right.x + 6
      && sectionCut.at > Math.max(left.y, right.y) + 4
      && sectionCut.at < Math.min(left.y + left.d, right.y + right.d) - 4
  }
  const south = a.y <= b.y ? a : b
  const north = south === a ? b : a
  return Math.abs(south.y + south.d - north.y) < 4
    && at >= south.y + south.d - 6 && at <= north.y + 6
    && sectionCut.at > Math.max(south.x, north.x) + 4
    && sectionCut.at < Math.min(south.x + south.w, north.x + north.w) - 4
})
const inOpen = (at: number) => unitPlan.rooms.some((room) => sectionCut.axis === 'h'
  ? at > room.x + 4 && at < room.x + room.w - 4 && sectionCut.at > room.y + 4 && sectionCut.at < room.y + room.d - 4
  : at > room.y + 4 && at < room.y + room.d - 4 && sectionCut.at > room.x + 4 && sectionCut.at < room.x + room.w - 4) || passageGap(at)
for (const span of clippedCut.spans) {
  for (let at = span.a; at <= span.b; at += 2) {
    if (!inOpen(at)) throw new Error('절단선이 벽체를 통과')
  }
}
assert(clippedCut.spans[0]!.a - clippedCut.startOuter > 15, '절단선이 외벽 바깥에서 끊김')
const setCad = buildPlanSectionSet(sectionSource, sectionCuts, undefined, '시안')
assert(setCad.fixtures.some((item) => item.layer === 'A-SECT-MARK' && item.kind === 'line'), '평면도 절단선')
assert(!writeDxf(setCad).includes('\nPOINT\n'), '평단면도 더미 POINT 없음')
assert(setCad.texts.some((item) => item.content.includes('① 평면도')), '평단면도 평면도 표제')
assert(setCad.texts.some((item) => item.content.includes('A-A')), '평단면도 가로 단면')
assert(setCad.texts.some((item) => item.content.includes('B-B')), '평단면도 세로 단면')
assert(setCad.doors.length >= unitCad.doors.length, '평단면도에 평면 문')
assert(setCad.hatches.some((hatch) => hatch.pattern === 'ANSI31'), '평단면도에 단면 해치')
const setXs = setCad.texts.map((item) => item.x)
assert(Math.max(...setXs) - Math.min(...setXs) > 20000, '평단면도 시트가 떨어져 있음')
const setDwg = writeDwg(setCad)
const setBytes = new Uint8Array(setDwg.byteLength)
setBytes.set(setDwg)
const setRead = DwgReader.readFromStream(setBytes.buffer)
let setEntities = 0
for (const _entity of setRead.modelSpace?.entities ?? []) setEntities += 1
assert(setEntities > entityCount && setEntities > sectionEntities, '평단면도 DWG에 평면과 단면이 함께 있음')
assert(setRead.header?.showModelSpace === true, '평단면도 DWG는 모형 공간에서 열림')
const extraH = { id: 'cut-C', mark: 'C', axis: 'h' as const, at: sectionCut.at + 80, look: 1 as const }
const extraV = { id: 'cut-D', mark: 'D', axis: 'v' as const, at: (verticalCut?.at ?? 0) + 80, look: 1 as const }
const manyCad = buildPlanSectionSet(sectionSource, [...sectionCuts, extraH, extraV], undefined, '시안')
assert(manyCad.texts.some((item) => item.content.includes('C-C')), '여러 가로 단면도')
assert(manyCad.texts.filter((item) => /단면도/.test(item.content)).length >= 3, '평면과 단면 여러 장')
const figureOf = (way: string) => manyCad.texts.filter((item) => /^[①②③④⑤⑥⑦⑧⑨⑩]/.test(item.content) && item.content.includes(way) && item.content.includes('단면도'))
const hTitles = figureOf('가로')
const vTitles = figureOf('세로')
assert(hTitles.length >= 2 && vTitles.length >= 2, '가로·세로 단면이 각각 여러 장')
assert(Math.abs(hTitles[0]!.y - hTitles[1]!.y) < 800, '가로 단면도는 같은 줄')
assert(Math.abs(vTitles[0]!.y - vTitles[1]!.y) < 800, '세로 단면도는 같은 줄')
assert(Math.abs(hTitles[0]!.y - vTitles[0]!.y) > 2000, '가로와 세로 단면도는 다른 줄')

const lBuilt = buildShape({ kind: 'l', width: 520, depth: 420, notchW: 220, notchD: 180, flip: false })
assert(Math.abs(roomArea(lBuilt.outline, lBuilt.holes) - (520 * 420 - 220 * 180)) < 1, 'ㄱ자 유효 면적')
const notch: Quad = [
  { x: 320, y: 260 },
  { x: 500, y: 260 },
  { x: 500, y: 400 },
  { x: 320, y: 400 },
]
assert(!quadInsideRoom(notch, lBuilt.outline, lBuilt.holes), 'ㄱ자 꺾임 밖에는 가구가 없음')
assert(lBuilt.keepOut.every((zone) => zone.w >= 90 && zone.d >= 90), 'ㄱ자 환승 동선 900mm')

const uBuilt = buildShape({ kind: 'u', width: 560, depth: 400, wing: 150, courtD: 180 })
assert(Math.abs(roomArea(uBuilt.outline) - (560 * 400 - (560 - 300) * 180)) < 1, 'ㄷ자 유효 면적')
assert(uBuilt.keepOut.some((zone) => zone.d >= 60 || zone.w >= 60), 'ㄷ자 통행 600mm')

const courtBuilt = buildShape({ kind: 'courtyard', width: 600, depth: 480, holeW: 240, holeD: 180 })
assert(Math.abs(roomArea(courtBuilt.outline, courtBuilt.holes) - (600 * 480 - 240 * 180)) < 1, 'ㅁ자 유효 면적')
const voidQuad: Quad = [
  { x: 220, y: 190 },
  { x: 360, y: 190 },
  { x: 360, y: 300 },
  { x: 220, y: 300 },
]
assert(!quadInsideRoom(voidQuad, courtBuilt.outline, courtBuilt.holes), '중정 안에는 가구가 없음')
const courtScene = shapeScene(createSample(), courtBuilt.shape)
const courtCad = serializeForCad({ kind: 'furniture', scene: courtScene, placed: [] })
assert(courtCad.walls.some((wall) => wall.id === 'outer-ring' && wall.vertices.length >= 4), '외곽 닫힌 윤곽')
assert(courtCad.walls.some((wall) => wall.id.startsWith('inner-ring') && wall.vertices.length >= 4), '중정 닫힌 윤곽')
const courtDxf = writeDxf(courtCad)
assert(courtDxf.split('LWPOLYLINE').length >= 3, '외곽과 중정 LWPOLYLINE')
assert(courtDxf.includes('\n1800\n') && courtDxf.includes('\n1500\n'), '중정 좌표 mm')
const courtCut = { id: 'cut-A', mark: 'A', axis: 'h' as const, at: 240, look: 1 as const }
const courtSlice = extractSectionSlice({ kind: 'furniture', scene: courtScene, placed: [] }, courtCut)
const courtSpaces = courtSlice.hits.filter((hit) => hit.kind === 'space')
const covers = (cm: number) => courtSpaces.some((hit) => hit.kind === 'space' && hit.along0 < cm * 10 && hit.along1 > cm * 10)
assert(courtSpaces.length >= 2 && covers(90) && !covers(300) && covers(510), '단면이 중정에서 끊김')
assert(courtSlice.hits.filter((hit) => hit.kind === 'wall').length >= 4, '단면의 외벽과 중정 벽')

const courtLive = buildShape({ kind: 'courtyard', width: 760, depth: 640, holeW: 240, holeD: 200 })
for (const built of [lBuilt, uBuilt, courtLive]) {
  const shaped = shapeScene(createSample(), built.shape)
  const laid = generateAll(shaped)
  assert(laid.every((result) => result.ok), `${built.shape.kind} 배치 ${laid.find((result) => !result.ok)?.message ?? ''}`)
  for (const result of laid) {
    for (const item of result.placed) {
      assert(quadInsideRoom(furnitureQuad(item), shaped.room.outline, shaped.room.holes ?? []), `${built.shape.kind} ${result.goal} ${item.type}가 바닥 밖`)
      for (const zone of shaped.keepOut ?? []) {
        assert(!rectsOverlap(item, zone), `${built.shape.kind} ${result.goal} 동선 침범 ${item.type}`)
      }
    }
  }
}
console.log('selfCheck ok')
