import { useSyncExternalStore } from 'react'

/** A small observable object: change state with `set`, read it in React with `useValue`. The name must look like a hook, or the React Compiler caches the call. */
export class Observable<S extends object> {
  private listeners = new Set<() => void>()
  constructor(public state: S) {}
  protected set(change: Partial<S>) {
    this.state = { ...this.state, ...change }
    this.listeners.forEach((l) => l())
  }
  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l) } }
  read = () => this.state
  useValue() { return useSyncExternalStore(this.subscribe, this.read) }
}
