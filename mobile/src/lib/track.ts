import { useEffect, useState } from 'react'
import { liftsOf, pistesOf } from '@shared/match'
import type { DaySummary, Difficulty, Fix, Resort, Run } from '@shared/types'
import { unpack, type Terrain } from '@shared/terrain'
import { account } from './account'
import { get, getBytes } from './api'
import { timeline, type Leg } from './timeline'

const finished = new Map<string, Leg[]>()
/** Your track of a day for its logbook card. Finished days never change, so they load once. */
export function useTrack(day: DaySummary) {
  const me = account.login?.id ?? 0
  const key = `${account.login?.server}:${me}:${day.id}`
  const [legs, setLegs] = useState<{ key: string; all: Leg[] } | null>(null)
  useEffect(() => {
    if (!day.id || finished.has(key)) return
    let stale = false
    get<{ trail: Fix[]; runs: Run[] }>(`/days/${day.id}/members/${me}`).then((d) => {
      const all = timeline(d.trail, d.runs)
      if (day.endedAt) finished.set(key, all)
      if (!stale) setLegs({ key, all })
    }, () => {})
    return () => { stale = true }
  }, [key, day.mine.runs, day.endedAt])
  return finished.get(key) ?? (legs?.key === key ? legs.all : null)
}

const areas = new Map<string, Resort>()
/** Pistes and lifts around your track. `ready` turns true once there is a track. */
export function useResort(dayId: number, ready: boolean) {
  const key = `${account.login?.server}:${dayId}`
  const [resort, setResort] = useState<{ key: string; data: Resort } | null>(null)
  useEffect(() => {
    if (!dayId || !ready || areas.has(key)) return
    let stale = false
    get<Resort | null>(`/days/${dayId}/resort`).then((data) => {
      if (!data) return
      areas.set(key, data)
      if (!stale) setResort({ key, data })
    }, () => {}) // The tracks work without it.
    return () => { stale = true }
  }, [key, ready])
  return areas.get(key) ?? (resort?.key === key ? resort.data : null)
}

const mountains = new Map<string, Terrain>()
/** The shape of the mountain around your track: undefined while it loads, null if there is none. */
export function useTerrain(dayId: number, ready: boolean): Terrain | null | undefined {
  const key = `${account.login?.server}:${dayId}`
  const [state, setState] = useState<{ key: string; data: Terrain | null } | null>(null)
  useEffect(() => {
    if (!dayId || !ready || mountains.has(key)) return
    let stale = false
    getBytes(`/days/${dayId}/terrain`).then((bytes) => {
      const data = bytes && unpack(bytes)
      if (data) keep(key, data)
      if (!stale) setState({ key, data })
    }, () => { if (!stale) setState({ key, data: null }) })
    return () => { stale = true }
  }, [key, ready])
  return mountains.get(key) ?? (state?.key === key ? state.data : undefined)
}

/** Gets a day ready before it is shown. */
export function preload(day: DaySummary) {
  const me = account.login?.id ?? 0, key = `${account.login?.server}:${day.id}`, mine = `${account.login?.server}:${me}:${day.id}`
  if (day.endedAt && !finished.has(mine)) get<{ trail: Fix[]; runs: Run[] }>(`/days/${day.id}/members/${me}`).then((d) => { finished.set(mine, timeline(d.trail, d.runs)) }, () => {})
  if (!mountains.has(key)) getBytes(`/days/${day.id}/terrain`).then((b) => { if (b) keep(key, unpack(b)) }, () => {})
}
function keep(key: string, data: Terrain) {
  mountains.set(key, data)
  if (mountains.size > 8) mountains.delete(mountains.keys().next().value!)
}

export interface Place { /** The number on the sign, if it has one. */ sign: string | null; name: string; difficulty: Difficulty | null; all: string[] }
/** "30 Riffel" is number 30, called Riffel. */
export function onSign(name: string) {
  const m = /^(\d+[a-z]?)(?:\s+(.+))?$/i.exec(name)
  return { sign: m?.[1] ?? null, name: m?.[2] ?? name }
}
/** Which piste each run and which lift each ride was. */
export function places(legs: Leg[], resort: Resort | null) {
  const found = new Map<string, Place>()
  if (!resort) return found
  for (const l of legs) {
    if (l.kind === 'lift') {
      const named = liftsOf(l.points, resort.lifts).flatMap((x) => x.name ?? [])
      if (named.length) found.set(l.id, { sign: null, name: named.join(', '), difficulty: null, all: named })
    } else if (l.kind === 'run') {
      const named = pistesOf(l.points, resort.pistes).filter((p) => p.name)
      if (named[0]) found.set(l.id, { ...onSign(named[0].name!), difficulty: named[0].difficulty, all: named.map((p) => p.name!) })
    }
  }
  return found
}
