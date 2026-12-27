import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { COACHES } from '../../shared/coaches'
import { direction, distance } from '../../shared/geo'
import type { CoachReply, CoachTurn, Day, Fix, Member, Run, ServerMessage } from '../../shared/types'
import type { Me } from './App'
import { get, post } from './api'
import { audio } from './audio'
import { CoachTab } from './CoachTab'
import { ago, clock, km, kmh, metres, minutes, runs } from './format'
import { Profile } from './Profile'
import { recorder } from './recorder'
import { Room } from './room'
import { settings } from './settings'
import { SkiMap } from './SkiMap'
import { SoundTab } from './SoundTab'
import { voice } from './voice'

type Tab = 'friends' | 'runs' | 'coach' | 'sound'
const TABS: [Tab, string][] = [['friends', 'Friends'], ['runs', 'Runs'], ['coach', 'Coach'], ['sound', 'Sound']]
const FRESH = 3 * 60_000

const phaseText = (m: Member) => {
  if (!m.last) return 'Not tracking yet'
  if (Date.now() - m.last.t > FRESH) return `Last seen ${ago(m.last.t)}`
  if ((m.last.speed ?? 0) < 1) return 'Standing still'
  return m.phase === 'down' ? `Skiing, ${kmh(m.last.speed ?? 0)} km/h` : m.phase === 'up' ? 'Going up' : 'On the move'
}

