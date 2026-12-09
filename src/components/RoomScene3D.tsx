import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { DoubleSide, NoToneMapping, Path, Plane, Raycaster, Shape, Vector2, Vector3, type Object3D, type OrthographicCamera } from 'three'
import type { Opening, Placed, Room } from '../types.ts'
import { isInside } from '../layout/geometry.ts'
import { boundsOf, edgeOf, nearestEdgePoint, pointInRoom, signedArea } from '../layout/polygon.ts'
import { lightsFromOpenings, type SunTime } from '../layout/sunlight.ts'
import { Daylight } from './Daylight.tsx'
import { Outdoors } from './Outdoors.tsx'
import { DoorModel, FurnitureModel } from './Furniture3D.tsx'
import { GLASS, SKIRT, WALL_PAINT, woodFloorMap } from './sceneMaterials.ts'
import { SunControls } from './SunControls.tsx'
import { poseMoved, WalkMinimap, type WalkPose } from './WalkMinimap.tsx'

type SceneProps = {
  room: Room
  openings: Opening[]
  placed: Placed[]
  resetKey: number
  onReset: () => void
  sunWay: SunTime
  onSunWay: (sun: SunTime) => void
  onMoveFurniture?: (id: string, x: number, y: number) => void
}

const WALL = WALL_PAINT
const FRAME = '#ebe6dc'
const THICK = 12
const BODY = 20
const EYE = 1.55

export function RoomScene3D({ room, openings, placed, resetKey, onReset, sunWay, onSunWay, onMoveFurniture }: SceneProps) {
  const box = boundsOf(room.outline)
  const span = Math.max(box.width, box.depth) / 100
  const cx = (box.minX + box.maxX) / 200
  const cz = (box.minY + box.maxY) / 200
  const windows = useMemo(() => lightsFromOpenings(room, openings), [openings, room])
  const roofs = useMemo(
    () => [{ x: cx, z: cz, w: box.width / 100, d: box.depth / 100, height: room.height / 100 }],
    [box.depth, box.width, cx, cz, room.height],
  )
  const [walking, setWalking] = useState(false)
  const [pose, setPose] = useState<WalkPose | null>(null)
  const [held, setHeld] = useState<{ id: string; x: number; y: number } | null>(null)
  const walkingRef = useRef(false)
  const shown = useMemo(
    () => (held ? placed.map((item) => (item.id === held.id ? { ...item, x: held.x, y: held.y } : item)) : placed),
    [held, placed],
  )
  const lockedOnce = useRef(false)
  const leaveWalk = () => {
    walkingRef.current = false
    lockedOnce.current = false
    setWalking(false)
    if (document.pointerLockElement) document.exitPointerLock()
  }
  const beginWalk = () => {
    walkingRef.current = true
    lockedOnce.current = false
    setWalking(true)
    const target = document.documentElement
    void Promise.resolve(target.requestPointerLock?.() as void | Promise<void>).catch(() => {})
  }
  useEffect(() => {
    if (!walking) return
    document.documentElement.classList.add('walk-lock')
    const onLock = () => {
      if (!walkingRef.current) return
      if (document.pointerLockElement) {
        lockedOnce.current = true
        return
      }
      if (lockedOnce.current) leaveWalk()
    }
    document.addEventListener('pointerlockchange', onLock)
    return () => {
      document.documentElement.classList.remove('walk-lock')
      document.removeEventListener('pointerlockchange', onLock)
    }
  }, [walking])
  const world = (
    <group scale={[-1, 1, 1]}>
      <Outdoors cx={cx} cz={cz} span={span} sun={sunWay} lotW={box.width / 100} lotD={box.depth / 100} wide={walking} />
      <Daylight cx={cx} cz={cz} span={span} sun={sunWay} windows={windows} ceilings={walking ? roofs : []} />
      <Floor room={room} />
      <Walls room={room} openings={openings} />
      {shown.map((item) => (
        <FurniturePiece key={item.id} item={item} lifted={held?.id === item.id} />
      ))}
    </group>
  )
  return (
    <figure className={walking ? 'scene walking' : 'scene'}>
      <figcaption>
        {walking ? '둘러보기' : '3D 보기'}
        {walking ? (
          <span className="walk-exit">Esc로 나가기</span>
        ) : (
          <span className="scene-tools">
            <SunControls sun={sunWay} onChange={onSunWay} />
            <button type="button" onClick={onReset}>기본 각도</button>
          </span>
        )}
      </figcaption>
      <div className="canvas-wrap">
        {walking && (
          <WalkMinimap
            outline={room.outline}
            items={placed}
            pose={pose}
            bounds={box}
            place="방 안"
          />
        )}
        {walking && <span className="walk-cross" aria-hidden="true" />}
        {walking ? (
          <Canvas key="walk" orthographic={false} shadows gl={{ antialias: true, toneMapping: NoToneMapping }} dpr={[1, 1.75]} camera={{ fov: 68, near: 0.08, far: 220, position: [-cx, EYE, cz] }}>
            {world}
            <RoomWalker room={room} placed={placed} onExit={leaveWalk} onPose={setPose} />
          </Canvas>
        ) : (
          <Canvas orthographic shadows gl={{ antialias: true, toneMapping: NoToneMapping }} dpr={[1, 1.75]}>
            {world}
            <OrbitControls makeDefault enabled={!held} enablePan={false} enableDamping dampingFactor={0.12} minPolarAngle={0.18} maxPolarAngle={Math.PI / 2.05} />
            <OverviewPointer room={room} placed={placed} onWalk={beginWalk} onMove={onMoveFurniture} onHeld={setHeld} />
            <CameraRig room={room} resetKey={resetKey} />
          </Canvas>
        )}
      </div>
      <p className="hint">{walking ? 'Esc를 누르기 전에는 마우스가 시선만 움직입니다. WASD 또는 방향키로 걷습니다.' : '가구를 잡아 옮기고, 빈곳을 드래그하면 회전합니다. 우클릭하면 방 안을 걸어 다닙니다. 휠로 확대합니다.'}</p>
    </figure>
  )
}

