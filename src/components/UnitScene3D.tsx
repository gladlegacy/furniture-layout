import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { NoToneMapping, Plane, Raycaster, Vector2, Vector3, type Object3D, type OrthographicCamera } from 'three'
import { isSlidingLeaf, passageSpans, roomDoors, roomWindows, type OpenSpan, type UnitPlan, type UnitRoom } from '../layout/unitPlan.ts'
import type { FurnitureType, Placed, Wall } from '../types.ts'
import { DEFAULT_SIZE } from '../types.ts'
import { ceilingsFromRooms, lightsFromUnitRooms, type SunTime } from '../layout/sunlight.ts'
import { Daylight } from './Daylight.tsx'
import { Outdoors } from './Outdoors.tsx'
import { DoorModel, FurnitureModel } from './Furniture3D.tsx'
import { GLASS, SKIRT, WALL_PAINT, tileFloorMap, woodFloorMap } from './sceneMaterials.ts'
import { SunControls } from './SunControls.tsx'
import { poseMoved, WalkMinimap, type WalkPose } from './WalkMinimap.tsx'

const HEIGHT = 2.5
const THICK = 0.12
const DOOR_HEIGHT = 2

function KindFloor({ room }: { room: UnitRoom }) {
  const wet = room.kind === 'bathroom' || room.kind === 'utility' || room.kind === 'balcony' || room.kind === 'refuge'
  const map = useMemo(
    () => (wet ? tileFloorMap(room.w / 42, room.d / 42) : woodFloorMap(room.w / 70, room.d / 16)),
    [room.d, room.w, wet],
  )
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[(room.x + room.w / 2) / 100, 0.004, (room.y + room.d / 2) / 100]}
      receiveShadow
    >
      <planeGeometry args={[room.w / 100, room.d / 100]} />
      <meshStandardMaterial map={map} roughness={wet ? 0.28 : 0.78} />
    </mesh>
  )
}

type Hole = {
  a: number
  b: number
  y0: number
  y1: number
  kind: 'door' | 'window' | 'open' | 'sliding'
  hingeEnd?: boolean
  into?: 1 | -1
}

type Interval = {
  from: number
  to: number
  holes: Hole[]
}

type Piece = {
  axis: 'x' | 'z'
  fixed: number
  from: number
  to: number
  hole: Hole | null
}

type PieceModel = {
  id: string
  roomId: string
  itemId: string
  type: FurnitureType
  w: number
  d: number
  h: number
  rot: number
  x: number
  z: number
  roomX: number
  roomY: number
  roomW: number
  roomD: number
  localX: number
  localY: number
  boxW: number
  boxD: number
  nomW: number
  nomD: number
  hCm: number
}

function quant(value: number): number {
  return Math.round(value * 1000) / 1000
}

function pushInterval(map: Map<number, Interval[]>, fixed: number, from: number, to: number, holes: Hole[]) {
  const key = quant(fixed)
  const list = map.get(key) ?? []
  list.push({ from, to, holes })
  map.set(key, list)
}

function piecesOf(axis: 'x' | 'z', fixed: number, intervals: Interval[]): Piece[] {
  const cuts = new Set<number>()
  for (const item of intervals) {
    cuts.add(quant(item.from))
    cuts.add(quant(item.to))
    for (const hole of item.holes) {
      cuts.add(quant(Math.max(item.from, hole.a)))
      cuts.add(quant(Math.min(item.to, hole.b)))
    }
  }
  const points = [...cuts].sort((left, right) => left - right)
  const pieces: Piece[] = []
  for (let index = 0; index < points.length - 1; index++) {
    const from = points[index]!
    const to = points[index + 1]!
    if (to - from < 0.015) continue
    const mid = (from + to) / 2
    const covering = intervals.filter((item) => item.from < mid - 0.001 && item.to > mid + 0.001)
    if (covering.length === 0) continue
    const holes = covering.flatMap((item) => item.holes).filter((item) => item.a < mid && item.b > mid)
    const hole = holes.find((item) => item.kind === 'open') ?? holes[0] ?? null
    pieces.push({ axis, fixed, from, to, hole })
  }
  return pieces
}

