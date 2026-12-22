import type { Book } from '../lib/db'
import { CATALOG } from './catalog'
import { MODELS_3D } from './models3d'
import index from './models-index.json'
import { toDutch } from './names-nl'
import { SET_12418 } from './parts'
import { partsFor, type Model3D } from '../lib/knex3d'

// Everything you can make, over all booklets and our own 3D designs, so people
// search for "haai" and not for a booklet. models-index.json is made by
// scripts/models-index.mjs from the contents pages.

export type Theme = 'dieren' | 'rijden' | 'vliegen' | 'water' | 'kermis' | 'dingen'
export const THEMES: { id: Theme; label: string; emoji: string }[] = [
  { id: 'dieren', label: 'Dieren', emoji: '🦖' },
  { id: 'rijden', label: 'Rijden', emoji: '🚗' },
  { id: 'vliegen', label: 'Vliegen', emoji: '🚀' },
  { id: 'water', label: 'Water', emoji: '⛵' },
  { id: 'kermis', label: 'Kermis', emoji: '🎡' },
  { id: 'dingen', label: 'Dingen', emoji: '📷' },
]

export interface Build {
  /** `${code}-${page}-${part}`; for a family's own PDF the booklet id instead of the code. */
  id: string
  bookId: string
  /** Set number of the booklet; 'bouwbox' = our own design. */
  code: string
  /** The box you need for it. */
  box: string
  /** Another box that has all the parts too (counted from its 3D version). */
  fits?: string
  page: number
  endPage: number
  /** Two models on one page: 0 and 1. */
  part: number
  /** Name as in the booklet (stored); `dutch` is shown. */
  name: string
  dutch: string
  emoji: string
  theme: Theme
  /** From about which age a child can build it: our own estimate. */
  age: number
  /** Id of the 3D version. */
  m3d?: string
}

export const OWN_CODE = 'bouwbox'

// First match wins. Words from the English names.
const LOOK: [RegExp, string, Theme][] = [
  [/hammerhead|shark/, '🦈', 'dieren'], [/tyranno|dinosaur|t-rex|beasts/, '🦖', 'dieren'], [/fishing pole|gone fishin/, '🎣', 'water'],
  [/fishing boat|sailboat|catamaran|waverunner/, '⛵', 'water'], [/submarine/, '🤿', 'water'], [/surf/, '🏄', 'water'],
  [/inner tube|lifeguard/, '🛟', 'water'], [/anchor/, '⚓', 'water'], [/high diver/, '🤽', 'water'], [/clamming/, '🐚', 'water'], [/treasure/, '💰', 'water'],
  [/moose|squirrel/, '🐿️', 'dieren'], [/butterfly/, '🦋', 'dieren'], [/parrot|hummingbird/, '🦜', 'dieren'], [/elephant/, '🐘', 'dieren'],
  [/jellyfish/, '🪼', 'dieren'], [/swordfish|mudfish|fish/, '🐟', 'dieren'], [/turtle/, '🐢', 'dieren'], [/mantis/, '🦗', 'dieren'], [/dragon/, '🐉', 'dieren'],
  [/owl/, '🦉', 'dieren'], [/giraffe/, '🦒', 'dieren'], [/monkey/, '🐒', 'dieren'], [/whale/, '🐋', 'dieren'], [/lobster/, '🦞', 'dieren'],
  [/horse/, '🐴', 'dieren'], [/cow/, '🐮', 'dieren'], [/scorpion/, '🦂', 'dieren'],
  [/hot air balloon/, '🎈', 'vliegen'], [/helicopter/, '🚁', 'vliegen'], [/rocket|shuttle|moon/, '🚀', 'vliegen'], [/glider/, '🪂', 'vliegen'],
  [/plane|jet|bomber/, '✈️', 'vliegen'],
  [/ferris/, '🎡', 'kermis'], [/merry-go|swing ride/, '🎠', 'kermis'], [/coaster|lizard|hornet|fury/, '🎢', 'kermis'], [/octopus/, '🐙', 'kermis'],
  [/tractor/, '🚜', 'rijden'], [/bus/, '🚌', 'rijden'], [/motorcycle/, '🏍️', 'rijden'], [/cycle|wheeler/, '🚲', 'rijden'], [/scooter/, '🛴', 'rijden'],
  [/dump|tow|truck|steamroller|excavator/, '🚚', 'rijden'], [/car|rod|buggy|dragster|roadster|kart|cruiser|cyber/, '🚗', 'rijden'],
  [/robot|bot|cartwheeler/, '🤖', 'dingen'], [/ice cream/, '🍦', 'dingen'], [/tree/, '🌴', 'dingen'], [/skier/, '⛷️', 'dingen'], [/camera/, '📷', 'dingen'],
  [/apple/, '🍎', 'dingen'], [/trumpet/, '🎺', 'dingen'], [/megaphone/, '📣', 'dingen'], [/basket/, '🧺', 'dingen'], [/picture/, '🖼️', 'dingen'],
  [/skyscraper/, '🏙️', 'dingen'], [/wrench|drill/, '🔧', 'dingen'], [/tic-tac/, '⭕', 'dingen'],
]
const look = (name: string): { emoji: string; theme: Theme } => {
  const n = name.toLowerCase()
  const hit = LOOK.find(([re]) => re.test(n))
  return { emoji: hit?.[1] ?? '🧩', theme: hit?.[2] ?? 'dingen' }
}