function Floor({ room }: { room: Room }) {
  const box = boundsOf(room.outline)
  const map = useMemo(() => woodFloorMap(box.width / 70, box.depth / 16), [box.depth, box.width])
  const shape = useMemo(() => {
    const next = new Shape()
    const outline = signedArea(room.outline) >= 0 ? room.outline : [...room.outline].reverse()
    outline.forEach((point, index) => {
      const x = point.x / 100
      const y = -point.y / 100
      if (index === 0) next.moveTo(x, y)
      else next.lineTo(x, y)
    })
    next.closePath()
    for (const hole of room.holes ?? []) {
      const ring = signedArea(hole) <= 0 ? hole : [...hole].reverse()
      const path = new Path()
      ring.forEach((point, index) => {
        const x = point.x / 100
        const y = -point.y / 100
        if (index === 0) path.moveTo(x, y)
        else path.lineTo(x, y)
      })
      path.closePath()
      next.holes.push(path)
    }
    return next
  }, [room.outline, room.holes])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial map={map} roughness={0.78} side={DoubleSide} />
      </mesh>
    </group>
  )
}

function CameraRig({ room, resetKey }: { room: Room; resetKey: number }) {
  const camera = useThree((state) => state.camera) as OrthographicCamera
  const size = useThree((state) => state.size)
  const controls = useThree((state) => state.controls) as {
    target: { set: (x: number, y: number, z: number) => void }
    update: () => void
  } | null
  const box = boundsOf(room.outline)

  useLayoutEffect(() => {
    if (size.height < 20) return
    const frame = requestAnimationFrame(() => {
      const cx = -(box.minX + box.maxX) / 200
      const cy = room.height / 500
      const cz = (box.minY + box.maxY) / 200
      const span = Math.max(box.width, box.depth) / 100
      const dist = span * 0.78
      camera.position.set(cx + dist, span * 1.85, cz - dist)
      camera.near = -220
      camera.far = 220
      camera.zoom = Math.min(size.width, size.height) / (span * 1.72)
      camera.updateProjectionMatrix()
      camera.lookAt(cx, cy, cz)
      if (controls) {
        controls.target.set(cx, cy, cz)
        controls.update()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [box.depth, box.maxX, box.maxY, box.minX, box.minY, box.width, camera, controls, resetKey, room.height, size.height, size.width])

  return null
}

function roomStand(x: number, y: number, room: Room, placed: Placed[]): boolean {
  if (!pointInRoom({ x, y }, room.outline, room.holes ?? [])) return false
  const rings = [room.outline, ...(room.holes ?? [])]
  if (rings.some((ring) => (nearestEdgePoint(ring, { x, y })?.distance ?? Infinity) < BODY)) return false
  return !placed.some((item) => x > item.x - 8 && x < item.x + item.w + 8 && y > item.y - 8 && y < item.y + item.d + 8)
}

function roomStart(room: Room, placed: Placed[]): { x: number; y: number } {
  const box = boundsOf(room.outline)
  for (let iy = 1; iy <= 6; iy++) {
    for (let ix = 1; ix <= 6; ix++) {
      const x = box.minX + (box.width * ix) / 7
      const y = box.minY + (box.depth * iy) / 7
      if (roomStand(x, y, room, placed)) return { x, y }
    }
  }
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
}

function RoomWalker({ room, placed, onExit, onPose }: { room: Room; placed: Placed[]; onExit: () => void; onPose: (pose: WalkPose) => void }) {
  const camera = useThree((state) => state.camera)
  const keys = useRef(new Set<string>())
  const look = useRef({ yaw: 0, pitch: 0 })
  const pos = useRef({ x: 0, y: 0 })
  const lastPose = useRef<WalkPose | null>(null)
  const onPoseRef = useRef(onPose)
  onPoseRef.current = onPose

  useLayoutEffect(() => {
    const start = roomStart(room, placed)
    pos.current = start
    const box = boundsOf(room.outline)
    const cx = (box.minX + box.maxX) / 2
    const cz = (box.minY + box.maxY) / 2
    look.current.yaw = Math.atan2(cx - start.x, cz - start.y)
    look.current.pitch = 0
    camera.position.set(-start.x / 100, EYE, start.y / 100)
    camera.lookAt(-cx / 100, EYE, cz / 100)
    const startPose = { x: start.x, y: start.y, yaw: look.current.yaw }
    lastPose.current = startPose
    onPoseRef.current(startPose)
  }, [camera, placed, room])

  useEffect(() => {
    const typing = (event: Event) => {
      const target = event.target
      return target instanceof HTMLElement && Boolean(target.closest('input, textarea, select'))
    }
    const down = (event: KeyboardEvent) => {
      if (typing(event)) return
      keys.current.add(event.key.toLowerCase())
      if (event.key.startsWith('Arrow')) event.preventDefault()
      if (event.key === 'Escape') onExit()
    }
    const up = (event: KeyboardEvent) => {
      keys.current.delete(event.key.toLowerCase())
    }
    const turn = (dx: number, dy: number) => {
      if (!dx && !dy) return
      look.current.yaw += dx * 0.0022
      look.current.pitch = Math.max(-0.9, Math.min(0.9, look.current.pitch - dy * 0.002))
    }
    const onMouseMove = (event: MouseEvent) => turn(event.movementX, event.movementY)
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
      const step = 155 * Math.min(delta, 0.05)
      const nx = pos.current.x + (mx / length) * step
      const ny = pos.current.y + (mz / length) * step
      if (roomStand(nx, pos.current.y, room, placed)) pos.current.x = nx
      if (roomStand(pos.current.x, ny, room, placed)) pos.current.y = ny
    }
    const { x, y } = pos.current
    camera.position.set(-x / 100, EYE, y / 100)
    camera.lookAt(-x / 100 - Math.sin(yaw), EYE + look.current.pitch, y / 100 + Math.cos(yaw))
    const nextPose = { x, y, yaw }
    if (poseMoved(lastPose.current, nextPose)) {
      lastPose.current = nextPose
      onPoseRef.current(nextPose)
    }
  })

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

function furnitureIdAt(object: Object3D | null): string | null {
  let node: Object3D | null = object
  while (node) {
    const id = node.userData?.furnitureId
    if (typeof id === 'string') return id
    node = node.parent
  }
  return null
}

function OverviewPointer({
  room,
  placed,
  onWalk,
  onMove,
  onHeld,
}: {
  room: Room
  placed: Placed[]
  onWalk: () => void
  onMove?: (id: string, x: number, y: number) => void
  onHeld: (next: { id: string; x: number; y: number } | null) => void
}) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  const controls = useThree((state) => state.controls) as { enabled: boolean } | null
  const onWalkRef = useRef(onWalk)
  const onMoveRef = useRef(onMove)
  const onHeldRef = useRef(onHeld)
  const roomRef = useRef(room)
  const placedRef = useRef(placed)
  const controlsRef = useRef(controls)
  onWalkRef.current = onWalk
  onMoveRef.current = onMove
  onHeldRef.current = onHeld
  roomRef.current = room
  placedRef.current = placed
  controlsRef.current = controls

  useEffect(() => {
    const el = gl.domElement
    const ndc = new Vector2()
    const raycaster = new Raycaster()
    const plane = new Plane(new Vector3(0, 1, 0), 0)
    const hit = new Vector3()
    let hold: { id: string; grabX: number; grabY: number; x: number; y: number; originX: number; originY: number } | null = null

    const enter = () => {
      onWalkRef.current()
      void Promise.resolve(document.documentElement.requestPointerLock?.() as void | Promise<void>).catch(() => {})
    }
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
      if (event.button === 2) {
        event.preventDefault()
        enter()
        return
      }
      if (event.button !== 0) return
      const id = pickId(event)
      const item = id ? placedRef.current.find((piece) => piece.id === id) : undefined
      const spot = item ? floorCm(event, camera, el, ndc, raycaster, plane, hit) : null
      if (!item || !spot) return
      event.preventDefault()
      event.stopImmediatePropagation()
      hold = {
        id: item.id,
        grabX: spot.x - item.x,
        grabY: spot.y - item.y,
        x: item.x,
        y: item.y,
        originX: item.x,
        originY: item.y,
      }
      if (controlsRef.current) controlsRef.current.enabled = false
      onHeldRef.current({ id: item.id, x: item.x, y: item.y })
      el.style.cursor = 'grabbing'
      el.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (!hold) {
        el.style.cursor = pickId(event) ? 'grab' : ''
        return
      }
      const item = placedRef.current.find((piece) => piece.id === hold!.id)
      const spot = floorCm(event, camera, el, ndc, raycaster, plane, hit)
      if (!item || !spot) return
      const next = { ...item, x: Math.round(spot.x - hold.grabX), y: Math.round(spot.y - hold.grabY) }
      if (!isInside(next, roomRef.current)) return
      hold.x = next.x
      hold.y = next.y
      onHeldRef.current({ id: hold.id, x: next.x, y: next.y })
    }
    const end = (event: PointerEvent) => {
      if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
      if (controlsRef.current) controlsRef.current.enabled = true
      const drop = hold
      hold = null
      el.style.cursor = ''
      onHeldRef.current(null)
      if (drop && (drop.x !== drop.originX || drop.y !== drop.originY)) onMoveRef.current?.(drop.id, drop.x, drop.y)
    }
    const cancelHold = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !hold) return
      hold = null
      if (controlsRef.current) controlsRef.current.enabled = true
      el.style.cursor = ''
      onHeldRef.current(null)
    }
    const menu = (event: Event) => {
      event.preventDefault()
      enter()
    }
    el.addEventListener('pointerdown', down, true)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
    el.addEventListener('contextmenu', menu)
    window.addEventListener('keydown', cancelHold)
    return () => {
      el.style.cursor = ''
      if (controlsRef.current) controlsRef.current.enabled = true
      el.removeEventListener('pointerdown', down, true)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
      el.removeEventListener('contextmenu', menu)
      window.removeEventListener('keydown', cancelHold)
    }
  }, [camera, gl, scene])

  return null
}