function buildPieces(plan: UnitPlan): Piece[] {
  const horizontal = new Map<number, Interval[]>()
  const vertical = new Map<number, Interval[]>()
  const passages = passageSpans(plan.rooms, plan.passages ?? [])
  for (const room of plan.rooms) {
    const edges: { wall: Wall; axis: 'x' | 'z'; fixed: number; from: number; to: number }[] = [
      { wall: 'south', axis: 'x', fixed: room.y, from: room.x, to: room.x + room.w },
      { wall: 'north', axis: 'x', fixed: room.y + room.d, from: room.x, to: room.x + room.w },
      { wall: 'west', axis: 'z', fixed: room.x, from: room.y, to: room.y + room.d },
      { wall: 'east', axis: 'z', fixed: room.x + room.w, from: room.y, to: room.y + room.d },
    ]
    for (const edge of edges) {
      const holes: Hole[] = []
      const origin = edge.axis === 'x' ? room.x : room.y
      for (const door of roomDoors(room)) {
        if (door.wall !== edge.wall) continue
        const inward = edge.wall === 'south' || edge.wall === 'west' ? 1 : -1
        holes.push({
          a: (origin + door.offset) / 100,
          b: (origin + door.offset + door.width) / 100,
          y0: 0,
          y1: DOOR_HEIGHT,
          kind: isSlidingLeaf(door) ? 'sliding' : 'door',
          hingeEnd: door.hinge === 'end',
          into: door.swing === 'out' ? (inward === 1 ? -1 : 1) : inward,
        })
      }
      for (const window of roomWindows(room)) {
        if (window.wall !== edge.wall) continue
        holes.push({
          a: (origin + window.offset) / 100,
          b: (origin + window.offset + window.width) / 100,
          y0: window.sill / 100,
          y1: Math.min(HEIGHT, (window.sill + window.height) / 100),
          kind: 'window',
        })
      }
      const spanAxis = edge.axis === 'x' ? 'x' : 'y'
      for (const span of passages) {
        if (span.axis !== spanAxis || Math.abs(span.at - edge.fixed) > 2) continue
        const a = Math.max(edge.from, span.from) / 100
        const b = Math.min(edge.to, span.to) / 100
        if (b - a > 0.05) holes.push({ a, b, y0: 0, y1: HEIGHT, kind: 'open' })
      }
      const target = edge.axis === 'x' ? horizontal : vertical
      pushInterval(target, edge.fixed / 100, edge.from / 100, edge.to / 100, holes)
    }
  }
  return [
    ...[...horizontal.entries()].flatMap(([fixed, intervals]) => piecesOf('x', fixed, intervals)),
    ...[...vertical.entries()].flatMap(([fixed, intervals]) => piecesOf('z', fixed, intervals)),
  ]
}

function furnitureFor(room: UnitRoom): PieceModel | null {
  const source = room.kind === 'bedroom' ? DEFAULT_SIZE.bed : room.kind === 'living' ? DEFAULT_SIZE.sofa : null
  if (!source) return null
  const type: FurnitureType = room.kind === 'bedroom' ? 'bed' : 'sofa'
  let w = source.width / 100
  let d = source.depth / 100
  const h = source.height / 100
  let rot = 0
  const maxW = Math.max(0.4, room.w / 100 - 0.35)
  const maxD = Math.max(0.4, room.d / 100 - 0.35)
  if (w > maxW || d > maxD) {
    if (d <= maxW && w <= maxD) {
      rot = 90
    } else {
      const scale = Math.min(maxW / w, maxD / d)
      w *= scale
      d *= scale
    }
  }
  const boxW = (rot === 90 ? d : w) * 100
  const boxD = (rot === 90 ? w : d) * 100
  const localX = (room.w - boxW) / 2
  const localY = (room.d - boxD) / 2
  return {
    id: `${room.id}-stock`,
    roomId: room.id,
    itemId: 'stock',
    type,
    w,
    d,
    h,
    rot,
    x: (room.x + localX + boxW / 2) / 100,
    z: (room.y + localY + boxD / 2) / 100,
    roomX: room.x,
    roomY: room.y,
    roomW: room.w,
    roomD: room.d,
    localX,
    localY,
    boxW,
    boxD,
    nomW: w * 100,
    nomD: d * 100,
    hCm: source.height,
  }
}

function placedPiece(room: UnitRoom, item: Placed): PieceModel {
  return {
    id: `${room.id}-${item.id}`,
    roomId: room.id,
    itemId: item.id,
    type: item.type,
    w: item.nominalWidth / 100,
    d: item.nominalDepth / 100,
    h: item.h / 100,
    rot: item.rotation,
    x: (room.x + item.x + item.w / 2) / 100,
    z: (room.y + item.y + item.d / 2) / 100,
    roomX: room.x,
    roomY: room.y,
    roomW: room.w,
    roomD: room.d,
    localX: item.x,
    localY: item.y,
    boxW: item.w,
    boxD: item.d,
    nomW: item.nominalWidth,
    nomD: item.nominalDepth,
    hCm: item.h,
  }
}