export function DayPage({ id, me, hidden }: { id: number; me: Me; hidden: boolean }) {
  const onEvent = useRef<(m: ServerMessage, day: Day) => void>(() => {})
  const [room] = useState(() => new Room(id, me.id, (m, day) => onEvent.current(m, day)))
  const { day, error, connected, talkers, mic, micError } = room.use()
  const rec = recorder.use()
  const tracking = rec.dayId === id
  const [tab, setTab] = useState<Tab>('friends')
  const [selected, setSelected] = useState(me.id)
  const [detail, setDetail] = useState<{ userId: number; trail: Fix[]; runs: Run[] } | null>(null)
  const [toast, setToast] = useState('')
  const [pocket, setPocket] = useState(false)
  const [turns, setTurns] = useState<CoachTurn[]>([])
  const [thinking, setThinking] = useState(false)
  const [source, setSource] = useState<CoachReply['source'] | null>(null)
  const [coachError, setCoachError] = useState('')
  const [, tick] = useState(0)

  useEffect(() => { room.open(); return () => room.close() }, [room])
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 6000); return () => clearTimeout(t) }, [toast])
  useEffect(() => { if (hidden) setPocket(false) }, [hidden])

  // Trail and runs of the selected person, refreshed at most every 10 s while they move.
  const lastT = day?.members.find((m) => m.id === selected)?.last?.t ?? 0
  const loaded = useRef({ id: 0, at: 0 })
  const ready = !!day
  useEffect(() => {
    if (!ready || hidden) return
    let stale = false
    const wait = loaded.current.id === selected ? Math.max(0, loaded.current.at + 10_000 - Date.now()) : 0
    const timer = setTimeout(() => {
      loaded.current = { id: selected, at: Date.now() }
      get<{ trail: Fix[]; runs: Run[] }>(`/days/${id}/members/${selected}`).then((d) => { if (!stale) setDetail({ userId: selected, ...d }) }, () => { loaded.current.at = 0 })
    }, wait)
    return () => { stale = true; clearTimeout(timer) }
  }, [id, selected, Math.floor(lastT / 10_000), day?.endedAt, ready, hidden])
  const shown = detail?.userId === selected ? detail : null
  const trail = useMemo(() => shown?.trail ?? [], [shown])

  const thinkingRef = useRef(false)
  const ask = useCallback(async (message: string, auto = false) => {
    if (thinkingRef.current) return
    thinkingRef.current = true
    const { coach } = settings.get()
    setThinking(true)
    setCoachError('')
    try {
      const reply = await post<CoachReply>(`/days/${id}/coach`, { coach, message, history: turns.slice(-8) })
      setTurns((t) => [...t, { role: 'user', content: message }, { role: 'assistant', content: reply.text }])
      setSource(reply.source)
      voice.say(reply.text, !auto)
    } catch (e) { if (!auto) { setCoachError((e as Error).message); voice.say((e as Error).message) } }
    thinkingRef.current = false
    setThinking(false)
  }, [id, turns])

  onEvent.current = (m, before) => {
    const s = settings.get()
    if (m.type === 'ended') {
      if (tracking) recorder.stop()
      voice.say('The ski day has ended.')
      return
    }
    const userId = m.type === 'member' ? m.member.id : m.userId
    const mine = userId === me.id
    const name = before.members.find((x) => x.id === userId)?.username ?? (m.type === 'member' ? m.member.username : 'Someone')
    if (m.type === 'member' && !before.members.some((x) => x.id === userId)) {
      setToast(`${name} joined`)
      if (s.friends) voice.say(`${name} joined.`)
    } else if (m.type === 'run') {
      const text = `${mine ? 'Run' : `${name} finished run`} ${m.run.n}. ${Math.round(m.run.vertical)} metres down, top speed ${kmh(m.run.maxSpeed)}.`
      setToast(text)
      if (mine ? s.runs : s.friends) voice.say(text)
      if (mine && tracking && s.coachTips) void ask(`I just finished run ${m.run.n}. What should I try on the next one?`, true)
    } else if (m.type === 'jump') {
      const text = `${mine ? 'Nice jump.' : `${name} jumped.`} ${m.air.toFixed(1)} seconds of air.`
      setToast(text)
      if (mine ? s.runs : s.friends) voice.say(text)
    }
  }

  if (!day) return hidden ? null : <div className="center"><p role="alert">{error ?? 'Loading…'}</p><a href="#/">Back to ski days</a></div>

  const person = day.members.find((m) => m.id === selected) ?? day.members.find((m) => m.id === me.id)!
  const myPlace = tracking && rec.fix ? rec.fix : day.members.find((m) => m.id === me.id)?.last ?? null
  const away = (m: Member) => m.id !== me.id && m.last && myPlace ? distance(myPlace, m.last) : null
  const awayText = (m: Member) => {
    const d = away(m)
    if (d === null) return ''
    if (d < 30) return 'right by you'
    return `${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`} ${direction(myPlace!, m.last!)}`
  }

  function whereIs() {
    audio()
    const friends = day!.members.filter((m) => m.id !== me.id)
    const lines = friends.map((m) => {
      if (!m.last) return `${m.username} isn't tracking.`
      const d = Math.round((m.last.alt ?? 0) - (myPlace?.alt ?? 0))
      const level = m.last.alt !== null && myPlace?.alt != null && Math.abs(d) > 40 ? `, ${Math.abs(d)} metres ${d > 0 ? 'above' : 'below'} you` : ''
      return `${m.username}: ${[awayText(m).replace(/ m /, ' metres ').replace(/ km /, ' kilometres '), phaseText(m)].filter(Boolean).join(', ')}${level}.`
    })
    voice.say(lines.join(' ') || 'Nobody else has joined yet.', true)
  }
  function toggleTracking() {
    audio()
    if (tracking) { recorder.stop(); voice.say('Tracking stopped.', true) }
    else { voice.say(`Tracking on. ${COACHES[settings.get().coach].name} is with you. Have a good one.`, true); recorder.start(me.id, id) }
  }
  async function invite() {
    const url = `${location.origin}/#/join/${day!.code}`
    try {
      if (navigator.share) await navigator.share({ title: day!.name, text: `Ski with me. Code ${day!.code}`, url })
      else { await navigator.clipboard.writeText(url); setToast('Invite link copied') }
    } catch (e) { if ((e as Error).name !== 'AbortError') setToast(`Share this code: ${day!.code}`) }
  }
  async function end() {
    if (!confirm('End this ski day for everyone?')) return
    try { await post(`/days/${id}/end`) } catch (e) { setToast((e as Error).message) }
  }

  const speaking = day.members.filter((m) => talkers.includes(m.id)).map((m) => m.username)
  const notice = rec.error ?? micError ?? (tracking && rec.offline ? 'No signal. Your track is saved on the phone and will upload later.' : null)
    ?? (!connected && !day.endedAt ? 'Reconnecting to your friends…' : null)
  const talkButton = <TalkButton room={room} mic={mic} disabled={!connected} />

  return (
    <div className="day" hidden={hidden}>
      <header>
        <a href="#/" aria-label="Back to ski days">Back</a>
        <div><h1>{day.name}</h1><small>{day.endedAt ? `Ended ${clock(day.endedAt)}` : day.location ?? 'Ski day'}</small></div>
        {!day.endedAt && <button onClick={invite}>Invite <b className="code">{day.code}</b></button>}
      </header>
      <SkiMap members={day.members} meId={me.id} selected={person.id} talkers={talkers} trail={trail} onSelect={setSelected} />
      <section className="sheet">
        <p className={`notice${notice ? '' : ' none'}`} role="status">{notice}</p>
        <div className="tabs" role="tablist">
          {TABS.map(([t, label]) => <button key={t} role="tab" id={`tab-${t}`} aria-selected={t === tab} aria-controls="panel" onClick={() => setTab(t)}>{label}</button>)}
        </div>
        <div className="panel" key={tab} role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
          {tab === 'friends' && <>
            <ul className="people">
              {[...day.members].sort((a, b) => Number(b.id === me.id) - Number(a.id === me.id)).map((m) => (
                <li key={m.id}><button aria-pressed={m.id === person.id} onClick={() => setSelected(m.id)}>
                  <span><strong>{m.username}{m.id === me.id && ' (you)'}</strong><small>{talkers.includes(m.id) ? 'Talking' : phaseText(m)}</small></span>
                  <span className="num">{m.id === me.id ? runs(m.stats.runs) : awayText(m) || runs(m.stats.runs)}<small>{metres(m.stats.vertical)} m down</small></span>
                </button></li>
              ))}
            </ul>
            {day.members.length > 1 && !day.endedAt && voice.supported && <button onClick={whereIs}>Tell me where everyone is</button>}
            {day.members.length === 1 && !day.endedAt && <p className="empty">You're the only one here. Share the code <b>{day.code}</b> so friends can join.</p>}
            {day.creatorId === me.id && !day.endedAt && <button className="link danger" onClick={end}>End this ski day</button>}
          </>}
          {tab === 'runs' && <>
            {day.members.length > 1 && <div className="chips" role="group" aria-label="Whose runs">
              {day.members.map((m) => <button key={m.id} aria-pressed={m.id === person.id} onClick={() => setSelected(m.id)}>{m.id === me.id ? 'You' : m.username}</button>)}
            </div>}
            <dl className="stats">
              <div><dt>Vertical</dt><dd>{metres(person.stats.vertical)}<small> m</small></dd></div>
              <div><dt>Distance</dt><dd>{km(person.stats.distance)}<small> km</small></dd></div>
              <div><dt>Top speed</dt><dd>{kmh(person.stats.maxSpeed)}<small> km/h</small></dd></div>
              <div><dt>Runs</dt><dd>{person.stats.runs}</dd></div>
              <div><dt>Time skiing</dt><dd>{minutes(person.stats.skiTime)}</dd></div>
              <div><dt>Jumps</dt><dd>{person.stats.jumps}{person.stats.jumps > 0 && <small> best {person.stats.bestAir.toFixed(1)} s</small>}</dd></div>
            </dl>
            <Profile trail={trail} name={person.id === me.id ? 'you' : person.username} />
            {shown?.runs.length ? (
              <table>
                <thead><tr><th>Run</th><th>Start</th><th>Down</th><th>Average</th><th>Top</th></tr></thead>
                <tbody>{[...shown.runs].reverse().map((r) => (
                  <tr key={r.n}><td>{r.n}</td><td>{clock(r.startedAt)}</td><td>{metres(r.vertical)} m</td><td>{r.skiTime ? kmh(r.distance / r.skiTime) : 0} km/h</td><td>{kmh(r.maxSpeed)} km/h</td></tr>
                ))}</tbody>
              </table>
            ) : <p className="empty">No runs yet. A run counts once you've dropped 30 m.</p>}
          </>}
          {tab === 'coach' && <CoachTab turns={turns} busy={thinking} error={coachError} ai={me.aiCoach} source={source} ask={ask} />}
          {tab === 'sound' && <SoundTab />}
        </div>
      </section>
      {!day.endedAt && (
        <footer>
          <button className={tracking ? 'stop' : 'primary'} onClick={toggleTracking}>{tracking ? 'Stop tracking' : 'Start tracking'}</button>
          {talkButton}
          {tracking && <button onClick={() => setPocket(true)}>Pocket</button>}
        </footer>
      )}
      {(speaking.length > 0 || toast) && <div className="toast" role="status">{speaking.length ? `${speaking.join(' and ')} talking` : toast}</div>}
      {pocket && <Pocket speed={rec.fix?.speed ?? 0} tracking={tracking} member={day.members.find((m) => m.id === me.id)!} speaking={speaking} talk={talkButton} onExit={() => setPocket(false)} />}
    </div>
  )
}

function TalkButton({ room, mic, disabled }: { room: Room; mic: 'off' | 'opening' | 'live'; disabled: boolean }) {
  const down = (e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); void room.talk() }
  const up = () => room.release()
  return (
    <button className={`talk ${mic}`} disabled={disabled} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onBlur={up}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); void room.talk() } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up() } }}>
      {mic === 'live' ? 'Talk now' : mic === 'opening' ? 'Wait…' : 'Hold to talk'}
    </button>
  )
}

