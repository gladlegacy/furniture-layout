import { serializeForCad } from './serialize.ts'
import { buildSectionDocument } from './sectionDrawing.ts'
import { buildPlanSectionSet } from './composeSet.ts'
import { DEFAULT_SECTION_SPEC, type SectionCut, type SectionSpec } from './sectionTypes.ts'
import type { CadDocument, CadSource } from './types.ts'

export function cadFileName(name: string | undefined, fallback = 'plan'): string {
  const stem = (name ?? '')
    .replace(/\.(json|dxf|dwg)$/i, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return `${stem || fallback}.dwg`
}

export async function downloadDwg(source: CadSource, filename = 'plan.dwg'): Promise<void> {
  await saveDwg(serializeForCad(source), filename, 'DWG 파일을 만들지 못했습니다.')
}

export async function downloadPlanSectionSet(
  source: CadSource,
  cuts: SectionCut[] = [],
  spec: SectionSpec = DEFAULT_SECTION_SPEC,
  filename = '평단면도.dwg',
): Promise<void> {
  const stem = cadFileName(filename, '평단면도').replace(/\.dwg$/i, '')
  const base = stem.replace(/\s*평단면도$/, '').trim() || source.name || '도면'
  await saveDwg(buildPlanSectionSet(source, cuts, spec, base), `${base} 평단면도`, '평단면도 DWG 파일을 만들지 못했습니다.')
}

async function saveDwg(document: CadDocument, filename: string, failMessage: string): Promise<void> {
  const name = cadFileName(filename)
  try {
    const { writeDwg } = await import('./dwg.ts')
    const bytes = writeDwg(document)
    const copy = new Uint8Array(bytes.byteLength)
    copy.set(bytes)
    const blob = new Blob([copy], { type: 'application/acad' })
    const url = URL.createObjectURL(blob)
    const link = window.document.createElement('a')
    link.href = url
    link.download = name
    window.document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error(error)
    window.alert(failMessage)
  }
}

export function cadDxfFileName(name: string | undefined, fallback = 'section'): string {
  return cadFileName(name, fallback).replace(/\.dwg$/i, '.dxf')
}

export async function exportSectionDxf(
  source: CadSource,
  cut: SectionCut,
  spec: SectionSpec = DEFAULT_SECTION_SPEC,
  filename = 'section.dwg',
): Promise<void> {
  await saveDwg(
    buildSectionDocument(source, cut, spec, cadFileName(filename, 'section').replace(/\.dwg$/i, '')),
    filename,
    '단면도 DWG 파일을 만들지 못했습니다.',
  )
}
