import { partsFor, type Model3D } from '../lib/knex3d'
import { PartIcon } from './PartIcon'

/** All parts of a model, to lay ready before starting. */
export default function PartsNeeded({ model }: { model: Model3D }) {
  return (
    <ul className="needed">
      {partsFor(model).map(({ part, count }) => (
        <li key={part.id}><b>{count}×</b><span className="n-pic"><PartIcon part={part} scale={46} /></span><small>{part.name}</small></li>
      ))}
    </ul>
  )
}
