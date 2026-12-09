import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { formatMm } from '../layout/dimensions.ts'
import { furnitureQuad } from '../layout/geometry.ts'
import { isPictureWindow } from '../layout/pictureWindow.ts'
import { doorSwingPoints, isSlidingLeaf, joinMinSpan, livingCorridorPair, neighborOnSegment, neighborsAcrossDoor, passageSpans, roomBoxFits, roomDoors, roomFits, roomWindows, settleRoom, wallLinks, wallSegments, type UnitOpening, type UnitPlan, type UnitRoom, type UnitRoomKind } from '../layout/unitPlan.ts'
import type { FurnitureType, Placed, Wall } from '../types.ts'
import { FURNITURE_LABEL } from '../types.ts'
import { DEFAULT_SUN, sunAzimuth, sunBands, sunBearingLabel, type SunTime } from '../layout/sunlight.ts'
import { DimValue, DoorSwing, SlidingDoor, WindowStroke } from './planMarks.tsx'
import { usePlanZoom } from './usePlanZoom.ts'
import type { SectionCut } from '../layout/cad/sectionTypes.ts'

const FURNITURE_FILL: Record<FurnitureType, string> = {
  bed: '#e6e1d6',
  desk: '#e2c48f',
  chair: '#d7b07a',
  sofa: '#d7dbd6',
  table: '#edd8b6',
  wardrobe: '#f6f3ec',
  bookshelf: '#c9a36b',
  dresser: '#f0e4d0',
  tvStand: '#d9c7a6',
  nightstand: '#f7f4ee',
  shower: '#d5e6ee',
  bathtub: '#e7f1f4',
  sink: '#dfe8ee',
  toilet: '#f4f7f8',
  shoeCabinet: '#efe6d6',
}

const FILL: Record<UnitRoomKind, string> = {
  bedroom: '#e6dcc8',
  bathroom: '#d5ddd6',
  living: '#e4e7d4',
  entrance: '#ead9be',
  corridor: '#f3efe6',
  kitchen: '#ead7c2',
  utility: '#e4d8c6',
  dress: '#ddd4c6',
  balcony: '#d7e4ee',
  refuge: '#d9dce3',
}

const CUT_H = ['#c45c26', '#ea580c', '#b45309', '#9a3412']
const CUT_V = ['#1d4ed8', '#2563eb', '#1e40af', '#4338ca']

function cutMarkInk(item: SectionCut): string {
  const seed = [...item.mark].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  const palette = item.axis === 'h' ? CUT_H : CUT_V
  return palette[seed % palette.length]!
}

type OpeningKind = 'door' | 'window'
type NodeEnd = 'start' | 'end' | 'slide'

type Drag = {
  room: UnitRoom
  kind: OpeningKind
  end: NodeEnd
  opening: UnitOpening
  slot: number
  grab: number
  clientX: number
  clientY: number
  moved: boolean
}

type RoomDrag = {
  id: string
  grabX: number
  grabY: number
  originX: number
  originY: number
  x: number
  y: number
  valid: boolean
  moved: boolean
  clientX: number
  clientY: number
}

const RESIZE_EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const
type ResizeEdge = (typeof RESIZE_EDGES)[number]

type ResizeDrag = {
  id: string
  edge: ResizeEdge
  originX: number
  originY: number
  originW: number
  originD: number
  x: number
  y: number
  w: number
  d: number
  valid: boolean
  moved: boolean
  clientX: number
  clientY: number
}

