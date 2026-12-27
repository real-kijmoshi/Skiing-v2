import { useSyncExternalStore } from 'react'
import type { CoachId } from '../../shared/types'

export interface Settings {
  coach: CoachId
  runs: boolean
  coachTips: boolean
  friends: boolean
  quietWhileSkiing: boolean
  jumps: boolean
}
const defaults: Settings = { coach: 'greta', runs: true, coachTips: true, friends: true, quietWhileSkiing: true, jumps: true }

let current: Settings = defaults
try { current = { ...defaults, ...JSON.parse(localStorage.getItem('settings') ?? '{}') } } catch { /* use defaults */ }
const listeners = new Set<() => void>()

export const settings = {
  get: () => current,
  set(change: Partial<Settings>) {
    current = { ...current, ...change }
    try { localStorage.setItem('settings', JSON.stringify(current)) } catch { /* private mode */ }
    listeners.forEach((l) => l())
  },
}
export const useSettings = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, settings.get)