function Walls({ room, openings }: { room: Room; openings: Opening[] }) {
  const ccw = signedArea(room.outline) >= 0
  let base = room.outline.length
  return (
    <group>
      {room.outline.map((_, index) => (
        <EdgeWall key={index} room={room} edgeIndex={index} openings={openings.filter((opening) => opening.edge === index)} ccw={ccw} />
      ))}
      {(room.holes ?? []).map((hole, holeIndex) => {
        const holeCcw = signedArea(hole) >= 0
        const start = base
        base += hole.length
        return hole.map((_, index) => {
          const edgeIndex = start + index
          return (
            <EdgeWall
              key={`hole-${holeIndex}-${index}`}
              room={room}
              edgeIndex={edgeIndex}
              openings={openings.filter((opening) => opening.edge === edgeIndex)}
              ccw={!holeCcw}
            />
          )
        })
      })}
    </group>
  )
}

type LocalBox = {
  key: string
  x0: number
  y0: number
  z0: number
  x1: number
  y1: number
  z1: number
  color: string
  glass?: boolean
}

function EdgeWall({
  room,
  edgeIndex,
  openings,
  ccw,
}: {
  room: Room
  edgeIndex: number
  openings: Opening[]
  ccw: boolean
}) {
  const edge = edgeOf(room, edgeIndex)
  if (!edge || edge.length < 1) return null
  const angle = Math.atan2(edge.dy, edge.dx)
  const boxes = buildEdgeBoxes(room, edge.length, openings, ccw, `e${edgeIndex}`)
  const z0 = ccw ? -THICK : 0
  const z1 = ccw ? 0 : THICK
  return (
    <group position={[edge.a.x / 100, 0, edge.a.y / 100]} rotation={[0, -angle, 0]}>
      {boxes.map((box) => (
        <mesh
          key={box.key}
          position={[((box.x0 + box.x1) / 2) / 100, ((box.y0 + box.y1) / 2) / 100, ((box.z0 + box.z1) / 2) / 100]}
          castShadow={!box.glass}
          receiveShadow
        >
          <boxGeometry args={[(box.x1 - box.x0) / 100, (box.y1 - box.y0) / 100, (box.z1 - box.z0) / 100]} />
          <meshStandardMaterial
            color={box.glass ? GLASS : box.color}
            transparent={Boolean(box.glass)}
            opacity={box.glass ? 0.28 : 1}
            roughness={box.glass ? 0.04 : 0.88}
            metalness={box.glass ? 0.12 : 0}
          />
        </mesh>
      ))}
      <mesh position={[edge.length / 200, 0.04, ((z0 + z1) / 2) / 100]} receiveShadow>
        <boxGeometry args={[edge.length / 100, 0.08, THICK / 100 + 0.02]} />
        <meshStandardMaterial color={SKIRT} roughness={0.62} />
      </mesh>
      {openings.filter((opening) => opening.kind === 'door').map((door) => (
        <group key={door.id} position={[door.offset / 100, 0, 0]} rotation={[0, ccw ? -0.55 : 0.55, 0]}>
          <group position={[door.width / 200, 0, 0.02]}>
            <DoorModel width={door.width / 100} height={Math.min(200, room.height) / 100} />
          </group>
        </group>
      ))}
    </group>
  )
}

