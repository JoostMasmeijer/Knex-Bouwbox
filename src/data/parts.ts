import type { Part } from '../lib/knex3d'

// K'NEX parts as in the parts list of booklet 12418 (page 2), made once and
// reused by every 3D model. `no` is the number printed there; colours are
// sampled from it. Lengths: centre to centre, 1 = green rod; each next √2 longer.

const R2 = Math.SQRT2
const slots = (n: number) => Array.from({ length: n }, (_, i) => i * 45)

const list: (Part & { inBox: number })[] = [
  // classic rods
  { id: 'groen', no: '90950', inBox: 38, kind: 'rod', name: 'groene staaf', color: '#0b7f3a', size: 'groot', length: 1 },
  { id: 'wit', no: '90951', inBox: 24, kind: 'rod', name: 'witte staaf', color: '#f1f1ee', size: 'groot', length: R2 },
  { id: 'blauw', no: '90952', inBox: 10, kind: 'rod', name: 'blauwe staaf', color: '#0f68b4', size: 'groot', length: 2 },
  { id: 'geel', no: '90953', inBox: 9, kind: 'rod', name: 'gele staaf', color: '#f6b71c', size: 'groot', length: 2 * R2 },
  // from thick to thin
  { id: 'roze', no: '530801', inBox: 8, kind: 'rod', name: 'roze staaf', color: '#ee3a5e', size: 'groot', toSize: 'klein', length: 1 },
  { id: 'limoen', no: '530902', inBox: 8, kind: 'rod', name: 'lichtgroene staaf', color: '#8ccb2f', size: 'groot', toSize: 'klein', length: R2 },
  // thin rods
  { id: 'i-zwart', no: '509502', inBox: 40, kind: 'rod', name: 'zwart staafje', color: '#2a2a2c', size: 'klein', length: R2 / 2 },
  { id: 'i-geel', no: '509512', inBox: 48, kind: 'rod', name: 'dun geel staafje', color: '#f6b71c', size: 'klein', length: 1 },
  { id: 'i-grijs', no: '509522', inBox: 21, kind: 'rod', name: 'dun grijs staafje', color: '#8c8c8e', size: 'klein', length: R2 },
  { id: 'i-rood', no: '509532', inBox: 10, kind: 'rod', name: 'dunne rode staaf', color: '#e01f26', size: 'klein', length: 2 },
  { id: 'i-paars', no: '509542', inBox: 2, kind: 'rod', name: 'dunne paarse staaf', color: '#47298a', size: 'klein', length: 2 * R2 },
  { id: 'i-blauw', no: '509552', inBox: 2, kind: 'rod', name: 'dunne blauwe staaf', color: '#0c639f', size: 'klein', length: 4 },

  // classic connectors (flat)
  { id: 'c-wit', no: '90908', inBox: 7, kind: 'connector', name: 'witte ster', color: '#e6e7e1', size: 'groot', slots: slots(8) },
  { id: 'c-blauw', no: '90907', inBox: 6, kind: 'connector', name: 'blauwe ster', color: '#0f62ad', size: 'groot', slots: slots(7), notch: 315 },
  { id: 'c-groen', no: '90905', inBox: 10, kind: 'connector', name: 'groen stuk', color: '#0b7f3a', size: 'groot', slots: slots(4) },
  { id: 'c-geel', no: '90906', inBox: 9, kind: 'connector', name: 'geel stuk', color: '#eeb01f', size: 'groot', slots: slots(5) },
  { id: 'c-rood', no: '90904', inBox: 11, kind: 'connector', name: 'rood stuk', color: '#d8161e', size: 'groot', slots: slots(3) },
  { id: 'c-grijs', no: '90903', inBox: 6, kind: 'connector', name: 'lichtgrijs stuk', color: '#c8c8bc', size: 'groot', slots: slots(2) },
  // small (Imagine) connectors
  { id: 'k-rood', no: '509062', inBox: 10, kind: 'connector', name: 'klein rood stuk', color: '#d8161e', size: 'klein', slots: slots(5) },
  { id: 'k-zwart', no: '509081', inBox: 9, kind: 'connector', name: 'zwarte ster', color: '#29292b', size: 'klein', slots: slots(8) },
  { id: 'k-geel', no: '509042', inBox: 10, kind: 'connector', name: 'klein geel stuk', color: '#eeb01f', size: 'klein', slots: slots(3) },
  { id: 'k-oranje', no: '509032', inBox: 9, kind: 'connector', name: 'klein oranje stuk', color: '#ee7d1f', size: 'klein', slots: slots(2) },
  { id: 'k-lichtgrijs', no: '509052', inBox: 10, kind: 'connector', name: 'klein lichtgrijs stuk', color: '#cfcfc4', size: 'klein', slots: slots(4) },
  { id: 'k-grijs', no: '509072', inBox: 10, kind: 'connector', name: 'kleine grijze ster', color: '#7d7e80', size: 'klein', slots: slots(7), notch: 315 },
  { id: 'c-schuif', no: '909091', inBox: 12, kind: 'connector', name: 'donkergrijs schuifstuk', color: '#7d7e80', size: 'groot', slots: slots(4), notch: 180 },
  { id: 'k-schuif', no: '509092', inBox: 14, kind: 'connector', name: 'klein blauw schuifstuk', color: '#0f62ad', size: 'klein', slots: slots(4), notch: 180 },
  { id: 'c-oranje', no: '90902', inBox: 10, kind: 'connector', name: 'oranje recht stuk', color: '#ee6a1f', size: 'groot', slots: [0, 180] },
  { id: 'c-paars', no: '909011', inBox: 10, kind: 'connector', name: 'paars eindstuk', color: '#3f2585', size: 'groot', slots: [0] },
  { id: 'c-beige', no: '90900', inBox: 4, kind: 'connector', name: 'beige haakje', color: '#e2c48d', size: 'groot', slots: [0], peg: true },
  { id: 'k-groen', no: '509012', inBox: 18, kind: 'connector', name: 'klein groen eindstuk', color: '#0b7f3a', size: 'klein', slots: [0] },
  { id: 'k-paars', no: '509022', inBox: 12, kind: 'connector', name: 'klein paars recht stuk', color: '#3f2585', size: 'klein', slots: [0, 180] },
  { id: 'k-haak', no: '509002', inBox: 3, kind: 'connector', name: 'lichtblauw haakje', color: '#1fa9dc', size: 'klein', slots: [0], peg: true },

  // joins a thick and a thin rod
  { id: 'klem', no: '531100', inBox: 5, kind: 'adapter', name: 'geel-groen klemmetje', color: '#d3de24', size: 'groot' },
  // on a rod
  { id: 'wiel', no: '91978', inBox: 4, kind: 'wheel', name: 'wiel', color: '#b3b6c2', size: 'groot' },
  { id: 'band', no: '91975', inBox: 4, kind: 'wheel', name: 'zwarte band', color: '#1d1d1f', size: 'groot' },
  { id: 'ring-blauw', no: '90994', inBox: 16, kind: 'spacer', name: 'blauw ringetje', color: '#1fa9dc', size: 'groot' },
  { id: 'ring-grijs', no: '91224', inBox: 6, kind: 'spacer', name: 'grijs busje', color: '#85868d', size: 'groot' },
  { id: 'k-ring', no: '512242', inBox: 4, kind: 'spacer', name: 'klein grijsblauw busje', color: '#7f9fc4', size: 'klein' },
  { id: 'k-ring-blauw', no: '530400', inBox: 6, kind: 'spacer', name: 'klein blauw busje', color: '#1a52b8', size: 'klein' },
  { id: 'k-ring-wit', no: '530600', inBox: 7, kind: 'spacer', name: 'klein wit busje', color: '#eceee9', size: 'klein' },
  { id: 'k-dop', no: '516400', inBox: 8, kind: 'cap', name: 'klein zwart dopje', color: '#2c2c2e', size: 'klein' },
  { id: 'dop', no: '848900', inBox: 10, kind: 'cap', name: 'zwart dopje', color: '#2c2c2e', size: 'groot' },
]

export const PARTS: Record<string, Part> = Object.fromEntries(list.map(({ inBox: _, ...p }) => [p.id, p]))

/** How many of each are in the box of set 12418 (35 Model Ultimate). */
export const SET_12418: Record<string, number> = Object.fromEntries(list.map((p) => [p.id, p.inBox]))
