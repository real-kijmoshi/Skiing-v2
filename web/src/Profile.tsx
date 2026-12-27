import { useMemo, useState } from 'react'
import type { Fix } from '../../shared/types'
import { clock, metres } from './format'

const W = 600, H = 150, TOP = 12, BOTTOM = 20

/** Altitude over the day for one person. */
export function Profile({ trail, name }: { trail: Fix[]; name: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const p = useMemo(() => {
    const pts = trail.filter((f): f is Fix & { alt: number } => f.alt !== null)
    if (pts.length < 2) return null
    const t0 = pts[0]!.t, t1 = pts.at(-1)!.t
    const lo = Math.min(...pts.map((f) => f.alt)), hi = Math.max(...pts.map((f) => f.alt), lo + 50)
    const x = (t: number) => ((t - t0) / (t1 - t0)) * W
    const y = (a: number) => TOP + (1 - (a - lo) / (hi - lo)) * (H - TOP - BOTTOM)
    const d = pts.map((f, i) => `${i ? 'L' : 'M'}${x(f.t).toFixed(1)} ${y(f.alt).toFixed(1)}`).join('')
    return { pts, t0, t1, lo, hi, x, y, d }
  }, [trail])
  if (!p) return null
  const at = hover === null ? null : p.pts[Math.min(hover, p.pts.length - 1)]!

  function move(clientX: number, el: Element) {
    const r = el.getBoundingClientRect()
    const t = p!.t0 + ((clientX - r.left) / r.width) * (p!.t1 - p!.t0)
    let best = 0
    p!.pts.forEach((f, i) => { if (Math.abs(f.t - t) < Math.abs(p!.pts[best]!.t - t)) best = i })
    setHover(best)
  }

  return (
    <figure className="profile">
      <figcaption>
        <span>Altitude, {name}</span>
        <span aria-live="polite">{at ? <><b>{metres(at.alt)} m</b> at {clock(at.t)}</> : `${metres(p.lo)} to ${metres(p.hi)} m`}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" tabIndex={0}
        aria-label={`Altitude from ${clock(p.t0)} to ${clock(p.t1)}, between ${metres(p.lo)} and ${metres(p.hi)} metres. Use the arrow keys to read values.`}
        onPointerMove={(e) => move(e.clientX, e.currentTarget)} onPointerDown={(e) => move(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
          if (by) { e.preventDefault(); const s = Math.max(1, Math.round(p.pts.length / 60)); setHover((h) => Math.max(0, Math.min(p.pts.length - 1, (h ?? 0) + by * s))) }
        }}>
        <path d={`${p.d}L${W} ${H - BOTTOM}L0 ${H - BOTTOM}Z`} className="area" />
        <path d={p.d} className="line" vectorEffect="non-scaling-stroke" />
        {at && <line x1={p.x(at.t)} x2={p.x(at.t)} y1={0} y2={H - BOTTOM} className="cross" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="axis"><span>{clock(p.t0)}</span><span>{clock(p.t1)}</span></div>
    </figure>
  )
}