function buildEdgeBoxes(room: Room, length: number, openings: Opening[], ccw: boolean, prefix: string): LocalBox[] {
  const boxes: LocalBox[] = []
  const z0 = ccw ? -THICK : 0
  const z1 = ccw ? 0 : THICK
  const holes = openings
    .map((opening) => ({
      start: opening.offset,
      end: opening.offset + opening.width,
      bottom: opening.kind === 'door' ? 0 : opening.sill,
      top: opening.kind === 'door' ? Math.min(200, room.height) : Math.min(room.height, opening.sill + opening.height),
      kind: opening.kind,
    }))
    .filter((gap) => gap.end > gap.start)
    .sort((a, b) => a.start - b.start)
  let cursor = 0
  holes.forEach((gap, index) => {
    addLocal(boxes, `${prefix}-pier-${index}`, cursor, 0, z0, gap.start, room.height, z1, WALL)
    if (gap.bottom > 0.4) addLocal(boxes, `${prefix}-sill-${index}`, gap.start, 0, z0, gap.end, gap.bottom, z1, WALL)
    if (room.height - gap.top > 0.4) addLocal(boxes, `${prefix}-head-${index}`, gap.start, gap.top, z0, gap.end, room.height, z1, WALL)
    if (gap.kind === 'window') addWindow(boxes, `${prefix}-win-${index}`, gap, z0, z1)
    cursor = gap.end
  })
  addLocal(boxes, `${prefix}-end`, cursor, 0, z0, length, room.height, z1, WALL)
  return boxes
}

