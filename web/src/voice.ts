import { duck } from './audio'
import { settings } from './settings'

/** Speaks in the headphones. Messages wait while you're skiing fast or someone is on the radio. */
class Voice {
  private queue: string[] = []
  private speaking = false
  private skiing = false
  private radio = false
  private watchdog = 0
  readonly supported = 'speechSynthesis' in window

  say(text: string, now = false) {
    if (!this.supported) return
    if (now) {
      this.queue = []
      speechSynthesis.cancel()
      this.finish()
      this.speak(text)
      return
    }
    this.queue.push(text)
    if (this.queue.length > 4) this.queue.shift()
    this.next()
  }

  stop() {
    this.queue = []
    if (this.supported) speechSynthesis.cancel()
    this.finish()
  }

  setSkiing(on: boolean) { this.skiing = on; this.next() }
  setRadio(on: boolean) {
    this.radio = on
    if (on && this.supported) { speechSynthesis.cancel(); this.finish() }
    this.next()
  }

  private next() {
    if (this.speaking || this.radio || (this.skiing && settings.get().quietWhileSkiing)) return
    const text = this.queue.shift()
    if (text) this.speak(text)
  }

  private speak(text: string) {
    const u = new SpeechSynthesisUtterance(text)
    u.rate = 1.02
    const done = () => { if (this.current === u) { this.finish(); this.next() } }
    u.onend = u.onerror = done
    this.current = u
    this.speaking = true
    duck('voice', true)
    // Some browsers never fire `end`; don't leave the music turned down forever.
    clearTimeout(this.watchdog)
    this.watchdog = window.setTimeout(done, 4000 + text.length * 120)
    speechSynthesis.speak(u)
  }
  private current: SpeechSynthesisUtterance | null = null

  private finish() {
    clearTimeout(this.watchdog)
    this.current = null
    this.speaking = false
    duck('voice', false)
  }
}
export const voice = new Voice()
