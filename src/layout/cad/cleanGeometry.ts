import type { CadPoint } from './coordinates.ts'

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

export function boundsFrom(xs: number[], ys: number[]): { minX: number; minY: number; maxX: number; maxY: number } {
  if (!xs.length || !ys.length) return emptyBounds()
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  }
}
