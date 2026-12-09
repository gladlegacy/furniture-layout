import type { FurnitureType, Opening, Point, RoomShape, Scene } from '../types.ts'
import type { InventoryEntry as StoredEntry } from '../inventory.ts'
import {
  DEFAULT_SIZE,
  FURNITURE_LABEL,
  FURNITURE_TYPES,
  uid,
} from '../types.ts'
import { formatMm, measureRoom } from '../layout/dimensions.ts'
import { edgeOf, edgeTitle, getEdge } from '../layout/polygon.ts'
import { resizeRoom, setEdgeLength, setHoleEdgeLength } from '../layout/shapeEdit.ts'
import { shapeScene } from '../layout/planShapes.ts'
import type { ShapeTool } from './FloorPlan2D.tsx'
import { Fold } from './Fold.tsx'
import { InventoryPanel } from './InventoryPanel.tsx'
import { NumberField } from './NumberField.tsx'

function toMm(cm: number): number {
  return Math.round(cm * 10)
}

function toCm(mm: number): number {
  return mm / 10
}

type EditorProps = {
  scene: Scene
  problem: string | null
  dirty: boolean
  tool: ShapeTool | null
  onTool: (tool: ShapeTool | null) => void
  onChange: (scene: Scene) => void
  onGenerate: () => void
  onReset: () => void
  entries: StoredEntry[]
  layouts?: { id: string; label: string; detail: string; note: string; criteria?: string; why?: string; selected: boolean }[]
  onSelectLayout?: (id: string) => void
  onSaveInventory: (name: string) => void
  onLoadInventory: (entry: StoredEntry) => void
  onRenameInventory: (id: string, name: string) => void
  onDeleteInventory: (id: string) => void
  savedName?: string
  onExportCad?: (name?: string) => void
}