function Solid({
  axis,
  fixed,
  from,
  to,
  y0,
  y1,
  color,
  glass = false,
}: {
  axis: 'x' | 'z'
  fixed: number
  from: number
  to: number
  y0: number
  y1: number
  color: string
  glass?: boolean
}) {
  const length = to - from
  const height = y1 - y0
  if (length < 0.02 || height < 0.02) return null
  const position: [number, number, number] = axis === 'x'
    ? [(from + to) / 2, (y0 + y1) / 2, fixed]
    : [fixed, (y0 + y1) / 2, (from + to) / 2]
  const depth = glass ? 0.02 : THICK
  const size: [number, number, number] = axis === 'x' ? [length, height, depth] : [depth, height, length]
  return (
    <mesh position={position} castShadow={!glass} receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={glass ? GLASS : color}
        transparent={glass}
        opacity={glass ? 0.28 : 1}
        roughness={glass ? 0.04 : 0.88}
        metalness={glass ? 0.12 : 0}
      />
    </mesh>
  )
}

function SlidingLeaf({
  axis,
  fixed,
  from,
  to,
  into = 1,
}: {
  axis: 'x' | 'z'
  fixed: number
  from: number
  to: number
  into?: 1 | -1
}) {
  const span = to - from
  const panel = span * 0.58
  const place = (at: number) => {
    const position: [number, number, number] = axis === 'x' ? [at, 0, fixed + into * 0.05] : [fixed + into * 0.05, 0, at]
    return (
      <group position={position} rotation={axis === 'z' ? [0, Math.PI / 2, 0] : undefined}>
        <DoorModel width={panel} height={DOOR_HEIGHT} />
      </group>
    )
  }
  return (
    <group>
      {place(from + panel / 2)}
      {place(to - panel / 2)}
    </group>
  )
}

function DoorLeaf({
  axis,
  fixed,
  from,
  to,
  hingeEnd = false,
  into = 1,
}: {
  axis: 'x' | 'z'
  fixed: number
  from: number
  to: number
  hingeEnd?: boolean
  into?: 1 | -1
}) {
  const span = to - from
  const sign = hingeEnd ? -1 : 1
  const hingeAt = hingeEnd ? to : from
  const theta = axis === 'x' ? Math.sign(-into * sign) * 0.65 : Math.sign(into * sign) * 0.65
  const hinge: [number, number, number] = axis === 'x' ? [hingeAt, 0, fixed] : [fixed, 0, hingeAt]
  return (
    <group position={hinge} rotation={[0, theta || 0.65, 0]}>
      <group
        position={axis === 'x' ? [sign * span / 2, 0, 0.03 * into] : [0.03 * into, 0, sign * span / 2]}
        rotation={axis === 'z' ? [0, Math.PI / 2, 0] : undefined}
      >
        <DoorModel width={span} height={DOOR_HEIGHT} />
      </group>
    </group>
  )
}

function WallPiece({ piece }: { piece: Piece }) {
  const { axis, fixed, from, to, hole } = piece
  if (hole?.kind === 'open') return null
  if (!hole) {
    return (
      <group>
        <Solid axis={axis} fixed={fixed} from={from} to={to} y0={0.08} y1={HEIGHT} color={WALL_PAINT} />
        <Solid axis={axis} fixed={fixed} from={from} to={to} y0={0} y1={0.08} color={SKIRT} />
      </group>
    )
  }
  return (
    <group>
      {hole.y0 > 0.03 && <Solid axis={axis} fixed={fixed} from={from} to={to} y0={0} y1={hole.y0} color={hole.kind === 'window' ? SKIRT : WALL_PAINT} />}
      {HEIGHT - hole.y1 > 0.03 && <Solid axis={axis} fixed={fixed} from={from} to={to} y0={hole.y1} y1={HEIGHT} color={WALL_PAINT} />}
      {hole.kind === 'window' && <Solid axis={axis} fixed={fixed} from={from} to={to} y0={hole.y0} y1={hole.y1} color={GLASS} glass />}
      {hole.kind === 'door' && <DoorLeaf axis={axis} fixed={fixed} from={from} to={to} hingeEnd={hole.hingeEnd} into={hole.into} />}
      {hole.kind === 'sliding' && <SlidingLeaf axis={axis} fixed={fixed} from={from} to={to} into={hole.into} />}
    </group>
  )
}

const BODY = 0.2
const EYE = 1.55

function inRoom(x: number, z: number, room: UnitRoom): boolean {
  return x > room.x / 100 + BODY && x < (room.x + room.w) / 100 - BODY && z > room.y / 100 + BODY && z < (room.y + room.d) / 100 - BODY
}