export function UnitPlan2D({
  plan,
  width,
  depth,
  selectedId,
  onSelect,
  onRename,
  onAddSpace,
  onOpening,
  onMoveRoom,
  onResizeRoom,
  onResizeSpan,
  onWalk,
  onDelete,
  onOpenDoor,
  onDoorSwing,
  onDoorLeaf,
  onAddDoor,
  onRemoveDoor,
  onToggleWall,
  onSplit,
  onRemoveWindow,
  onAddWindow,
  onFurnish,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onPictureWindow,
  furnitureByRoom,
  sunWay = DEFAULT_SUN,
  cuts = [],
  activeCutId = null,
  cutTool = false,
  onPlaceCut,
  onToggleCutTool,
}: {
  plan: UnitPlan
  width: number
  depth: number
  selectedId: string | null
  onSelect: (room: UnitRoom) => void
  onRename: (roomId: string, name: string) => void
  onAddSpace?: (kind: UnitRoomKind, x: number, y: number) => void
  onOpening: (roomId: string, kind: OpeningKind, opening: UnitOpening, slot?: number) => void
  onMoveRoom?: (roomId: string, x: number, y: number) => void
  onResizeRoom?: (roomId: string, x: number, y: number, width: number, depth: number) => boolean | void
  onResizeSpan?: (axis: 'x' | 'y', start: number, end: number, length: number) => boolean | void
  onWalk?: (room: UnitRoom) => void
  onDelete?: (roomId: string) => void
  onOpenDoor?: (roomId: string) => void
  onDoorSwing?: (roomId: string, part: 'hinge' | 'side') => void
  onDoorLeaf?: (roomId: string, index: number) => void
  onAddDoor?: (roomId: string, place?: { wall: Wall; at: number }) => void
  onRemoveDoor?: (roomId: string, index: number) => void
  onToggleWall?: (roomId: string, neighborId: string, open: boolean) => void
  onSplit?: (roomId: string) => void
  onRemoveWindow?: (roomId: string) => void
  onAddWindow?: (roomId: string) => void
  onFurnish?: (room: UnitRoom) => void
  onUndo?: () => void
  onRedo?: () => void
  canUndo?: boolean
  canRedo?: boolean
  onPictureWindow?: (roomId: string) => void
  furnitureByRoom?: Record<string, Placed[]>
  sunWay?: SunTime
  cuts?: SectionCut[]
  activeCutId?: string | null
  cutTool?: boolean
  onPlaceCut?: (cut: Omit<SectionCut, 'id'>) => void
  onToggleCutTool?: () => void
}) {
  const dragRef = useRef<Drag | null>(null)
  const roomDragRef = useRef<RoomDrag | null>(null)
  const resizeRef = useRef<ResizeDrag | null>(null)
  const cutStartRef = useRef<{ x: number; y: number } | null>(null)
  const skipOpeningClick = useRef(false)
  const overPlanRef = useRef(false)
  const hoverCmRef = useRef<{ x: number; y: number } | null>(null)
  const [roomDrag, setRoomDrag] = useState<RoomDrag | null>(null)
  const [resize, setResize] = useState<ResizeDrag | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null)
  const [sizeEdit, setSizeEdit] = useState<{ id: string; name: string; width: string; depth: string; error: string | null; left: number; top: number; point: { x: number; y: number } | null } | null>(null)
  const [wallMenu, setWallMenu] = useState<{ roomId: string; neighborId: string | null; name: string; wall: Wall; at: number; left: number; top: number } | null>(null)
  const [windowMenu, setWindowMenu] = useState<{ roomId: string; left: number; top: number } | null>(null)
  const [doorMenu, setDoorMenu] = useState<{ roomId: string; index: number; left: number; top: number } | null>(null)
  const [blankMenu, setBlankMenu] = useState<{ x: number; y: number; left: number; top: number } | null>(null)
  const padLeft = 196
  const padRight = 28
  const padTop = 56
  const padBottom = 196
  const maxW = 760
  const maxH = 560
  const shown = plan.rooms.map((room) => {
    if (resize?.id === room.id) return fitDrawnOpenings({ ...room, x: resize.x, y: resize.y, w: resize.w, d: resize.d })
    if (roomDrag?.id === room.id) return { ...room, x: roomDrag.x, y: roomDrag.y }
    return room
  })
  const lifted = resize?.id ?? roomDrag?.id
  const ordered = [...shown].sort((a, b) => Number(a.id === lifted) - Number(b.id === lifted))
  const scale = width > 0 && depth > 0 ? Math.min((maxW - padLeft - padRight) / width, (maxH - padTop - padBottom) / depth) : 1
  const viewW = width * scale + padLeft + padRight
  const viewH = depth * scale + padTop + padBottom
  const { svgRef, viewBox, zoom, zoomBy } = usePlanZoom(viewW, viewH)
  const spans = passageSpans(shown, plan.passages ?? [])
  const editedRoom = sizeEdit ? plan.rooms.find((room) => room.id === sizeEdit.id) ?? null : null
  const canOpenDoor = editedRoom ? neighborsAcrossDoor(plan.rooms, editedRoom).length > 0 : false
  const links = editedRoom ? wallLinks(plan.rooms, plan.passages ?? [], editedRoom) : []
  const covered = plan.rooms.reduce((sum, room) => sum + room.w * room.d, 0)
  const filled = width > 0 && depth > 0 && Math.abs(covered - width * depth) < 2
  const X = (x: number) => padLeft + x * scale
  const Y = (y: number) => padTop + (depth - y) * scale

  useEffect(() => {
    if (!sizeEdit && !wallMenu && !windowMenu && !doorMenu && !blankMenu) return
    const close = (event: PointerEvent) => {
      if (event.button === 2) return
      const target = event.target
      if (target instanceof Element && target.closest('.room-size, .wall-menu')) return
      setSizeEdit(null)
      setWallMenu(null)
      setWindowMenu(null)
      setDoorMenu(null)
      setBlankMenu(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSizeEdit(null)
        setWallMenu(null)
        setWindowMenu(null)
        setDoorMenu(null)
        setBlankMenu(null)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [sizeEdit, wallMenu, windowMenu, doorMenu, blankMenu])

  useEffect(() => {
    if (!onPlaceCut) return
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (dragRef.current || resizeRef.current || roomDragRef.current || cutStartRef.current) return
      const target = event.target
      if (target instanceof HTMLElement && (target.closest('input, textarea, select') || target.isContentEditable)) return
      const axis = event.code === 'KeyH' || event.key.toLowerCase() === 'h'
        ? 'h' as const
        : event.code === 'KeyV' || event.key.toLowerCase() === 'v'
          ? 'v' as const
          : null
      if (!axis) return
      if (!overPlanRef.current || !hoverCmRef.current) return
      event.preventDefault()
      const at = axis === 'h' ? hoverCmRef.current.y : hoverCmRef.current.x
      onPlaceCut({ mark: axis === 'h' ? 'A' : 'B', axis, at, look: 1 })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onPlaceCut])

  const openSizeEdit = (event: ReactMouseEvent<SVGGElement>, room: UnitRoom) => {
    event.preventDefault()
    event.stopPropagation()
    const host = event.currentTarget.ownerSVGElement?.closest('.plan')
    const bounds = host?.getBoundingClientRect()
    const left = bounds ? Math.max(8, Math.min(event.clientX - bounds.left, bounds.width - 144)) : 8
    const top = bounds ? Math.max(8, Math.min(event.clientY - bounds.top, Math.max(8, bounds.height - 360))) : 8
    onSelect(room)
    setWallMenu(null)
    setWindowMenu(null)
    setDoorMenu(null)
    setBlankMenu(null)
    const point = svgRef.current ? clientToCm(svgRef.current, event.clientX, event.clientY, padLeft, padTop, scale, depth) : null
    setSizeEdit({ id: room.id, name: room.name, width: String(Math.round(room.w * 10)), depth: String(Math.round(room.d * 10)), error: null, left, top, point })
  }

  const menuPoint = (event: ReactMouseEvent<SVGElement>) => {
    const host = event.currentTarget.ownerSVGElement?.closest('.plan')
    const bounds = host?.getBoundingClientRect()
    const left = bounds ? Math.max(8, Math.min(event.clientX - bounds.left, bounds.width - 144)) : 8
    const top = bounds ? Math.max(8, Math.min(event.clientY - bounds.top, Math.max(8, bounds.height - 80))) : 8
    return { left, top }
  }

  const currentCut = cuts.find((cut) => cut.id === activeCutId) ?? cuts[0] ?? null

  const beginCut = (event: ReactPointerEvent) => {
    if (dragRef.current) return false
    const target = event.target
    if (target instanceof Element && target.closest('.opening-node, .plan-opening')) return false
    if (!cutTool || event.button !== 0) return false
    const svg = svgRef.current
    if (!svg) return false
    const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth)
    if (!point) return false
    event.preventDefault()
    event.stopPropagation()
    cutStartRef.current = point
    return true
  }

  const cutFromPointer = (start: { x: number; y: number }, point: { x: number; y: number }): Omit<SectionCut, 'id'> => {
    const dx = point.x - start.x
    const dy = point.y - start.y
    const click = Math.hypot(dx, dy) < 8
    const axis: SectionCut['axis'] = click && currentCut
      ? currentCut.axis
      : (click || Math.abs(dx) >= Math.abs(dy) ? 'h' : 'v')
    const at = Math.round(axis === 'h' ? (click ? start.y : (start.y + point.y) / 2) : (click ? start.x : (start.x + point.x) / 2))
    const look: 1 | -1 = click && currentCut
      ? currentCut.look
      : axis === 'h' ? (dy < -2 ? 1 : dy > 2 ? -1 : 1) : (dx > 2 ? 1 : dx < -2 ? -1 : 1)
    return { mark: currentCut?.mark ?? 'A', axis, at: Math.max(0, at), look }
  }

  const finishCut = (event: PointerEvent) => {
    const start = cutStartRef.current
    cutStartRef.current = null
    if (!start || !cutTool || !onPlaceCut) return
    const svg = svgRef.current
    if (!svg) return
    const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth) ?? start
    onPlaceCut(cutFromPointer(start, point))
  }

  const beginRoomDrag = (event: ReactPointerEvent, room: UnitRoom) => {
    if (dragRef.current) return
    const target = event.target
    if (target instanceof Element && target.closest('.opening-node, .plan-opening')) return
    if (cutTool) {
      beginCut(event)
      return
    }
    if (event.button !== 0) return
    const svg = svgRef.current
    if (!svg) return
    const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth)
    if (!point) return
    event.preventDefault()
    event.stopPropagation()
    onSelect(room)
    roomDragRef.current = {
      id: room.id,
      grabX: point.x - room.x,
      grabY: point.y - room.y,
      originX: room.x,
      originY: room.y,
      x: room.x,
      y: room.y,
      valid: true,
      moved: false,
      clientX: event.clientX,
      clientY: event.clientY,
    }
  }

  const openWallMenu = (
    event: ReactMouseEvent<SVGLineElement>,
    room: UnitRoom,
    neighbor: UnitRoom | null,
    segment: { wall: Wall; x1: number; y1: number; x2: number; y2: number },
  ) => {
    event.preventDefault()
    event.stopPropagation()
    onSelect(room)
    setSizeEdit(null)
    setWindowMenu(null)
    setDoorMenu(null)
    setBlankMenu(null)
    const point = svgRef.current ? clientToCm(svgRef.current, event.clientX, event.clientY, padLeft, padTop, scale, depth) : null
    const horizontal = segment.wall === 'south' || segment.wall === 'north'
    const along = point ? (horizontal ? point.x : point.y) : (horizontal ? (segment.x1 + segment.x2) / 2 : (segment.y1 + segment.y2) / 2)
    const from = horizontal ? Math.min(segment.x1, segment.x2) : Math.min(segment.y1, segment.y2)
    const to = horizontal ? Math.max(segment.x1, segment.x2) : Math.max(segment.y1, segment.y2)
    setWallMenu({
      roomId: room.id,
      neighborId: neighbor?.id ?? null,
      name: neighbor?.name ?? '',
      wall: segment.wall,
      at: Math.max(from, Math.min(to, along)),
      ...menuPoint(event),
    })
  }

  const removeRoom = () => {
    if (!sizeEdit) return
    onDelete?.(sizeEdit.id)
    setSizeEdit(null)
  }

  const enterWalk = () => {
    const room = plan.rooms.find((item) => item.id === sizeEdit?.id)
    if (!room) return
    onWalk?.(room)
    setSizeEdit(null)
  }

  const applySize = () => {
    if (!sizeEdit) return
    const room = plan.rooms.find((item) => item.id === sizeEdit.id)
    const width = Math.round(Number(sizeEdit.width) / 10)
    const depth = Math.round(Number(sizeEdit.depth) / 10)
    if (!room || !Number.isFinite(width) || !Number.isFinite(depth)) {
      setSizeEdit({ ...sizeEdit, error: '가로와 세로를 숫자로 입력해 주세요.' })
      return
    }
    const name = sizeEdit.name.trim()
    if (name && name !== room.name) onRename(room.id, name)
    const ok = onResizeRoom?.(room.id, room.x, room.y, width, depth)
    if (ok === false) {
      setSizeEdit({ ...sizeEdit, error: '다른 칸과 겹치거나 너무 작아 적용되지 않습니다.' })
      return
    }
    setSizeEdit(null)
  }

  const openBlankMenu = (event: ReactMouseEvent<SVGElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const point = svgRef.current ? clientToCm(svgRef.current, event.clientX, event.clientY, padLeft, padTop, scale, depth) : null
    if (!point) return
    if (plan.rooms.some((room) => point.x > room.x && point.x < room.x + room.w && point.y > room.y && point.y < room.y + room.d)) return
    setSizeEdit(null)
    setWallMenu(null)
    setWindowMenu(null)
    setDoorMenu(null)
    setBlankMenu({ x: point.x, y: point.y, ...menuPoint(event) })
  }

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const svg = svgRef.current
      const drag = dragRef.current
      if (drag && svg) {
        const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth)
        if (!point) return
        if (!drag.moved && Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < 4) return
        dragRef.current = { ...drag, moved: true }
        skipOpeningClick.current = true
        const hit = wallForDrag(drag.room, drag.opening.wall, point.x, point.y)
        const minWidth = drag.kind === 'door' ? 70 : 80
        onOpening(drag.room.id, drag.kind, moveNode(drag.opening, drag.end, hit.wall, hit.t, hit.span, minWidth, drag.grab), drag.slot)
        return
      }
      if (cutStartRef.current && cutTool && onPlaceCut && svg) {
        const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth)
        if (point) onPlaceCut(cutFromPointer(cutStartRef.current, point))
        return
      }
      const resizing = resizeRef.current
      if (resizing && svg) {
        const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth)
        if (!point) return
        if (!resizing.moved && Math.hypot(event.clientX - resizing.clientX, event.clientY - resizing.clientY) < 4) return
        const kind = plan.rooms.find((room) => room.id === resizing.id)?.kind ?? 'bedroom'
        const next = resizeFromPointer(plan.rooms, resizing, point, joinMinSpan(kind))
        const placed = { ...resizing, ...next, moved: true }
        resizeRef.current = placed
        setResize(placed)
        return
      }
      const moving = roomDragRef.current
      if (moving && svg) {
        const point = clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth)
        if (!point) return
        if (!moving.moved && Math.hypot(event.clientX - moving.clientX, event.clientY - moving.clientY) < 4) return
        const raw = {
          x: Math.round(point.x - moving.grabX),
          y: Math.round(point.y - moving.grabY),
        }
        const snapped = snapRoom(plan.rooms, moving.id, raw.x, raw.y)
        const next = roomFits(plan.rooms, moving.id, snapped.x, snapped.y) ? snapped : raw
        const placed = { ...moving, ...next, valid: roomFits(plan.rooms, moving.id, next.x, next.y), moved: true }
        roomDragRef.current = placed
        setRoomDrag(placed)
        return
      }
    }
    const up = (event: PointerEvent) => {
      const opening = dragRef.current
      dragRef.current = null
      if (opening?.moved) {
        skipOpeningClick.current = true
        window.setTimeout(() => { skipOpeningClick.current = false }, 0)
      }
      const resizing = resizeRef.current
      resizeRef.current = null
      setResize(null)
      if (resizing?.moved && resizing.valid) {
        const same = resizing.x === resizing.originX && resizing.y === resizing.originY && resizing.w === resizing.originW && resizing.d === resizing.originD
        if (!same) onResizeRoom?.(resizing.id, resizing.x, resizing.y, resizing.w, resizing.d)
      }
      const moving = roomDragRef.current
      roomDragRef.current = null
      setRoomDrag(null)
      if (moving?.moved) {
        const distance = Math.hypot(moving.x - moving.originX, moving.y - moving.originY)
        const spot = moving.valid || distance >= 40 ? settleRoom(plan.rooms, moving.id, moving.x, moving.y) : null
        if (spot && (spot.x !== moving.originX || spot.y !== moving.originY)) onMoveRoom?.(moving.id, spot.x, spot.y)
      }
      if (opening) return
      if (cutStartRef.current) finishCut(event)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [currentCut, cutTool, depth, onMoveRoom, onOpening, onPlaceCut, onResizeRoom, padLeft, padTop, plan.rooms, scale])

  const startDrag = (event: ReactPointerEvent, room: UnitRoom, kind: OpeningKind, end: NodeEnd, opening: UnitOpening, slot = 0) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    if (event.currentTarget instanceof Element) {
      try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* svg */ }
    }
    cutStartRef.current = null
    roomDragRef.current = null
    resizeRef.current = null
    setRoomDrag(null)
    setResize(null)
    skipOpeningClick.current = false
    onSelect(room)
    const svg = svgRef.current
    const point = svg ? clientToCm(svg, event.clientX, event.clientY, padLeft, padTop, scale, depth) : null
    const along = point ? alongWall(room, opening.wall, point.x, point.y).t : opening.offset
    dragRef.current = {
      room,
      kind,
      end,
      opening,
      slot,
      grab: end === 'slide' ? along - opening.offset : 0,
      clientX: event.clientX,
      clientY: event.clientY,
      moved: false,
    }
  }

  return (
    <figure className="plan">
      <figcaption>
        <span>배치 시안</span>
        <span className="plan-zoom">
          <span className="seg">
            <button type="button" onClick={onUndo} disabled={!canUndo}>되돌리기</button>
            <button type="button" onClick={onRedo} disabled={!canRedo}>다시 실행</button>
          </span>
          <span className="seg">
            <button type="button" onClick={() => zoomBy(1 / 1.25)}>축소</button>
            <button type="button" onClick={() => zoomBy(1.25)}>확대</button>
          </span>
          {onToggleCutTool && (
            <span className="seg">
              <button type="button" className={cutTool ? 'on' : undefined} onClick={onToggleCutTool}>
                단면 절단선
              </button>
            </span>
          )}
        </span>
      </figcaption>
      <svg
        ref={svgRef}
        className={[roomDrag?.moved ? 'moving-room' : '', resize?.moved ? `resizing-room resize-${edgeCursor(resize.edge)}` : '', cutTool ? 'cutting' : ''].filter(Boolean).join(' ') || undefined}
        viewBox={viewBox}
        role="img"
        aria-label="방 배치 평면도. 커서를 두고 H는 가로 절단, V는 세로 절단입니다."
        onPointerEnter={() => { overPlanRef.current = true }}
        onPointerLeave={() => { overPlanRef.current = false }}
        onPointerMove={(event) => {
          const point = clientToCm(event.currentTarget, event.clientX, event.clientY, padLeft, padTop, scale, depth)
          if (point) hoverCmRef.current = point
        }}
      >
        <rect className="plan-paper" x={-4000} y={-4000} width={8000} height={8000} fill="transparent" onContextMenu={openBlankMenu} onPointerDown={(event) => beginCut(event)} />
        <rect x={X(0)} y={Y(depth)} width={width * scale} height={depth * scale} fill={filled ? '#f4ecdf' : '#f7f5f2'} stroke={filled ? '#1c1c1c' : '#c8c2b6'} strokeWidth={filled ? 7 : 1.5} onContextMenu={openBlankMenu} onPointerDown={(event) => beginCut(event)} />
        {ordered.map((room) => (
          <g
            key={room.id}
            onClick={() => onSelect(room)}
            onContextMenu={(event) => openSizeEdit(event, room)}
            onPointerEnter={() => setHoverId(room.id)}
            onPointerLeave={() => setHoverId((current) => (current === room.id ? null : current))}
            onPointerDown={(event) => {
              const target = event.target
              if (!(target instanceof Element) || target.closest('.plan-name-input, .room-resize, .room-size, .piece-label, .opening-node, .plan-opening')) return
              beginRoomDrag(event, room)
            }}
          >
            <rect
              className="room-body"
              x={X(room.x)}
              y={Y(room.y + room.d)}
              width={room.w * scale}
              height={room.d * scale}
              fill={FILL[room.kind]}
              stroke="none"
              opacity={(roomDrag?.id === room.id && !roomDrag.valid) || (resize?.id === room.id && !resize.valid) ? 0.72 : 1}
            >
              <title>끌어서 위치를 바꿉니다. 우클릭하면 이름, 가로·세로, 문, 창문, 벽, 삭제가 열립니다.</title>
            </rect>
            {(furnitureByRoom?.[room.id] ?? []).map((item) => {
              const quad = furnitureQuad({ ...item, x: item.x + room.x, y: item.y + room.y })
              const points = quad.map((point) => `${X(point.x)},${Y(point.y)}`).join(' ')
              const labelAt = quad.reduce((sum, point) => ({ x: sum.x + point.x / 4, y: sum.y + point.y / 4 }), { x: 0, y: 0 })
              return (
                <g key={item.id} className="room-furniture" pointerEvents="none">
                  <polygon points={points} fill={FURNITURE_FILL[item.type]} stroke="#1c1c1c" strokeWidth={1.2} />
                  {item.nominalWidth * scale > 36 && (
                    <text x={X(labelAt.x)} y={Y(labelAt.y)} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#1c1c1c">
                      {FURNITURE_LABEL[item.type]}
                    </text>
                  )}
                </g>
              )
            })}
            {wallSegments(room, spans).map((segment) => (
              <line
                key={`${segment.wall}-${segment.x1}-${segment.y1}-${segment.x2}-${segment.y2}`}
                x1={X(segment.x1)}
                y1={Y(segment.y1)}
                x2={X(segment.x2)}
                y2={Y(segment.y2)}
                stroke={(roomDrag?.id === room.id && !roomDrag.valid) || (resize?.id === room.id && !resize.valid) ? '#c2410c' : room.id === selectedId ? '#171717' : '#1c1c1c'}
                strokeWidth={roomDrag?.id === room.id || resize?.id === room.id || room.id === selectedId ? 3 : 1.2}
                strokeLinecap="square"
                pointerEvents="none"
              />
            ))}
            {editing?.id === room.id ? (
              <foreignObject x={X(room.x + room.w / 2) - 58} y={Y(room.y + room.d / 2) - 16} width={116} height={32}>
                <input
                  className="plan-name-input"
                  aria-label={`${room.name} 이름 편집`}
                  value={editing.value}
                  autoFocus
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) => setEditing({ id: room.id, value: event.target.value })}
                  onBlur={(event) => {
                    const next = event.currentTarget.value.trim()
                    onRename(room.id, next || room.name)
                    setEditing(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur()
                    if (event.key === 'Escape') setEditing(null)
                  }}
                />
              </foreignObject>
            ) : room.w * scale > 46 && room.d * scale > 28 ? (
              <text
                x={X(room.x + room.w / 2)}
                y={Y(room.y + room.d / 2)}
                textAnchor="middle"
                className="piece-label"
                onClick={(event) => {
                  event.stopPropagation()
                  onSelect(room)
                  setEditing({ id: room.id, value: room.name })
                }}
              >
                <title>클릭하면 이름을 바꿉니다.</title>
                <tspan x={X(room.x + room.w / 2)} dy={room.d * scale > 36 ? '-0.35em' : '0.35em'}>{room.name}</tspan>
                {room.d * scale > 36 && (
                  <tspan x={X(room.x + room.w / 2)} dy="1.35em" className="piece-size">
                    {Math.round(room.w * 10)}×{Math.round(room.d * 10)}
                  </tspan>
                )}
              </text>
            ) : null}
          </g>
        ))}
        {(plan.zones ?? []).map((zone) => (
          <g key={zone.id} pointerEvents="none">
            <rect
              x={X(zone.x)}
              y={Y(zone.y + zone.d)}
              width={zone.w * scale}
              height={zone.d * scale}
              fill={zone.role === 'dining' ? 'rgba(176, 132, 72, 0.16)' : 'rgba(255,255,255,0.12)'}
              stroke="#8a6230"
              strokeWidth={1.25}
              strokeDasharray="7 5"
            />
            <text x={X(zone.x + 12)} y={Y(zone.y + zone.d - 14)} fontSize={12} fill="#6b4a22">
              {zone.name}
            </text>
          </g>
        ))}
        {shown.map((room) => wallSegments(room, spans).map((segment) => {
          const neighbor = neighborOnSegment(plan.rooms, room, segment)
          return (
            <line
              key={`${room.id}-${segment.wall}-${segment.x1}-${segment.y1}-${segment.x2}-${segment.y2}`}
              className="wall-hit"
              x1={X(segment.x1)}
              y1={Y(segment.y1)}
              x2={X(segment.x2)}
              y2={Y(segment.y2)}
              stroke="transparent"
              strokeWidth={16}
              onPointerDown={(event) => beginRoomDrag(event, room)}
              onContextMenu={(event) => openWallMenu(event, room, neighbor, segment)}
            >
              <title>{neighbor ? `${neighbor.name} 쪽 벽입니다. 우클릭하면 이 벽을 없앨 수 있습니다.` : '바깥 벽입니다.'}</title>
            </line>
          )
        }))}
        {ordered.map((room) => (room.id === selectedId || room.id === hoverId || room.id === resize?.id) && RESIZE_EDGES.map((edge) => {
          const point = edgePoint(room, edge)
          const shift = resizeShift(edge)
          const cursor = edgeCursor(edge)
          return (
            <rect
              key={`${room.id}-${edge}`}
              className={`room-resize ${cursor}`}
              x={X(point.x) + shift.x - 9}
              y={Y(point.y) + shift.y - 9}
              width={18}
              height={18}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                event.stopPropagation()
                onSelect(room)
                resizeRef.current = {
                  id: room.id,
                  edge,
                  originX: room.x,
                  originY: room.y,
                  originW: room.w,
                  originD: room.d,
                  x: room.x,
                  y: room.y,
                  w: room.w,
                  d: room.d,
                  valid: true,
                  moved: false,
                  clientX: event.clientX,
                  clientY: event.clientY,
                }
              }}
            >
              <title>끌어서 가로·세로를 바꿉니다.</title>
            </rect>
          )
        }))}
        {shown.map((room) => (
          <g key={`${room.id}-openings`}>
            {roomDoors(room).map((door, index) => (
              <OpeningShape
                key={`${room.id}-door-${index}`}
                room={room}
                opening={door}
                kind="door"
                zoom={zoom}
                X={X}
                Y={Y}
                onFlip={index === 0 ? () => {
                  if (skipOpeningClick.current) {
                    skipOpeningClick.current = false
                    return
                  }
                  onSelect(room)
                  onDoorSwing?.(room.id, 'hinge')
                } : undefined}
                onDoorMenu={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  onSelect(room)
                  setSizeEdit(null)
                  setWallMenu(null)
                  setWindowMenu(null)
                  setBlankMenu(null)
                  setDoorMenu({ roomId: room.id, index, ...menuPoint(event) })
                }}
                onNode={(event, end) => startDrag(event, room, 'door', end, door, index)}
                onSlide={(event) => startDrag(event, room, 'door', 'slide', door, index)}
              />
            ))}
            {roomWindows(room).map((window, index) => (
              <OpeningShape
                key={`${room.id}-window-${index}`}
                room={room}
                opening={window}
                kind="window"
                zoom={zoom}
                X={X}
                Y={Y}
                onNode={index === 0 ? (event, end) => startDrag(event, room, 'window', end, room.window!) : undefined}
                onSlide={index === 0 ? (event) => startDrag(event, room, 'window', 'slide', room.window!) : undefined}
                onWindowMenu={index === 0 ? (event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  onSelect(room)
                  setSizeEdit(null)
                  setWallMenu(null)
                  setBlankMenu(null)
                  setWindowMenu({ roomId: room.id, ...menuPoint(event) })
                } : undefined}
              />
            ))}
          </g>
        ))}
        <WallDimensions plan={plan} width={width} depth={depth} X={X} Y={Y} onResizeSpan={onResizeSpan} />
        {cuts.map((item) => {
          const ink = cutMarkInk(item)
          const active = item.id === activeCutId
          const line = item.axis === 'h'
            ? { x1: X(0), y1: Y(item.at), x2: X(width), y2: Y(item.at) }
            : { x1: X(item.at), y1: Y(depth), x2: X(item.at), y2: Y(0) }
          const look = item.axis === 'h'
            ? { x: (line.x1 + line.x2) / 2, y: line.y1 + (item.look >= 0 ? -14 : 14) }
            : { x: line.x1 + (item.look >= 0 ? 14 : -14), y: (line.y1 + line.y2) / 2 }
          return (
            <g key={item.id} pointerEvents="none" opacity={active || !activeCutId ? 1 : 0.55}>
              <line {...line} stroke={ink} strokeWidth={active ? 2.4 : 1.8} strokeDasharray="12 7" />
              <circle cx={look.x} cy={look.y} r={3.5} fill={ink} />
              <text x={line.x1 - 4} y={line.y1 - 8} fontSize={13} fontWeight={700} fill={ink}>{item.mark}</text>
              <text x={line.x2 + 4} y={line.y2 - 8} fontSize={13} fontWeight={700} fill={ink}>{item.mark}'</text>
            </g>
          )
        })}
        <Sunlight width={width} depth={depth} scale={scale} X={X} Y={Y} way={sunWay} />
      </svg>
      {sizeEdit && (
        <form
          className="room-size"
          style={{ left: sizeEdit.left, top: sizeEdit.top }}
          onSubmit={(event) => {
            event.preventDefault()
            applySize()
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <label className="wide">
            이름
            <input
              aria-label="공간 이름"
              value={sizeEdit.name}
              onChange={(event) => setSizeEdit({ ...sizeEdit, name: event.target.value })}
              onBlur={(event) => {
                const room = plan.rooms.find((item) => item.id === sizeEdit.id)
                const name = event.currentTarget.value.trim()
                if (room && name && name !== room.name) onRename(room.id, name)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
          </label>
          <label>
            가로 mm
            <input aria-label="가로 mm" inputMode="decimal" value={sizeEdit.width} onChange={(event) => setSizeEdit({ ...sizeEdit, width: event.target.value, error: null })} />
          </label>
          <label>
            세로 mm
            <input aria-label="세로 mm" inputMode="decimal" value={sizeEdit.depth} onChange={(event) => setSizeEdit({ ...sizeEdit, depth: event.target.value, error: null })} />
          </label>
          <button type="submit">적용</button>
          <button type="button" onClick={enterWalk}>3D로 보기</button>
          {editedRoom && editedRoom.kind !== 'corridor' && (
            <button type="button" className="wide" onClick={() => { onFurnish?.(editedRoom); setSizeEdit(null) }}>이 공간에 가구 두기</button>
          )}
          {editedRoom?.door && (
            <>
              <button type="button" className="wide" onClick={() => onDoorLeaf?.(sizeEdit.id, 0)}>
                {isSlidingLeaf(editedRoom.door) ? '여닫이문으로 바꾸기' : '슬라이딩 도어로 바꾸기'}
              </button>
              {!isSlidingLeaf(editedRoom.door) && (
                <>
                  <button type="button" onClick={() => onDoorSwing?.(sizeEdit.id, 'hinge')}>경첩 {editedRoom.door.hinge === 'end' ? '끝' : '시작'}</button>
                  <button type="button" onClick={() => onDoorSwing?.(sizeEdit.id, 'side')}>{editedRoom.door.swing === 'out' ? '바깥' : '안쪽'}</button>
                </>
              )}
            </>
          )}
          <button
            type="button"
            className="wide"
            onClick={() => {
              if (!editedRoom) return
              const point = sizeEdit.point
              if (!point) {
                onAddDoor?.(sizeEdit.id)
              } else {
                const hit = closestWall(editedRoom, point.x, point.y)
                const at = hit.wall === 'south' || hit.wall === 'north' ? editedRoom.x + hit.t : editedRoom.y + hit.t
                onAddDoor?.(sizeEdit.id, { wall: hit.wall, at })
              }
              setSizeEdit(null)
            }}
          >
            문 추가
          </button>
          {editedRoom && roomDoors(editedRoom).map((door, index) => (
            <button key={`${door.wall}-${door.offset}-${index}`} type="button" className="wide" onClick={() => { onRemoveDoor?.(sizeEdit.id, index); setSizeEdit(null) }}>
              {doorName(door, roomDoors(editedRoom))} 없애기
            </button>
          ))}
          {editedRoom?.window ? (
            <button type="button" className="wide" onClick={() => onRemoveWindow?.(sizeEdit.id)}>창문 없애기</button>
          ) : (
            <button type="button" className="wide" onClick={() => onAddWindow?.(sizeEdit.id)}>창문 추가</button>
          )}
          {canOpenDoor && (
            <button type="button" className="wide" onClick={() => { onOpenDoor?.(sizeEdit.id); setSizeEdit(null) }}>문 없애고 잇기</button>
          )}
          {editedRoom?.kind === 'living' && editedRoom.name.includes('주방') && (
            <button type="button" className="wide" onClick={() => { onSplit?.(sizeEdit.id); setSizeEdit(null) }}>거실과 주방으로 나누기</button>
          )}
          {links.filter((link) => {
            const other = plan.rooms.find((room) => room.id === link.id)
            return !(editedRoom && other && livingCorridorPair(editedRoom, other))
          }).map((link) => (
            <button key={link.id} type="button" className="wide" onClick={() => onToggleWall?.(sizeEdit.id, link.id, link.open)}>
              {link.name} {link.open ? '벽 추가' : '벽 없애기'}
            </button>
          ))}
          <button type="button" className="danger" onClick={removeRoom}>삭제</button>
          {sizeEdit.error && <p>{sizeEdit.error}</p>}
        </form>
      )}
      {wallMenu && (
        <form
          className="room-size wall-menu"
          style={{ left: wallMenu.left, top: wallMenu.top }}
          onSubmit={(event) => event.preventDefault()}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            type="button"
            className="wide"
            onClick={() => {
              onAddDoor?.(wallMenu.roomId, { wall: wallMenu.wall, at: wallMenu.at })
              setWallMenu(null)
            }}
          >
            여기에 문 추가
          </button>
          {wallMenu.neighborId ? (
            <button
              type="button"
              className="wide"
              onClick={() => {
                onToggleWall?.(wallMenu.roomId, wallMenu.neighborId!, false)
                setWallMenu(null)
              }}
            >
              {wallMenu.name} 벽 없애기
            </button>
          ) : (
            <p>바깥 벽은 없앨 수 없습니다.</p>
          )}
        </form>
      )}
      {windowMenu && (
        <form
          className="room-size wall-menu"
          style={{ left: windowMenu.left, top: windowMenu.top }}
          onSubmit={(event) => event.preventDefault()}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            type="button"
            className="wide"
            onClick={() => {
              onPictureWindow?.(windowMenu.roomId)
              setWindowMenu(null)
            }}
          >
            {pictureLabel(plan.rooms.find((room) => room.id === windowMenu.roomId))}
          </button>
          <button
            type="button"
            className="wide"
            onClick={() => {
              onRemoveWindow?.(windowMenu.roomId)
              setWindowMenu(null)
            }}
          >
            창문 없애기
          </button>
        </form>
      )}
      {doorMenu && (
        <form
          className="room-size wall-menu"
          style={{ left: doorMenu.left, top: doorMenu.top }}
          onSubmit={(event) => event.preventDefault()}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            type="button"
            className="wide"
            onClick={() => {
              onDoorLeaf?.(doorMenu.roomId, doorMenu.index)
              setDoorMenu(null)
            }}
          >
            {(() => {
              const room = plan.rooms.find((item) => item.id === doorMenu.roomId)
              const door = room ? roomDoors(room)[doorMenu.index] : undefined
              return door && isSlidingLeaf(door) ? '여닫이문으로 바꾸기' : '슬라이딩 도어로 바꾸기'
            })()}
          </button>
          <button
            type="button"
            className="wide"
            onClick={() => {
              onRemoveDoor?.(doorMenu.roomId, doorMenu.index)
              setDoorMenu(null)
            }}
          >
            이 문 없애기
          </button>
        </form>
      )}
      {blankMenu && (
        <form
          className="room-size blank-menu"
          style={{ left: blankMenu.left, top: blankMenu.top }}
          onSubmit={(event) => event.preventDefault()}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <p className="menu-title">공간 추가</p>
          {SPACE_KINDS.map((item) => (
            <button
              key={item.kind}
              type="button"
              onClick={() => {
                onAddSpace?.(item.kind, blankMenu.x, blankMenu.y)
                setBlankMenu(null)
              }}
            >
              {item.label}
            </button>
          ))}
        </form>
      )}
    </figure>
  )
}

function OpeningShape({
  room,
  opening,
  kind,
  zoom,
  X,
  Y,
  onNode,
  onSlide,
  onFlip,
  onWindowMenu,
  onDoorMenu,
}: {
  room: UnitRoom
  opening: UnitOpening & { sill?: number; height?: number }
  kind: OpeningKind
  zoom: number
  X: (value: number) => number
  Y: (value: number) => number
  onNode?: (event: ReactPointerEvent, end: Exclude<NodeEnd, 'slide'>) => void
  onSlide?: (event: ReactPointerEvent) => void
  onFlip?: () => void
  onWindowMenu?: (event: ReactMouseEvent<SVGElement>) => void
  onDoorMenu?: (event: ReactMouseEvent<SVGElement>) => void
}) {
  const horizontal = opening.wall === 'north' || opening.wall === 'south'
  const y = opening.wall === 'north' ? room.y + room.d : opening.wall === 'south' ? room.y : room.y + opening.offset
  const x = opening.wall === 'east' ? room.x + room.w : opening.wall === 'west' ? room.x : room.x + opening.offset
  const x2 = horizontal ? x + opening.width : x
  const y2 = horizontal ? y : y + opening.width
  const swing = kind === 'door' ? doorSwingPoints(room, opening) : null
  const sliding = kind === 'door' && isSlidingLeaf(opening)
  const span = opening.wall === 'north' || opening.wall === 'south' ? room.w : room.d
  const full = kind === 'window' && opening.sill != null && opening.height != null && isPictureWindow(
    { offset: opening.offset, width: opening.width, sill: opening.sill, height: opening.height },
    span,
    250,
    roomDoors(room).filter((door) => door.wall === opening.wall),
  )
  const stroke = kind === 'window' || !swing ? (
    <g
      onContextMenu={onWindowMenu}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        onSlide?.(event)
      }}
    >
      <title>{full ? '통창입니다. 우클릭하면 일반 창으로 바꾸거나 없앱니다. 끝을 끌면 폭이 바뀝니다.' : '우클릭하면 통창으로 바꾸거나 없앱니다. 끝을 끌면 폭이 바뀝니다.'}</title>
      <line x1={X(x)} y1={Y(y)} x2={X(x2)} y2={Y(y2)} stroke="transparent" strokeWidth={22} />
      <WindowStroke a={{ x, y }} b={{ x: x2, y: y2 }} X={X} Y={Y} full={full} />
    </g>
  ) : (
        <g
          onPointerDown={(event) => {
            if (event.button !== 0) return
            onSlide?.(event)
          }}
          onClick={(event) => {
            if (sliding) return
            event.stopPropagation()
            onFlip?.()
          }}
          onContextMenu={onDoorMenu}
        >
          <title>{sliding ? '끝을 끌면 폭이 바뀝니다. 우클릭하면 여닫이문으로 바꾸거나 없앱니다.' : '끝을 끌면 폭이 바뀝니다. 클릭하면 경첩이 반대쪽으로 바뀝니다. 우클릭하면 슬라이딩 도어로 바꾸거나 없앱니다.'}</title>
          {!sliding && <line x1={X(swing.hinge.x)} y1={Y(swing.hinge.y)} x2={X(swing.open.x)} y2={Y(swing.open.y)} stroke="transparent" strokeWidth={14} />}
          {sliding
            ? <SlidingDoor hinge={swing.hinge} closed={swing.closed} open={swing.open} X={X} Y={Y} />
            : <DoorSwing hinge={swing.hinge} closed={swing.closed} open={swing.open} X={X} Y={Y} />}
        </g>
      )
  return (
    <g className="plan-opening" onContextMenu={onDoorMenu}>
      {stroke}
      {onNode && (
        <>
          <OpeningNode cx={X(x)} cy={Y(y)} kind={kind} zoom={zoom} along={horizontal ? 'h' : 'v'} label={kind === 'door' ? '문 시작' : '창문 시작'} onPointerDown={(event) => onNode(event, 'start')} />
          <OpeningNode cx={X(x2)} cy={Y(y2)} kind={kind} zoom={zoom} along={horizontal ? 'h' : 'v'} label={kind === 'door' ? '문 끝' : '창문 끝'} onPointerDown={(event) => onNode(event, 'end')} />
        </>
      )}
    </g>
  )
}

