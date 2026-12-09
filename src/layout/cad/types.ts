import type { Placed, Scene } from '../../types.ts'
import type { UnitPlan } from '../unitPlan.ts'
import type { CadPoint } from './coordinates.ts'
import type { CadLayer, CadLayerName, CadLinetypeName } from './preset.ts'

export type CadSource =
  | { kind: 'furniture'; name?: string; scene: Scene; placed?: Placed[] }
  | { kind: 'unit'; name?: string; plan: UnitPlan; furnitureByRoom?: Record<string, Placed[]> }

export type CadWallKind = 'structure' | 'partition'

export type CadWall = {
  id: string
  layer: CadLayer
  kind: CadWallKind
  x1: number
  y1: number
  x2: number
  y2: number
  thickness: number
  vertices: CadPoint[]
}

export type CadDoor = {
  id: string
  layer: CadLayer
  tag: string
  x: number
  y: number
  width: number
  rotation: number
  hingeSide: 'start' | 'end'
  swingDirection: 'in' | 'out'
  startAngle: number
  endAngle: number
  hinge: CadPoint
  closed: CadPoint
  open: CadPoint
  frame: CadPoint[][]
  leaf: CadPoint[]
  sliding?: boolean
}

export type CadWindow = {
  id: string
  layer: CadLayer
  tag: string
  x: number
  y: number
  width: number
  depth: number
  rotation: number
  frame: CadPoint[]
  glass: [CadPoint, CadPoint][]
}

export type CadFurniture = {
  id: string
  layer: CadLayer
  x: number
  y: number
  width: number
  depth: number
  rotation: number
  name: string
}

export type CadText = {
  id: string
  layer: CadLayer
  x: number
  y: number
  content: string
  textHeight: number
  rotation: number
  kind: 'space' | 'area' | 'label' | 'level' | 'tag' | 'number' | 'title'
}

export type CadDimension = {
  id: string
  layer: CadLayer
  tier: 1 | 2 | 3
  p1: CadPoint
  p2: CadPoint
  offset: number
  offsetPoint: CadPoint
  content: string
  textHeight: number
  rotation: number
  x: number
  y: number
}

export type CadHatch = {
  id: string
  layer: CadLayer
  pattern: 'ANSI31' | 'SOLID' | 'NET' | 'BATTING'
  angle: number
  spacing: number
  points: CadPoint[]
}

export type CadStroke = {
  layer: CadLayerName
  linetype?: CadLinetypeName
  kind: 'line' | 'arc' | 'circle' | 'polyline' | 'text'
  a?: CadPoint
  b?: CadPoint
  center?: CadPoint
  radius?: number
  startAngle?: number
  endAngle?: number
  points?: CadPoint[]
  closed?: boolean
  x?: number
  y?: number
  content?: string
  textHeight?: number
  rotation?: number
}

export type CadDocument = {
  unit: 'mm'
  origin: 'bottom-left'
  yAxis: 'up'
  scale: { appUnit: 'cm'; millimetresPerAppUnit: number }
  layers: CadLayer[]
  walls: CadWall[]
  doors: CadDoor[]
  windows: CadWindow[]
  furniture: CadFurniture[]
  fixtures: CadStroke[]
  hatches: CadHatch[]
  texts: CadText[]
  dimensions: CadDimension[]
}
