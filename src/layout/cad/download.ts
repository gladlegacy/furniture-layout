import { serializeForCad } from './serialize.ts'
import { buildSectionDocument } from './sectionDrawing.ts'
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
  const name = cadFileName(filename)
  try {
    const { writeDwg } = await import('./dwg.ts')
    const bytes = writeDwg(serializeForCad(source))
    const copy = new Uint8Array(bytes.byteLength)
    copy.set(bytes)
    const blob = new Blob([copy], { type: 'application/acad' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error(error)
    window.alert('DWG 파일을 만들지 못했습니다.')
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
  const name = cadFileName(filename, 'section')
  try {
    const { writeDwg } = await import('./dwg.ts')
    const sectionDoc: CadDocument = buildSectionDocument(source, cut, spec, name.replace(/\.dwg$/i, ''))
    const bytes = writeDwg(sectionDoc)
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
    window.alert('단면도 DWG 파일을 만들지 못했습니다.')
  }
}