const SPACE_KINDS: { kind: UnitRoomKind; label: string }[] = [
  { kind: 'bedroom', label: '방' },
  { kind: 'bathroom', label: '화장실' },
  { kind: 'living', label: '거실' },
  { kind: 'kitchen', label: '주방' },
  { kind: 'entrance', label: '현관' },
  { kind: 'corridor', label: '복도' },
  { kind: 'dress', label: '드레스룸' },
  { kind: 'utility', label: '다용도실' },
  { kind: 'balcony', label: '발코니' },
  { kind: 'refuge', label: '대피공간' },
]

const DOOR_SIDE: Record<Wall, string> = { south: '남쪽', north: '북쪽', east: '동쪽', west: '서쪽' }

function doorName(door: UnitOpening, doors: UnitOpening[]): string {
  const side = DOOR_SIDE[door.wall]
  const twins = doors.filter((item) => item.wall === door.wall).length
  return twins > 1 ? `${side} 문 ${formatMm(door.offset)}` : `${side} 문`
}

function WallDimensions({
  plan,
  width,
  depth,
  X,
  Y,
  onResizeSpan,
}: {
  plan: UnitPlan
  width: number
  depth: number
  X: (value: number) => number
  Y: (value: number) => number
  onResizeSpan?: (axis: 'x' | 'y', start: number, end: number, length: number) => boolean | void
}) {
  const [edit, setEdit] = useState<string | null>(null)
  const xs = stops([0, width, ...plan.rooms.flatMap((room) => [room.x, room.x + room.w])])
  const ys = stops([0, depth, ...plan.rooms.flatMap((room) => [room.y, room.y + room.d])])
  const south = Y(0)
  const west = X(0)
  const commit = (id: string, axis: 'x' | 'y', start: number, end: number) => (cm: number | null) => {
    setEdit((current) => (current === id ? null : current))
    if (cm == null) return
    onResizeSpan?.(axis, start, end, cm)
  }
  return (
    <g className="opening-dim" pointerEvents="none">
      <SegmentChain axis="x" edit={edit} onEdit={setEdit} onCommit={commit} horizontal from={xs} toSvg={X} face={south} chain={78} overall={148} />
      <SegmentChain axis="y" edit={edit} onEdit={setEdit} onCommit={commit} horizontal={false} from={ys} toSvg={Y} face={west} chain={-88} overall={-158} />
    </g>
  )
}