/** Browsers stop GPS when the screen locks, so this keeps it on but black, and ignores stray touches. */
function Pocket({ speed, tracking, member, speaking, talk, onExit }: {
  speed: number; tracking: boolean; member: Member; speaking: string[]; talk: React.ReactNode; onExit: () => void
}) {
  const [holding, setHolding] = useState(false)
  useEffect(() => { if (!holding) return; const t = setTimeout(onExit, 1200); return () => clearTimeout(t) }, [holding])
  return (
    <div className="pocket" role="dialog" aria-label="Pocket mode">
      <p className="speed"><b>{kmh(speed)}</b> km/h</p>
      <p>{speaking.length ? `${speaking.join(' and ')} talking` : tracking ? `${runs(member.stats.runs)}, ${metres(member.stats.vertical)} m down` : 'Tracking stopped'}</p>
      {talk}
      <button autoFocus className={holding ? 'exit holding' : 'exit'} onPointerDown={() => setHolding(true)} onPointerUp={() => setHolding(false)} onPointerCancel={() => setHolding(false)} onPointerLeave={() => setHolding(false)}
        onKeyDown={(e) => { if (e.key === 'Escape' || e.key === 'Enter') onExit() }}>Hold to unlock</button>
      <small>Leave the screen on in your pocket. Locking the phone stops the GPS.</small>
    </div>
  )
}
