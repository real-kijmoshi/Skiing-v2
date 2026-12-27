import { Platform } from 'react-native'
import * as Speech from 'expo-speech'
import { AudioManager } from 'react-native-audio-api'
import { settings } from './settings'

interface Line { text: string; language?: string }

/**
 * Speaks in the headphones. Messages wait while you're skiing fast or someone is on the radio.
 * iOS gives speech its own audio session, which turns music from any app down and back up by itself.
 */
class Voice {
  private queue: Line[] = []
  private current: Line | null = null
  private skiing = false
  private radio = false
  private watchdog?: ReturnType<typeof setTimeout>

  /** `language` is for coach replies, which can be in the skier's own language. */
  say(text: string, { now = false, language = 'en-US' }: { now?: boolean; language?: string | undefined } = {}) {
    const line = { text, language }
    if (now) {
      this.queue = []
      void Speech.stop()
      this.speak(line)
      return
    }
    this.queue.push(line)
    if (this.queue.length > 4) this.queue.shift()
    this.next()
  }

  stop() {
    this.queue = []
    this.finish()
    void Speech.stop()
  }

  setSkiing(on: boolean) { if (on !== this.skiing) { this.skiing = on; this.next() } }
  setRadio(on: boolean) {
    this.radio = on
    if (on && this.current) {
      this.queue.unshift(this.current)
      this.finish()
      void Speech.stop()
    }
    this.next()
  }

  private next() {
    if (this.current || this.radio || (this.skiing && settings.state.quietWhileSkiing)) return
    const line = this.queue.shift()
    if (line) this.speak(line)
  }

  private speak(line: Line) {
    this.current = line
    const done = () => { if (this.current === line) { this.finish(); this.next() } }
    clearTimeout(this.watchdog)
    this.watchdog = setTimeout(done, 4000 + line.text.length * 120)
    this.focus(true)
    Speech.speak(line.text, { language: line.language, useApplicationAudioSession: false, onDone: done, onStopped: done, onError: done })
  }

  private finish() {
    clearTimeout(this.watchdog)
    this.current = null
    this.focus(false)
  }

  /** Android doesn't lower other apps' music for speech unless asked. */
  private focus(on: boolean) {
    if (Platform.OS === 'android' && !this.radio) AudioManager.observeAudioInterruptions(on ? 'gainTransientMayDuck' : null)
  }
}
export const voice = new Voice()
