import * as Haptics from 'expo-haptics'
import { AudioContext, AudioManager, AudioRecorder } from 'react-native-audio-api'
import { decodeMuLaw, encodeMuLaw, RATE, resample } from '@shared/audio'
import { Observable } from './observable'
import { voice } from './voice'

export interface RadioState { mic: 'off' | 'opening' | 'live'; error: string | null; talkers: number[] }

/** Walkie-talkie audio. The live session gives it a way to send and feeds it what arrives. */
class Radio extends Observable<RadioState> {
  private ctx: AudioContext | null = null
  private recorder: AudioRecorder | null = null
  private playAt = new Map<number, number>()
  /** Counts presses, so a quick release and press again can't start two recorders. */
  private press = 0
  private wanted = false
  private closing?: ReturnType<typeof setTimeout>
  /** Set by the session while connected. */
  send: ((data: string | ArrayBuffer) => void) | null = null

  constructor() { super({ mic: 'off', error: null, talkers: [] }) }

  private async session(recording: boolean) {
    clearTimeout(this.closing)
    AudioManager.setSystemOptions({
      ios: recording
        ? { category: 'playAndRecord', mode: 'voiceChat', options: ['allowBluetoothHFP', 'allowBluetoothA2DP', 'defaultToSpeaker', 'duckOthers'], notifyOthersOnDeactivation: true }
        : { category: 'playback', mode: 'voicePrompt', options: ['duckOthers'], notifyOthersOnDeactivation: true },
    })
    await AudioManager.setAudioSessionActivity(true)
    this.ctx ??= new AudioContext({ sampleRate: RATE })
    if (this.ctx.state === 'suspended') await this.ctx.resume()
  }

  /** Lets the last words play out, then gives the audio back so music returns to normal. */
  private settle() {
    clearTimeout(this.closing)
    if (this.state.mic !== 'off' || this.state.talkers.length) return
    this.closing = setTimeout(() => {
      voice.setRadio(false)
      void this.ctx?.suspend()
      AudioManager.setAudioSessionActivity(false).catch(() => {})
    }, 700)
  }

  talking(userId: number, on: boolean) {
    const others = this.state.talkers.filter((id) => id !== userId)
    this.set({ talkers: on ? [...others, userId] : others })
    if (on) {
      this.playAt.delete(userId)
      voice.setRadio(true)
      if (this.state.mic === 'off') this.session(false).catch(() => {})
    } else this.settle()
  }

  hear(data: ArrayBuffer) {
    const ctx = this.ctx
    if (!ctx || data.byteLength <= 4) return
    const id = new DataView(data).getUint32(0, true)
    const samples = decodeMuLaw(new Uint8Array(data, 4))
    const at = this.playAt.get(id) ?? 0
    // Start with a short cushion against jitter. If playback has fallen far behind, skip.
    if (at > ctx.currentTime + 3) return
    const start = at > ctx.currentTime ? at : ctx.currentTime + 0.25
    const buffer = ctx.createBuffer(1, samples.length, RATE)
    buffer.copyToChannel(samples, 0)
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(ctx.destination)
    source.start(start)
    this.playAt.set(id, start + buffer.duration)
  }

  async talk() {
    if (this.wanted || !this.send) return
    this.wanted = true
    const press = ++this.press
    const held = () => this.wanted && this.press === press
    this.set({ mic: 'opening', error: null })
    voice.setRadio(true)
    try {
      if (await AudioManager.requestRecordingPermissions() !== 'Granted') {
        throw new Error('The microphone is off for Skiing. Turn it on in Settings to talk.')
      }
      // The permission prompt can outlast the press.
      if (!held()) return
      await this.session(true)
      const recorder = new AudioRecorder()
      recorder.onAudioReady({ sampleRate: RATE, bufferLength: RATE / 10, channelCount: 1 }, ({ buffer }) => {
        if (this.state.mic !== 'live') return
        const frame = encodeMuLaw(resample(buffer.getChannelData(0), buffer.sampleRate))
        this.send?.(frame.buffer as ArrayBuffer)
      })
      const started = await recorder.start()
      if (started.status === 'error') throw new Error('The microphone is busy. Try again.')
      if (!held()) { await recorder.stop(); return }
      this.recorder = recorder
      this.send?.('talk')
      this.set({ mic: 'live' })
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    } catch (e) {
      if (!held()) return
      this.set({ error: (e as Error).message })
      this.release()
    }
  }

  release() {
    this.wanted = false
    if (this.state.mic === 'off') return
    if (this.recorder) {
      this.send?.('over')
      this.recorder.clearOnAudioReady()
      void this.recorder.stop()
      this.recorder = null
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    }
    this.set({ mic: 'off' })
    if (this.state.talkers.length) this.session(false).catch(() => {})
    this.settle()
  }

  /** The connection dropped or the day was closed. */
  reset() {
    this.release()
    this.send = null
    if (this.state.talkers.length) { this.set({ talkers: [] }); this.settle() }
  }
}
export const radio = new Radio()
