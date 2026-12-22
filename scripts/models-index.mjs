// Makes src/data/models-index.json: which models are in the catalogue booklets
// and on which pages, so people can search for what they want to make.
// Usage: node scripts/models-index.mjs <folder with <set number>.pdf files>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { findOffset, parseContents, toLines, toModels } from '../src/lib/contents.ts'

const dir = process.argv[2]
const out = {}
await Promise.all(readdirSync(dir).filter((f) => /^\d{5}\.pdf$/.test(f)).map(async (f) => {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(join(dir, f))), verbosity: 0 }).promise
  const lines = async (n) => toLines((await (await doc.getPage(n)).getTextContent()).items
    .flatMap((it) => ('str' in it ? [{ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width }] : [])))
  for (let p = 1; p <= Math.min(5, doc.numPages); p++) {
    const entries = parseContents(await lines(p))
    if (entries.length < 2) continue
    const texts = new Map()
    for (const e of entries.slice(0, 6)) for (const d of [-2, -1, 0, 1, 2]) {
      const q = e.page + d
      if (q >= 1 && q <= doc.numPages && q !== p && !texts.has(q)) texts.set(q, (await lines(q)).join(' '))
    }
    out[f.slice(0, 5)] = toModels(entries, doc.numPages, findOffset(entries, (q) => texts.get(q)))
      .filter((m) => !m.ideasOnly && !/basics|parts list|tips/i.test(m.name)).map((m) => [m.name, m.page, m.endPage])
    return
  }
  // No contents page: the booklet is one big model (roller coasters and the like).
  out[f.slice(0, 5)] = /^786/.test(f) ? [] : [['', 1, doc.numPages]]
}))
const sorted = Object.fromEntries(Object.entries(out).filter(([, l]) => l.length).sort())
writeFileSync(new URL('../src/data/models-index.json', import.meta.url),
  '{\n' + Object.entries(sorted).map(([c, l]) => `"${c}": [\n${l.map((m) => '  ' + JSON.stringify(m)).join(',\n')}\n]`).join(',\n') + '\n}\n')
for (const [c, l] of Object.entries(out)) console.log(c, l.length, l.map((m) => `${m[0]}(${m[1]}-${m[2]})`).join('; '))
