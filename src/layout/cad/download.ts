import { serializeForCad } from './serialize.ts'
import type { CadSource } from './types.ts'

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