function inDoor(x: number, z: number, room: UnitRoom): boolean {
  return roomDoors(room).some((door) => throughDoor(x, z, room, door))
}

function throughDoor(x: number, z: number, room: UnitRoom, door: NonNullable<UnitRoom['door']>): boolean {
  if (door.width < 70) return false
  const along = door.wall === 'north' || door.wall === 'south'
  const origin = along ? room.x : room.y
  const a = (origin + door.offset) / 100 + 0.08
  const b = (origin + door.offset + door.width) / 100 - 0.08
  if (b - a < 0.2) return false
  const fixed = (door.wall === 'south' ? room.y : door.wall === 'north' ? room.y + room.d : door.wall === 'west' ? room.x : room.x + room.w) / 100
  if (along) return x > a && x < b && z > fixed - BODY && z < fixed + BODY
  return z > a && z < b && x > fixed - BODY && x < fixed + BODY
}

function hitsFurniture(x: number, z: number, item: PieceModel): boolean {
  const wide = item.rot === 90 || item.rot === 270
  const hx = (wide ? item.d : item.w) / 2 + 0.08
  const hz = (wide ? item.w : item.d) / 2 + 0.08
  return Math.abs(x - item.x) < hx && Math.abs(z - item.z) < hz
}

function inPassage(x: number, z: number, spans: OpenSpan[]): boolean {
  for (const span of spans) {
    if (span.axis === 'x') {
      const at = span.at / 100
      if (x > span.from / 100 + 0.04 && x < span.to / 100 - 0.04 && Math.abs(z - at) < BODY + 0.04) return true
    } else {
      const at = span.at / 100
      if (z > span.from / 100 + 0.04 && z < span.to / 100 - 0.04 && Math.abs(x - at) < BODY + 0.04) return true
    }
  }
  return false
}

function canStand(x: number, z: number, rooms: UnitRoom[], furniture: PieceModel[], spans: OpenSpan[]): boolean {
  if (furniture.some((item) => hitsFurniture(x, z, item))) return false
  return inPassage(x, z, spans) || rooms.some((room) => inRoom(x, z, room) || inDoor(x, z, room))
}

function findStart(room: UnitRoom, rooms: UnitRoom[], furniture: PieceModel[], spans: OpenSpan[]): { x: number; z: number } {
  const x0 = room.x / 100
  const z0 = room.y / 100
  const x1 = (room.x + room.w) / 100
  const z1 = (room.y + room.d) / 100
  for (let iz = 1; iz <= 6; iz++) {
    for (let ix = 1; ix <= 6; ix++) {
      const x = x0 + ((x1 - x0) * ix) / 7
      const z = z0 + ((z1 - z0) * iz) / 7
      if (canStand(x, z, rooms, furniture, spans)) return { x, z }
    }
  }
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }
}

function standingRoom(x: number, z: number, rooms: UnitRoom[]): string {
  const px = x * 100
  const pz = z * 100
  const inside = rooms.find((room) => px >= room.x && px <= room.x + room.w && pz >= room.y && pz <= room.y + room.d)
  if (inside) return inside.name
  let best = rooms[0]
  let bestD = Infinity
  for (const room of rooms) {
    const cx = Math.max(room.x, Math.min(px, room.x + room.w))
    const cz = Math.max(room.y, Math.min(pz, room.y + room.d))
    const distance = (cx - px) ** 2 + (cz - pz) ** 2
    if (distance < bestD) {
      bestD = distance
      best = room
    }
  }
  return best?.name ?? ''
}