function SegmentChain({
  axis,
  edit,
  onEdit,
  onCommit,
  horizontal,
  from,
  toSvg,
  face,
  chain,
  overall,
}: {
  axis: 'x' | 'y'
  edit: string | null
  onEdit: (id: string) => void
  onCommit: (id: string, axis: 'x' | 'y', start: number, end: number) => (cm: number | null) => void
  horizontal: boolean
  from: number[]
  toSvg: (value: number) => number
  face: number
  chain: number
  overall: number
}) {
  const points = from.map(toSvg)
  const first = points[0] ?? 0
  const last = points[points.length - 1] ?? first
  const startCm = from[0] ?? 0
  const endCm = from[from.length - 1] ?? startCm
  const overallId = `${axis}:all`
  return (
    <g>
      {from.slice(0, -1).map((start, index) => {
        const end = from[index + 1]!
        const a = points[index]!
        const b = points[index + 1]!
        const id = `${axis}:${start}:${end}`
        return (
          <DimSpan
            key={id}
            id={id}
            editing={edit === id}
            onEdit={onEdit}
            onCommit={onCommit(id, axis, start, end)}
            horizontal={horizontal}
            a={a}
            b={b}
            face={face}
            at={face + chain}
            mm={end - start}
          />
        )
      })}
      <DimSpan
        id={overallId}
        editing={edit === overallId}
        onEdit={onEdit}
        onCommit={onCommit(overallId, axis, startCm, endCm)}
        horizontal={horizontal}
        a={first}
        b={last}
        face={face}
        at={face + overall}
        mm={endCm - startCm}
        overall
      />
    </g>
  )
}

