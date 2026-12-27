export const kmh = (ms: number) => Math.round(ms * 3.6)
export const km = (m: number) => (m / 1000).toFixed(m < 100_000 ? 1 : 0)
/** 7724, but 10 268: a gap from five digits on, as on Alpine signs. */
export const metres = (m: number) => { const n = String(Math.round(m)); return n.length < 5 ? n : n.replace(/\B(?=(\d{3})+$)/g, '\u00a0') }
/** The same number for VoiceOver. */
export const spoken = (m: number) => String(Math.round(m))
export const runs = (n: number) => `${n} ${n === 1 ? 'run' : 'runs'}`
export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
export const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
export const date = (t: number) => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
export const ago = (t: number) => {
  const s = Math.max(0, (Date.now() - t) / 1000)
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : clock(t)
}
export const initials = (name: string) => {
  const parts = name.split(/[ ._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase()
}
/** A figure and its unit: 34 min, 4:34 h. */
export const hours = (s: number): [string, string] => {
  const m = Math.round(s / 60)
  return m < 60 ? [String(m), 'min'] : [`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, 'h']
}
