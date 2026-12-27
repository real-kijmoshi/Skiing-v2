import { Platform } from 'react-native'
import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import { Accelerometer } from 'expo-sensors'
import { Storage } from 'expo-sqlite/kv-store'
import { JumpDetector } from '@shared/jumps'
import type { Fix, Stats } from '@shared/types'
import { activity } from './activity'
import { Observable } from './observable'
import { outbox } from './outbox'
import { settings } from './settings'
import { voice } from './voice'

const TASK = 'ski-location'

interface Recording { dayId: number; name: string; startedAt: number }
interface State {
  day: Recording | null
  fix: Fix | null
  /** True when uploads aren't getting through. */
  offline: boolean
  error: string | null
}

/** Records GPS and jumps, also while the phone is locked in a pocket. */
class Recorder extends Observable<State> {
  private detector = new JumpDetector()
  private motion: { remove(): void } | null = null
  private flushedAt = 0
  private stats: Stats | null = null

  constructor() { super({ day: null, fix: null, offline: false, error: null }) }

  /** Picks tracking up again if the app was restarted in the middle of a day. */
  async resume() {
    const saved = Storage.getItemSync('recording')
    if (!saved || this.state.day) return
    if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) this.begin(JSON.parse(saved))
    else Storage.removeItemSync('recording')
  }

  async start(dayId: number, name: string): Promise<boolean> {
    const { granted } = await Location.requestForegroundPermissionsAsync()
    if (!granted) {
      this.set({ error: 'Location is off for Skiing. Turn it on in Settings to track your runs.' })
      return false
    }
    try {
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        activityType: Location.ActivityType.OtherNavigation,
        timeInterval: 1500,
        distanceInterval: Platform.OS === 'ios' ? 5 : 0,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: { notificationTitle: 'Tracking your ski day', notificationBody: name, notificationColor: '#ff5a1f', killServiceOnDestroy: true },
      })
    } catch {
      this.set({ error: 'Could not start GPS. Check that Location Services are on.' })
      return false
    }
    this.begin({ dayId, name, startedAt: Date.now() })
    return true
  }

  private begin(day: Recording) {
    Storage.setItemSync('recording', JSON.stringify(day))
    this.stats = null
    this.set({ day, fix: null, offline: false, error: null })
    activity.start(this.summary(day))
    if (settings.state.jumps) {
      Accelerometer.setUpdateInterval(20)
      this.motion = Accelerometer.addListener(({ x, y, z }) => {
        const jump = this.detector.feed(Math.hypot(x, y, z) * 9.81, Date.now())
        // Only while moving, so a dropped phone doesn't count.
        if (jump && this.state.day && (this.state.fix?.speed ?? 0) > 3) outbox.addJump(this.state.day.dayId, jump)
      })
    }
  }

  async stop() {
    if (!this.state.day) return
    this.motion?.remove()
    this.motion = null
    Storage.removeItemSync('recording')
    this.set({ day: null, fix: null, offline: false, error: null })
    voice.setSkiing(false)
    activity.end()
    await Location.stopLocationUpdatesAsync(TASK).catch(() => {})
    await outbox.flush()
  }

  /** The server's numbers for you, shown on the Lock Screen. */
  setStats(stats: Stats) {
    this.stats = stats
    if (this.state.day) activity.update(this.summary(this.state.day))
  }
  private summary(day: Recording) {
    return {
      day: day.name, startedAt: day.startedAt, speed: Math.round((this.state.fix?.speed ?? 0) * 3.6),
      runs: this.stats?.runs ?? 0, vertical: Math.round(this.stats?.vertical ?? 0),
    }
  }

  receive(locations: Location.LocationObject[]) {
    const { day } = this.state
    if (!day) return
    let latest = this.state.fix
    for (const { coords: c, timestamp } of locations) {
      const fix: Fix = {
        lat: c.latitude, lon: c.longitude, accuracy: c.accuracy, t: Math.round(timestamp),
        // iOS reports unknown values as negative accuracy or speed.
        alt: c.altitude !== null && (c.altitudeAccuracy ?? 1) >= 0 ? c.altitude : null,
        speed: c.speed !== null && c.speed >= 0 ? c.speed : null,
      }
      if (latest && fix.t - latest.t < 1400) continue
      latest = fix
      if (fix.accuracy === null || (fix.accuracy >= 0 && fix.accuracy <= 50)) outbox.addFix(day.dayId, fix)
    }
    if (!latest || latest === this.state.fix) return
    this.set({ fix: latest, error: null })
    voice.setSkiing((latest.speed ?? 0) > 7)
    activity.update(this.summary(day))
    // Runs from the location event rather than a timer, because timers stop when the app is suspended.
    if (Date.now() - this.flushedAt > 4000) {
      this.flushedAt = Date.now()
      void outbox.flush().then((ok) => { if (this.state.day && ok === this.state.offline) this.set({ offline: !ok }) })
    }
  }
}
export const recorder = new Recorder()

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return
  if (!recorder.state.day) await recorder.resume()
  recorder.receive(data.locations)
})