function Walker({
  room,
  rooms,
  furniture,
  spans,
  onExit,
  onPlace,
  onPose,
}: {
  room: UnitRoom
  rooms: UnitRoom[]
  furniture: PieceModel[]
  spans: OpenSpan[]
  onExit: () => void
  onPlace: (name: string) => void
  onPose: (pose: WalkPose) => void
}) {
  const camera = useThree((state) => state.camera)
  const keys = useRef(new Set<string>())
  const look = useRef({ yaw: 0, pitch: 0 })
  const pos = useRef({ x: 0, z: 0 })
  const named = useRef('')
  const lastPose = useRef<WalkPose | null>(null)
  const onPlaceRef = useRef(onPlace)
  const onPoseRef = useRef(onPose)
  onPlaceRef.current = onPlace
  onPoseRef.current = onPose

  useLayoutEffect(() => {
    const start = findStart(room, rooms, furniture, spans)
    pos.current = start
    const cx = (room.x + room.w / 2) / 100
    const cz = (room.y + room.d / 2) / 100
    look.current.yaw = Math.atan2(cx - start.x, cz - start.z)
    look.current.pitch = 0
    camera.position.set(-start.x, EYE, start.z)
    camera.lookAt(-cx, EYE, cz)
    const name = standingRoom(start.x, start.z, rooms)
    named.current = name
    onPlaceRef.current(name)
    const startPose = { x: start.x * 100, y: start.z * 100, yaw: look.current.yaw }
    lastPose.current = startPose
    onPoseRef.current(startPose)
  }, [camera, furniture, room, rooms, spans])

  useEffect(() => {
    const typing = (event: Event) => {
      const target = event.target
      return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select'))
    }
    const down = (event: KeyboardEvent) => {
      if (typing(event)) return
      keys.current.add(event.key.toLowerCase())
      if (event.key.startsWith('Arrow')) event.preventDefault()
      if (event.key === 'Escape' && !document.querySelector('.room-size')) onExit()
    }
    const up = (event: KeyboardEvent) => {
      keys.current.delete(event.key.toLowerCase())
    }
    const turn = (dx: number, dy: number) => {
      if (!dx && !dy) return
      look.current.yaw += dx * 0.0022
      look.current.pitch = Math.max(-0.9, Math.min(0.9, look.current.pitch - dy * 0.002))
    }
    const onMouseMove = (event: MouseEvent) => {
      turn(event.movementX, event.movementY)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('mousemove', onMouseMove)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('mousemove', onMouseMove)
    }
  }, [onExit])

  useFrame((_, delta) => {
    const pressed = keys.current
    const yaw = look.current.yaw
    const forwardX = Math.sin(yaw)
    const forwardZ = Math.cos(yaw)
    const rightX = -Math.cos(yaw)
    const rightZ = Math.sin(yaw)
    let mx = 0
    let mz = 0
    if (pressed.has('w') || pressed.has('arrowup')) {
      mx += forwardX
      mz += forwardZ
    }
    if (pressed.has('s') || pressed.has('arrowdown')) {
      mx -= forwardX
      mz -= forwardZ
    }
    if (pressed.has('d') || pressed.has('arrowright')) {
      mx -= rightX
      mz -= rightZ
    }
    if (pressed.has('a') || pressed.has('arrowleft')) {
      mx += rightX
      mz += rightZ
    }
    const length = Math.hypot(mx, mz)
    if (length > 0) {
      const step = 1.55 * Math.min(delta, 0.05)
      const nx = pos.current.x + (mx / length) * step
      const nz = pos.current.z + (mz / length) * step
      if (canStand(nx, pos.current.z, rooms, furniture, spans)) pos.current.x = nx
      if (canStand(pos.current.x, nz, rooms, furniture, spans)) pos.current.z = nz
    }
    const { x, z } = pos.current
    camera.position.set(-x, EYE, z)
    camera.lookAt(-x - Math.sin(yaw), EYE + look.current.pitch, z + Math.cos(yaw))
    const name = standingRoom(x, z, rooms)
    if (name !== named.current) {
      named.current = name
      onPlaceRef.current(name)
    }
    const nextPose = { x: x * 100, y: z * 100, yaw }
    if (poseMoved(lastPose.current, nextPose)) {
      lastPose.current = nextPose
      onPoseRef.current(nextPose)
    }
  })

  return null
}

function WalkClick({ rooms, onWalk }: { rooms: UnitRoom[]; onWalk: (room: UnitRoom) => void }) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const roomsRef = useRef(rooms)
  const onWalkRef = useRef(onWalk)
  roomsRef.current = rooms
  onWalkRef.current = onWalk

  useEffect(() => {
    const el = gl.domElement
    const plane = new Plane(new Vector3(0, 1, 0), 0)
    const hit = new Vector3()
    const ndc = new Vector2()
    const raycaster = new Raycaster()
    const pick = (event: MouseEvent) => {
      if ('button' in event && event.button !== 2 && event.type !== 'contextmenu') return
      event.preventDefault()
      const list = roomsRef.current
      if (list.length === 0) return
      const rect = el.getBoundingClientRect()
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const fallback = list.reduce((best, item) => (item.w * item.d > best.w * best.d ? item : best), list[0]!)
      if (!raycaster.ray.intersectPlane(plane, hit)) {
        onWalkRef.current(fallback)
        return
      }
      const x = -hit.x
      const z = hit.z
      const room =
        list.find(
          (item) => x >= item.x / 100 && x <= (item.x + item.w) / 100 && z >= item.y / 100 && z <= (item.y + item.d) / 100,
        ) ?? fallback
      onWalkRef.current(room)
    }
    el.addEventListener('pointerdown', pick, true)
    el.addEventListener('contextmenu', pick, true)
    return () => {
      el.removeEventListener('pointerdown', pick, true)
      el.removeEventListener('contextmenu', pick, true)
    }
  }, [camera, gl])

  return null
}

