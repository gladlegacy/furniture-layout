import { useRef } from 'react'

export function DimValue({
  x,
  y,
  mm,
  label,
  editing,
  title,
  transform,
  baseline = 'auto',
  hit = 64,
  tone = 'run',
  onEdit,
  onCommit,
}: {
  x: number
  y: number
  mm: number
  label: string
  editing: boolean
  title: string
  transform?: string
  baseline?: 'middle' | 'auto'
  hit?: number
  tone?: 'run' | 'overall'
  onEdit: () => void
  onCommit: (cm: number | null) => void
}) {
  const skip = useRef(false)
  if (editing) {
    const width = 72
    const left = Math.max(4, x - width / 2)
    const top = baseline === 'middle' ? y - 12 : y - 20
    return (
      <foreignObject x={left} y={top} width={width} height={24} onPointerDown={(event) => event.stopPropagation()}>
        <input
          className="dim-input"
          defaultValue={String(Math.round(mm * 10))}
          autoFocus
          aria-label={title}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              skip.current = true
              event.currentTarget.blur()
            } else if (event.key === 'Enter') {
              event.currentTarget.blur()
            }
          }}
          onBlur={(event) => {
            if (skip.current) {
              skip.current = false
              onCommit(null)
              return
            }
            onCommit(readMm(event.currentTarget.value))
          }}
        />
      </foreignObject>
    )
  }
  const top = baseline === 'middle' ? y - 10 : y - 16
  return (
    <g
      className="dim-hit"
      transform={transform}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onEdit()
      }}
    >
      <rect x={x - hit / 2} y={top} width={hit} height={18} fill="transparent" />
      <text x={x} y={y} textAnchor="middle" dominantBaseline={baseline === 'middle' ? 'middle' : undefined} className={tone === 'overall' ? 'dim dim-overall' : 'dim dim-run'}>
        <title>{title}</title>
        {label}
      </text>
    </g>
  )
}

function readMm(text: string): number | null {
  const value = Number(text.replace(/mm/gi, '').replace(/,/g, '').trim())
  if (!Number.isFinite(value)) return null
  return Math.round(value / 10)
}

export function WindowStroke({
  a,
  b,
  X,
  Y,
  full = false,
}: {
  a: { x: number; y: number }
  b: { x: number; y: number }
  X: (value: number) => number
  Y: (value: number) => number
  full?: boolean
}) {
  return (
    <g className={full ? 'picture-window' : undefined}>
      <line x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} stroke="#9ec9e2" strokeWidth={full ? 16 : 11} />
      {full && <line x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} stroke="#f7fbfe" strokeWidth={4} />}
    </g>
  )
}

export function SlidingDoor({
  hinge,
  closed,
  open,
  X,
  Y,
}: {
  hinge: { x: number; y: number }
  closed: { x: number; y: number }
  open: { x: number; y: number }
  X: (value: number) => number
  Y: (value: number) => number
}) {
  const dx = closed.x - hinge.x
  const dy = closed.y - hinge.y
  const span = Math.hypot(dx, dy) || 1
  const tx = dx / span
  const ty = dy / span
  const ix = open.x - hinge.x
  const iy = open.y - hinge.y
  const inward = Math.hypot(ix, iy) || 1
  const nx = ix / inward
  const ny = iy / inward
  const rail = (start: number, length: number, inset: number) => {
    const ox = nx * inset
    const oy = ny * inset
    const a = { x: hinge.x + tx * start + ox, y: hinge.y + ty * start + oy }
    const b = { x: hinge.x + tx * (start + length) + ox, y: hinge.y + ty * (start + length) + oy }
    return <line x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} stroke="#1c1c1c" strokeWidth={1.8} />
  }
  const leaf = span * 0.58
  return (
    <g>
      <line x1={X(hinge.x)} y1={Y(hinge.y)} x2={X(closed.x)} y2={Y(closed.y)} stroke="transparent" strokeWidth={22} />
      <line x1={X(hinge.x)} y1={Y(hinge.y)} x2={X(closed.x)} y2={Y(closed.y)} stroke="#f4ecdf" strokeWidth={8} />
      {rail(0, leaf, -2.2)}
      {rail(span - leaf, leaf, 2.2)}
    </g>
  )
}

export function DoorSwing({
  hinge,
  closed,
  open,
  X,
  Y,
}: {
  hinge: { x: number; y: number }
  closed: { x: number; y: number }
  open: { x: number; y: number }
  X: (value: number) => number
  Y: (value: number) => number
}) {
  return (
    <g>
      <line x1={X(hinge.x)} y1={Y(hinge.y)} x2={X(closed.x)} y2={Y(closed.y)} stroke="#f4ecdf" strokeWidth={8} />
      <path d={swingPath(hinge, closed, open, X, Y)} fill="none" stroke="#8a6232" strokeWidth={1.2} />
      <line x1={X(hinge.x)} y1={Y(hinge.y)} x2={X(open.x)} y2={Y(open.y)} stroke="#1c1c1c" strokeWidth={1.6} />
    </g>
  )
}

function swingPath(
  hinge: { x: number; y: number },
  closed: { x: number; y: number },
  open: { x: number; y: number },
  X: (value: number) => number,
  Y: (value: number) => number,
): string {
  const a0 = Math.atan2(closed.y - hinge.y, closed.x - hinge.x)
  const a1 = Math.atan2(open.y - hinge.y, open.x - hinge.x)
  let delta = a1 - a0
  while (delta > Math.PI) delta -= Math.PI * 2
  while (delta < -Math.PI) delta += Math.PI * 2
  const radius = Math.hypot(closed.x - hinge.x, closed.y - hinge.y)
  let path = `M ${X(closed.x)} ${Y(closed.y)}`
  for (let step = 1; step <= 12; step++) {
    const angle = a0 + (delta * step) / 12
    path += ` L ${X(hinge.x + Math.cos(angle) * radius)} ${Y(hinge.y + Math.sin(angle) * radius)}`
  }
  return path
}
