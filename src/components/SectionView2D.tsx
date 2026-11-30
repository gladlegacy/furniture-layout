import { NumberField } from './NumberField.tsx'
import { usePlanZoom } from './usePlanZoom.ts'
import type { CadDocument, CadHatch, CadStroke } from '../layout/cad/types.ts'
import { sectionAxisLabel, sectionLabel, type SectionCut, type SectionSpec } from '../layout/cad/sectionTypes.ts'
import { planBounds, type UnitPlan } from '../layout/unitPlan.ts'

const FRAME_W = 1100
const FRAME_H = 640
const PAD = 28

const STROKE_PX: Record<string, number> = {
  'A-SECT-STR': 2.3,
  'A-SECT-FIN': 1.25,
  'A-SECT-ELEV': 1,
  'A-SECT-INS': 0.7,
  'A-HATCH': 0.55,
  'A-DIM': 0.9,
  'A-ANNO-DIMS': 0.9,
  'A-GRID': 0.85,
  'A-DOOR': 1.15,
  'A-WIND': 1.15,
  'A-ANNO-TEXT': 0.85,
  'A-TEXT': 0.85,
  'A-ANNO-TTLB': 1.4,
}

const STROKE_COLOR: Record<string, string> = {
  'A-SECT-STR': '#111',
  'A-SECT-FIN': '#333',
  'A-SECT-ELEV': '#4b4b4b',
  'A-SECT-INS': '#5a5a5a',
  'A-HATCH': '#6e6e6e',
  'A-DIM': '#4a4a4a',
  'A-ANNO-DIMS': '#4a4a4a',
  'A-GRID': '#9a3b3b',
  'A-DOOR': '#171717',
  'A-WIND': '#171717',
  'A-ANNO-TEXT': '#222',
  'A-TEXT': '#222',
  'A-ANNO-TTLB': '#111',
}

