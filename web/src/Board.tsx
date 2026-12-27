import { useEffect, useState } from 'react'
import type { LeaderRow, Metric } from '../../shared/types'
import type { Me } from './App'
import { get } from './api'
import { km, kmh, metres } from './format'

const METRICS: [Metric, string, (v: number) => string][] = [
  ['vertical', 'Vertical', (v) => `${metres(v)} m`],
  ['maxSpeed', 'Top speed', (v) => `${kmh(v)} km/h`],
  ['distance', 'Distance', (v) => `${km(v)} km`],
  ['runs', 'Runs', String],
  ['bestAir', 'Best air', (v) => `${v.toFixed(2)} s`],
]

export function Board({ me }: { me: Me }) {
  const [metric, setMetric] = useState<Metric>('vertical')
  const [rows, setRows] = useState<LeaderRow[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let stale = false
    get<LeaderRow[]>(`/leaderboard?metric=${metric}`).then((r) => { if (!stale) { setRows(r); setError('') } }, (e) => { if (!stale) setError(e.message) })
    return () => { stale = true }
  }, [metric])
  const format = METRICS.find((m) => m[0] === metric)![2]
  return (
    <>
      <h1>Leaderboard</h1>
      <p className="muted">You and everyone you've shared a ski day with.</p>
      <div className="chips" role="group" aria-label="Rank by">
        {METRICS.map(([id, label]) => <button key={id} aria-pressed={id === metric} onClick={() => { setMetric(id); setRows(null) }}>{label}</button>)}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {rows?.length === 0 && <p className="empty">Nothing here yet. Track a run and it shows up.</p>}
      <ol className="board">
        {rows?.map((r) => (
          <li key={r.id} className={r.id === me.id ? 'me' : ''}>
            <span>{r.username}{r.id === me.id && ' (you)'}</span><b>{format(r.value)}</b>
            <i style={{ width: `${(r.value / rows[0]!.value) * 100}%` }} />
          </li>
        ))}
      </ol>
    </>
  )
}