function DimSpan({
  id,
  editing,
  onEdit,
  onCommit,
  horizontal,
  a,
  b,
  face,
  at,
  mm,
  overall = false,
}: {
  id: string
  editing: boolean
  onEdit: (id: string) => void
  onCommit: (cm: number | null) => void
  horizontal: boolean
  a: number
  b: number
  face: number
  at: number
  mm: number
  overall?: boolean
}) {
  const start = Math.min(a, b)
  const end = Math.max(a, b)
  const mid = (start + end) / 2
  const tick = 3.5
  const gap = Math.sign(at - face) * 14
  const label = formatMm(mm)
  const title = '클릭해서 mm로 입력합니다.'
  const showLabel = overall || end - start >= 34
  const value = showLabel ? (
    <DimValue
      x={horizontal ? mid : at - 8}
      y={horizontal ? at - 7 : mid}
      mm={mm}
      label={label}
      editing={editing}
      title={title}
      tone={overall ? 'overall' : 'run'}
      baseline={horizontal ? 'auto' : 'middle'}
      transform={horizontal ? undefined : `rotate(-90 ${at - 8} ${mid})`}
      hit={overall ? 78 : Math.min(64, Math.max(36, end - start - 4))}
      onEdit={() => onEdit(id)}
      onCommit={onCommit}
    />
  ) : null
  if (horizontal) {
    return (
      <g>
        <line x1={start} y1={face + gap} x2={start} y2={at + Math.sign(at - face) * 5} />
        <line x1={end} y1={face + gap} x2={end} y2={at + Math.sign(at - face) * 5} />
        <line x1={start} y1={at} x2={end} y2={at} />
        <line x1={start - tick} y1={at + tick} x2={start + tick} y2={at - tick} />
        <line x1={end - tick} y1={at + tick} x2={end + tick} y2={at - tick} />
        {value}
      </g>
    )
  }
  return (
    <g>
      <line x1={face + gap} y1={start} x2={at + Math.sign(at - face) * 5} y2={start} />
      <line x1={face + gap} y1={end} x2={at + Math.sign(at - face) * 5} y2={end} />
      <line x1={at} y1={start} x2={at} y2={end} />
      <line x1={at - tick} y1={start + tick} x2={at + tick} y2={start - tick} />
      <line x1={at - tick} y1={end + tick} x2={at + tick} y2={end - tick} />
      {value}
    </g>
  )
}

