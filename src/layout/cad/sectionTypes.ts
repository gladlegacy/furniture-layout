export type SectionAxis = 'h' | 'v'

export type SectionCut = {
  id: string
  mark: string
  axis: SectionAxis
  at: number
  look: 1 | -1
}

export type SectionSpec = {
  gl: number
  fl1: number
  stories: number
  storyHeight: number
  slab: number
  beam: number
  foundation: number
  footing: number
  plenum: number
  finishFloor: number
  insulation: number
  sill: number
  windowHeight: number
  doorHeight: number
  ceilingHeight: number
  parapet: number
  tread: number
  riser: number
  rail: number
  curtainBox: number
  lintel: number
}

export const DEFAULT_SECTION_SPEC: SectionSpec = {
  gl: 0,
  fl1: 450,
  stories: 1,
  storyHeight: 3600,
  slab: 210,
  beam: 550,
  foundation: 800,
  footing: 800,
  plenum: 500,
  finishFloor: 110,
  insulation: 130,
  sill: 900,
  windowHeight: 1500,
  doorHeight: 2100,
  ceilingHeight: 2400,
  parapet: 600,
  tread: 270,
  riser: 175,
  rail: 1000,
  curtainBox: 180,
  lintel: 200,
}

export type SectionHit =
  | { kind: 'wall'; along: number; thick: number; structure: boolean }
  | { kind: 'opening'; along: number; width: number; type: 'door' | 'window'; sill: number; height: number }
  | { kind: 'column'; along: number; size: number }
  | { kind: 'stair'; along0: number; along1: number }
  | { kind: 'space'; along0: number; along1: number; name: string; roomKind: string; drop: number }

export type SectionBehind = {
  along: number
  width: number
  height: number
  label: string
  kind: 'furniture' | 'door' | 'rail'
}

export type SectionSlice = {
  cut: SectionCut
  along0: number
  along1: number
  hits: SectionHit[]
  behind: SectionBehind[]
}

export function floorLevelOf(fl1: number, storyHeight: number, story: number): number {
  return fl1 + (story - 1) * storyHeight
}

export function roofLevelOf(spec: SectionSpec): number {
  const stories = Math.max(1, Math.round(spec.stories) || 1)
  return spec.fl1 + stories * spec.storyHeight
}

export function sectionLabel(cut: SectionCut): string {
  return `${cut.mark}-${cut.mark}'`
}

export function sectionAxisLabel(cut: SectionCut): string {
  return cut.axis === 'h' ? '가로' : '세로'
}
