import { Storage } from 'expo-sqlite/kv-store'
import type { CoachId } from '@shared/types'
import { Observable } from './observable'

export interface Settings {
  coach: CoachId
  runs: boolean
  coachTips: boolean
  friends: boolean
  quietWhileSkiing: boolean
  jumps: boolean
  satellite: boolean
  /** Show the map instead of the mountain. */
  map: boolean
}
const defaults: Settings = { coach: 'greta', runs: true, coachTips: true, friends: true, quietWhileSkiing: true, jumps: true, satellite: true, map: false }

class Store extends Observable<Settings> {
  constructor() {
    let saved = {}
    try { saved = JSON.parse(Storage.getItemSync('settings') ?? '{}') } catch { /* use defaults */ }
    super({ ...defaults, ...saved })
  }
  change(change: Partial<Settings>) {
    this.set(change)
    Storage.setItemSync('settings', JSON.stringify(this.state))
  }
}
export const settings = new Store()
