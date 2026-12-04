import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_SUN, type SunTime } from '../layout/sunlight.ts'
import type { InventoryEntry } from '../inventory.ts'
import { addInventory, renameInventory } from '../inventory.ts'
import {
  DEFAULT_PROGRAM,
  doorWidth,
  generateUnitPlans,
  moveRoom,
  planBounds,
  addRoomDoor,
  addRoomDoorAt,
  addUnitSpace,
  removeRoomDoorAt,
  closeSharedWall,
  openDoorway,
  openSharedWall,
  withLivingCorridorOpen,
  removeUnitRoom,
  resizePlanSpan,
  resizeRoomBox,
  roomDoors,
  splitLivingKitchen,
  sceneFromEnvelope,
  sceneFromUnitRoom,
  type UnitOpening,
  type UnitPlan,
  type UnitProgram,
  type UnitRoom,
} from '../layout/unitPlan.ts'
import { nextWindowSize } from '../layout/pictureWindow.ts'
import type { RoomFocus, RoomFurnishing } from '../layout/roomLayouts.ts'
import type { Placed, Scene, Wall } from '../types.ts'
import { uid } from '../types.ts'
import { cadFileName, downloadPlanSectionSet } from '../layout/cad/download.ts'
import { MAX_CUTS_PER_AXIS, nextCutAt, nextCutMark, planSectionCuts } from '../layout/cad/extractSection.ts'
import { DEFAULT_SECTION_SPEC, type SectionCut, type SectionSpec } from '../layout/cad/sectionTypes.ts'
import { InventoryPanel } from './InventoryPanel.tsx'
import { useHistory } from './useHistory.ts'
import { UnitPlan2D } from './UnitPlan2D.tsx'
import { UnitScene3D } from './UnitScene3D.tsx'
import { SectionView2D } from './SectionView2D.tsx'

function wallSpan(room: UnitRoom, wall: Wall): number {
  return wall === 'north' || wall === 'south' ? room.w : room.d
}

function fitOpening(span: number, offset: number, width: number, minWidth: number) {
  const nextWidth = Math.max(minWidth, Math.min(width, Math.max(minWidth, span - 8)))
  const nextOffset = Math.max(0, Math.min(offset, Math.max(0, span - nextWidth)))
  return { offset: Math.round(nextOffset), width: Math.round(nextWidth) }
}

function makeWindow(room: UnitRoom): NonNullable<UnitRoom['window']> {
  const walls: Wall[] = ['south', 'north', 'east', 'west']
  const wall = walls.reduce((best, side) => (wallSpan(room, side) > wallSpan(room, best) ? side : best))
  const span = wallSpan(room, wall)
  const fitted = fitOpening(span, (span - 120) / 2, Math.min(150, span - 36), 80)
  return { wall, ...fitted, sill: 90, height: 110 }
}

