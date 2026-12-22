import { partPicture } from './knexPictures'
import type { Part } from '../lib/knex3d'

/** Picture of a part; `scale` = pixels for the length of one unit, the same for all parts next to each other. */
export function PartIcon({ part, scale = 64 }: { part: Part; scale?: number }) {
  const pic = partPicture(part)
  if (!pic.url) return null
  return <img className="part-pic" src={pic.url} alt="" draggable={false} style={{ width: pic.w * scale, height: 'auto', aspectRatio: `${pic.w} / ${pic.h}` }} />
}
