import { useEffect, useRef } from 'react'
import { NumberField } from './NumberField.tsx'
import { sectionAxisLabel, sectionLabel, type SectionAxis, type SectionCut, type SectionSpec } from '../layout/cad/sectionTypes.ts'
import { planBounds, type UnitPlan } from '../layout/unitPlan.ts'

export function SectionView2D({
  id,
  cut,
  spec,
  plan,
  cuts,
  onSelectCut,
  onMoveCut,
  onAddCut,
  onRemoveCut,
  onSpec,
  onExport,
}: {
  id?: string
  cut: SectionCut
  spec: SectionSpec
  plan?: UnitPlan
  cuts?: SectionCut[]
  onSelectCut?: (id: string) => void
  onMoveCut?: (id: string, at: number) => void
  onAddCut?: (axis: SectionAxis, at?: number) => void
  onRemoveCut?: (id: string) => void
  onSpec: (next: SectionSpec) => void
  onExport: () => void
}) {
  const patch = (key: keyof SectionSpec, value: number) => onSpec({ ...spec, [key]: value })
  return (
    <figure id={id} className="plan section-view">
      <figcaption>
        <span className="section-view-title">
          배치 단면도
          <abbr className="criteria-mark" title="선택한 절단선 기준 입면/단면 높이 확인" aria-label="배치 단면도 설명">
            ⓘ
          </abbr>
          <small>선택한 절단선 기준 입면/단면 높이 확인</small>
        </span>
        <span className="plan-zoom">
          <button type="button" className="primary" onClick={onExport}>
            평단면도 CAD(.dwg) 내보내기
          </button>
        </span>
      </figcaption>
      {plan && (
        <PlanCutKey
          plan={plan}
          cut={cut}
          cuts={cuts}
          onSelect={onSelectCut}
          onMove={onMoveCut}
          onAdd={onAddCut}
          onRemove={onRemoveCut}
        />
      )}
      <details className="section-spec-fold">
        <summary>수직 제원</summary>
        <div className="section-spec" aria-label="수직 제원">
          <NumberField label="1FL" suffix="mm" value={spec.fl1} onChange={(value) => patch('fl1', value)} />
          <NumberField label="층수" suffix="층" value={spec.stories} onChange={(value) => patch('stories', Math.max(1, Math.round(value)))} />
          <NumberField label="층고" suffix="mm" value={spec.storyHeight} onChange={(value) => patch('storyHeight', value)} />
          <NumberField label="슬래브" suffix="mm" value={spec.slab} onChange={(value) => patch('slab', value)} />
          <NumberField label="보 춤" suffix="mm" value={spec.beam} onChange={(value) => patch('beam', value)} />
          <NumberField label="창대" suffix="mm" value={spec.sill} onChange={(value) => patch('sill', value)} />
          <NumberField label="창 높이" suffix="mm" value={spec.windowHeight} onChange={(value) => patch('windowHeight', value)} />
          <NumberField label="문 높이" suffix="mm" value={spec.doorHeight} onChange={(value) => patch('doorHeight', value)} />
          <NumberField label="천장고" suffix="mm" value={spec.ceilingHeight} onChange={(value) => patch('ceilingHeight', value)} />
          <NumberField label="반자" suffix="mm" value={spec.plenum} onChange={(value) => patch('plenum', value)} />
          <NumberField label="단열" suffix="mm" value={spec.insulation} onChange={(value) => patch('insulation', value)} />
          <NumberField label="기초" suffix="mm" value={spec.foundation} onChange={(value) => patch('foundation', value)} />
          <NumberField label="파라펫" suffix="mm" value={spec.parapet} onChange={(value) => patch('parapet', value)} />
        </div>
      </details>
    </figure>
  )
}

