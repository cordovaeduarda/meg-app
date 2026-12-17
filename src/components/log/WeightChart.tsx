import { formatDay } from '@/lib/dates'

export type WeightPoint = { date: string; kg: number }

const kg = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

// Days between two 'YYYY-MM-DD' dates (noon avoids daylight-saving surprises)
function daysBetween(a: string, b: string) {
  return Math.round((new Date(`${b}T12:00`).getTime() - new Date(`${a}T12:00`).getTime()) / 86_400_000)
}

const W = 320
const H = 140
const PAD = { top: 12, right: 12, bottom: 22, left: 36 }

// A small line chart of weight over time. Points are placed by date, so a
// gap of two weeks between weighings looks like two weeks.
function WeightChart({ points }: { points: WeightPoint[] }) {
  if (points.length < 2) return null

  const first = points[0].date
  const span = Math.max(daysBetween(first, points.at(-1)!.date), 1)
  const values = points.map((p) => p.kg)
  // Pad the range a little so the line doesn't touch the edges; at least 0.5 kg tall
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = Math.max((max - min) * 0.15, 0.25)
  const lo = min - pad
  const hi = max + pad

  const x = (date: string) => PAD.left + (daysBetween(first, date) / span) * (W - PAD.left - PAD.right)
  const y = (value: number) => PAD.top + ((hi - value) / (hi - lo)) * (H - PAD.top - PAD.bottom)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.date).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')
  const last = points.at(-1)!

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full text-foreground"
      role="img"
      aria-label={`Weight from ${kg.format(points[0].kg)} kg on ${formatDay(first)} to ${kg.format(last.kg)} kg on ${formatDay(last.date)}`}
    >
      {/* Min and max guide lines with their values */}
      {[max, min].map((v) => (
        <g key={v} className="text-muted-foreground">
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.25} strokeDasharray="3 3" />
          <text x={PAD.left - 6} y={y(v)} dy="0.32em" textAnchor="end" fontSize="10" fill="currentColor">
            {kg.format(v)}
          </text>
        </g>
      ))}
      <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p) => (
        <circle key={p.date} cx={x(p.date)} cy={y(p.kg)} r={3} fill="currentColor">
          <title>{`${kg.format(p.kg)} kg · ${formatDay(p.date)}`}</title>
        </circle>
      ))}
      {/* First and last dates under the line */}
      <text x={x(first)} y={H - 6} fontSize="10" className="fill-muted-foreground">
        {formatDay(first)}
      </text>
      <text x={x(last.date)} y={H - 6} fontSize="10" textAnchor="end" className="fill-muted-foreground">
        {formatDay(last.date)}
      </text>
    </svg>
  )
}

export default WeightChart