export function SectionView2D({
  document,
  cut,
  spec,
  plan,
  cuts,
  onSelectCut,
  onMoveCut,
  onSpec,
  onExport,
}: {
  document: CadDocument
  cut: SectionCut
  spec: SectionSpec
  plan?: UnitPlan
  cuts?: SectionCut[]
  onSelectCut?: (id: string) => void
  onMoveCut?: (at: number) => void
  onSpec: (next: SectionSpec) => void
  onExport: () => void
}) {
  const box = boundsOf(document)
  const contentW = Math.max(1, box.maxX - box.minX)
  const contentH = Math.max(1, box.maxY - box.minY)
  const scale = Math.min((FRAME_W - PAD * 2) / contentW, (FRAME_H - PAD * 2) / contentH)
  const viewW = contentW * scale + PAD * 2
  const viewH = contentH * scale + PAD * 2
  const sx = (x: number) => PAD + (x - box.minX) * scale
  const sy = (y: number) => PAD + (box.maxY - y) * scale
  const fontOf = (height: number) => Math.max(10, Math.min(18, height * scale))
  const { svgRef, viewBox, zoomBy } = usePlanZoom(viewW, viewH)
  const patch = (key: keyof SectionSpec, value: number) => onSpec({ ...spec, [key]: value })
  const walls = document.walls.filter((wall) => wall.vertices.length >= 3)
  const hatches = document.hatches
  const fixtures = document.fixtures.filter((stroke) => stroke.layer !== 'A-ANNO-TTLB')
  const texts = document.texts.filter((text) => text.layer.name !== 'A-ANNO-TTLB')
  return (
    <figure className="plan section-view">
      <figcaption>
        <span>① {sectionAxisLabel(cut)} {sectionLabel(cut)} 단면도 · 배치 시안</span>
        <span className="plan-zoom">
          {cuts && cuts.length > 1 && (
            <span className="seg">
              {cuts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.id === cut.id ? 'on' : undefined}
                  onClick={() => onSelectCut?.(item.id)}
                >
                  {sectionAxisLabel(item)} {sectionLabel(item)}
                </button>
              ))}
            </span>
          )}
          <span className="seg">
            <button type="button" onClick={() => zoomBy(1 / 1.25)}>축소</button>
            <button type="button" onClick={() => zoomBy(1.25)}>확대</button>
          </span>
          <button type="button" className="primary" onClick={onExport}>
            단면도 CAD(.dwg) 내보내기
          </button>
        </span>
      </figcaption>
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
      {plan && <PlanCutKey plan={plan} cut={cut} cuts={cuts} onSelect={onSelectCut} onMove={onMoveCut} />}
      <svg ref={svgRef} viewBox={viewBox} role="img" aria-label={`${sectionAxisLabel(cut)} ${sectionLabel(cut)} 단면도`}>
        <rect className="plan-paper" x={-4000} y={-4000} width={8000} height={8000} fill="#f7f5f2" />
        {hatches.map((hatch) => (
          <HatchPreview key={hatch.id} hatch={hatch} sx={sx} sy={sy} />
        ))}
        {walls.map((wall) => (
          <polygon
            key={wall.id}
            points={wall.vertices.map((point) => `${sx(point.x)},${sy(point.y)}`).join(' ')}
            fill="#cfcbc3"
            stroke="#111"
            strokeWidth={STROKE_PX['A-SECT-STR']}
            strokeLinejoin="miter"
          />
        ))}
        {fixtures.map((stroke, index) => (
          <StrokePreview key={`fx-${index}`} stroke={stroke} sx={sx} sy={sy} />
        ))}
        {document.dimensions.map((dim) => {
          const shiftY = dim.offsetPoint.y - (dim.p1.y + dim.p2.y) / 2
          return (
            <g key={dim.id}>
              <line
                x1={sx(dim.offsetPoint.x)}
                y1={sy(dim.p1.y + shiftY)}
                x2={sx(dim.offsetPoint.x)}
                y2={sy(dim.p2.y + shiftY)}
                stroke="#4a4a4a"
                strokeWidth={0.9}
              />
              <line x1={sx(dim.p1.x)} y1={sy(dim.p1.y)} x2={sx(dim.offsetPoint.x)} y2={sy(dim.p1.y + shiftY)} stroke="#4a4a4a" strokeWidth={0.7} />
              <line x1={sx(dim.p2.x)} y1={sy(dim.p2.y)} x2={sx(dim.offsetPoint.x)} y2={sy(dim.p2.y + shiftY)} stroke="#4a4a4a" strokeWidth={0.7} />
              <text x={sx(dim.x)} y={sy(dim.y)} fontSize={fontOf(dim.textHeight)} fill="#222" textAnchor="middle" dominantBaseline="middle">
                {dim.content}
              </text>
            </g>
          )
        })}
        {texts.map((text) => (
          <text
            key={text.id}
            x={sx(text.x)}
            y={sy(text.y)}
            fontSize={fontOf(text.textHeight)}
            fill="#1a1a1a"
            textAnchor="start"
            dominantBaseline="middle"
          >
            {text.content}
          </text>
        ))}
      </svg>
    </figure>
  )
}

function StrokePreview({
  stroke,
  sx,
  sy,
}: {
  stroke: CadStroke
  sx: (x: number) => number
  sy: (y: number) => number
}) {
  const color = STROKE_COLOR[stroke.layer] ?? '#333'
  const width = STROKE_PX[stroke.layer] ?? 1
  if (stroke.kind === 'line' && stroke.a && stroke.b) {
    return <line x1={sx(stroke.a.x)} y1={sy(stroke.a.y)} x2={sx(stroke.b.x)} y2={sy(stroke.b.y)} stroke={color} strokeWidth={width} />
  }
  if (stroke.kind === 'polyline' && stroke.points?.length) {
    const ring = stroke.closed ? [...stroke.points, stroke.points[0]!] : stroke.points
    return (
      <polyline
        fill="none"
        points={ring.map((point) => `${sx(point.x)},${sy(point.y)}`).join(' ')}
        stroke={color}
        strokeWidth={width}
      />
    )
  }
  if (stroke.kind === 'circle' && stroke.center && stroke.radius) {
    const r = Math.max(4, Math.hypot(sx(stroke.center.x + stroke.radius) - sx(stroke.center.x), 0))
    return <circle cx={sx(stroke.center.x)} cy={sy(stroke.center.y)} r={r} fill="#fff" stroke={color} strokeWidth={width} />
  }
  if (stroke.kind === 'text' && stroke.content) {
    return (
      <text x={sx(stroke.x ?? 0)} y={sy(stroke.y ?? 0)} fontSize={Math.max(10, (stroke.textHeight ?? 140) * 0.06)} fill="#222">
        {stroke.content}
      </text>
    )
  }
  return null
}

