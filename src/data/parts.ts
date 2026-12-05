import type { Part } from '../lib/knex3d'

// K'NEX parts, made once and reused by every 3D model.
// Lengths: centre to centre, 1 = classic green rod. Each next rod is √2 longer.
// The thin "Imagine" rods (509xxx) follow the same steps; the short yellow one
// is as long as a classic green rod.

const R2 = Math.SQRT2
const slots = (n: number, step = 45) => Array.from({ length: n }, (_, i) => i * step)

const list: Part[] = [
  // classic rods
  { id: 'groen', kind: 'rod', name: 'groene staaf', color: '#38a83c', size: 'groot', length: 1 },
  { id: 'wit', kind: 'rod', name: 'witte staaf', color: '#eeeeea', size: 'groot', length: R2 },
  { id: 'blauw', kind: 'rod', name: 'blauwe staaf', color: '#1f6fd1', size: 'groot', length: 2 },
  { id: 'geel', kind: 'rod', name: 'gele staaf', color: '#f5b51b', size: 'groot', length: 2 * R2 },
  { id: 'rood', kind: 'rod', name: 'rode staaf', color: '#d8262e', size: 'groot', length: 4 },
  { id: 'limoen', kind: 'rod', name: 'groen-gele staaf', color: '#8fd14f', size: 'groot', length: R2 },
  // thin rods
  { id: 'i-zwart', kind: 'rod', name: 'mini zwart staafje', color: '#3a3a3a', size: 'klein', length: R2 / 2 },
  { id: 'i-geel', kind: 'rod', name: 'dunne gele staaf', color: '#f7c531', size: 'klein', length: 1 },
  { id: 'i-grijs', kind: 'rod', name: 'dunne grijze staaf', color: '#9a9ea3', size: 'klein', length: R2 },

  // classic connectors (flat)
  { id: 'c-wit', kind: 'connector', name: 'witte ster', color: '#e8eae5', size: 'groot', slots: slots(8) },
  { id: 'c-blauw', kind: 'connector', name: 'blauwe ster', color: '#2162c4', size: 'groot', slots: slots(8) },
  { id: 'c-groen', kind: 'connector', name: 'groen verbindingsstuk', color: '#2f9e3f', size: 'groot', slots: slots(4) },
  { id: 'c-geel', kind: 'connector', name: 'geel verbindingsstuk', color: '#f1b51c', size: 'groot', slots: slots(5) },
  { id: 'c-rood', kind: 'connector', name: 'rood hoekje', color: '#d42a2a', size: 'groot', slots: slots(3) },
  { id: 'c-grijs', kind: 'connector', name: 'grijs hoekje', color: '#cfd1cd', size: 'groot', slots: slots(2) },
  // small (Imagine) connectors
  { id: 'k-rood', kind: 'connector', name: 'klein rood stuk', color: '#e0302b', size: 'klein', slots: slots(5) },
  { id: 'k-zwart', kind: 'connector', name: 'kleine zwarte ster', color: '#262626', size: 'klein', slots: slots(8) },
  { id: 'k-geel', kind: 'connector', name: 'klein geel hoekje', color: '#f2b01e', size: 'klein', slots: slots(3) },
  { id: 'k-blauw', kind: 'connector', name: 'klein blauw stuk', color: '#2468c8', size: 'klein', slots: slots(5) },
  { id: 'k-lichtgrijs', kind: 'connector', name: 'klein lichtgrijs stuk', color: '#d9dbd6', size: 'klein', slots: slots(5) },
  { id: 'k-bol', kind: 'hub', name: 'grijze bol', color: '#8e9296', size: 'klein' },

  // on a rod
  { id: 'wiel', kind: 'wheel', name: 'wiel', color: '#b9bcc0', size: 'groot' },
  { id: 'ring-blauw', kind: 'spacer', name: 'blauw ringetje', color: '#3ab0e0', size: 'klein' },
  { id: 'ring-grijs', kind: 'spacer', name: 'grijs bussje', color: '#8d9095', size: 'groot' },
  { id: 'klem-limoen', kind: 'spacer', name: 'groen-geel klemmetje', color: '#c6db2b', size: 'klein' },
  { id: 'klem-oranje', kind: 'spacer', name: 'oranje klemmetje', color: '#f08a24', size: 'klein' },
  { id: 'dop', kind: 'cap', name: 'zwart dopje', color: '#262626', size: 'klein' },
  { id: 'kapje', kind: 'cap', name: 'beige kapje', color: '#e6d8b8', size: 'groot' },
]

export const PARTS: Record<string, Part> = Object.fromEntries(list.map((p) => [p.id, p]))

/** What is in the box of set 12418 (35 Model Ultimate), from the parts list on page 2. */
export const SET_12418: Record<string, number> = {
  groen: 38, wit: 24, blauw: 10, geel: 9, limoen: 8,
  'i-zwart': 40, 'i-geel': 48, 'i-grijs': 21,
  'c-wit': 7, 'c-blauw': 6, 'c-groen': 10, 'c-geel': 9, 'c-rood': 11, 'c-grijs': 6,
  'k-rood': 10, 'k-zwart': 9, 'k-geel': 10, 'k-blauw': 14, 'k-lichtgrijs': 10, 'k-bol': 10,
  wiel: 4, 'ring-blauw': 16, 'ring-grijs': 6, 'klem-limoen': 5, 'klem-oranje': 9, dop: 10, kapje: 4,
}
