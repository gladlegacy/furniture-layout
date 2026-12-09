export type CadLinetypeName = 'CONTINUOUS' | 'CENTER' | 'HIDDEN'

export type CadLayerName =
  | 'A-CLINE'
  | 'A-GRID'
  | 'A-WALL-STRU'
  | 'A-WALL-STR'
  | 'A-WALL-PART'
  | 'A-WALL-FIN'
  | 'A-WALL'
  | 'A-COL'
  | 'A-DOOR'
  | 'A-DOOR-SWING'
  | 'A-GLAZ'
  | 'A-WIND'
  | 'A-FIXT'
  | 'A-FURN'
  | 'A-HATCH'
  | 'A-SHAFT'
  | 'A-ANNO-DIMS'
  | 'A-DIM'
  | 'A-ANNO-TEXT'
  | 'A-TEXT'
  | 'A-ANNO-TTLB'
  | 'A-SECT-MARK'
  | 'A-SECT-STR'
  | 'A-SECT-ELEV'
  | 'A-SECT-FIN'
  | 'A-SECT-INS'

export type CadLayer = {
  name: CadLayerName
  color: number
  label: string
  linetype: CadLinetypeName
  lineweight: number
}

/** Hundredths of a millimetre (DXF group 370 / AutoCAD lineweight). */
export const CAD_LINETYPES: Record<CadLinetypeName, { description: string; pattern: number[] }> = {
  CONTINUOUS: { description: 'Solid line', pattern: [] },
  CENTER: { description: 'Center ____ _ ____ _', pattern: [800, -150, 120, -150] },
  HIDDEN: { description: 'Hidden __ __ __', pattern: [250, -125] },
}

export const CAD_PRESET = {
  unit: 'mm' as const,
  structureThickness: 200,
  partitionThickness: 100,
  columnSize: 400,
  finishOffset: 40,
  frame: 40,
  leaf: 40,
  glassGap: 18,
  hatch: { pattern: 'SOLID' as const, angle: 45, spacing: 50 },
  tile: 300,
  dim: { tier1: 1800, tier2: 3000, tier3: 4200, textHeight: 160, tick: 90, bubble: 360, gridOverrun: 5600, exo: 400, textLift: 140 },
  jamb: 120,
  text: { room: 280, sub: 180, tag: 160, title: 320 },
}

export const CAD_LAYERS: Record<string, CadLayer> = {
  grid: { name: 'A-GRID', color: 1, label: '구조 중심선', linetype: 'CENTER', lineweight: 9 },
  cline: { name: 'A-CLINE', color: 1, label: '중심선', linetype: 'CENTER', lineweight: 9 },
  structure: { name: 'A-WALL-STR', color: 7, label: 'RC 내력벽', linetype: 'CONTINUOUS', lineweight: 40 },
  structureLegacy: { name: 'A-WALL-STRU', color: 7, label: 'RC 내력벽', linetype: 'CONTINUOUS', lineweight: 40 },
  partition: { name: 'A-WALL-PART', color: 8, label: '비내력벽', linetype: 'CONTINUOUS', lineweight: 18 },
  finish: { name: 'A-WALL-FIN', color: 8, label: '마감선', linetype: 'CONTINUOUS', lineweight: 18 },
  wall: { name: 'A-WALL', color: 7, label: '벽체', linetype: 'CONTINUOUS', lineweight: 40 },
  column: { name: 'A-COL', color: 7, label: '기둥', linetype: 'CONTINUOUS', lineweight: 40 },
  door: { name: 'A-DOOR', color: 2, label: '문', linetype: 'CONTINUOUS', lineweight: 13 },
  swing: { name: 'A-DOOR-SWING', color: 2, label: '문 개폐호', linetype: 'HIDDEN', lineweight: 13 },
  glazing: { name: 'A-GLAZ', color: 4, label: '창호', linetype: 'CONTINUOUS', lineweight: 13 },
  window: { name: 'A-WIND', color: 4, label: '창문', linetype: 'CONTINUOUS', lineweight: 13 },
  fixture: { name: 'A-FIXT', color: 2, label: '위생기구', linetype: 'CONTINUOUS', lineweight: 13 },
  furniture: { name: 'A-FURN', color: 4, label: '가구', linetype: 'CONTINUOUS', lineweight: 13 },
  hatch: { name: 'A-HATCH', color: 8, label: '해치', linetype: 'CONTINUOUS', lineweight: 5 },
  shaft: { name: 'A-SHAFT', color: 5, label: 'PD/AD/EPS', linetype: 'CONTINUOUS', lineweight: 25 },
  dimension: { name: 'A-ANNO-DIMS', color: 8, label: '치수', linetype: 'CONTINUOUS', lineweight: 9 },
  dim: { name: 'A-DIM', color: 8, label: '치수', linetype: 'CONTINUOUS', lineweight: 9 },
  anno: { name: 'A-ANNO-TEXT', color: 7, label: '문자', linetype: 'CONTINUOUS', lineweight: 18 },
  text: { name: 'A-TEXT', color: 7, label: '문자', linetype: 'CONTINUOUS', lineweight: 18 },
  title: { name: 'A-ANNO-TTLB', color: 7, label: '도곽', linetype: 'CONTINUOUS', lineweight: 25 },
  sectionMark: { name: 'A-SECT-MARK', color: 1, label: '단면 절단선', linetype: 'HIDDEN', lineweight: 25 },
  sectionCut: { name: 'A-SECT-STR', color: 7, label: '단면 절단 구조', linetype: 'CONTINUOUS', lineweight: 45 },
  sectionElev: { name: 'A-SECT-ELEV', color: 8, label: '단면 투영', linetype: 'CONTINUOUS', lineweight: 13 },
  sectionFin: { name: 'A-SECT-FIN', color: 8, label: '단면 마감', linetype: 'CONTINUOUS', lineweight: 18 },
  sectionIns: { name: 'A-SECT-INS', color: 8, label: '단열재', linetype: 'CONTINUOUS', lineweight: 5 },
}

export function cadLayerOf(kind: keyof typeof CAD_LAYERS): CadLayer {
  return CAD_LAYERS[kind]!
}

export function presetLayers(): CadLayer[] {
  const seen = new Set<string>()
  return Object.values(CAD_LAYERS).filter((layer) => {
    if (seen.has(layer.name)) return false
    seen.add(layer.name)
    return true
  })
}

export function formatArchMm(mm: number): string {
  return Math.round(Math.abs(mm)).toLocaleString('en-US')
}

export function formatArchCm(cm: number): string {
  return formatArchMm(cm * 10)
}
