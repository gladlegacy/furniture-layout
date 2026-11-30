import { writeFileSync } from 'node:fs'
import { DEFAULT_PROGRAM, generateUnitPlans } from '../src/layout/unitPlan.ts'
import { serializeForCad } from '../src/layout/cad/serialize.ts'
import { writeDxf } from '../src/layout/cad/dxf.ts'

const cad = serializeForCad({ kind: 'unit', plan: generateUnitPlans(DEFAULT_PROGRAM).plans[0] })
const dxf = writeDxf(cad)
writeFileSync(new URL('../reference/unit.dxf', import.meta.url), dxf, 'ascii')
const lines = dxf.split('\n')
console.log(lines.slice(0, 40).join('\n'))
console.log('---')
console.log({ bytes: dxf.length, lines: lines.length, line: (dxf.match(/^\s*0\nLINE$/gm) || []).length, text: (dxf.match(/^\s*0\nTEXT$/gm) || []).length, arc: (dxf.match(/^\s*0\nARC$/gm) || []).length })
