import * as SecureStore from 'expo-secure-store'
import { Storage } from 'expo-sqlite/kv-store'
import type { User } from '@shared/types'
import { Observable } from './observable'

export interface Login extends User { server: string; token: string }

const KEY = 'login'
// Readable while the phone is locked, so tracking can upload, but never leaves this device in a backup.
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

function restore(): Login | null {
  // iOS keeps the Keychain when an app is deleted. A fresh install shouldn't find an old login.
  if (!Storage.getItemSync('installed')) {
    Storage.setItemSync('installed', '1')
    void SecureStore.deleteItemAsync(KEY, OPTIONS)
    return null
  }
  try { return JSON.parse(SecureStore.getItem(KEY, OPTIONS) ?? 'null') } catch { return null }
}

class Account extends Observable<{ login: Login | null }> {
  constructor() { super({ login: restore() }) }
  get login() { return this.state.login }
  save(login: Login) {
    SecureStore.setItem(KEY, JSON.stringify(login), OPTIONS)
    Storage.setItemSync('server', login.server)
    this.set({ login })
  }
  forget() {
    void SecureStore.deleteItemAsync(KEY, OPTIONS)
    this.set({ login: null })
  }
}
export const account = new Account()

export const lastServer = () => Storage.getItemSync('server') ?? process.env.EXPO_PUBLIC_SERVER_URL ?? ''

/** Turns what someone typed into an origin. Plain http is only for a server on the same network. */
export function parseServer(text: string): string | null {
  const trimmed = text.trim()
  const local = /^(https?:\/\/)?(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|[\w-]+\.local)(:\d+)?\/?$/i.test(trimmed)
  const full = /^https?:\/\//i.test(trimmed) ? trimmed : `${local ? 'http' : 'https'}://${trimmed}`
  const m = /^(https?):\/\/([\w.-]+(?::\d+)?)(?:\/.*)?$/i.exec(full)
  if (!m || (m[1]!.toLowerCase() === 'http' && !local)) return null
  return `${m[1]!.toLowerCase()}://${m[2]!.toLowerCase()}`
}