// The 3D models come in small steps, so younger children manage them.
const AGE_3D: Record<string, number> = {
  '12418-ijshoorntje': 4, '12418-vis': 5, '12418-kokospalm': 6, '12418-vliegtuig': 7, '12418-skier': 7, '12418-raket': 8, '12418-catamaran': 8, '12418-graafmachine': 9, '12418-trex': 8, '12418-reuzenrad': 8, '16511-zweefmolen': 8,
  dino: 5, luchtballon: 4, camera: 5, reuzenrad: 7, draaimolen: 6,
}
/** Parts that box 12418 has too few of. It is the one box whose contents we know. */
export const shortage = (m: Model3D) =>
  partsFor(m).map((x) => ({ part: x.part, count: x.count - (SET_12418[x.part.id] ?? 0) })).filter((x) => x.count > 0)

/** Can you build it with one of these boxes? */
export const inBoxes = (b: Build, boxes: string[] = []) => boxes.includes(b.box) || (!!b.fits && boxes.includes(b.fits))

const ageFor = (pages: number) => (pages <= 1 ? 6 : pages === 2 ? 7 : pages === 3 ? 8 : 9)

const make = (b: Omit<Build, 'id' | 'dutch' | 'emoji' | 'theme'>, key = b.code): Build =>
  ({ ...b, id: `${key}-${b.page}-${b.part}`, dutch: toDutch(b.name), ...look(b.name) })

function fromCatalog(): Build[] {
  const out: Build[] = []
  for (const [code, list] of Object.entries(index as unknown as Record<string, [string, number, number][]>)) {
    const item = CATALOG.find((c) => c.code === code)
    if (!item) continue
    for (const [name, page, endPage] of list) {
      const m3d = MODELS_3D.filter((m) => m.code === code && m.page === page)
      const base = { bookId: 'cat-' + code, code, box: code, page, endPage }
      if (m3d.length) for (const m of m3d) out.push(make({ ...base, part: m.part ?? 0, name: m.name, age: AGE_3D[m.id] ?? 6, m3d: m.id, ...(code !== '12418' && shortage(m).length === 0 && { fits: '12418' }) }))
      else out.push(make({ ...base, part: 0, name: name || item.name, age: ageFor(endPage - page + 1) }))
    }
  }
  return out
}

const own: Build[] = MODELS_3D.filter((m) => m.code === OWN_CODE).map((m) =>
  make({ bookId: OWN_CODE, code: OWN_CODE, box: m.box!, page: m.page, endPage: m.page, part: 0, name: m.name, age: AGE_3D[m.id] ?? 6, m3d: m.id }))

export const BUILDS: Build[] = [...own, ...fromCatalog()]

/** Models from a family's own PDFs (not in the catalogue), read from their contents page. */
export const buildsFromBooks = (books: Book[]): Build[] =>
  books.filter((b) => !b.id.startsWith('cat-')).flatMap((b) => (b.models ?? []).filter((m) => !m.ideasOnly).map((m) =>
    make({ bookId: b.id, code: b.code ?? '', box: b.id, page: m.page, endPage: m.endPage, part: 0, name: m.name, age: ageFor(m.endPage - m.page + 1) }, b.id)))

export const buildFor = (r: { bookId: string; page: number; part?: number }, all: Build[] = BUILDS) =>
  all.find((b) => b.bookId === r.bookId && b.page === r.page && b.part === (r.part ?? 0))

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// What children and parents type, next to the names themselves.
const ALSO: [RegExp, string][] = [
  [/camera/i, 'fototoestel fotocamera foto'], [/ferris/i, 'rad kermis'], [/merry-go|swing ride/i, 'draaimolen carrousel kermis'],
  [/tyranno|dinosaur|beasts/i, 'dino dinosaurus trex'], [/plane|jet|bomber/i, 'vliegtuig'], [/car|rod|buggy|dragster|roadster|kart/i, 'auto raceauto'],
  [/boat|catamaran/i, 'boot schip'], [/ice cream/i, 'ijsje ijs'], [/tree/i, 'boom palmboom'], [/coaster|lizard|hornet|fury/i, 'achtbaan'], [/shark/i, 'haai vis'],
  [/cycle/i, 'motor fiets'], [/parrot|hummingbird|owl/i, 'vogel'], [/rocket|shuttle/i, 'raket ruimte'],
]

/** Search on what you want to make: Dutch, English, the theme or a set number. */
export function searchBuilds(list: Build[], query: string): Build[] {
  const words = norm(query).split(/\s+/).filter(Boolean)
  if (!words.length) return list
  const hay = (b: Build) => norm([b.dutch, b.name, b.code, THEMES.find((t) => t.id === b.theme)!.label, ...ALSO.filter(([re]) => re.test(b.name)).map(([, w]) => w)].join(' '))
  const starts = (b: Build) => (norm(b.dutch).startsWith(words[0]) ? 0 : 1)
  return list.filter((b) => words.every((w) => hay(b).includes(w))).sort((a, b) => starts(a) - starts(b))
}

/** Picture made from our own 3D model (shipped with the app). */
export const picture3d = (m3d: string) => `./modellen/${m3d}.webp`
