import type { CadPoint } from './coordinates.ts'
import type { CadDocument, CadHatch, CadWall } from './types.ts'

const MIN = 0.5

export function isFinitePoint(point: CadPoint | undefined): point is CadPoint {
  return Boolean(point && Number.isFinite(point.x) && Number.isFinite(point.y))
}

export function isUsefulLine(a: CadPoint, b: CadPoint): boolean {
  return isFinitePoint(a) && isFinitePoint(b) && Math.hypot(b.x - a.x, b.y - a.y) >= MIN
}

/** Drop empty coords, consecutive duplicates, and collapsed rings left by AABB bookkeeping. */
export function cleanRing(points: CadPoint[] | undefined, closed = true): CadPoint[] {
  if (!points?.length) return []
  const finite = points.filter(isFinitePoint)
  const out: CadPoint[] = []
  for (const point of finite) {
    const last = out[out.length - 1]
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < MIN) continue
    out.push(point)
  }
  if (closed && out.length >= 2) {
    const first = out[0]!
    const last = out[out.length - 1]!
    if (Math.hypot(first.x - last.x, first.y - last.y) < MIN) out.pop()
  }
  return out.length >= 2 ? out : []
}

export function emptyBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
  return { minX: 0, minY: 0, maxX: 1, maxY: 1 }
}

/** Keep real outlines. Drop collapsed rings and zero-length marks left by bounds math. */
export function drawableStroke(stroke: {
  kind: string
  a?: CadPoint
  b?: CadPoint
  center?: CadPoint
  radius?: number
  points?: CadPoint[]
  closed?: boolean
  content?: string
}): boolean {
  if (stroke.kind === 'line' && stroke.a && stroke.b) return isUsefulLine(stroke.a, stroke.b)
  if (stroke.kind === 'circle' || stroke.kind === 'arc') return (stroke.radius ?? 0) > 1 && isFinitePoint(stroke.center)
  if (stroke.kind === 'polyline') {
    const clean = cleanRing(stroke.points, stroke.closed ?? false)
    return stroke.closed ? clean.length >= 3 : clean.length >= 2
  }
  if (stroke.kind === 'text') return Boolean(stroke.content?.trim())
  return false
}

export function prepareDocument(document: CadDocument): CadDocument {
  return {
    ...document,
    walls: document.walls.filter(usableWall),
    hatches: document.hatches.filter(usableHatch),
    fixtures: document.fixtures.filter((stroke) => drawableStroke(stroke)),
    doors: document.doors.filter((door) => door.width > 1 && cleanRing(door.leaf).length >= 3),
    windows: document.windows.filter((window) => window.width > 1 && cleanRing(window.frame).length >= 3),
    furniture: document.furniture.filter((item) => item.width > 0.5 && item.depth > 0.5),
  }
}

function usableWall(wall: CadWall): boolean {
  if (wall.vertices.length >= 3) return cleanRing(wall.vertices).length >= 3
  return isUsefulLine({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 })
}

function usableHatch(hatch: CadHatch): boolean {
  return cleanRing(hatch.points).length >= 3
}

export function boundsFrom(xs: number[], ys: number[]): { minX: number; minY: number; maxX: number; maxY: number } {
  if (!xs.length || !ys.length) return emptyBounds()
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  }
}