function HatchPreview({
  hatch,
  sx,
  sy,
}: {
  hatch: CadHatch
  sx: (x: number) => number
  sy: (y: number) => number
}) {
  const xs = hatch.points.map((point) => point.x)
  const ys = hatch.points.map((point) => point.y)
  if (!xs.length || !ys.length) return null
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const fill = hatch.pattern === 'BATTING' ? '#ece7dc' : '#d8d3c8'
  const outline = hatch.points.map((point) => `${sx(point.x)},${sy(point.y)}`).join(' ')
  const lines: string[] = []
  if (hatch.pattern === 'BATTING') {
    const step = Math.max(hatch.spacing, 70)
    for (let x = minX; x < maxX; x += step) {
      const mid = Math.min(maxX, x + step / 2)
      const end = Math.min(maxX, x + step)
      lines.push(`${sx(x)},${sy(minY)} ${sx(mid)},${sy(maxY)}`)
      lines.push(`${sx(mid)},${sy(maxY)} ${sx(end)},${sy(minY)}`)
    }
  } else {
    const step = Math.max(hatch.spacing, 80)
    for (let s = minX + minY; s <= maxX + maxY; s += step) {
      const a = { x: minX, y: s - minX }
      const b = { x: maxX, y: s - maxX }
      const y1 = Math.max(minY, Math.min(maxY, a.y))
      const y2 = Math.max(minY, Math.min(maxY, b.y))
      lines.push(`${sx(minX + (y1 - a.y))},${sy(y1)} ${sx(maxX + (y2 - b.y))},${sy(y2)}`)
    }
  }
  return (
    <g>
      <polygon points={outline} fill={fill} stroke="none" />
      {lines.slice(0, 36).map((points, index) => (
        <polyline key={index} points={points} fill="none" stroke="#6a6a6a" strokeWidth={0.55} />
      ))}
    </g>
  )
}

function boundsOf(document: CadDocument) {
  const xs: number[] = []
  const ys: number[] = []
  const add = (x?: number, y?: number) => {
    if (x != null && Number.isFinite(x)) xs.push(x)
    if (y != null && Number.isFinite(y)) ys.push(y)
  }
  for (const wall of document.walls) wall.vertices.forEach((point) => add(point.x, point.y))
  for (const hatch of document.hatches) hatch.points.forEach((point) => add(point.x, point.y))
  for (const dim of document.dimensions) {
    add(dim.x, dim.y)
    add(dim.p1.x, dim.p1.y)
    add(dim.p2.x, dim.p2.y)
    add(dim.offsetPoint.x, dim.offsetPoint.y)
  }
  for (const text of document.texts) {
    if (text.layer.name === 'A-ANNO-TTLB') continue
    add(text.x, text.y)
  }
  for (const stroke of document.fixtures) {
    if (stroke.layer === 'A-ANNO-TTLB') continue
    add(stroke.a?.x, stroke.a?.y)
    add(stroke.b?.x, stroke.b?.y)
    add(stroke.center?.x, stroke.center?.y)
    if (stroke.center && stroke.radius) {
      add(stroke.center.x - stroke.radius, stroke.center.y - stroke.radius)
      add(stroke.center.x + stroke.radius, stroke.center.y + stroke.radius)
    }
    add(stroke.x, stroke.y)
    stroke.points?.forEach((point) => add(point.x, point.y))
  }
  if (!xs.length) return { minX: 0, minY: 0, maxX: 1000, maxY: 1000 }
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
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
}

const CUT_INK: Record<string, string> = {
  A: '#c45c26',
  B: '#1d4ed8',
}

