import { useSyncExternalStore } from 'react'

/** A small observable object: change state with `set`, read it in React with `use`. */
export class Observable<S extends object> {
  private listeners = new Set<() => void>()
  constructor(public state: S) {}
  protected set(change: Partial<S>) {
    this.state = { ...this.state, ...change }
    this.listeners.forEach((l) => l())
  }
  private subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l) } }
  private read = () => this.state
  use() { return useSyncExternalStore(this.subscribe, this.read) }
}