function addWindow(
  out: LocalBox[],
  key: string,
  gap: { start: number; end: number; bottom: number; top: number },
  z0: number,
  z1: number,
) {
  const inset = 3.5
  const mid = (z0 + z1) / 2
  const bar = (part: string, x0: number, y0: number, x1: number, y1: number) => {
    addLocal(out, `${key}-${part}`, x0, y0, mid - 2, x1, y1, mid + 2, FRAME)
  }
  bar('left', gap.start, gap.bottom, gap.start + inset, gap.top)
  bar('right', gap.end - inset, gap.bottom, gap.end, gap.top)
  bar('bottom', gap.start + inset, gap.bottom, gap.end - inset, gap.bottom + inset)
  bar('top', gap.start + inset, gap.top - inset, gap.end - inset, gap.top)
  const center = (gap.start + gap.end) / 2
  bar('mullion', center - 1.1, gap.bottom + inset, center + 1.1, gap.top - inset)
  addLocal(out, `${key}-glass`, gap.start + inset, gap.bottom + inset, mid - 0.8, gap.end - inset, gap.top - inset, mid + 0.8, GLASS, true)
  addLocal(out, `${key}-sill`, gap.start - 1, gap.bottom - 3, Math.min(z0, z1) - 6, gap.end + 1, gap.bottom + 1, Math.max(z0, z1) + 8, SKIRT)
}

function addLocal(
  out: LocalBox[],
  key: string,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  color: string,
  glass = false,
) {
  if (x1 - x0 < 0.3 || y1 - y0 < 0.3 || Math.abs(z1 - z0) < 0.3) return
  out.push({ key, x0, y0, z0, x1, y1, z1, color, glass })
}

function FurniturePiece({ item, lifted = false }: { item: Placed; lifted?: boolean }) {
  const radius = Math.max(item.nominalWidth, item.nominalDepth) / 220
  return (
    <group position={[(item.x + item.w / 2) / 100, 0, (item.y + item.d / 2) / 100]} userData={{ furnitureId: item.id }}>
      {lifted && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
          <circleGeometry args={[radius, 24]} />
          <meshBasicMaterial color="#1c1c1c" opacity={0.2} transparent />
        </mesh>
      )}
      <group position={[0, lifted ? 0.16 : 0, 0]} rotation={[0, (item.rotation * Math.PI) / 180, 0]}>
        <FurnitureModel type={item.type} w={item.nominalWidth / 100} d={item.nominalDepth / 100} h={item.h / 100} />
      </group>
    </group>
  )
}
