import { writeFileSync } from 'node:fs'
import { DwgReader, Line, TextEntity, Arc } from '@node-projects/acad-ts'
import { DEFAULT_PROGRAM, generateUnitPlans } from '../src/layout/unitPlan.ts'
import { serializeForCad } from '../src/layout/cad/serialize.ts'
import { writeDwg } from '../src/layout/cad/dwg.ts'

const cad = serializeForCad({ kind: 'unit', plan: generateUnitPlans(DEFAULT_PROGRAM).plans[0] })
const dwg = writeDwg(cad)
const out = new URL('../reference/unit.dwg', import.meta.url)
writeFileSync(out, dwg)
const buffer = dwg.buffer.slice(dwg.byteOffset, dwg.byteOffset + dwg.byteLength)
const read = DwgReader.readFromStream(buffer)
let line = 0
let text = 0
let arc = 0
for (const entity of read.modelSpace?.entities ?? []) {
  if (entity instanceof Line) line += 1
  if (entity instanceof TextEntity) text += 1
  if (entity instanceof Arc) arc += 1
}
const magic = Buffer.from(dwg.subarray(0, 6)).toString('ascii')
const vport = [...(read.vPorts ?? [])][0]
console.log({
  file: out.pathname,
  bytes: dwg.byteLength,
  magic,
  line,
  text,
  arc,
  view: vport ? { center: [vport.center.x, vport.center.y], height: vport.viewHeight, mode: vport.viewMode } : null,
  extents: [read.header?.modelSpaceExtMin, read.header?.modelSpaceExtMax],
  layers: [...(read.layers ?? [])].map((layer) => layer.name),
})
