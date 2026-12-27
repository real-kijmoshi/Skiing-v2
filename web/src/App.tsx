import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { Totals, User } from '../../shared/types'
import { ApiError, get, post } from './api'
import { Board } from './Board'
import { DayPage } from './DayPage'
import { Home } from './Home'
import { Login } from './Login'
import { music } from './music'
import { Outbox } from './outbox'
import { recorder } from './recorder'

export interface Me extends User { totals: Totals; aiCoach: boolean }

const useHash = () => useSyncExternalStore(
  (l) => { window.addEventListener('hashchange', l); return () => window.removeEventListener('hashchange', l) },
  () => location.hash.slice(1) || '/',
)

export function App() {
  const path = useHash()
  const [me, setMe] = useState<Me | null | undefined>()
  const [error, setError] = useState('')
  const [openDay, setOpenDay] = useState<number | null>(null)
  const rec = recorder.use()

  const load = useCallback(async () => {
    try {
      const user = await get<Me>('/me')
      setMe(user)
      setError('')
      Outbox.flushAll(user.id)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setMe(null)
      else setError((e as Error).message)
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const dayInUrl = Number(/^\/day\/(\d+)$/.exec(path)?.[1]) || null
  // The day stays open behind other screens so tracking, voice and radio carry on.
  if (dayInUrl && dayInUrl !== openDay) setOpenDay(dayInUrl)
  useEffect(() => { if (path === '/' && me) void load() }, [path]) // refresh totals

  if (error && !me) return <div className="center"><p>{error}</p><button className="primary" onClick={load}>Try again</button></div>
  if (me === undefined) return <div className="center"><p>Loading…</p></div>
  if (!me) return <Login onDone={load} />

  const logout = async () => {
    recorder.stop()
    music.stop()
    try { await post('/logout') } catch (e) { alert((e as Error).message); return }
    setOpenDay(null)
    location.hash = '/'
    setMe(null)
  }
  const invite = /^\/join\/(\w+)$/.exec(path)?.[1]

  return (
    <>
      {openDay && <DayPage key={openDay} id={openDay} me={me} hidden={dayInUrl !== openDay} />}
      {!dayInUrl && (
        <main className="page">
          <nav className="top">
            <a href="#/" aria-current={path !== '/board' ? 'page' : undefined}>Ski days</a>
            <a href="#/board" aria-current={path === '/board' ? 'page' : undefined}>Leaderboard</a>
            <button className="link" onClick={logout}>Log out</button>
          </nav>
          {rec.dayId && <a className="recording" href={`#/day/${rec.dayId}`}><i />Tracking is on. Back to the map</a>}
          {path === '/board' ? <Board me={me} /> : <Home me={me} invite={invite} />}
        </main>
      )}
    </>
  )
}
