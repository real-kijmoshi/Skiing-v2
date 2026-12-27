import type { Fix } from '../../shared/types'
import { ApiError, post } from './api'

interface Jump { t: number; air: number }

/** Fixes and jumps wait here until the server has them, also across reloads and dead zones. */
export class Outbox {
  private static all = new Map<string, Outbox>()
  static for(userId: number, dayId: number) {
    const key = `outbox:${userId}:${dayId}`
    let box = this.all.get(key)
    if (!box) this.all.set(key, box = new Outbox(key, dayId))
    return box
  }
  /** Sends what earlier visits left behind. */
  static flushAll(userId: number) {
    for (const key of Object.keys(localStorage)) {
      const [name, user, day] = key.split(':')
      if (name === 'outbox' && Number(user) === userId) void this.for(userId, Number(day)).flush()
    }
  }

  private fixes: Fix[] = []
  private jumps: Jump[] = []
  private busy = false

  private constructor(private key: string, private dayId: number) {
    try { Object.assign(this, JSON.parse(localStorage.getItem(key) ?? '{}')) } catch { /* start empty */ }
  }
  get size() { return this.fixes.length + this.jumps.length }
  addFix(fix: Fix) { this.fixes.push(fix); if (this.fixes.length > 20_000) this.fixes.shift() }
  addJump(jump: Jump) { this.jumps.push(jump) }

  save() {
    try {
      if (this.size) localStorage.setItem(this.key, JSON.stringify({ fixes: this.fixes, jumps: this.jumps }))
      else localStorage.removeItem(this.key)
    } catch { /* storage full or blocked: keep it in memory */ }
  }

  /** Returns false if something is still waiting. */
  async flush(): Promise<boolean> {
    if (this.busy) return false
    this.busy = true
    try {
      while (this.fixes.length) {
        const batch = this.fixes.slice(0, 500)
        await this.send('positions', { fixes: batch })
        const sent = batch.at(-1)!.t
        this.fixes = this.fixes.filter((f) => f.t > sent)
      }
      while (this.jumps.length) { await this.send('jumps', this.jumps[0]); this.jumps.shift() }
      return true
    } catch { return false } finally { this.busy = false; this.save() }
  }

  private async send(what: string, body: unknown) {
    try { await post(`/days/${this.dayId}/${what}`, body) } catch (e) {
      // The server will never accept these, so retrying is pointless.
      if (e instanceof ApiError && [400, 404, 409].includes(e.status)) return
      throw e
    }
  }
}
