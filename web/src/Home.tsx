import { useEffect, useState, type FormEvent } from 'react'
import type { Day, DaySummary } from '../../shared/types'
import type { Me } from './App'
import { get, post } from './api'
import { date, km, kmh, metres, runs } from './format'

export function Home({ me, invite }: { me: Me; invite?: string }) {
  const [days, setDays] = useState<DaySummary[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { get<DaySummary[]>('/days').then(setDays, (e) => setError(e.message)) }, [])

  async function open(e: FormEvent<HTMLFormElement>, path: string) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const day = await post<Day>(path, Object.fromEntries(new FormData(e.currentTarget)))
      location.hash = `/day/${day.id}`
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  const active = days?.filter((d) => !d.endedAt) ?? []
  const past = days?.filter((d) => d.endedAt) ?? []
  const t = me.totals
  return (
    <>
      <h1>Hi {me.username}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {active.map((d) => (
        <a key={d.id} className="active-day" href={`#/day/${d.id}`}>
          <strong>{d.name}</strong>
          <span>{[d.location, `${d.memberCount} ${d.memberCount === 1 ? 'person' : 'people'}`, `started ${date(d.startedAt)}`].filter(Boolean).join(', ')}</span>
          <b>Open the map</b>
        </a>
      ))}
      <div className="two">
        <form className="card" onSubmit={(e) => open(e, '/days/join')}>
          <h2>Join friends</h2>
          <label>Code<input key={invite} name="code" className="code" defaultValue={invite} autoFocus={!!invite} required maxLength={12} autoCapitalize="characters" autoComplete="off" /></label>
          <button className={invite ? 'primary' : ''} disabled={busy}>Join the day</button>
        </form>
        <form className="card" onSubmit={(e) => open(e, '/days')}>
          <h2>Start a ski day</h2>
          <label>Name<input name="name" required maxLength={60} defaultValue={new Date().toLocaleDateString('en', { weekday: 'long' })} /></label>
          <label>Resort (optional)<input name="location" maxLength={60} /></label>
          <button className={invite ? '' : 'primary'} disabled={busy}>Start the day</button>
        </form>
      </div>
      {t.runs > 0 && (
        <section>
          <h2>All time</h2>
          <dl className="stats">
            <div><dt>Days</dt><dd>{t.days}</dd></div>
            <div><dt>Runs</dt><dd>{t.runs}</dd></div>
            <div><dt>Distance</dt><dd>{km(t.distance)}<small> km</small></dd></div>
            <div><dt>Vertical</dt><dd>{metres(t.vertical)}<small> m</small></dd></div>
            <div><dt>Top speed</dt><dd>{kmh(t.maxSpeed)}<small> km/h</small></dd></div>
            <div><dt>Best air</dt><dd>{t.bestAir ? t.bestAir.toFixed(1) : '–'}<small>{t.bestAir ? ' s' : ''}</small></dd></div>
          </dl>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2>Past days</h2>
          <ul className="rows">
            {past.map((d) => (
              <li key={d.id}><a href={`#/day/${d.id}`}>
                <span><strong>{d.name}</strong><small>{[date(d.startedAt), d.location].filter(Boolean).join(', ')}</small></span>
                <span className="num">{runs(d.mine.runs)}<small>{metres(d.mine.vertical)} m down</small></span>
              </a></li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
