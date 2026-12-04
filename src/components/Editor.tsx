import type { FurnitureType, Opening, Point, Scene } from '../types.ts'
import type { InventoryEntry as StoredEntry } from '../inventory.ts'
import {
  DEFAULT_SIZE,
  FURNITURE_LABEL,
  FURNITURE_TYPES,
  uid,
} from '../types.ts'
import { formatMm, measureRoom } from '../layout/dimensions.ts'
import { edgeTitle, getEdge } from '../layout/polygon.ts'
import { resizeRoom } from '../layout/shapeEdit.ts'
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
  layouts?: { id: string; label: string; detail: string; note: string; criteria?: string; selected: boolean }[]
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
  const dims = measureRoom(scene.room.outline)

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
                {scene.room.outline.map((_, index) => {
                  const edge = getEdge(scene.room.outline, index)
                  return (
                    <option key={index} value={index}>
                      변 {index + 1} · {edgeTitle(scene.room.outline, index)} · {formatMm(edge?.length ?? 0)}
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
            <li key={edge.index}>변 {edge.index + 1} {edge.title} {formatMm(edge.length)}</li>
          ))}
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
