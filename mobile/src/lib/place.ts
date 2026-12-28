import { useCallback, useEffect, useMemo, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { Storage } from 'expo-sqlite/kv-store'
import { FAMOUS } from '@shared/famous'
import { distance } from '@shared/geo'
import { offLine } from '@shared/match'
import { middle, noonAt, slopesOf, sunOn, type Slope } from './slopes'
import { sunAt } from '@shared/sun'
import { unpack, type Terrain } from '@shared/terrain'
import type { KnownMountain, Mountain, Visit } from '@shared/types'
import { account } from './account'
import { get, getBytes } from './api'
import { Observable } from './observable'
import { onSign } from './track'

export interface Spot { lat: number; lon: number; name: string | null }

/** The mountain you are looking at. It stays the same on every screen, and the next time you open the app. */
class Place extends Observable<{ at: Spot | null; /** The piste whose sheet is open. */ slope: string | null }> {
  constructor() {
    let at: Spot | null = null
    try { at = JSON.parse(Storage.getItemSync('place') ?? 'null') } catch { /* starts at your last mountain */ }
    super({ at, slope: null })
  }
  show(slope: string | null) { this.set({ slope }) }
  go(at: Spot | null) { this.set({ at, slope: null }); Storage.setItemSync('place', JSON.stringify(at)) }
}
export const place = new Place()

export const FIRST: Spot = { name: FAMOUS[0]![0], lat: FAMOUS[0]![2], lon: FAMOUS[0]![3] }
const keyOf = (at: Spot) => `${at.lat.toFixed(2)},${at.lon.toFixed(2)}`
/** Names the mountain for Mountain's `scene`, so the camera carries on from screen to screen. */
export const sceneOf = (at: Spot) => `at${keyOf(at)}`

const who = () => `${account.login?.server}:${account.login?.id}`
const FRESH = 3 * 60_000
/** What came from the server, kept in one place so that every screen on the same mountain sees it at once. */
class Shelf extends Observable<{ yours: Record<string, KnownMountain[]>; mountains: Record<string, { at: number; data: Mountain }>; grounds: Record<string, Terrain> }> {
  constructor() { super({ yours: {}, mountains: {}, grounds: {} }) }
  yours(list: KnownMountain[]) { this.set({ yours: { [who()]: list } }) }
  mountain(key: string, data: Mountain) { this.set({ mountains: { ...latest(this.state.mountains, 5), [key]: { at: Date.now(), data } } }) }
  ground(key: string, data: Terrain) { this.set({ grounds: { ...latest(this.state.grounds, 3), [key]: data } }) }
}
const latest = <T,>(all: Record<string, T>, n: number) => Object.fromEntries(Object.entries(all).slice(-n)) as Record<string, T>
const shelf = new Shelf()

/** The mountain on show, and the ones you have skied. */
export function useSpot() {
  const { at } = place.useValue()
  const { yours: all } = shelf.useValue()
  const [failed, setFailed] = useState(false)
  useFocusEffect(useCallback(() => { get<KnownMountain[]>('/mountains').then((list) => { setFailed(false); shelf.yours(list) }, () => setFailed(true)) }, []))
  const yours = all[who()] ?? null
  const picked = at ?? (yours ? yours[0] ?? FIRST : failed ? FIRST : undefined)
  // The same object as long as it is the same place, so nothing loads twice.
  const spot = useMemo(() => picked, [picked?.lat, picked?.lon, picked?.name])
  return { spot, yours }
}

/** What is there and what you did there. Shows what it had while it looks again. */
export function useMountain(at: Spot | undefined) {
  const key = at ? `${who()}/${keyOf(at)}` : ''
  const { mountains } = shelf.useValue()
  const [failed, setFailed] = useState('')
  useFocusEffect(useCallback(() => {
    if (!at || (shelf.state.mountains[key]?.at ?? 0) > Date.now() - FRESH) return
    get<Mountain>(`/mountain?lat=${at.lat.toFixed(4)}&lon=${at.lon.toFixed(4)}`).then((data) => { setFailed(''); shelf.mountain(key, data) }, () => setFailed(key))
  }, [key]))
  return { data: mountains[key]?.data ?? null, failed: failed === key && !!key }
}
/** The shape of the ground there: undefined while it loads, null if there is none. */
export function useGround(at: Spot | undefined): Terrain | null | undefined {
  const key = at ? keyOf(at) : ''
  const { grounds } = shelf.useValue()
  const [missing, setMissing] = useState('')
  useEffect(() => {
    if (!at || shelf.state.grounds[key]) return
    getBytes(`/mountain/terrain?lat=${at.lat.toFixed(4)}&lon=${at.lon.toFixed(4)}`).then((b) => { if (b) shelf.ground(key, unpack(b)); else setMissing(key) }).catch(() => setMissing(key))
  }, [key])
  return grounds[key] ?? (key && missing === key ? null : undefined)
}

const NOBODY: Visit[] = [], NOTHING: Slope[] = []
/** The pistes as people know them, with who went down each of them. */
export function useSlopes(data: Mountain | null) {
  const slopes = useMemo(() => (data?.resort ? slopesOf(data.resort) : NOTHING), [data?.resort])
  const visits = useMemo(() => {
    const by = new Map<string, Visit[]>(), one = new Map(slopes.map((s) => [s.name.toLowerCase(), s.name]))
    for (const v of data?.visits ?? NOBODY) for (const n of new Set(v.pistes.map((p) => one.get(p.toLowerCase()) ?? p))) { const l = by.get(n); if (l) l.push(v); else by.set(n, [v]) }
    return by
  }, [data?.visits, slopes])
  return { slopes, visits }
}
export function slopeAt(p: { lat: number; lon: number }, slopes: Slope[], within = 45): Slope | null {
  let best: Slope | null = null, near = within
  for (const s of slopes) for (const l of s.lines) { const d = offLine(p, l); if (d < near) { near = d; best = s } }
  return best
}
export const isNear = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => distance(a, b) < 8000

/** Goes to a mountain by a spot on it. One you know already keeps its name and its place. */
export function goNear(at: Spot) {
  const known = shelf.state.yours[who()]?.find((m) => isNear(m, at))
  place.go(known ? { lat: known.lat, lon: known.lon, name: known.name ?? at.name } : at)
}

/** Seconds east of UTC there: from the weather, or as good as the map can tell. */
export function offsetOf(at: Spot, data: Mountain | null) {
  if (data?.weather) return data.weather.offset
  const phone = -new Date().getTimezoneOffset() * 60, sun = (at.lon / 15) * 3600
  return Math.abs(phone - sun) < 9400 ? phone : Math.round(at.lon / 15) * 3600
}
/** The time on the mountain, wherever you are. */
export const clockIn = (t: number, offset: number) => new Date(t + offset * 1000).toLocaleTimeString([], { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' })

type Icon = { ios: 'sun.max.fill' | 'cloud.sun.fill' | 'cloud.fill' | 'cloud.fog.fill' | 'cloud.rain.fill' | 'cloud.snow.fill' | 'cloud.bolt.fill' | 'moon.stars.fill'; android: 'sunny' | 'partly_cloudy_day' | 'cloud' | 'foggy' | 'rainy' | 'weather_snowy' | 'thunderstorm' | 'bedtime' }
/** WMO weather codes, in a word. */
export function skyOf(code: number, night = false): [word: string, icon: Icon] {
  if (code <= 2 && night) return [code < 2 ? 'Clear' : 'Some clouds', { ios: 'moon.stars.fill', android: 'bedtime' }]
  if (code <= 1) return ['Clear', { ios: 'sun.max.fill', android: 'sunny' }]
  if (code === 2) return ['Some clouds', { ios: 'cloud.sun.fill', android: 'partly_cloudy_day' }]
  if (code === 3) return ['Cloudy', { ios: 'cloud.fill', android: 'cloud' }]
  if (code < 50) return ['Fog', { ios: 'cloud.fog.fill', android: 'foggy' }]
  if (code >= 95) return ['Thunder', { ios: 'cloud.bolt.fill', android: 'thunderstorm' }]
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['Snowing', { ios: 'cloud.snow.fill', android: 'weather_snowy' }]
  return ['Rain', { ios: 'cloud.rain.fill', android: 'rainy' }]
}

/** Which of these pistes have sun, and until when. Before sunrise and after sunset it is about the next morning. */
export function sunnyOf(slopes: Slope[], ground: Terrain, now: number) {
  const { lon } = middle(slopes[0]!), today = noonAt(now, lon), up = sunAt(now, middle(slopes[0]!).lat, lon)[1] > 1
  const noon = up || now < today ? today : today + 86_400_000
  // The long ones are the ones worth a trip.
  const some = slopes.map((s) => ({ s, long: s.lines.reduce((a, l) => a + l.length, 0) })).sort((a, b) => b.long - a.long).slice(0, 14)
  const lit = some.flatMap(({ s }) => { const sun = sunOn(s, ground, noon); return sun ? [{ slope: s, from: sun[0], to: sun[1] }] : [] })
  return up ? { up, list: lit.filter((l) => l.from <= now && l.to > now + 15 * 60_000).sort((a, b) => b.to - a.to) } : { up, list: lit.sort((a, b) => a.from - b.from) }
}
export const isNight = (at: Spot, t: number) => sunAt(t, at.lat, at.lon)[1] < -0.8
/** When the sun goes down today, or when it comes up next. */
export function turnOf(at: Spot, now: number) {
  const day = sunAt(now, at.lat, at.lon)[1] > -0.8
  for (let t = now; t < now + 86_400_000; t += 120_000) if (sunAt(t, at.lat, at.lon)[1] > -0.8 !== day) return { day, at: t }
  return null
}
/** Signs in the order of their numbers, as on the piste map. */
export const inOrder = (a: Slope, b: Slope) => a.name.localeCompare(b.name, undefined, { numeric: true })
export const letterOf = (name: string) => { const { sign, name: n } = onSign(name); return { sign: sign ?? n[0]!.toUpperCase(), title: n } }

export function useNow(every = 60_000) {
  const [now, set] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => set(Date.now()), every); return () => clearInterval(t) }, [every])
  return now
}
