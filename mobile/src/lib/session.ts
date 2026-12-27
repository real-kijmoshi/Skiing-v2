import { AppState } from 'react-native'
import { direction, distance } from '@shared/geo'
import type { CoachReply, CoachTurn, Day, Member, ServerMessage } from '@shared/types'
import { account } from './account'
import { ApiError, get, post } from './api'
import { ago, kmh } from './format'
import { Observable } from './observable'
import { radio } from './radio'
import { recorder } from './recorder'
import { settings } from './settings'
import { voice } from './voice'

interface State {
  day: Day | null
  error: string | null
  connected: boolean
  news: string | null
  turns: CoachTurn[]
  thinking: boolean
  coachError: string | null
}
const empty: State = { day: null, error: null, connected: false, news: null, turns: [], thinking: false, coachError: null }

/** The open ski day: live friends, spoken news, coach and radio. It outlives its screen while you're tracking. */
class Session extends Observable<State> {
  private id: number | null = null
  private ws: WebSocket | null = null
  private retry = 0
  private retryTimer?: ReturnType<typeof setTimeout>
  private newsTimer?: ReturnType<typeof setTimeout>

  constructor() {
    super(empty)
    AppState.addEventListener('change', (s) => {
      if (s !== 'active') return radio.release()
      if (this.id && !this.state.connected) { this.retry = 0; void this.connect() }
    })
  }

  open(id: number) {
    if (this.id === id) return
    this.close()
    this.id = id
    this.set(empty)
    void this.connect()
  }
  close() {
    this.id = null
    clearTimeout(this.retryTimer)
    radio.reset()
    const ws = this.ws
    this.ws = null
    ws?.close()
    this.set(empty)
  }

  /** After the login or the day changed. */
  reconnect() { this.retry = 0; void this.connect() }

