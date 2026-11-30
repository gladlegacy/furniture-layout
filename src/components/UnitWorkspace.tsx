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
import { cadFileName, downloadDwg, exportSectionDxf } from '../layout/cad/download.ts'
import { buildSectionDocument } from '../layout/cad/sectionDrawing.ts'
import { planSectionCuts } from '../layout/cad/extractSection.ts'
import { DEFAULT_SECTION_SPEC, sectionAxisLabel, sectionLabel, type SectionCut, type SectionSpec } from '../layout/cad/sectionTypes.ts'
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
  const [view, setView] = useState<'plan' | 'section'>('plan')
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
  const sectionDoc = useMemo(() => {
    if (!cadSource || !activeCut) return null
    return buildSectionDocument(cadSource, activeCut, sectionSpec, `${planName || active?.label || '평면'} ${sectionLabel(activeCut)} 단면도`)
  }, [active?.label, activeCut, cadSource, planName, sectionSpec])

  const openSelected = () => {
    if (!selected || selected.kind === 'corridor') return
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
              disabled={!selected || selected.kind === 'corridor'}
              onClick={openSelected}
            >
              이 방으로 가구 배치
            </button>
            <button type="button" onClick={() => onOpenRoom(sceneFromEnvelope(program.width, program.depth, program.entrance), 'general', null)}>
              집 크기로 가구 배치
            </button>
            <button
              type="button"
              disabled={!active}
              onClick={() => {
                if (!active) return
                const pair = planSectionCuts(active)
                setCuts(pair)
                setActiveCutId(pair[0]!.id)
                setCutTool(false)
                setView('section')
              }}
            >
              이 배치 단면도
            </button>
          </div>
        </div>
        <InventoryPanel
          dense
          entries={saved}
          savedName={planName}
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
            if (!active) return
            const title = name || planName || active.label
            void downloadDwg(
              { kind: 'unit', name: title, plan: active, furnitureByRoom: placedByRoom },
              cadFileName(title, 'unit'),
            )
          }}
        />
        {(result.message || notice) && <p className="problem">{result.message || notice}</p>}
        {active && (
          <div className="view-switch" role="tablist" aria-label="도면 보기">
            <button type="button" role="tab" aria-selected={view === 'plan'} className={view === 'plan' ? 'on' : undefined} onClick={() => setView('plan')}>
              평면도 뷰
            </button>
            {cuts.map((cut) => (
              <button
                key={cut.id}
                type="button"
                role="tab"
                aria-selected={view === 'section' && activeCutId === cut.id}
                className={view === 'section' && activeCutId === cut.id ? 'on' : undefined}
                onClick={() => {
                  setActiveCutId(cut.id)
                  setView('section')
                }}
              >
                {sectionAxisLabel(cut)} 단면도 {sectionLabel(cut)}
              </button>
            ))}
            {cuts.length === 0 && (
              <button type="button" role="tab" aria-selected={view === 'section'} className={view === 'section' ? 'on' : undefined} onClick={() => setView('section')}>
                단면도 뷰
              </button>
            )}
          </div>
        )}
        {active && view === 'section' && cadSource && activeCut && sectionDoc && (
          <div className="views section-only">
            <SectionView2D
              document={sectionDoc}
              cut={activeCut}
              spec={sectionSpec}
              plan={active}
              cuts={cuts}
              onSelectCut={setActiveCutId}
              onMoveCut={(at) => {
                const box = planBounds(active.rooms)
                setCuts((current) => current.map((cut) => {
                  if (cut.id !== activeCut.id) return cut
                  const max = cut.axis === 'h' ? box.depth : box.width
                  return { ...cut, at: Math.max(0, Math.min(max, Math.round(at))) }
                }))
              }}
              onSpec={setSectionSpec}
              onExport={() => {
                void exportSectionDxf(
                  cadSource,
                  activeCut,
                  sectionSpec,
                  cadFileName(`${planName || active.label} ${sectionLabel(activeCut)} 단면도`, 'section'),
                )
              }}
            />
          </div>
        )}
        {active && view === 'plan' && (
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
              onSunWay={setSunWay}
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
                if (room.kind === 'corridor') return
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
              onMakeSection={() => {
                const pair = planSectionCuts(active)
                setCuts(pair)
                setActiveCutId(pair[0]!.id)
                setCutTool(false)
                setView('section')
              }}
              onSelectCut={setActiveCutId}
              onToggleLook={(id) => setCuts((current) => current.map((cut) => (cut.id === id ? { ...cut, look: cut.look >= 0 ? -1 : 1 } : cut)))}
              onMoveCut={(id, at) => {
                const box = planBounds(active.rooms)
                setCuts((current) => current.map((cut) => {
                  if (cut.id !== id) return cut
                  const max = cut.axis === 'h' ? box.depth : box.width
                  return { ...cut, at: Math.max(0, Math.min(max, Math.round(at))) }
                }))
              }}
              onPlaceCut={(next) => {
                const mark = next.axis === 'h' ? 'A' : 'B'
                const id = `cut-${mark}`
                const box = planBounds(active.rooms)
                const max = next.axis === 'h' ? box.depth : box.width
                const placed: SectionCut = { ...next, id, mark, at: Math.max(0, Math.min(max, Math.round(next.at))) }
                setCuts((current) => {
                  const rest = current.filter((cut) => cut.mark !== mark)
                  return rest.length ? [...rest, placed] : planSectionCuts(active).map((cut) => (cut.mark === mark ? placed : cut))
                })
                setActiveCutId(id)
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
          </div>
        )}
        <p className="hint">칸을 끌어 옮기고, 우클릭으로 문·창문·공간을 고칩니다. 치수를 클릭하면 길이를 입력합니다. 가로 A-A'와 세로 B-B' 단면도를 고를 수 있습니다. 절단선을 드래그하거나 작은 평면을 클릭하면 잘리는 위치가 바뀝니다.</p>
      </main>
    </div>
  )
}
