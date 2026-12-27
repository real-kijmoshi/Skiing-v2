import type { Fix } from '../../shared/types'
import { JumpDetector } from '../../shared/jumps'
import { Observable } from './emitter'
import { music } from './music'
import { Outbox } from './outbox'
import { settings } from './settings'
import { voice } from './voice'

interface State {
  dayId: number | null
  fix: Fix | null
  /** True when uploads aren't getting through. */
  offline: boolean
  error: string | null
}
type IOSMotion = { requestPermission?: () => Promise<string> }

/** Records GPS and jumps for one day at a time, whichever screen is open. */
class Recorder extends Observable<State> {
  private watch = 0
  private timer = 0
  private lock: WakeLockSentinel | null = null
  private box: Outbox | null = null
  private detector = new JumpDetector()

  constructor() {
    super({ dayId: null, fix: null, offline: false, error: null })
    // The browser drops the wake lock whenever the page is hidden.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.state.dayId) void this.keepAwake() })
    window.addEventListener('pagehide', () => this.box?.save())
  }

  start(userId: number, dayId: number) {
    this.stop()
    if (!navigator.geolocation || !window.isSecureContext) {
      this.set({ error: 'Tracking needs a secure (https) address and a device with GPS.' })
      return
    }
    this.box = Outbox.for(userId, dayId)
    this.set({ dayId, fix: null, offline: false, error: null })
    this.watch = navigator.geolocation.watchPosition(this.onFix, this.onError, { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 })
    this.timer = window.setInterval(() => void this.flush(), 4000)
    void this.keepAwake()
    if (settings.get().jumps) void this.watchMotion()
  }

  stop() {
    if (!this.state.dayId) return
    navigator.geolocation.clearWatch(this.watch)
    clearInterval(this.timer)
    window.removeEventListener('devicemotion', this.onMotion)
    void this.lock?.release().catch(() => {})
    this.lock = null
    voice.setSkiing(false)
    music.setSpeed(0)
    void this.box?.flush()
    this.set({ dayId: null, fix: null, offline: false, error: null })
  }

  private onFix = (p: GeolocationPosition) => {
    const { latitude, longitude, altitude, speed, accuracy } = p.coords
    const fix: Fix = {
      lat: latitude, lon: longitude, alt: altitude, accuracy, t: Math.round(p.timestamp),
      speed: speed !== null && speed >= 0 ? speed : null,
    }
    if (this.state.fix && fix.t - this.state.fix.t < 1500) return
    if (fix.accuracy === null || fix.accuracy <= 50) this.box?.addFix(fix)
    const v = fix.speed ?? 0
    voice.setSkiing(v > 7)
    music.setSpeed(v)
    this.set({ fix, error: null })
  }

  private onError = (e: GeolocationPositionError) => {
    if (e.code === e.PERMISSION_DENIED) {
      this.stop()
      this.set({ error: 'Location is blocked. Allow it for this site in your browser settings, then start again.' })
    } else this.set({ error: 'Looking for GPS. Keep the phone where it can see the sky.' })
  }

  private async flush() {
    const box = this.box
    if (!box?.size) return
    box.save()
    const ok = await box.flush()
    if (this.state.dayId) this.set({ offline: !ok && box.size > 5 })
  }

  private async keepAwake() {
    try { this.lock = await navigator.wakeLock.request('screen') } catch { /* unsupported or low battery */ }
  }

  private async watchMotion() {
    if (!('DeviceMotionEvent' in window)) return
    const ios = DeviceMotionEvent as unknown as IOSMotion
    try { if (ios.requestPermission && await ios.requestPermission() !== 'granted') return } catch { return }
    if (this.state.dayId) window.addEventListener('devicemotion', this.onMotion)
  }

  private onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity
    if (!a || a.x === null || a.y === null || a.z === null) return
    const jump = this.detector.feed(Math.hypot(a.x, a.y, a.z), Date.now())
    // Only while moving, so a dropped phone doesn't count.
    if (jump && (this.state.fix?.speed ?? 0) > 3) this.box?.addJump(jump)
  }
}
export const recorder = new Recorder()
