import { buildWorkingPlan } from './workingPlan.ts'
import type { CadDocument, CadSource } from './types.ts'

export type { CadSource }

export function serializeForCad(source: CadSource): CadDocument {
  return buildWorkingPlan(source)
}