function furnitureIdAt(object: Object3D | null): string | null {
  let node: Object3D | null = object
  while (node) {
    const id = node.userData?.furnitureId
    if (typeof id === 'string') return id
    node = node.parent
  }
  return null
}

function floorCm(event: PointerEvent, camera: { readonly isCamera?: boolean }, el: HTMLCanvasElement, ndc: Vector2, raycaster: Raycaster, plane: Plane, hit: Vector3) {
  const rect = el.getBoundingClientRect()
  if (rect.width < 1 || rect.height < 1) return null
  ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
  raycaster.setFromCamera(ndc, camera as never)
  if (!raycaster.ray.intersectPlane(plane, hit)) return null
  return { x: -hit.x * 100, y: hit.z * 100 }
}

function FurnitureHold({
  pieces,
  onMove,
  onHeld,
}: {
  pieces: PieceModel[]
  onMove?: (roomId: string, itemId: string, x: number, y: number, seed: Placed) => void
  onHeld: (next: { id: string; localX: number; localY: number } | null) => void
}) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const controls = useThree((state) => state.controls) as { enabled: boolean } | null
  const piecesRef = useRef(pieces)
  const onMoveRef = useRef(onMove)
  const onHeldRef = useRef(onHeld)
  const controlsRef = useRef(controls)
  piecesRef.current = pieces
  onMoveRef.current = onMove
  onHeldRef.current = onHeld
  controlsRef.current = controls

  useEffect(() => {
    const el = gl.domElement
    const ndc = new Vector2()
    const raycaster = new Raycaster()
    const plane = new Plane(new Vector3(0, 1, 0), 0)
    const hit = new Vector3()
    let hold: { id: string; grabX: number; grabY: number; localX: number; localY: number; originX: number; originY: number } | null = null

    const seedOf = (piece: PieceModel, x: number, y: number): Placed => ({
      id: piece.itemId,
      type: piece.type,
      x,
      y,
      w: piece.boxW,
      d: piece.boxD,
      h: piece.hCm,
      rotation: piece.rot,
      nominalWidth: piece.nomW,
      nominalDepth: piece.nomD,
    })
    const pickId = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return null
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const hits = raycaster.intersectObjects(scene.children, true)
      for (const entry of hits) {
        const id = furnitureIdAt(entry.object)
        if (id) return id
      }
      return null
    }
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return
      const id = pickId(event)
      const piece = id ? piecesRef.current.find((item) => item.id === id) : undefined
      const spot = piece ? floorCm(event, camera, el, ndc, raycaster, plane, hit) : null
      if (!piece || !spot) return
      event.preventDefault()
      event.stopImmediatePropagation()
      hold = {
        id: piece.id,
        grabX: spot.x - (piece.roomX + piece.localX),
        grabY: spot.y - (piece.roomY + piece.localY),
        localX: piece.localX,
        localY: piece.localY,
        originX: piece.localX,
        originY: piece.localY,
      }
      if (controlsRef.current) controlsRef.current.enabled = false
      onHeldRef.current({ id: piece.id, localX: piece.localX, localY: piece.localY })
      el.style.cursor = 'grabbing'
      el.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (!hold) {
        el.style.cursor = pickId(event) ? 'grab' : ''
        return
      }
      const piece = piecesRef.current.find((item) => item.id === hold!.id)
      const spot = floorCm(event, camera, el, ndc, raycaster, plane, hit)
      if (!piece || !spot) return
      const localX = Math.max(0, Math.min(piece.roomW - piece.boxW, Math.round(spot.x - piece.roomX - hold.grabX)))
      const localY = Math.max(0, Math.min(piece.roomD - piece.boxD, Math.round(spot.y - piece.roomY - hold.grabY)))
      hold.localX = localX
      hold.localY = localY
      onHeldRef.current({ id: hold.id, localX, localY })
    }
    const end = (event: PointerEvent) => {
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
      if (controlsRef.current) controlsRef.current.enabled = true
      const drop = hold
      hold = null
      el.style.cursor = ''
      onHeldRef.current(null)
      if (!drop || (drop.localX === drop.originX && drop.localY === drop.originY)) return
      const piece = piecesRef.current.find((item) => item.id === drop.id)
      if (!piece) return
      onMoveRef.current?.(piece.roomId, piece.itemId, drop.localX, drop.localY, seedOf(piece, drop.localX, drop.localY))
    }
    const cancelHold = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !hold) return
      hold = null
      if (controlsRef.current) controlsRef.current.enabled = true
      el.style.cursor = ''
      onHeldRef.current(null)
    }
    el.addEventListener('pointerdown', down, true)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
    window.addEventListener('keydown', cancelHold)
    return () => {
      el.style.cursor = ''
      if (controlsRef.current) controlsRef.current.enabled = true
      el.removeEventListener('pointerdown', down, true)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', cancelHold)
    }
  }, [camera, gl, scene])

  return null
}