function pictureLabel(room: UnitRoom | undefined): string {
  if (!room?.window) return '통창으로 바꾸기'
  const span = room.window.wall === 'north' || room.window.wall === 'south' ? room.w : room.d
  const blocked = roomDoors(room).filter((door) => door.wall === room.window?.wall)
  return isPictureWindow(room.window, span, 250, blocked) ? '일반 창으로' : '통창으로 바꾸기'
}

function stops(values: number[]): number[] {
  const sorted = values.map((value) => Math.round(value)).sort((left, right) => left - right)
  const unique: number[] = []
  for (const value of sorted) {
    if (unique.length === 0 || value - unique[unique.length - 1]! > 1) unique.push(value)
  }
  return unique
}

function OpeningNode({
  cx,
  cy,
  kind,
  zoom,
  along,
  label,
  onPointerDown,
}: {
  cx: number
  cy: number
  kind: OpeningKind
  zoom: number
  along: 'h' | 'v'
  label: string
  onPointerDown: (event: ReactPointerEvent) => void
}) {
  const radius = 5 / zoom
  return (
    <g
      className={kind === 'window' ? 'opening-node window' : 'opening-node'}
      style={{ cursor: along === 'h' ? 'ew-resize' : 'ns-resize' }}
      onPointerDown={onPointerDown}
    >
      <circle cx={cx} cy={cy} r={14 / zoom} fill="transparent" stroke="none" />
      <circle cx={cx} cy={cy} r={radius} strokeWidth={1.15 / zoom}>
        <title>{label}. 끌어서 폭을 바꿉니다.</title>
      </circle>
    </g>
  )
}