const KEY_FILL: Record<string, string> = {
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

function cutInk(item: SectionCut): string {
  const seed = [...item.mark].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  const palette = item.axis === 'h' ? CUT_H : CUT_V
  return palette[seed % palette.length]!
}

function PlanCutKey({
  plan,
  cut,
  cuts,
  onSelect,
  onMove,
  onAdd,
  onRemove,
}: {
  plan: UnitPlan
  cut: SectionCut
  cuts?: SectionCut[]
  onSelect?: (id: string) => void
  onMove?: (id: string, at: number) => void
  onAdd?: (axis: SectionAxis, at?: number) => void
  onRemove?: (id: string) => void
}) {
  const box = planBounds(plan.rooms)
  const pad = 28
  const frameW = 900
  const frameH = Math.max(480, Math.round(frameW * (box.depth / Math.max(1, box.width))))
  const scale = Math.min((frameW - pad * 2) / Math.max(1, box.width), (frameH - pad * 2) / Math.max(1, box.depth))
  const sx = (x: number) => pad + x * scale
  const sy = (y: number) => pad + (box.depth - y) * scale
  const shown = cuts?.length ? cuts : [cut]
  const dragId = useRef(cut.id)
  const hoverRef = useRef<{ x: number; y: number } | null>(null)
  const overRef = useRef(false)
  const lineOf = (item: SectionCut) => item.axis === 'h'
    ? { x1: sx(0), y1: sy(item.at), x2: sx(box.width), y2: sy(item.at) }
    : { x1: sx(item.at), y1: sy(box.depth), x2: sx(item.at), y2: sy(0) }
  const lookOf = (item: SectionCut, line: ReturnType<typeof lineOf>) => item.axis === 'h'
    ? { x: (line.x1 + line.x2) / 2, y: line.y1 + (item.look >= 0 ? -16 : 16) }
    : { x: line.x1 + (item.look >= 0 ? 16 : -16), y: (line.y1 + line.y2) / 2 }
  const distOf = (item: SectionCut, x: number, y: number) => (
    item.axis === 'h' ? Math.abs(y - item.at) : Math.abs(x - item.at)
  )
  const pick = (svg: SVGSVGElement, clientX: number, clientY: number) => {
    const ctm = svg.getScreenCTM()
    if (!ctm) return null
    const local = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    const x = (local.x - pad) / scale
    const y = box.depth - (local.y - pad) / scale
    return { x, y }
  }
  const moveCut = (id: string, x: number, y: number) => {
    const target = shown.find((item) => item.id === id) ?? cut
    const max = target.axis === 'h' ? box.depth : box.width
    const at = target.axis === 'h' ? y : x
    onMove?.(id, Math.max(0, Math.min(max, Math.round(at))))
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement && (target.closest('input, textarea, select') || target.isContentEditable)) return
      const axis = event.code === 'KeyH' || event.key.toLowerCase() === 'h'
        ? 'h'
        : event.code === 'KeyV' || event.key.toLowerCase() === 'v'
          ? 'v'
          : null
      if (!axis) return
      if (!overRef.current || !hoverRef.current) return
      event.preventDefault()
      const at = axis === 'h' ? hoverRef.current.y : hoverRef.current.x
      onAdd?.(axis, Math.max(0, Math.min(axis === 'h' ? box.depth : box.width, Math.round(at))))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [box.depth, box.width, onAdd])
  return (
    <div className="plan-cut-key">
      <svg
        viewBox={`0 0 ${frameW} ${frameH}`}
        role={onMove ? 'button' : 'img'}
        tabIndex={onMove ? 0 : undefined}
        aria-label="자를 위치. 커서를 두고 H는 가로, V는 세로 절단을 넣습니다."
        className={onMove ? 'cut-pick' : undefined}
        onPointerEnter={() => { overRef.current = true }}
        onPointerLeave={() => { overRef.current = false }}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          const point = pick(event.currentTarget, event.clientX, event.clientY)
          if (!point) return
          hoverRef.current = point
          overRef.current = true
          const threshold = 22
          const nearer = [...shown].sort((a, b) => distOf(a, point.x, point.y) - distOf(b, point.x, point.y))[0]
          const id = nearer && distOf(nearer, point.x, point.y) <= threshold ? nearer.id : cut.id
          dragId.current = id
          if (id !== cut.id) onSelect?.(id)
          event.currentTarget.setPointerCapture(event.pointerId)
          moveCut(id, point.x, point.y)
        }}
        onPointerMove={(event) => {
          const point = pick(event.currentTarget, event.clientX, event.clientY)
          if (point) hoverRef.current = point
          if (!event.currentTarget.hasPointerCapture(event.pointerId) || !point) return
          moveCut(dragId.current, point.x, point.y)
        }}
      >
        {plan.rooms.map((room) => (
          <g key={room.id}>
            <rect
              x={sx(room.x)}
              y={sy(room.y + room.d)}
              width={Math.max(1, room.w * scale)}
              height={Math.max(1, room.d * scale)}
              fill={KEY_FILL[room.kind] ?? '#eeeae3'}
              stroke="#1c1c1c"
              strokeWidth={0.9}
            />
            {room.w * scale > 36 && room.d * scale > 16 && (
              <text
                x={sx(room.x + room.w / 2)}
                y={sy(room.y + room.d / 2) + 4}
                textAnchor="middle"
                fontSize={12}
                fill="#5c554c"
              >
                {room.name}
              </text>
            )}
          </g>
        ))}
        {shown.map((item) => {
          const line = lineOf(item)
          const look = lookOf(item, line)
          const ink = cutInk(item)
          const active = item.id === cut.id
          return (
            <g key={item.id} opacity={active ? 1 : 0.55}>
              <line {...line} stroke="transparent" strokeWidth={22} />
              <line {...line} stroke={ink} strokeWidth={active ? 3 : 2} strokeDasharray="10 6" />
              <circle cx={look.x} cy={look.y} r={4} fill={ink} />
              <text x={line.x1 - 3} y={line.y1 - 6} fontSize={14} fontWeight={700} fill={ink}>{item.mark}</text>
              <text x={line.x2 + 3} y={line.y2 - 6} fontSize={14} fontWeight={700} fill={ink}>{item.mark}'</text>
            </g>
          )
        })}
      </svg>
      <div className="plan-cut-key-tools">
        <span>방 칸은 참고용입니다. A-A' · B-B' 선만 자를 자리입니다. 선을 끌면 {sectionAxisLabel(cut)} {sectionLabel(cut)} 위치가 바뀝니다.</span>
        <span className="seg">
          <button type="button" onClick={() => onAdd?.('h')}>가로 절단 추가</button>
          <button type="button" onClick={() => onAdd?.('v')}>세로 절단 추가</button>
          {shown.length > 1 && (
            <button type="button" onClick={() => onRemove?.(cut.id)}>이 절단 없애기</button>
          )}
        </span>
      </div>
    </div>
  )
}
