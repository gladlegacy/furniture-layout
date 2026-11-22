import type { Opening, Point, Scene } from '../types.ts'
import { boundsOf, getEdge, nearestEdgePoint, snap10 } from './polygon.ts'
import { round2 } from './geometry.ts'

export function resizeRoom(scene: Scene, width: number, depth: number): Scene {
  const box = boundsOf(scene.room.outline)
  if (!(width >= 40) || !(depth >= 40) || box.width < 1 || box.depth < 1) return scene
  const scaleX = width / box.width
  const scaleY = depth / box.depth
  const outline = scene.room.outline.map((point) => ({
    x: box.minX + (point.x - box.minX) * scaleX,
    y: box.minY + (point.y - box.minY) * scaleY,
  }))
  const openings = scene.openings.map((opening) => {
    const before = getEdge(scene.room.outline, opening.edge)
    const after = getEdge(outline, opening.edge)
    if (!before || !after || before.length < 1) return opening
    const scale = after.length / before.length
    const nextWidth = Math.max(10, opening.width * scale)
    const nextOffset = Math.max(0, Math.min(opening.offset * scale, Math.max(0, after.length - nextWidth)))
    return { ...opening, offset: round2(nextOffset), width: round2(nextWidth) }
  })
  return { ...scene, room: { ...scene.room, outline }, openings }
}

export function setEdgeLength(scene: Scene, index: number, length: number): Scene {
  const edge = getEdge(scene.room.outline, index)
  if (!edge || !(length >= 20) || edge.length < 1) return scene
  const nextLength = round2(length)
  if (Math.abs(nextLength - edge.length) < 0.05) return scene
  const box = boundsOf(scene.room.outline)
  const horizontal = Math.abs(edge.dy) < 0.5
  const vertical = Math.abs(edge.dx) < 0.5
  if (horizontal && Math.abs(edge.length - box.width) < 1) return resizeRoom(scene, nextLength, box.depth)
  if (vertical && Math.abs(edge.length - box.depth) < 1) return resizeRoom(scene, box.width, nextLength)
  const end = (index + 1) % scene.room.outline.length
  const moved = moveOutlineVertex(scene, end, {
    x: round2(edge.a.x + edge.dx * (nextLength / edge.length)),
    y: round2(edge.a.y + edge.dy * (nextLength / edge.length)),
  })
  const openings = moved.openings.map((opening) => {
    const host = getEdge(moved.room.outline, opening.edge)
    if (!host) return opening
    const width = Math.min(opening.width, Math.max(10, host.length - 4))
    const offset = Math.max(0, Math.min(opening.offset, Math.max(0, host.length - width)))
    return { ...opening, width: round2(width), offset: round2(offset) }
  })
  return { ...moved, openings }
}

export function moveOutlineVertex(scene: Scene, index: number, point: Point): Scene {
  if (index < 0 || index >= scene.room.outline.length) return scene
  const outline = scene.room.outline.map((vertex, vertexIndex) => (vertexIndex === index ? point : vertex))
  return { ...scene, room: { ...scene.room, outline } }
}

export function insertOutlinePoint(scene: Scene, point: Point): Scene {
  const outline = scene.room.outline
  if (outline.length >= 12) return scene
  const nearest = nearestEdgePoint(outline, point)
  if (!nearest) return scene
  const edge = getEdge(outline, nearest.index)
  if (!edge) return scene
  const snapped = { x: snap10(nearest.point.x), y: snap10(nearest.point.y) }
  const along = ((snapped.x - edge.a.x) * edge.dx + (snapped.y - edge.a.y) * edge.dy) / (edge.length || 1)
  if (along < 15 || along > edge.length - 15) return scene
  const next = outline.slice()
  next.splice(nearest.index + 1, 0, snapped)
  const openings = scene.openings.flatMap((opening) => shiftOpening(opening, nearest.index, along))
  return { ...scene, room: { ...scene.room, outline: next }, openings }
}

export function deleteOutlineVertex(scene: Scene, index: number): Scene {
  const outline = scene.room.outline
  if (outline.length <= 3 || index < 0 || index >= outline.length) return scene
  const prev = (index - 1 + outline.length) % outline.length
  const next = outline.filter((_, vertexIndex) => vertexIndex !== index)
  const openings = scene.openings.flatMap((opening) => {
    if (opening.edge === index || opening.edge === prev) return []
    const edge = opening.edge > index ? opening.edge - 1 : opening.edge
    return [{ ...opening, edge }]
  })
  return { ...scene, room: { ...scene.room, outline: next }, openings }
}

function shiftOpening(opening: Opening, splitEdge: number, along: number): Opening[] {
  if (opening.edge < splitEdge) return [opening]
  if (opening.edge > splitEdge) return [{ ...opening, edge: opening.edge + 1 }]
  const end = opening.offset + opening.width
  if (end <= along + 0.1) return [opening]
  if (opening.offset >= along - 0.1) return [{ ...opening, edge: opening.edge + 1, offset: round2(opening.offset - along) }]
  return []
}