export function UnitWorkspace({
  entries,
  onEntries,
  onOpenRoom,
  furnishings,
  onFurnishings,
  live = true,
}: {
  entries: InventoryEntry[]
  onEntries: (entries: InventoryEntry[]) => void
  onOpenRoom: (scene: Scene, focus?: RoomFocus, roomKey?: string | null) => void
  furnishings: Record<string, RoomFurnishing>
  onFurnishings?: (next: Record<string, RoomFurnishing>) => void
  live?: boolean
}) {
  const [program, setProgram] = useState<UnitProgram>(DEFAULT_PROGRAM)
  const [pinned, setPinned] = useState<UnitPlan[] | null>(null)
  const [edits, setEdits] = useState<Record<string, UnitPlan>>({})
  const [picked, setPicked] = useState(0)
  const [angleKey, setAngleKey] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [walkRoomId, setWalkRoomId] = useState<string | null>(null)
  const [sunWay, setSunWay] = useState<SunTime>(DEFAULT_SUN)
  const [planName, setPlanName] = useState('')
  const [cuts, setCuts] = useState<SectionCut[]>([])
  const [activeCutId, setActiveCutId] = useState<string | null>(null)
  const [cutTool, setCutTool] = useState(false)
  const [sectionSpec, setSectionSpec] = useState<SectionSpec>(DEFAULT_SECTION_SPEC)
  const walkingRef = useRef(false)
  const lockedOnce = useRef(false)
  const fullscreenOnce = useRef(false)
  const relocking = useRef(false)
  const leaveWalk = () => {
    walkingRef.current = false
    lockedOnce.current = false
    fullscreenOnce.current = false
    relocking.current = false
    setWalkRoomId(null)
    if (document.pointerLockElement) document.exitPointerLock()
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
  }
  const beginWalk = (room: UnitRoom) => {
    walkingRef.current = true
    lockedOnce.current = false
    fullscreenOnce.current = false
    relocking.current = true
    setWalkRoomId(room.id)
    const root = document.documentElement
    const pending = root.requestPointerLock?.() as void | Promise<void>
    void Promise.resolve(pending).catch(() => {
      relocking.current = false
    })
    void root.requestFullscreen?.().catch(() => {})
    const retry = () => {
      if (!walkingRef.current || document.pointerLockElement) {
        window.removeEventListener('mousemove', retry)
        return
      }
      const target = document.fullscreenElement ?? document.documentElement
      void Promise.resolve(target.requestPointerLock?.() as void | Promise<void>).catch(() => {})
    }
    window.addEventListener('mousemove', retry)
    window.setTimeout(() => {
      relocking.current = false
      window.removeEventListener('mousemove', retry)
    }, 400)
  }
  useEffect(() => {
    const stop = () => {
      walkingRef.current = false
      lockedOnce.current = false
      fullscreenOnce.current = false
      relocking.current = false
      setWalkRoomId(null)
      if (document.pointerLockElement) document.exitPointerLock()
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
    const onFullscreen = () => {
      if (!walkingRef.current) return
      if (document.fullscreenElement) {
        fullscreenOnce.current = true
        relocking.current = true
        const pending = document.fullscreenElement.requestPointerLock?.() as void | Promise<void>
        void Promise.resolve(pending).catch(() => {
          relocking.current = false
        })
        window.setTimeout(() => {
          relocking.current = false
        }, 400)
        return
      }
      if (fullscreenOnce.current) stop()
    }
    const onLock = () => {
      if (!walkingRef.current) return
      if (document.pointerLockElement) {
        lockedOnce.current = true
        return
      }
      if (relocking.current) {
        const target = document.fullscreenElement ?? document.documentElement
        void Promise.resolve(target.requestPointerLock?.() as void | Promise<void>).catch(() => {})
        return
      }
      if (lockedOnce.current) stop()
    }
    const swallow = (event: Event) => {
      if (!walkingRef.current) return
      event.preventDefault()
      event.stopPropagation()
    }
    document.addEventListener('fullscreenchange', onFullscreen)
    document.addEventListener('pointerlockchange', onLock)
    for (const type of ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'auxclick', 'contextmenu'] as const) {
      window.addEventListener(type, swallow, true)
    }
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreen)
      document.removeEventListener('pointerlockchange', onLock)
      for (const type of ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'auxclick', 'contextmenu'] as const) {
        window.removeEventListener(type, swallow, true)
      }
    }
  }, [])
  const generated = useMemo(() => generateUnitPlans(program), [program])
  const result = pinned ? { plans: pinned, message: '' } : generated
  const base = result.plans[picked] ?? result.plans[0] ?? null
  const raw = base ? (edits[base.id] ?? base) : null
  const active = useMemo(() => (raw ? withLivingCorridorOpen(raw) : null), [raw])
  const selected = active?.rooms.find((room) => room.id === selectedId) ?? null
  const bounds = active ? planBounds(active.rooms) : { width: program.width, depth: program.depth }
  const saved = entries.filter((entry) => entry.kind === 'unit')
  const history = useHistory<UnitPlan>()
  if (active) history.track(active)

  const applyPlan = (next: UnitPlan) => {
    if (!base) return
    if (pinned) {
      setPinned(pinned.map((plan, index) => (index === picked ? next : plan)))
      return
    }
    setEdits((current) => ({ ...current, [base.id]: { ...next, id: base.id } }))
  }

  const writePlan = (next: UnitPlan) => {
    if (!base || !active) return
    const normalized = withLivingCorridorOpen(next)
    const stored = pinned ? normalized : { ...normalized, id: base.id }
    if (JSON.stringify(stored) !== JSON.stringify(active)) history.mark()
    applyPlan(normalized)
  }

  const undoPlan = () => {
    const prev = history.undo()
    if (prev) applyPlan(prev)
  }

  const redoPlan = () => {
    const next = history.redo()
    if (next) applyPlan(next)
  }

  useEffect(() => {
    history.clear()
  }, [base?.id, history.clear])

  useEffect(() => {
    if (!live) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      if (!event.ctrlKey && !event.metaKey) return
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault()
        undoPlan()
      } else if (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) {
        event.preventDefault()
        redoPlan()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [history, live])

  const patchRoom = (roomId: string, recipe: (room: UnitRoom) => UnitRoom) => {
    if (!active) return
    writePlan({ ...active, rooms: active.rooms.map((room) => (room.id === roomId ? recipe(room) : room)) })
  }

  const patchDoor = (room: UnitRoom, next: Partial<UnitOpening>) => {
    if (!room.door) return room
    const wall = next.wall ?? room.door.wall
    const fitted = fitOpening(wallSpan(room, wall), next.offset ?? room.door.offset, next.width ?? room.door.width, doorWidth(room.kind))
    return { ...room, door: { ...room.door, wall, ...fitted } }
  }

  const patchWindow = (room: UnitRoom, next: Partial<NonNullable<UnitRoom['window']>>) => {
    if (!room.window) return room
    const wall = next.wall ?? room.window.wall
    const fitted = fitOpening(wallSpan(room, wall), next.offset ?? room.window.offset, next.width ?? room.window.width, 80)
    return { ...room, window: { ...room.window, ...next, wall, ...fitted } }
  }

  const roomKey = (roomId: string) => (active ? `${active.id}:${roomId}` : null)

  const placedByRoom = useMemo(() => {
    const map: Record<string, Placed[]> = {}
    if (!active) return map
    for (const room of active.rooms) {
      const saved = furnishings[`${active.id}:${room.id}`]
      if (saved) map[room.id] = saved.placed
    }
    return map
  }, [active, furnishings])

  const cadSource = useMemo(() => {
    if (!active) return null
    return { kind: 'unit' as const, name: planName || active.label, plan: active, furnitureByRoom: placedByRoom }
  }, [active, planName, placedByRoom])

  useEffect(() => {
    if (!active) return
    const pair = planSectionCuts(active)
    setCuts(pair)
    setActiveCutId(pair[0]!.id)
  }, [active?.id])

  const activeCut = cuts.find((cut) => cut.id === activeCutId) ?? cuts[0] ?? null

  const openSelected = () => {
    if (!selected || selected.kind === 'corridor' || selected.kind === 'balcony' || selected.kind === 'refuge') return
    onOpenRoom(sceneFromUnitRoom(selected), selected.kind, roomKey(selected.id))
  }

  return (
    <div className="workspace unit">
      <main className="stage">
        <div className="stage-bar">
          <div className="plan-tabs" role="tablist" aria-label="평면 시안">
            {result.plans.map((plan, index) => (
              <button
                key={plan.id}
                type="button"
                role="tab"
                title={plan.note}
                aria-selected={plan.id === active?.id}
                className={plan.id === active?.id ? 'on' : undefined}
                onClick={() => {
                  setPicked(index)
                  setSelectedId(null)
                  leaveWalk()
                }}
              >
                {plan.label}
              </button>
            ))}
          </div>
          {selected && active && (
            <div className="seg">
              <button
                type="button"
                onClick={() => {
                  const removed = removeUnitRoom(active.rooms, active.passages ?? [], selected.id)
                  writePlan({ ...active, rooms: removed.rooms, passages: removed.passages })
                  setSelectedId(null)
                  setNotice(null)
                }}
              >
                공간 삭제
              </button>
              {selected.kind === 'living' && selected.name.includes('주방') && (
                <button
                  type="button"
                  onClick={() => {
                    const split = splitLivingKitchen(active.rooms, selected.id)
                    if (!split) {
                      setNotice('이 칸은 거실 2400mm와 주방 1600mm로 나누기에는 작습니다.')
                      return
                    }
                    writePlan({ ...active, rooms: split.rooms })
                    setSelectedId(split.kitchenId)
                    setNotice(null)
                  }}
                >
                  거실·주방 나누기
                </button>
              )}
            </div>
          )}
          <div className="stage-actions">
            <button
              type="button"
              className="primary"
              disabled={!selected || selected.kind === 'corridor' || selected.kind === 'balcony' || selected.kind === 'refuge'}
              onClick={openSelected}
            >
              이 방으로 가구 배치
            </button>
            <button type="button" onClick={() => onOpenRoom(sceneFromEnvelope(program.width, program.depth, program.entrance), 'general', null)}>
              집 크기로 가구 배치
            </button>
            <div className="section-action">
              <button
                type="button"
                disabled={!active}
                title="선택한 절단선 기준 입면/단면 높이 확인"
                onClick={() => {
                  if (!active) return
                  if (cuts.length === 0) {
                    const pair = planSectionCuts(active)
                    setCuts(pair)
                    setActiveCutId(pair[0]!.id)
                  }
                  setCutTool(false)
                  document.getElementById('unit-section-view')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                }}
              >
                배치 단면도
                <abbr className="criteria-mark" title="선택한 절단선 기준 입면/단면 높이 확인" aria-label="배치 단면도 설명">
                  ⓘ
                </abbr>
              </button>
              <span>선택한 절단선 기준 입면/단면 높이 확인</span>
            </div>
          </div>
        </div>
        <InventoryPanel
          dense
          entries={saved}
          savedName={planName}
          exportLabel="평단면도 DWG"
          onSave={(name) => {
            if (!active) return
            const count = saved.length + 1
            const label = name || `평면 ${count}`
            setPlanName(label)
            onEntries(addInventory(entries, {
              id: uid('plan'),
              name: label,
              createdAt: Date.now(),
              kind: 'unit',
              program,
              plan: active,
            }))
          }}
          onLoad={(entry) => {
            if (entry.kind !== 'unit') return
            setPlanName(entry.name)
            const loaded = { ...entry.program, openKitchen: entry.program.openKitchen !== false }
            setProgram(loaded)
            setEdits({})
            setPinned([withLivingCorridorOpen(entry.plan)])
            setPicked(0)
            setSelectedId(null)
          }}
          onRename={(id, name) => {
            const prev = entries.find((entry) => entry.id === id)
            onEntries(renameInventory(entries, id, name))
            if (prev && prev.name === planName) setPlanName(name)
          }}
          onDelete={(id) => onEntries(entries.filter((entry) => entry.id !== id))}
          onExportCad={(name) => {
            if (!active || !cadSource) return
            const title = name || planName || active.label
            void downloadPlanSectionSet(
              cadSource,
              cuts,
              sectionSpec,
              cadFileName(`${title} 평단면도`, 'unit'),
            )
          }}
          onExportEntry={(entry) => {
            if (entry.kind !== 'unit') return
            const furnitureByRoom: Record<string, Placed[]> = {}
            for (const room of entry.plan.rooms) {
              const savedFurnish = furnishings[`${entry.plan.id}:${room.id}`]
              if (savedFurnish) furnitureByRoom[room.id] = savedFurnish.placed
            }
            void downloadPlanSectionSet(
              { kind: 'unit', name: entry.name, plan: entry.plan, furnitureByRoom },
              planSectionCuts(entry.plan),
              sectionSpec,
              cadFileName(`${entry.name} 평단면도`, 'unit'),
            )
          }}
        />
        {(result.message || notice) && <p className="problem">{result.message || notice}</p>}
        {active && (
          <div className="views">
            <UnitScene3D
              plan={active}
              width={bounds.width}
              depth={bounds.depth}
              resetKey={`${active.id}-${angleKey}-${bounds.width}-${bounds.depth}`}
              walkRoomId={walkRoomId}
              onWalk={beginWalk}
              onExitWalk={leaveWalk}
              onReset={() => setAngleKey((value) => value + 1)}
              placedByRoom={placedByRoom}
              sunWay={sunWay}
              onSunWay={setSunWay}
              onMoveFurniture={(roomId, itemId, x, y, seed) => {
                const key = roomKey(roomId)
                if (!key || !active) return
                const saved = furnishings[key]
                if (saved) {
                  onFurnishings?.({
                    ...furnishings,
                    [key]: {
                      ...saved,
                      placed: saved.placed.map((item) => (item.id === itemId ? { ...item, x, y } : item)),
                    },
                  })
                  return
                }
                const room = active.rooms.find((item) => item.id === roomId)
                if (!room || !seed) return
                onFurnishings?.({
                  ...furnishings,
                  [key]: {
                    scene: sceneFromUnitRoom(room),
                    focus: room.kind === 'corridor' ? 'general' : room.kind,
                    layoutId: 'open',
                    pinned: null,
                    placed: [{ ...seed, id: itemId, x, y }],
                  },
                })
              }}
            />
            <UnitPlan2D
              plan={active}
              furnitureByRoom={placedByRoom}
              width={bounds.width}
              depth={bounds.depth}
              sunWay={sunWay}
              onUndo={undoPlan}
              onRedo={redoPlan}
              canUndo={history.canUndo}
              canRedo={history.canRedo}
              selectedId={selectedId}
              onMoveRoom={(roomId, x, y) => {
                const next = moveRoom(active.rooms, roomId, x, y)
                if (!next) return
                writePlan({ ...active, rooms: next })
              }}
              onResizeRoom={(roomId, x, y, w, d) => {
                const next = resizeRoomBox(active.rooms, roomId, x, y, w, d)
                if (!next) return false
                writePlan({ ...active, rooms: next })
                return true
              }}
              onResizeSpan={(axis, start, end, length) => {
                const next = resizePlanSpan(active.rooms, axis, start, end, length)
                if (!next) {
                  setNotice('이 치수로는 칸이 겹치거나 너무 작아집니다.')
                  return false
                }
                writePlan({ ...active, rooms: next })
                setNotice(null)
                return true
              }}
              onSelect={(room: UnitRoom) => setSelectedId(room.id)}
              onRename={(roomId, name) => patchRoom(roomId, (room) => ({ ...room, name }))}
              onAddSpace={(kind, x, y) => {
                const added = addUnitSpace(active.rooms, kind, x, y)
                if (!added) {
                  setNotice('이 자리에는 공간을 놓을 수 없습니다.')
                  return
                }
                writePlan({ ...active, rooms: added.rooms })
                setSelectedId(added.id)
                setNotice(null)
              }}
              onWalk={beginWalk}
              onDelete={(roomId) => {
                const removed = removeUnitRoom(active.rooms, active.passages ?? [], roomId)
                writePlan({ ...active, rooms: removed.rooms, passages: removed.passages })
                if (selectedId === roomId) setSelectedId(null)
              }}
              onOpenDoor={(roomId) => {
                const opened = openDoorway(active.rooms, active.passages ?? [], roomId)
                if (!opened) return
                writePlan({ ...active, rooms: opened.rooms, passages: opened.passages })
              }}
              onDoorSwing={(roomId, part) => {
                patchRoom(roomId, (room) => {
                  if (!room.door) return room
                  if (part === 'hinge') return { ...room, door: { ...room.door, hinge: room.door.hinge === 'end' ? 'start' : 'end' } }
                  return { ...room, door: { ...room.door, swing: room.door.swing === 'out' ? 'in' : 'out' } }
                })
              }}
              onAddDoor={(roomId, place) => {
                const next = place
                  ? addRoomDoorAt(active.rooms, active.passages ?? [], roomId, place.wall, place.at)
                  : addRoomDoor(active.rooms, active.passages ?? [], roomId)
                if (!next) {
                  setNotice(place ? '이 위치에는 문을 넣을 수 없습니다.' : '문을 넣을 빈 벽이 없습니다.')
                  return
                }
                writePlan({ ...active, rooms: next })
                setNotice(null)
              }}
              onRemoveDoor={(roomId, index) => {
                const next = removeRoomDoorAt(active.rooms, roomId, index)
                if (!next) return
                writePlan({ ...active, rooms: next })
              }}
              onRemoveWindow={(roomId) => patchRoom(roomId, (room) => ({ ...room, window: null }))}
              onAddWindow={(roomId) => patchRoom(roomId, (room) => (room.window ? room : { ...room, window: makeWindow(room) }))}
              onPictureWindow={(roomId) => patchRoom(roomId, (room) => {
                if (!room.window) return room
                const span = wallSpan(room, room.window.wall)
                const blocked = roomDoors(room).filter((door) => door.wall === room.window?.wall)
                return { ...room, window: { ...room.window, ...nextWindowSize(room.window, span, 250, blocked) } }
              })}
              onFurnish={(room) => {
                if (room.kind === 'corridor' || room.kind === 'balcony' || room.kind === 'refuge') return
                onOpenRoom(sceneFromUnitRoom(room), room.kind, roomKey(room.id))
              }}
              onSplit={(roomId) => {
                const split = splitLivingKitchen(active.rooms, roomId)
                if (!split) {
                  setNotice('이 칸은 거실 2400mm와 주방 1600mm로 나누기에는 작습니다.')
                  return
                }
                writePlan({ ...active, rooms: split.rooms })
                setSelectedId(split.kitchenId)
                setNotice(null)
              }}
              onToggleWall={(roomId, neighborId, open) => {
                const changed = open
                  ? closeSharedWall(active.rooms, active.passages ?? [], roomId, neighborId)
                  : openSharedWall(active.rooms, active.passages ?? [], roomId, neighborId)
                if (!changed) return
                writePlan({ ...active, rooms: changed.rooms, passages: changed.passages })
              }}
              cuts={cuts}
              activeCutId={activeCutId}
              cutTool={cutTool}
              onToggleCutTool={() => setCutTool((value) => !value)}
              onPlaceCut={(next) => {
                const mark = nextCutMark(cuts, next.axis)
                if (!mark) {
                  setNotice(`같은 방향 절단은 ${MAX_CUTS_PER_AXIS}개까지입니다.`)
                  return
                }
                const box = planBounds(active.rooms)
                const max = next.axis === 'h' ? box.depth : box.width
                const placed: SectionCut = {
                  ...next,
                  id: `cut-${mark}`,
                  mark,
                  at: Math.max(0, Math.min(max, Math.round(next.at))),
                }
                setCuts([...cuts, placed])
                setActiveCutId(placed.id)
                setCutTool(false)
                setNotice(null)
              }}
              onOpening={(roomId, kind, opening, slot = 0) => {
                if (kind === 'window') {
                  patchRoom(roomId, (room) => patchWindow(room, opening))
                  return
                }
                if (slot > 0) {
                  patchRoom(roomId, (room) => {
                    const extra = [...(room.extraDoors ?? [])]
                    const current = extra[slot - 1]
                    if (!current) return room
                    const wall = opening.wall
                    const fitted = fitOpening(wallSpan(room, wall), opening.offset, opening.width, 70)
                    extra[slot - 1] = { ...current, ...opening, wall, ...fitted }
                    return { ...room, extraDoors: extra }
                  })
                  return
                }
                patchRoom(roomId, (room) => patchDoor(room, opening))
              }}
            />
            {cadSource && activeCut && (
              <SectionView2D
                id="unit-section-view"
                cut={activeCut}
                spec={sectionSpec}
                plan={active}
                cuts={cuts}
                onSelectCut={setActiveCutId}
                onMoveCut={(id, at) => {
                  const box = planBounds(active.rooms)
                  setCuts((current) => current.map((item) => {
                    if (item.id !== id) return item
                    const max = item.axis === 'h' ? box.depth : box.width
                    return { ...item, at: Math.max(0, Math.min(max, Math.round(at))) }
                  }))
                }}
                onAddCut={(axis, at) => {
                  const mark = nextCutMark(cuts, axis)
                  if (!mark) {
                    setNotice(`같은 방향 절단은 ${MAX_CUTS_PER_AXIS}개까지입니다.`)
                    return
                  }
                  const box = planBounds(active.rooms)
                  const max = axis === 'h' ? box.depth : box.width
                  const placedAt = at == null ? nextCutAt(active, cuts, axis) : Math.max(0, Math.min(max, Math.round(at)))
                  const placed: SectionCut = { id: `cut-${mark}`, mark, axis, at: placedAt, look: 1 }
                  setCuts((current) => [...current, placed])
                  setActiveCutId(placed.id)
                  setNotice(null)
                }}
                onRemoveCut={(id) => {
                  if (cuts.length <= 1) return
                  const next = cuts.filter((item) => item.id !== id)
                  setCuts(next)
                  if (activeCutId === id) setActiveCutId(next[0]?.id ?? null)
                }}
                onSpec={setSectionSpec}
                onExport={() => {
                  void downloadPlanSectionSet(
                    cadSource,
                    cuts,
                    sectionSpec,
                    cadFileName(`${planName || active.label} 평단면도`, 'section'),
                  )
                }}
              />
            )}
          </div>
        )}
        <p className="hint">칸을 끌어 옮기고, 우클릭으로 문·창문·공간을 고칩니다. 치수를 클릭하면 길이를 입력합니다. 평면도 위에 커서를 두고 H는 가로 절단, V는 세로 절단입니다.</p>
      </main>
    </div>
  )
}
