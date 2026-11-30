import { MM_PER_APP_UNIT, MM_PER_PIXEL_AT_UNIT_SCALE, WALL_THICKNESS_CM, toCadScale, type CadPoint } from './coordinates.ts'
import type { CadLayerName } from './preset.ts'
import { serializeForCad, type CadSource } from './serialize.ts'
import type { CadDimension, CadDocument, CadDoor, CadFurniture, CadText, CadWall, CadWindow } from './types.ts'

export type SceneEntityType = 'wall' | 'door' | 'window' | 'furniture' | 'text' | 'dimension'

type EntityBase<T extends SceneEntityType, G> = {
  id: string
  type: T
  layer: CadLayerName
  geometry: G
}

export type WallGeometry = {
  x1: number
  y1: number
  x2: number
  y2: number
  width: number
  height: number
  depth: number
  thickness: number
  rotation: number
  vertices: CadPoint[]
}

export type DoorGeometry = {
  x: number
  y: number
  x1: number
  y1: number
  x2: number
  y2: number
  width: number
  height: number
  depth: number
  rotation: number
  hingeSide: 'start' | 'end'
  swingDirection: 'in' | 'out'
  startAngle: number
  endAngle: number
  hinge: CadPoint
  closed: CadPoint
  open: CadPoint
}

export type WindowGeometry = {
  x: number
  y: number
  width: number
  height: number
  depth: number
  rotation: number
}

export type FurnitureGeometry = {
  x: number
  y: number
  width: number
  height: number
  depth: number
  rotation: number
  name: string
}

export type TextGeometry = {
  x: number
  y: number
  width: number
  height: number
  depth: number
  rotation: number
  content: string
  textHeight: number
}

export type DimensionGeometry = {
  x: number
  y: number
  x1: number
  y1: number
  x2: number
  y2: number
  width: number
  height: number
  depth: number
  rotation: number
  content: string
  textHeight: number
  p1: CadPoint
  p2: CadPoint
  offset: number
  offsetPoint: CadPoint
}

export type SceneEntity =
  | EntityBase<'wall', WallGeometry>
  | EntityBase<'door', DoorGeometry>
  | EntityBase<'window', WindowGeometry>
  | EntityBase<'furniture', FurnitureGeometry>
  | EntityBase<'text', TextGeometry>
  | EntityBase<'dimension', DimensionGeometry>

export type SceneExport = {
  unit: 'mm'
  origin: 'bottom-left'
  yAxis: 'up'
  scale: {
    appUnit: 'cm'
    millimetresPerAppUnit: number
    millimetresPerPixelAtUnitScale: number
  }
  entities: SceneEntity[]
}

/** Flatten the current plan into DXF-ready entities. App world stays centimetres. */
export function exportSceneData(source: CadSource): SceneExport {
  const document = serializeForCad(source)
  return {
    unit: 'mm',
    origin: 'bottom-left',
    yAxis: 'up',
    scale: {
      appUnit: 'cm',
      millimetresPerAppUnit: MM_PER_APP_UNIT,
      millimetresPerPixelAtUnitScale: MM_PER_PIXEL_AT_UNIT_SCALE,
    },
    entities: entitiesOf(document),
  }
}

function entitiesOf(document: CadDocument): SceneEntity[] {
  return [
    ...document.walls.map(wallEntity),
    ...document.doors.map(doorEntity),
    ...document.windows.map(windowEntity),
    ...document.furniture.map(furnitureEntity),
    ...document.texts.map(textEntity),
    ...document.dimensions.map(dimensionEntity),
  ]
}

function wallEntity(wall: CadWall): SceneEntity {
  const width = lengthOf(wall.x1, wall.y1, wall.x2, wall.y2)
  return {
    id: wall.id,
    type: 'wall',
    layer: wall.layer.name,
    geometry: {
      x1: wall.x1,
      y1: wall.y1,
      x2: wall.x2,
      y2: wall.y2,
      width,
      height: wall.thickness,
      depth: wall.thickness,
      thickness: wall.thickness,
      rotation: angleOf(wall.x1, wall.y1, wall.x2, wall.y2),
      vertices: wall.vertices,
    },
  }
}

function doorEntity(door: CadDoor): SceneEntity {
  return {
    id: door.id,
    type: 'door',
    layer: door.layer.name,
    geometry: {
      x: door.x,
      y: door.y,
      x1: door.hinge.x,
      y1: door.hinge.y,
      x2: door.closed.x,
      y2: door.closed.y,
      width: door.width,
      height: door.width,
      depth: toCadScale(WALL_THICKNESS_CM),
      rotation: door.rotation,
      hingeSide: door.hingeSide,
      swingDirection: door.swingDirection,
      startAngle: door.startAngle,
      endAngle: door.endAngle,
      hinge: door.hinge,
      closed: door.closed,
      open: door.open,
    },
  }
}

function windowEntity(window: CadWindow): SceneEntity {
  return {
    id: window.id,
    type: 'window',
    layer: window.layer.name,
    geometry: {
      x: window.x,
      y: window.y,
      width: window.width,
      height: window.depth,
      depth: window.depth,
      rotation: window.rotation,
    },
  }
}

function furnitureEntity(item: CadFurniture): SceneEntity {
  return {
    id: item.id,
    type: 'furniture',
    layer: item.layer.name,
    geometry: {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.depth,
      depth: item.depth,
      rotation: item.rotation,
      name: item.name,
    },
  }
}

function textEntity(text: CadText): SceneEntity {
  return {
    id: text.id,
    type: 'text',
    layer: text.layer.name,
    geometry: {
      x: text.x,
      y: text.y,
      width: 0,
      height: text.textHeight,
      depth: text.textHeight,
      rotation: text.rotation,
      content: text.content,
      textHeight: text.textHeight,
    },
  }
}

function dimensionEntity(dim: CadDimension): SceneEntity {
  const width = lengthOf(dim.p1.x, dim.p1.y, dim.p2.x, dim.p2.y)
  return {
    id: dim.id,
    type: 'dimension',
    layer: dim.layer.name,
    geometry: {
      x: dim.x,
      y: dim.y,
      x1: dim.p1.x,
      y1: dim.p1.y,
      x2: dim.p2.x,
      y2: dim.p2.y,
      width,
      height: dim.textHeight,
      depth: dim.textHeight,
      rotation: dim.rotation,
      content: dim.content,
      textHeight: dim.textHeight,
      p1: dim.p1,
      p2: dim.p2,
      offset: dim.offset,
      offsetPoint: dim.offsetPoint,
    },
  }
}

function lengthOf(x1: number, y1: number, x2: number, y2: number): number {
  return Math.round(Math.hypot(x2 - x1, y2 - y1))
}

function angleOf(x1: number, y1: number, x2: number, y2: number): number {
  const deg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
  return Math.round(((((deg % 360) + 360) % 360) * 100) / 100)
}