function PlanCutKey({
  plan,
  cut,
  cuts,
  onSelect,
  onMove,
}: {
  plan: UnitPlan
  cut: SectionCut
  cuts?: SectionCut[]
  onSelect?: (id: string) => void
  onMove?: (at: number) => void
}) {
  const box = planBounds(plan.rooms)
  const pad = 10
  const frameW = 220
  const frameH = 112
  const scale = Math.min((frameW - pad * 2) / Math.max(1, box.width), (frameH - pad * 2) / Math.max(1, box.depth))
  const sx = (x: number) => pad + x * scale
  const sy = (y: number) => pad + (box.depth - y) * scale
  const shown = cuts?.length ? cuts : [cut]
  const lineOf = (item: SectionCut) => item.axis === 'h'
    ? { x1: sx(0), y1: sy(item.at), x2: sx(box.width), y2: sy(item.at) }
    : { x1: sx(item.at), y1: sy(box.depth), x2: sx(item.at), y2: sy(0) }
  const lookOf = (item: SectionCut, line: ReturnType<typeof lineOf>) => item.axis === 'h'
    ? { x: (line.x1 + line.x2) / 2, y: line.y1 + (item.look >= 0 ? -10 : 10) }
    : { x: line.x1 + (item.look >= 0 ? 10 : -10), y: (line.y1 + line.y2) / 2 }
  const apply = (svg: SVGSVGElement, clientX: number, clientY: number, dragging: boolean) => {
    const ctm = svg.getScreenCTM()
    if (!ctm) return false
    const local = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
    const x = (local.x - pad) / scale
    const y = box.depth - (local.y - pad) / scale
    if (!dragging && shown.length > 1 && onSelect) {
      const nearer = [...shown].sort((a, b) => {
        const da = a.axis === 'h' ? Math.abs(y - a.at) : Math.abs(x - a.at)
        const db = b.axis === 'h' ? Math.abs(y - b.at) : Math.abs(x - b.at)
        return da - db
      })[0]
      if (nearer && nearer.id !== cut.id) {
        onSelect(nearer.id)
        return true
      }
    }
    if (!onMove) return false
    const max = cut.axis === 'h' ? box.depth : box.width
    const at = cut.axis === 'h' ? y : x
    onMove(Math.max(0, Math.min(max, Math.round(at))))
    return false
  }
  return (
    <div className="plan-cut-key">
      <svg
        viewBox={`0 0 ${frameW} ${frameH}`}
        role={onMove ? 'button' : 'img'}
        tabIndex={onMove ? 0 : undefined}
        aria-label="배치 시안 절단 위치. 클릭하면 절단선을 옮기거나 가로·세로를 바꿉니다."
        className={onMove ? 'cut-pick' : undefined}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          const switched = apply(event.currentTarget, event.clientX, event.clientY, false)
          if (!switched) event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
          apply(event.currentTarget, event.clientX, event.clientY, true)
        }}
      >
        {plan.rooms.map((room) => (
          <rect
            key={room.id}
            x={sx(room.x)}
            y={sy(room.y + room.d)}
            width={Math.max(1, room.w * scale)}
            height={Math.max(1, room.d * scale)}
            fill={KEY_FILL[room.kind] ?? '#eeeae3'}
            stroke="#1c1c1c"
            strokeWidth={0.8}
          />
        ))}
        {shown.map((item) => {
          const line = lineOf(item)
          const look = lookOf(item, line)
          const ink = CUT_INK[item.mark] ?? '#c45c26'
          const active = item.id === cut.id
          return (
            <g key={item.id} opacity={active ? 1 : 0.55}>
              <line {...line} stroke="transparent" strokeWidth={12} />
              <line {...line} stroke={ink} strokeWidth={active ? 2.4 : 1.6} />
              <circle cx={look.x} cy={look.y} r={3.2} fill={ink} />
              <text x={line.x1 - 2} y={line.y1 - 4} fontSize={9} fill={ink}>{item.mark}</text>
              <text x={line.x2 + 2} y={line.y2 - 4} fontSize={9} fill={ink}>{item.mark}'</text>
            </g>
          )
        })}
      </svg>
      <span>가로 A-A' · 세로 B-B'. 작은 평면을 클릭하면 {sectionAxisLabel(cut)} {sectionLabel(cut)} 위치가 바뀝니다.</span>
    </div>
  )
}
