import { CAD_PRESET, cadLayerOf } from './preset.ts'
import type { CadStroke, CadText } from './types.ts'

type Box = { minX: number; minY: number; maxX: number; maxY: number }

export function buildTitleBlock(content: Box, title: string, extra?: { drawingNo?: string; project?: string }): { strokes: CadStroke[]; texts: CadText[] } {
  const margin = 2200
  const minX = content.minX - margin
  const minY = content.minY - margin
  const maxX = content.maxX + margin
  const maxY = content.maxY + margin
  const strokes: CadStroke[] = [
    closedRect(minX, minY, maxX, maxY),
    closedRect(minX + 180, minY + 180, maxX - 180, maxY - 180),
  ]
  const texts: CadText[] = []
  const symbolX = minX + 900
  const symbolY = minY + 900
  const r = 280
  strokes.push({ layer: 'A-ANNO-TTLB', kind: 'circle', center: { x: symbolX, y: symbolY }, radius: r })
  texts.push(titleText('sheet-no', symbolX, symbolY - 90, '1', 240))
  const nameX = symbolX + 420
  strokes.push({ layer: 'A-ANNO-TTLB', kind: 'line', a: { x: nameX, y: symbolY + 40 }, b: { x: nameX + 4200, y: symbolY + 40 } })
  strokes.push({ layer: 'A-ANNO-TTLB', kind: 'line', a: { x: nameX, y: symbolY - 220 }, b: { x: nameX + 4200, y: symbolY - 220 } })
  texts.push(titleText('sheet-name', nameX + 40, symbolY + 80, title || '평면 시안', CAD_PRESET.text.title))
  texts.push(titleText('sheet-scale', nameX + 40, symbolY - 380, '축척 : A1=1/150, A3=1/300', 140))

  const tableW = 4200
  const tableH = 1600
  const tx = maxX - 220 - tableW
  const ty = minY + 220
  strokes.push(closedRect(tx, ty, tx + tableW, ty + tableH))
  const rows = [0.28, 0.5, 0.72]
  for (const row of rows) {
    const y = ty + tableH * row
    strokes.push({ layer: 'A-ANNO-TTLB', kind: 'line', a: { x: tx, y }, b: { x: tx + tableW, y } })
  }
  strokes.push({ layer: 'A-ANNO-TTLB', kind: 'line', a: { x: tx + 1100, y: ty }, b: { x: tx + 1100, y: ty + tableH } })
  const date = new Date()
  const stamp = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
  const cells: [string, string, number][] = [
    ['공사명', extra?.project || '가구 배치 평면', 0.86],
    ['도면명', title || '평면 시안', 0.61],
    ['축척', 'A1=1/150', 0.39],
    ['도면번호', extra?.drawingNo || 'A-101', 0.14],
  ]
  for (const [key, value, frac] of cells) {
    const y = ty + tableH * frac
    texts.push(titleText(`tb-${key}`, tx + 80, y, key, 140))
    texts.push(titleText(`tbv-${key}`, tx + 1180, y, value, 150))
  }
  texts.push(titleText('tb-date', tx + 1180, ty + 40, stamp, 130))
  return { strokes, texts }
}

function closedRect(x1: number, y1: number, x2: number, y2: number): CadStroke {
  return {
    layer: 'A-ANNO-TTLB',
    kind: 'polyline',
    points: [
      { x: x1, y: y1 },
      { x: x2, y: y1 },
      { x: x2, y: y2 },
      { x: x1, y: y2 },
    ],
    closed: true,
  }
}

function titleText(id: string, x: number, y: number, content: string, height: number): CadText {
  return {
    id,
    layer: cadLayerOf('title'),
    x,
    y,
    content,
    textHeight: height,
    rotation: 0,
    kind: 'title',
  }
}