export function Editor({
  scene,
  problem,
  dirty,
  tool,
  onTool,
  onChange,
  onGenerate,
  onReset,
  entries,
  layouts,
  onSelectLayout,
  onSaveInventory,
  onLoadInventory,
  onRenameInventory,
  onDeleteInventory,
  savedName,
  onExportCad,
}: EditorProps) {
  const dims = measureRoom(scene.room.outline, scene.room.holes ?? [])
  const shape = scene.room.shape

  const patchOpening = (id: string, patch: Partial<Opening>) => {
    onChange({
      ...scene,
      openings: scene.openings.map((opening) => (opening.id === id ? { ...opening, ...patch } : opening)),
    })
  }

  const addOpening = (kind: Opening['kind']) => {
    const opening: Opening =
      kind === 'door'
        ? { id: uid('door'), kind, edge: 0, offset: 20, width: 90, sill: 0, height: 200 }
        : { id: uid('window'), kind, edge: 0, offset: 40, width: 120, sill: 90, height: 110 }
    onChange({ ...scene, openings: [...scene.openings, opening] })
  }

  const addFurniture = (type: FurnitureType) => {
    const size = DEFAULT_SIZE[type]
    onChange({
      ...scene,
      furniture: [...scene.furniture, { id: uid(type), type, ...size }],
    })
  }

  const moveVertex = (index: number, point: Point) => {
    const outline = scene.room.outline.map((vertex, vertexIndex) => (vertexIndex === index ? point : vertex))
    onChange({ ...scene, room: { ...scene.room, outline } })
  }

  const toggle = (next: ShapeTool) => onTool(tool === next ? null : next)

  return (
    <aside className="editor compact">
      {layouts && layouts.length > 0 && (
        <div className="layout-guide">
          <div className="layout-picks" role="tablist" aria-label="배치안">
            {layouts.map((layout) => (
              <button
                key={layout.id}
                type="button"
                role="tab"
                title={layout.criteria || layout.note || layout.detail}
                aria-selected={layout.selected}
                className={layout.selected ? 'on' : undefined}
                onClick={() => onSelectLayout?.(layout.id)}
              >
                {layout.label}
                <abbr className="criteria-mark" title={layout.criteria || layout.note || layout.detail} aria-label="선정 기준">
                  ⓘ
                </abbr>
              </button>
            ))}
          </div>
          {layouts.find((layout) => layout.selected)?.criteria && (
            <p className="layout-criteria">
              <span className="criteria-mark" aria-hidden="true">ⓘ</span>
              <strong>선정 기준</strong>
              {layouts.find((layout) => layout.selected)?.criteria}
            </p>
          )}
          {layouts.find((layout) => layout.selected)?.why && (
            <article className="layout-why">
              <strong>왜 이렇게 두었나</strong>
              <p>{layouts.find((layout) => layout.selected)?.why}</p>
            </article>
          )}
        </div>
      )}
      <Fold title="가구">
        <div className="catalog">
          {FURNITURE_TYPES.map((type) => (
            <button type="button" key={type} onClick={() => addFurniture(type)}>
              {FURNITURE_LABEL[type]}
            </button>
          ))}
        </div>
        {scene.furniture.map((item) => (
          <article key={item.id} className="block">
            <header>
              <strong>{FURNITURE_LABEL[item.type]}</strong>
              <button
                type="button"
                className="text-button"
                onClick={() => onChange({ ...scene, furniture: scene.furniture.filter((entry) => entry.id !== item.id) })}
              >
                삭제
              </button>
            </header>
            <div className="fields three">
              <NumberField
                label="가로"
                suffix="mm"
                value={toMm(item.width)}
                onChange={(width) => onChange({
                  ...scene,
                  furniture: scene.furniture.map((entry) => (entry.id === item.id ? { ...entry, width: toCm(width) } : entry)),
                })}
              />
              <NumberField
                label="세로"
                suffix="mm"
                value={toMm(item.depth)}
                onChange={(depth) => onChange({
                  ...scene,
                  furniture: scene.furniture.map((entry) => (entry.id === item.id ? { ...entry, depth: toCm(depth) } : entry)),
                })}
              />
              <NumberField
                label="높이"
                suffix="mm"
                value={toMm(item.height)}
                onChange={(height) => onChange({
                  ...scene,
                  furniture: scene.furniture.map((entry) => (entry.id === item.id ? { ...entry, height: toCm(height) } : entry)),
                })}
              />
            </div>
          </article>
        ))}
      </Fold>
      <Fold title="문과 창문" startOpen={false}>
        <div className="catalog two">
          <button type="button" onClick={() => addOpening('door')}>문</button>
          <button type="button" onClick={() => addOpening('window')}>창문</button>
        </div>
        {scene.openings.length === 0 && <p className="hint">문을 넣으면 그 앞은 비워 둡니다.</p>}
        {scene.openings.map((opening) => (
          <article key={opening.id} className="block">
            <header>
              <strong>{opening.kind === 'door' ? '문' : '창문'}</strong>
              <button type="button" className="text-button" onClick={() => onChange({ ...scene, openings: scene.openings.filter((item) => item.id !== opening.id) })}>
                삭제
              </button>
            </header>
            <label>
              변
              <select value={opening.edge} onChange={(event) => patchOpening(opening.id, { edge: Number(event.target.value) })}>
                {roomEdgeIndexes(scene.room).map((index) => {
                  const edge = edgeOf(scene.room, index)
                  const hole = index >= scene.room.outline.length
                  return (
                    <option key={index} value={index}>
                      {hole ? `중정 변 ${index - scene.room.outline.length + 1}` : `변 ${index + 1} · ${edgeTitle(scene.room.outline, index)}`} · {formatMm(edge?.length ?? 0)}
                    </option>
                  )
                })}
              </select>
            </label>
            <div className="fields">
              <NumberField label="시작 거리" suffix="mm" value={toMm(opening.offset)} onChange={(offset) => patchOpening(opening.id, { offset: toCm(offset) })} />
              <NumberField label="폭" suffix="mm" value={toMm(opening.width)} onChange={(width) => patchOpening(opening.id, { width: toCm(width) })} />
              {opening.kind === 'window' && (
                <>
                  <NumberField label="창대" suffix="mm" value={toMm(opening.sill)} onChange={(sill) => patchOpening(opening.id, { sill: toCm(sill) })} />
                  <NumberField label="창문 높이" suffix="mm" value={toMm(opening.height)} onChange={(height) => patchOpening(opening.id, { height: toCm(height) })} />
                </>
              )}
            </div>
          </article>
        ))}
      </Fold>
      <Fold title="방 모양" startOpen={false}>
        <div className="seg shape-picks" role="group" aria-label="평면 형태 선택">
          {SHAPE_PICKS.map((pick) => (
            <button
              key={pick.kind}
              type="button"
              className={shape?.kind === pick.kind ? 'on' : undefined}
              onClick={() => onChange(shapeScene(scene, defaultShape(pick.kind, scene)))}
            >
              {pick.label}
            </button>
          ))}
        </div>
        {shape?.kind === 'l' && (
          <button type="button" className="wide" onClick={() => onChange(shapeScene(scene, { ...shape, flip: !shape.flip }))}>
            꺾임 방향 바꾸기
          </button>
        )}
        {shape && (
          <div className="fields">
            <NumberField label="전체 가로" suffix="mm" value={toMm(shape.width)} onChange={(width) => onChange(shapeScene(scene, { ...shape, width: toCm(width) }))} />
            <NumberField label="전체 세로" suffix="mm" value={toMm(shape.depth)} onChange={(depth) => onChange(shapeScene(scene, { ...shape, depth: toCm(depth) }))} />
            {shape.kind === 'l' && (
              <>
                <NumberField label="꺾임 가로" suffix="mm" value={toMm(shape.notchW)} onChange={(notchW) => onChange(shapeScene(scene, { ...shape, notchW: toCm(notchW) }))} />
                <NumberField label="꺾임 세로" suffix="mm" value={toMm(shape.notchD)} onChange={(notchD) => onChange(shapeScene(scene, { ...shape, notchD: toCm(notchD) }))} />
              </>
            )}
            {shape.kind === 'u' && (
              <>
                <NumberField label="날개 폭" suffix="mm" value={toMm(shape.wing)} onChange={(wing) => onChange(shapeScene(scene, { ...shape, wing: toCm(wing) }))} />
                <NumberField label="중정 깊이" suffix="mm" value={toMm(shape.courtD)} onChange={(courtD) => onChange(shapeScene(scene, { ...shape, courtD: toCm(courtD) }))} />
              </>
            )}
            {shape.kind === 'courtyard' && (
              <>
                <NumberField label="중정 가로" suffix="mm" value={toMm(shape.holeW)} onChange={(holeW) => onChange(shapeScene(scene, { ...shape, holeW: toCm(holeW) }))} />
                <NumberField label="중정 세로" suffix="mm" value={toMm(shape.holeD)} onChange={(holeD) => onChange(shapeScene(scene, { ...shape, holeD: toCm(holeD) }))} />
              </>
            )}
          </div>
        )}
        <div className="fields">
          <NumberField label="방 가로" suffix="mm" value={toMm(dims.width)} onChange={(width) => onChange(resizeRoom(scene, toCm(width), dims.depth))} />
          <NumberField label="방 세로" suffix="mm" value={toMm(dims.depth)} onChange={(depth) => onChange(resizeRoom(scene, dims.width, toCm(depth)))} />
        </div>
        <div className="seg" role="group" aria-label="점 도구">
          <button type="button" className={tool === 'add' ? 'on' : undefined} onClick={() => toggle('add')}>점 추가</button>
          <button type="button" className={tool === 'move' ? 'on' : undefined} onClick={() => toggle('move')}>점 이동</button>
          <button type="button" className={tool === 'delete' ? 'on' : undefined} onClick={() => toggle('delete')}>점 삭제</button>
        </div>
        <NumberField label="층고" suffix="mm" value={toMm(scene.room.height)} onChange={(height) => onChange({ ...scene, room: { ...scene.room, height: toCm(height) } })} />
        {scene.room.outline.map((point, index) => (
          <div key={`vertex-${index}`} className="fields">
            <NumberField label={`점 ${index + 1} 가로`} suffix="mm" value={toMm(point.x)} onChange={(x) => moveVertex(index, { x: toCm(x), y: point.y })} />
            <NumberField label={`점 ${index + 1} 세로`} suffix="mm" value={toMm(point.y)} onChange={(y) => moveVertex(index, { x: point.x, y: toCm(y) })} />
          </div>
        ))}
        <ul className="dim-list">
          <li>면적 {(dims.area / 10000).toFixed(1)}㎡ · 전체 가로 {formatMm(dims.width)} · 세로 {formatMm(dims.depth)}</li>
          {dims.edges.map((edge) => (
            <li key={edge.index}>
              <NumberField
                label={`변 ${edge.index + 1} ${edge.title}`}
                suffix="mm"
                value={toMm(edge.length)}
                onChange={(length) => onChange(setEdgeLength(scene, edge.index, toCm(length)))}
              />
            </li>
          ))}
          {(scene.room.holes ?? []).flatMap((hole, holeIndex) => hole.map((_, index) => {
            const edge = getEdge(hole, index)
            return (
              <li key={`hole-${holeIndex}-${index}`}>
                <NumberField
                  label={`중정 변 ${index + 1}`}
                  suffix="mm"
                  value={toMm(edge?.length ?? 0)}
                  onChange={(length) => onChange(setHoleEdgeLength(scene, holeIndex, index, toCm(length)))}
                />
              </li>
            )
          }))}
          {dims.corners.filter((corner) => corner.bent).map((corner) => (
            <li key={`corner-${corner.index}`}>
              점 {corner.index + 1} 각도 {Math.round(corner.angle)}° · 점까지 {formatMm(corner.lengthToPoint)}
            </li>
          ))}
          {dims.triangle && (
            <li>삼각형 높이 {formatMm(dims.triangle.height)} · 밑변 {formatMm(dims.triangle.base)}</li>
          )}
        </ul>
      </Fold>
      <InventoryPanel
        entries={entries.filter((entry) => entry.kind === 'furniture')}
        onSave={onSaveInventory}
        onLoad={onLoadInventory}
        onRename={onRenameInventory}
        onDelete={onDeleteInventory}
        savedName={savedName}
        onExportCad={onExportCad}
      />
      <div className="side-foot">
        {problem && <p className="problem">{problem}</p>}
        {dirty && !problem && <p className="hint">배치안 만들기를 누르면 그림에 반영됩니다.</p>}
        <div className="generate-row">
          <button type="button" className="primary" onClick={onGenerate}>배치안 만들기</button>
          <button type="button" onClick={onReset}>예시로 되돌리기</button>
          {onExportCad && (
            <button type="button" onClick={() => onExportCad()}>DWG</button>
          )}
        </div>
      </div>
    </aside>
  )
}

const SHAPE_PICKS: { kind: RoomShape['kind']; label: string }[] = [
  { kind: 'rect', label: '기본 직사각형' },
  { kind: 'l', label: 'ㄱ자형' },
  { kind: 'u', label: 'ㄷ자형' },
  { kind: 'courtyard', label: 'ㅁ자형' },
]

function roomEdgeIndexes(room: Scene['room']): number[] {
  const count = room.outline.length + (room.holes ?? []).reduce((sum, hole) => sum + hole.length, 0)
  return Array.from({ length: count }, (_, index) => index)
}

function defaultShape(kind: RoomShape['kind'], scene: Scene): RoomShape {
  const current = scene.room.shape
  if (current?.kind === kind) return current
  if (kind === 'rect') return { kind, width: 400, depth: 350 }
  if (kind === 'l') return { kind, width: 520, depth: 420, notchW: 220, notchD: 180, flip: false }
  if (kind === 'u') return { kind, width: 560, depth: 400, wing: 150, courtD: 180 }
  return { kind, width: 760, depth: 640, holeW: 240, holeD: 200 }
}
