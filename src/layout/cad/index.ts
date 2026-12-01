export { fromCadCoordinates, fromCadScale, invertScreenY, MM_PER_APP_UNIT, MM_PER_PIXEL_AT_UNIT_SCALE, toCadCoordinates, toCadCoordinatesFromScreen, toCadScale, toCadScaleFromPixels, WALL_THICKNESS_CM } from './coordinates.ts'
export { CAD_LAYERS, CAD_PRESET, cadLayerOf, presetLayers } from './layers.ts'
export { serializeForCad, type CadSource } from './serialize.ts'
export { cadDxfFileName, cadFileName, downloadDwg, downloadPlanSectionSet, exportSectionDxf } from './download.ts'
export { buildPlanSectionSet, cutsForSet } from './composeSet.ts'
export { buildSectionDocument } from './sectionDrawing.ts'
export { defaultSectionCut, extractSectionSlice, MAX_CUTS_PER_AXIS, nextCutAt, nextCutMark, planSectionCut, planSectionCuts } from './extractSection.ts'
export { DEFAULT_SECTION_SPEC, sectionAxisLabel, sectionLabel, type SectionCut, type SectionSpec } from './sectionTypes.ts'
export { dimSumMm } from './grid.ts'
export { writeDwg } from './dwg.ts'
export { downloadDxf, writeDxf } from './dxf.ts'
export { buildWorkingPlan } from './workingPlan.ts'
export { exportSceneData } from './exportSceneData.ts'
export type {
  DimensionGeometry,
  DoorGeometry,
  FurnitureGeometry,
  SceneEntity,
  SceneEntityType,
  SceneExport,
  TextGeometry,
  WallGeometry,
  WindowGeometry,
} from './exportSceneData.ts'
export type { CadDimension, CadDocument, CadDoor, CadFurniture, CadHatch, CadStroke, CadText, CadWall, CadWindow } from './types.ts'
export type { CadPoint, ScreenView } from './coordinates.ts'
export type { CadLayer, CadLayerName } from './layers.ts'
