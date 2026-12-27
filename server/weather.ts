import type { Weather } from '../shared/types.js'

const KEEP = 30 * 60_000, PAUSE = 5 * 60_000, HOUR = 3600_000
interface Answer {
  elevation: number; utc_offset_seconds: number
  current: { temperature_2m: number; weather_code: number; wind_speed_10m: number; wind_gusts_10m: number }
  hourly: { time: number[]; temperature_2m: number[]; weather_code: number[]; snowfall: (number | null)[] }
}
type Load = (at: { lat: number; lon: number }) => Promise<Answer>

/** Open-Meteo is free without a key for non-commercial use. It only learns which mountain, never who asks. */
const openMeteo: Load = async ({ lat, lon }) => {
  const q = new URLSearchParams({
    latitude: lat.toFixed(2), longitude: lon.toFixed(2), current: 'temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m', hourly: 'temperature_2m,weather_code,snowfall',
    past_days: '1', forecast_days: '2', timezone: 'auto', timeformat: 'unixtime', wind_speed_unit: 'ms',
  })
  const res = await fetch(`${process.env.WEATHER_URL || 'https://api.open-meteo.com/v1/forecast'}?${q}`, { signal: AbortSignal.timeout(6000) })
  if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`)
  return res.json() as Promise<Answer>
}

export function read(a: Answer, now: number): Weather {
  const hours = a.hourly.time.map((t, i) => ({ t: t * 1000, temp: a.hourly.temperature_2m[i]!, code: a.hourly.weather_code[i]!, snow: a.hourly.snowfall[i] ?? 0 }))
  // Each hour's snow is what fell in the hour before it.
  const snow = (from: number, to: number) => Math.round(hours.filter((h) => h.t > from && h.t <= to).reduce((s, h) => s + h.snow, 0))
  return {
    temp: a.current.temperature_2m, wind: a.current.wind_speed_10m, gusts: a.current.wind_gusts_10m, code: a.current.weather_code,
    fresh: snow(now - 24 * HOUR, now), coming: snow(now, now + 24 * HOUR), offset: a.utc_offset_seconds, elevation: a.elevation,
    hours: hours.filter((h) => h.t > now - HOUR && h.t <= now + 12 * HOUR).map(({ t, temp, code }) => ({ t, temp, code })),
  }
}

export class Weathers {
  private kept = new Map<string, { at: number; job: Promise<Weather | null> }>()
  private pausedUntil = 0
  constructor(private load: Load = openMeteo) {}

  /** Null when nobody knows. The mountain works without it. */
  at(place: { lat: number; lon: number }): Promise<Weather | null> {
    const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`, old = this.kept.get(key), now = Date.now()
    if (old && now - old.at < KEEP) return old.job
    if (now < this.pausedUntil) return Promise.resolve(null)
    const job = this.load(place).then((a) => read(a, Date.now())).catch((e: Error) => {
      console.error('Weather:', e.message)
      this.pausedUntil = Date.now() + PAUSE
      this.kept.delete(key)
      return null
    })
    if (this.kept.size > 500) this.kept.clear()
    this.kept.set(key, { at: now, job })
    return job
  }
}
