import { connectorWalls } from '../lib/partShapes'

// The logo is a real part: a yellow connector with three white rods, like the app icon.
const { bars } = connectorWalls([0, 45, 90, 135, 180], 'groot')

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-58 -86 116 100" aria-hidden="true">
      <g stroke="#fff" strokeWidth="17" strokeLinecap="round">
        {[45, 90, 135].map((a) => <path key={a} d={`M0 0L${84 * Math.cos((a * Math.PI) / 180)} ${-84 * Math.sin((a * Math.PI) / 180)}`} strokeDasharray="0 36 48 99" />)}
      </g>
      <g stroke="#ffc62e" strokeWidth="6" strokeLinecap="round" fill="none">
        {bars.map((b, i) => <path key={i} d={`M${b.x0 * 100} ${-b.y0 * 100}L${b.x1 * 100} ${-b.y1 * 100}`} />)}
        <circle r="11" />
      </g>
    </svg>
  )
}
