import type { Day, Member, ServerMessage } from '../../shared/types'
import { decodeMuLaw, encodeMuLaw, RATE } from '../../shared/audio'
import { ApiError, get } from './api'
import { audio, beep, duck } from './audio'
import { Observable } from './emitter'
import { voice } from './voice'

interface State {
  day: Day | null
  error: string | null
  connected: boolean
  talkers: number[]
  mic: 'off' | 'opening' | 'live'
  micError: string | null
}

/** Live connection to one ski day: friends' positions, events and the walkie-talkie. */
export class Room extends Observable<State> {
  private ws: WebSocket | null = null
  private closed = false
  private retry = 0
  private retryTimer = 0
  private playAt = new Map<number, number>()
  private hangup: (() => void) | null = null
  private wantMic = false

  constructor(private dayId: number, private meId: number, private onEvent: (m: ServerMessage, day: Day) => void) {
    super({ day: null, error: null, connected: false, talkers: [], mic: 'off', micError: null })
  }

  open() { this.closed = false; void this.connect() }

  private async connect() {
    try {
      const day = await get<Day>(`/days/${this.dayId}`)
      if (this.closed) return
      this.set({ day, error: null })
    } catch (e) {
      if (this.closed) return
      if (!this.state.day) this.set({ error: (e as Error).message })
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) return
      return this.later()
    }
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?day=${this.dayId}`)
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    ws.onopen = () => { this.retry = 0; this.set({ connected: true }) }
    ws.onmessage = (e) => { if (typeof e.data === 'string') this.receive(JSON.parse(e.data)); else this.hear(e.data) }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.release()
      this.set({ connected: false })
      this.setTalkers([])
      if (!this.closed) this.later()
    }
  }

  private later() {
    this.retryTimer = window.setTimeout(() => void this.connect(), Math.min(30_000, 1000 * 2 ** this.retry++))
  }

  close() {
    this.closed = true
    clearTimeout(this.retryTimer)
    this.release()
    this.setTalkers([])
    this.ws?.close()
    this.ws = null
  }

  private receive(m: ServerMessage) {
    const day = this.state.day!
    if (m.type === 'member') {
      const rest = day.members.filter((x) => x.id !== m.member.id)
      const members = [...rest, m.member].sort((a, b) => a.username.localeCompare(b.username))
      this.set({ day: { ...day, members, memberCount: members.length, mine: m.member.id === this.meId ? m.member.stats : day.mine } })
    } else if (m.type === 'left') {
      const members = day.members.filter((x) => x.id !== m.userId)
      this.set({ day: { ...day, members, memberCount: members.length } })
    } else if (m.type === 'ended') this.set({ day: { ...day, endedAt: m.endedAt } })
    else if (m.type === 'talk' && m.userId !== this.meId) {
      const others = this.state.talkers.filter((id) => id !== m.userId)
      if (m.on) { this.playAt.delete(m.userId); beep(880) }
      this.setTalkers(m.on ? [...others, m.userId] : others)
    }
    this.onEvent(m, day)
  }

  private setTalkers(talkers: number[]) {
    this.set({ talkers })
    this.quiet()
  }
  private quiet() {
    const on = this.state.talkers.length > 0 || this.state.mic !== 'off'
    duck('radio', on)
    voice.setRadio(on)
  }

  private hear(data: ArrayBuffer) {
    const id = new DataView(data).getUint32(0, true)
    const samples = decodeMuLaw(new Uint8Array(data, 4))
    if (!samples.length) return
    const { ctx } = audio()
    const buffer = ctx.createBuffer(1, samples.length, RATE)
    buffer.copyToChannel(samples, 0)
    const at = this.playAt.get(id) ?? 0
    // Start with a short cushion against jitter. If playback has fallen far behind, skip.
    if (at > ctx.currentTime + 3) return
    const start = at > ctx.currentTime ? at : ctx.currentTime + 0.25
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(ctx.destination)
    src.start(start)
    this.playAt.set(id, start + buffer.duration)
  }

  async talk() {
    if (this.wantMic || this.ws?.readyState !== WebSocket.OPEN) return
    this.wantMic = true
    this.set({ mic: 'opening', micError: null })
    this.quiet()
    let stream: MediaStream | null = null
    let node: AudioWorkletNode | null = null
    let source: MediaStreamAudioSourceNode | null = null
    const ws = this.ws
    const cleanUp = () => { source?.disconnect(); node?.disconnect(); stream?.getTracks().forEach((t) => t.stop()) }
    try {
      const { ctx } = audio()
      if (!navigator.mediaDevices) throw new Error('insecure')
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      await ctx.audioWorklet.addModule('/mic.js')
      if (!this.wantMic || ws.readyState !== WebSocket.OPEN) { cleanUp(); this.release(); return }
      source = ctx.createMediaStreamSource(stream)
      node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 })
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 48_000) ws.send(encodeMuLaw(e.data))
      }
      ws.send('talk')
      source.connect(node)
      this.hangup = () => { cleanUp(); if (ws.readyState === WebSocket.OPEN) ws.send('over') }
      beep(1200)
      navigator.vibrate?.(40)
      this.set({ mic: 'live' })
    } catch (e) {
      cleanUp()
      this.release()
      const denied = (e as Error).name === 'NotAllowedError'
      this.set({ micError: denied ? 'The microphone is blocked. Allow it for this site in your browser settings.' : 'No microphone available here. The walkie-talkie needs a secure (https) address.' })
    }
  }

  release() {
    this.wantMic = false
    this.hangup?.()
    this.hangup = null
    if (this.state.mic !== 'off') { this.set({ mic: 'off' }); this.quiet() }
  }

  member(id: number): Member | undefined { return this.state.day?.members.find((m) => m.id === id) }
}