  private async connect() {
    clearTimeout(this.retryTimer)
    const { id } = this
    const { login } = account
    if (!id || !login) return
    try {
      const day = await get<Day>(`/days/${id}`)
      if (this.id !== id) return
      this.set({ day, error: null })
      recorder.setStats(day.mine)
      if (day.endedAt) return
    } catch (e) {
      if (this.id !== id) return
      this.set({ error: (e as Error).message })
      if (!(e instanceof ApiError && (e.status === 401 || e.status === 404))) this.later()
      return
    }
    this.ws?.close()
    // React Native accepts headers here. They keep the token out of URLs and server logs.
    const Socket = WebSocket as unknown as new (url: string, protocols: string[], options: { headers: Record<string, string> }) => WebSocket
    const ws = new Socket(`${login.server.replace(/^http/, 'ws')}/ws?day=${id}`, [], { headers: { Authorization: `Bearer ${login.token}` } })
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    ws.onopen = () => {
      if (this.ws !== ws) return
      this.retry = 0
      radio.send = (data) => { if (ws.readyState === WebSocket.OPEN) ws.send(data) }
      this.set({ connected: true })
    }
    ws.onmessage = (e) => {
      if (this.ws !== ws) return
      if (typeof e.data === 'string') this.receive(JSON.parse(e.data)); else radio.hear(e.data as ArrayBuffer)
    }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.ws = null
      radio.reset()
      this.set({ connected: false })
      if (!this.state.day?.endedAt) this.later()
    }
  }
  private later() {
    clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => void this.connect(), Math.min(30_000, 1000 * 2 ** this.retry++))
  }

  private tell(text: string, aloud: boolean) {
    this.set({ news: text })
    clearTimeout(this.newsTimer)
    this.newsTimer = setTimeout(() => this.set({ news: null }), 6000)
    if (aloud) voice.say(text)
  }

  private receive(m: ServerMessage) {
    const day = this.state.day!
    const s = settings.state
    const me = account.login?.id
    if (m.type === 'ended') {
      this.set({ day: { ...day, endedAt: m.endedAt } })
      if (recorder.state.day?.dayId === day.id) void recorder.stop()
      this.tell('The ski day has ended.', true)
      return
    }
    if (m.type === 'member') {
      const known = day.members.some((x) => x.id === m.member.id)
      const mine = m.member.id === me
      const members = [...day.members.filter((x) => x.id !== m.member.id), m.member].sort((a, b) => a.username.localeCompare(b.username))
      this.set({ day: { ...day, members, memberCount: members.length, mine: mine ? m.member.stats : day.mine } })
      if (mine) recorder.setStats(m.member.stats)
      if (!known) this.tell(`${m.member.username} joined.`, s.friends)
      return
    }
    if (m.type === 'left') {
      const members = day.members.filter((x) => x.id !== m.userId)
      this.set({ day: { ...day, members, memberCount: members.length } })
      return
    }
    const mine = m.userId === me
    if (m.type === 'talk') { if (!mine) radio.talking(m.userId, m.on); return }
    const name = day.members.find((x) => x.id === m.userId)?.username ?? 'Someone'
    if (m.type === 'run') {
      this.tell(`${mine ? 'Run' : `${name} finished run`} ${m.run.n}. ${Math.round(m.run.vertical)} metres down, top speed ${kmh(m.run.maxSpeed)}.`, mine ? s.runs : s.friends)
      if (mine && s.coachTips && recorder.state.day?.dayId === day.id) void this.ask(`I just finished run ${m.run.n}. What should I try on the next one?`, true)
    } else if (m.type === 'jump') {
      this.tell(`${mine ? 'Nice jump.' : `${name} jumped.`} ${m.air.toFixed(1)} seconds of air.`, mine ? s.runs : s.friends)
    }
  }

  async ask(message: string, auto = false) {
    const { id } = this
    if (!id || this.state.thinking) return
    this.set({ thinking: true, coachError: null })
    try {
      const reply = await post<CoachReply>(`/days/${id}/coach`, { coach: settings.state.coach, message, history: this.state.turns.slice(-8) })
      if (this.id !== id) return
      this.set({ turns: [...this.state.turns, { role: 'user', content: message }, { role: 'assistant', content: reply.text }] })
      voice.say(reply.text, { now: !auto, language: auto || reply.source === 'offline' ? 'en-US' : undefined })
    } catch (e) { if (!auto && this.id === id) this.set({ coachError: (e as Error).message }) } finally { if (this.id === id) this.set({ thinking: false }) }
  }

  whereIsEveryone() {
    const me = account.login?.id
    const lines = (this.state.day?.members ?? []).filter((m) => m.id !== me).map((m) => {
      if (!m.last) return `${m.username} isn't tracking.`
      const here = myPlace(this.state.day)
      const up = here?.alt != null && m.last.alt !== null ? Math.round(m.last.alt - here.alt) : 0
      return `${m.username}: ${[whereabouts(m, here, true), activityOf(m)].filter(Boolean).join(', ')}${Math.abs(up) > 40 ? `, ${Math.abs(up)} metres ${up > 0 ? 'above' : 'below'} you` : ''}.`
    })
    voice.say(lines.join(' ') || 'Nobody else has joined yet.', { now: true })
  }
}
export const session = new Session()

export const myPlace = (day: Day | null) =>
  (recorder.state.day && recorder.state.day.dayId === day?.id && recorder.state.fix) || day?.members.find((m) => m.id === account.login?.id)?.last || null

export function whereabouts(m: Member, from: { lat: number; lon: number } | null, spoken = false) {
  if (!m.last || !from || m.id === account.login?.id) return ''
  const d = distance(from, m.last)
  if (d < 30) return 'right by you'
  const far = d < 1000 ? `${Math.round(d / 10) * 10} ${spoken ? 'metres' : 'm'}` : `${(d / 1000).toFixed(1)} ${spoken ? 'kilometres' : 'km'}`
  return `${far} ${direction(from, m.last)}`
}

export function activityOf(m: Member) {
  if (!m.last) return 'Not tracking yet'
  if (Date.now() - m.last.t > 3 * 60_000) return `Last seen ${ago(m.last.t)}`
  if ((m.last.speed ?? 0) < 1) return 'Standing still'
  return m.phase === 'down' ? `Skiing, ${kmh(m.last.speed ?? 0)} km/h` : m.phase === 'up' ? 'Going up' : 'On the move'
}

export async function signOut() {
  await recorder.stop()
  voice.stop()
  session.close()
  // Ends the login on the server too. Without signal it still disappears from this phone.
  await post('/logout').catch(() => {})
  account.forget()
}
