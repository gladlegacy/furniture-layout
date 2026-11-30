import type { Point } from '../../types.ts'

/** App world unit is 1 cm. AutoCAD drawings use millimetres. */
export const MM_PER_APP_UNIT = 10

/** 3D and plan walls are 12 cm thick. */
export const WALL_THICKNESS_CM = 12

/** 1 SVG/canvas pixel is this many millimetres when the plan scale is 1 (1 px = 1 cm). */
export const MM_PER_PIXEL_AT_UNIT_SCALE = MM_PER_APP_UNIT

export type CadPoint = { x: number; y: number }

export type ScreenView = {
  scale: number
  padLeft: number
  padTop: number
  worldDepth: number
}

export function toCadScale(cm: number): number {
  return Math.round(cm * MM_PER_APP_UNIT)
}

export function fromCadScale(mm: number): number {
  return mm / MM_PER_APP_UNIT
}

/** World centimetres (origin SW, Y north / up) → CAD millimetres (origin bottom-left, Y up). */
export function toCadCoordinates(point: Point): CadPoint {
  return { x: toCadScale(point.x), y: toCadScale(point.y) }
}

export function fromCadCoordinates(point: CadPoint): Point {
  return { x: fromCadScale(point.x), y: fromCadScale(point.y) }
}

/**
 * Screen pixels (top-left origin, Y down) → CAD millimetres (bottom-left origin, Y up).
 * This is the `y = -y` flip: worldY = worldDepth - screenY / scale.
 * At plan scale 1, 1 px = 1 cm = 10 mm (`MM_PER_PIXEL_AT_UNIT_SCALE`).
 */
export function toCadCoordinatesFromScreen(xPx: number, yPx: number, view: ScreenView): CadPoint {
  const xCm = (xPx - view.padLeft) / view.scale
  const yCm = invertScreenY(yPx, view)
  return toCadCoordinates({ x: xCm, y: yCm })
}

/** Pixel Y-down → world centimetres Y-up (`y = -y` about the south origin). */
export function invertScreenY(yPx: number, view: ScreenView): number {
  return view.worldDepth - (yPx - view.padTop) / view.scale
}

export function toCadScaleFromPixels(px: number, scale: number): number {
  return toCadScale(px / scale)
}

export function cadLength(a: Point, b: Point): number {
  return toCadScale(Math.hypot(b.x - a.x, b.y - a.y))
}

export function cadAngleDeg(from: Point, to: Point): number {
  const deg = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
  return (Math.round(((deg % 360) + 360) % 360 * 100) / 100)
}