function clientToCm(svg: SVGSVGElement, clientX: number, clientY: number, padLeft: number, padTop: number, scale: number, depth: number) {
  const ctm = svg.getScreenCTM()
  if (!ctm) return null
  const point = svg.createSVGPoint()
  point.x = clientX
  point.y = clientY
  const local = point.matrixTransform(ctm.inverse())
  return { x: (local.x - padLeft) / scale, y: depth - (local.y - padTop) / scale }
}

function resizeShift(edge: ResizeEdge): { x: number; y: number } {
  const east = edge.includes('e') ? 1 : edge.includes('w') ? -1 : 0
  const south = edge.includes('s') ? 1 : edge.includes('n') ? -1 : 0
  const length = Math.hypot(east, south) || 1
  const gap = 22
  return { x: (east / length) * gap, y: (south / length) * gap }
}

function edgeCursor(edge: ResizeEdge): 'ew' | 'ns' | 'nesw' | 'nwse' {
  if (edge === 'e' || edge === 'w') return 'ew'
  if (edge === 'n' || edge === 's') return 'ns'
  if (edge === 'ne' || edge === 'sw') return 'nesw'
  return 'nwse'
}

function edgePoint(room: UnitRoom, edge: ResizeEdge): { x: number; y: number } {
  const east = room.x + room.w
  const north = room.y + room.d
  const x = edge.includes('w') ? room.x : edge.includes('e') ? east : room.x + room.w / 2
  const y = edge.includes('s') ? room.y : edge.includes('n') ? north : room.y + room.d / 2
  return { x, y }
}