function UnitFurniture({ item, lifted = false }: { item: PieceModel; lifted?: boolean }) {
  const radius = Math.max(item.w, item.d) / 2.2
  return (
    <group position={[item.x, 0, item.z]} userData={{ furnitureId: item.id }}>
      {lifted && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <circleGeometry args={[radius, 24]} />
          <meshBasicMaterial color="#1c1c1c" opacity={0.2} transparent />
        </mesh>
      )}
      <group position={[0, lifted ? 0.16 : 0, 0]} rotation={[0, (item.rot * Math.PI) / 180, 0]}>
        <FurnitureModel type={item.type} w={item.w} d={item.d} h={item.h} />
      </group>
    </group>
  )
}

function CameraRig({
  width,
  depth,
  resetKey,
}: {
  width: number
  depth: number
  resetKey: string
}) {
  const camera = useThree((state) => state.camera) as OrthographicCamera
  const size = useThree((state) => state.size)
  const controls = useThree((state) => state.controls) as {
    target: { set: (x: number, y: number, z: number) => void }
    update: () => void
  } | null

  useLayoutEffect(() => {
    if (size.height < 20) return
    const frame = requestAnimationFrame(() => {
      const cx = width / 200
      const cz = depth / 200
      const span = Math.max(width, depth) / 100
      const dist = span * 0.82
      camera.position.set(-cx + dist, span * 1.7, cz - dist)
      camera.near = -220
      camera.far = 220
      camera.zoom = Math.min(size.width, size.height) / (span * 1.55)
      camera.updateProjectionMatrix()
      camera.lookAt(-cx, 0.8, cz)
      if (controls) {
        controls.target.set(-cx, 0.8, cz)
        controls.update()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [camera, controls, depth, resetKey, size.height, size.width, width])

  return null
}

export function UnitScene3D({
  plan,
  width,
  depth,
  resetKey,
  walkRoomId = null,
  onWalk,
  onExitWalk,
  onReset,
  placedByRoom,
  sunWay,
  onSunWay,
  onMoveFurniture,
}: {
  plan: UnitPlan
  width: number
  depth: number
  resetKey: string
  walkRoomId?: string | null
  onWalk?: (room: UnitRoom) => void
  onExitWalk?: () => void
  onReset: () => void
  placedByRoom?: Record<string, Placed[]>
  sunWay: SunTime
  onSunWay: (sun: SunTime) => void
  onMoveFurniture?: (roomId: string, itemId: string, x: number, y: number, seed: Placed) => void
}) {
  const pieces = useMemo(() => buildPieces(plan), [plan])
  const spans = useMemo(() => passageSpans(plan.rooms, plan.passages ?? []), [plan])
  const furniture = useMemo(() => plan.rooms.flatMap((room) => {
    const saved = placedByRoom?.[room.id]
    if (saved) return saved.map((item) => placedPiece(room, item))
    const piece = furnitureFor(room)
    return piece ? [piece] : []
  }), [plan, placedByRoom])
  const [held, setHeld] = useState<{ id: string; localX: number; localY: number } | null>(null)
  const shown = useMemo(
    () => (held
      ? furniture.map((item) => {
        if (item.id !== held.id) return item
        return {
          ...item,
          localX: held.localX,
          localY: held.localY,
          x: (item.roomX + held.localX + item.boxW / 2) / 100,
          z: (item.roomY + held.localY + item.boxD / 2) / 100,
        }
      })
      : furniture),
    [furniture, held],
  )
  const span = Math.max(width, depth) / 100
  const cx = width / 200
  const cz = depth / 200
  const windows = useMemo(() => lightsFromUnitRooms(plan.rooms), [plan])
  const roofs = useMemo(() => ceilingsFromRooms(plan.rooms), [plan])
  const walkRoom = walkRoomId ? plan.rooms.find((room) => room.id === walkRoomId) ?? null : null
  const [place, setPlace] = useState('')
  const [pose, setPose] = useState<WalkPose | null>(null)

  useEffect(() => {
    if (!walkRoomId) return
    document.documentElement.classList.add('walk-lock')
    return () => document.documentElement.classList.remove('walk-lock')
  }, [walkRoomId])

  return (
    <figure className={walkRoom ? 'scene walking' : 'scene'}>
      <figcaption>
        {walkRoom ? '둘러보기' : '3D 보기'}
        {walkRoom ? (
          <span className="walk-exit">Esc로 나가기</span>
        ) : (
          <span className="scene-tools">
            <SunControls sun={sunWay} onChange={onSunWay} />
        <button type="button" onClick={onReset}>기본 각도</button>
          </span>
        )}
      </figcaption>
      <div
        className="canvas-wrap"
        onContextMenu={(event) => {
          if (event.defaultPrevented || walkRoom || !onWalk || plan.rooms.length === 0) return
          event.preventDefault()
          onWalk(plan.rooms.find((item) => item.kind === 'living') ?? plan.rooms[0]!)
        }}
      >
        {walkRoom && (
          <WalkMinimap
            rooms={plan.rooms}
            items={furniture.map((item) => ({
              id: item.id,
              x: item.roomX + item.localX,
              y: item.roomY + item.localY,
              w: item.boxW,
              d: item.boxD,
            }))}
            pose={pose}
            bounds={{ minX: 0, minY: 0, maxX: width, maxY: depth }}
            place={place || walkRoom.name}
          />
        )}
        {walkRoom && <span className="walk-cross" aria-hidden="true" />}
        {walkRoom ? (
          <Canvas key="walk" orthographic={false} shadows gl={{ antialias: true, toneMapping: NoToneMapping }} dpr={[1, 1.75]} camera={{ fov: 68, near: 0.08, far: 220, position: [-cx, EYE, cz] }}>
            <group scale={[-1, 1, 1]}>
            <Outdoors cx={cx} cz={cz} span={span} sun={sunWay} lotW={width / 100} lotD={depth / 100} wide />
            <Daylight cx={cx} cz={cz} span={span} sun={sunWay} windows={windows} ceilings={roofs} />
            {plan.rooms.map((room) => (
              <KindFloor key={room.id} room={room} />
            ))}
            {pieces.map((piece) => (
              <WallPiece key={`${piece.axis}-${piece.fixed}-${piece.from}`} piece={piece} />
            ))}
            {shown.map((item) => (
              <UnitFurniture key={item.id} item={item} />
            ))}
            </group>
            <Walker
              key={`${walkRoom.id}-${walkRoom.x}-${walkRoom.y}-${walkRoom.w}-${walkRoom.d}`}
              room={walkRoom}
              rooms={plan.rooms}
              furniture={furniture}
              spans={spans}
              onExit={() => onExitWalk?.()}
              onPlace={setPlace}
              onPose={setPose}
            />
          </Canvas>
        ) : (
        <Canvas key="overview" orthographic shadows gl={{ antialias: true, toneMapping: NoToneMapping }} dpr={[1, 1.75]}>
          <group scale={[-1, 1, 1]}>
          <Outdoors cx={cx} cz={cz} span={span} sun={sunWay} lotW={width / 100} lotD={depth / 100} />
          <Daylight cx={cx} cz={cz} span={span} sun={sunWay} windows={windows} />
          {plan.rooms.map((room) => (
            <KindFloor key={room.id} room={room} />
          ))}
          {pieces.map((piece) => (
            <WallPiece key={`${piece.axis}-${piece.fixed}-${piece.from}`} piece={piece} />
          ))}
          {shown.map((item) => (
            <UnitFurniture key={item.id} item={item} lifted={held?.id === item.id} />
          ))}
          </group>
          <OrbitControls makeDefault enabled={!held} enablePan={false} enableDamping dampingFactor={0.12} minPolarAngle={0.18} maxPolarAngle={Math.PI / 2.05} />
          <FurnitureHold pieces={furniture} onMove={onMoveFurniture} onHeld={setHeld} />
          {onWalk && <WalkClick rooms={plan.rooms} onWalk={onWalk} />}
          <CameraRig width={width} depth={depth} resetKey={resetKey} />
        </Canvas>
        )}
      </div>
      <p className="hint">{walkRoom ? 'Esc를 누르기 전에는 마우스가 시선만 움직입니다. WASD 또는 방향키로 걷습니다.' : '가구를 잡아 옮기고, 빈곳을 드래그하면 회전합니다. 우클릭하면 그 방 안을 걸어 다닙니다. 휠로 확대합니다.'}</p>
    </figure>
  )
}