function fitDrawnOpenings(room: UnitRoom): UnitRoom {
  return {
    ...room,
    door: room.door ? fitDrawnOpening(room, room.door) : null,
    extraDoors: room.extraDoors?.map((opening) => fitDrawnOpening(room, opening)),
    window: room.window ? fitDrawnOpening(room, room.window) : null,
  }
}

function fitDrawnOpening<T extends UnitOpening>(room: UnitRoom, opening: T): T {
  const span = opening.wall === 'north' || opening.wall === 'south' ? room.w : room.d
  const width = Math.max(1, Math.min(opening.width, span))
  return { ...opening, width, offset: Math.max(0, Math.min(opening.offset, Math.max(0, span - width))) }
}

function resizeFromPointer(rooms: UnitRoom[], drag: ResizeDrag, point: { x: number; y: number }, min: number) {
  const origin = { x: drag.originX, y: drag.originY, w: drag.originW, d: drag.originD }
  const east = origin.x + origin.w
  const north = origin.y + origin.d
  let x = origin.x
  let y = origin.y
  let w = origin.w
  let d = origin.d
  if (drag.edge.includes('e')) w = point.x - origin.x
  if (drag.edge.includes('w')) {
    x = point.x
    w = east - point.x
  }
  if (drag.edge.includes('n')) d = point.y - origin.y
  if (drag.edge.includes('s')) {
    y = point.y
    d = north - point.y
  }
  const snapped = snapResize(rooms, drag.id, drag.edge, { x, y, w, d }, east, north)
  const chosen = snapped.w >= min && snapped.d >= min && roomBoxFits(rooms, drag.id, snapped.x, snapped.y, snapped.w, snapped.d)
    ? snapped
    : { x, y, w, d }
  if (chosen.w < min) {
    chosen.w = min
    if (drag.edge.includes('w')) chosen.x = east - min
  }
  if (chosen.d < min) {
    chosen.d = min
    if (drag.edge.includes('s')) chosen.y = north - min
  }
  const box = {
    x: Math.round(chosen.x),
    y: Math.round(chosen.y),
    w: Math.round(chosen.w),
    d: Math.round(chosen.d),
  }
  return { ...box, valid: box.w >= min && box.d >= min && roomBoxFits(rooms, drag.id, box.x, box.y, box.w, box.d) }
}

function snapResize(
  rooms: UnitRoom[],
  id: string,
  edge: ResizeEdge,
  box: { x: number; y: number; w: number; d: number },
  east: number,
  north: number,
) {
  const xs = [0]
  const ys = [0]
  for (const other of rooms) {
    if (other.id === id) continue
    xs.push(other.x, other.x + other.w)
    ys.push(other.y, other.y + other.d)
  }
  let { x, y, w, d } = box
  if (edge.includes('e')) w = snapValue(x + w, xs, 16) - x
  if (edge.includes('w')) {
    x = snapValue(x, xs, 16)
    w = east - x
  }
  if (edge.includes('n')) d = snapValue(y + d, ys, 16) - y
  if (edge.includes('s')) {
    y = snapValue(y, ys, 16)
    d = north - y
  }
  return { x, y, w, d }
}

function snapRoom(rooms: UnitRoom[], id: string, x: number, y: number) {
  const room = rooms.find((item) => item.id === id)
  if (!room) return { x, y }
  const xs = [0]
  const ys = [0]
  for (const other of rooms) {
    if (other.id === id) continue
    xs.push(other.x, other.x + other.w, other.x - room.w, other.x + other.w - room.w)
    ys.push(other.y, other.y + other.d, other.y - room.d, other.y + other.d - room.d)
  }
  return { x: snapValue(x, xs, 16), y: snapValue(y, ys, 16) }
}

function snapValue(value: number, targets: number[], limit: number) {
  let best = value
  let dist = limit
  for (const target of targets) {
    const gap = Math.abs(target - value)
    if (gap < dist) {
      best = target
      dist = gap
    }
  }
  return best
}

function Sunlight({
  width,
  depth,
  scale,
  X,
  Y,
  way,
}: {
  width: number
  depth: number
  scale: number
  X: (value: number) => number
  Y: (value: number) => number
  way: SunTime
}) {
  const bands = sunBands(0, 0, width, depth, way)
  const az = sunAzimuth(way)
  const rad = (az * Math.PI) / 180
  const sx = Math.sin(rad) * 22
  const sy = -Math.cos(rad) * 22
  return (
    <g pointerEvents="none">
      <g className="sunlight">
        {bands.map((band) => (
          <rect key={`${band.x}-${band.y}-${band.w}`} x={X(band.x)} y={Y(band.y + band.d)} width={band.w * scale} height={band.d * scale} />
        ))}
      </g>
      <g className="compass" transform={`translate(${X(width / 2)} 6)`}>
        <text y="12" textAnchor="middle">N</text>
        <path d="M0 16 L-12 44 L0 50 L12 44 Z" />
        <path d="M0 16 L12 44 L0 50 Z" />
        <g className="compass-sun" transform={`translate(${sx} ${36 + sy})`}>
          <circle r="5" />
          <title>{`채광 ${sunBearingLabel(way)}`}</title>
        </g>
      </g>
    </g>
  )
}

function alongWall(room: UnitRoom, wall: Wall, x: number, y: number): { wall: Wall; t: number; span: number; dist: number } {
  const span = wall === 'north' || wall === 'south' ? room.w : room.d
  const t = wall === 'north' || wall === 'south' ? x - room.x : y - room.y
  const dist = wall === 'south'
    ? Math.abs(y - room.y)
    : wall === 'north'
      ? Math.abs(y - (room.y + room.d))
      : wall === 'west'
        ? Math.abs(x - room.x)
        : Math.abs(x - (room.x + room.w))
  return { wall, t: Math.max(0, Math.min(span, t)), span, dist }
}

function closestWall(room: UnitRoom, x: number, y: number): { wall: Wall; t: number; span: number; dist: number } {
  const sides = (['south', 'north', 'west', 'east'] as const).map((wall) => alongWall(room, wall, x, y))
  return sides.sort((a, b) => a.dist - b.dist)[0]!
}

function wallForDrag(room: UnitRoom, origin: Wall, x: number, y: number): { wall: Wall; t: number; span: number } {
  const current = alongWall(room, origin, x, y)
  const closest = closestWall(room, x, y)
  if (closest.wall === origin) return current
  if (closest.dist < 16 && current.dist - closest.dist > 40) return closest
  return current
}

function moveNode(opening: UnitOpening, end: NodeEnd, wall: Wall, t: number, span: number, minWidth: number, grab = 0): UnitOpening {
  if (end === 'slide') {
    const width = Math.min(opening.width, Math.max(minWidth, span - 4))
    const offset = Math.max(0, Math.min(span - width, t - grab))
    return { ...opening, wall: opening.wall, offset, width }
  }
  const width = Math.min(opening.width, Math.max(minWidth, span - 4))
  if (opening.wall !== wall) {
    if (end === 'end') {
      const endAt = Math.max(minWidth, Math.min(span, t))
      const nextWidth = Math.min(width, endAt)
      return { ...opening, wall, offset: endAt - nextWidth, width: nextWidth }
    }
    const offset = Math.max(0, Math.min(t, span - minWidth))
    return { ...opening, wall, offset, width: Math.min(width, span - offset) }
  }
  if (end === 'start') {
    const endAt = opening.offset + opening.width
    const offset = Math.max(0, Math.min(t, endAt - minWidth))
    return { ...opening, wall, offset, width: Math.max(minWidth, endAt - offset) }
  }
  return { ...opening, wall, width: Math.max(minWidth, Math.min(span - opening.offset, t - opening.offset)) }
}
