import { memo, useId, useMemo, type ReactNode } from 'react'
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg'
import { carve, LIGHTS, paint, type LightName, type Mountain, type Point } from '../lib/mountain'

export interface SceneProps {
  width: number
  height: number
  seed: number
  light: LightName
  summit?: number
  steep?: number
  peaks?: Point[]
  cover?: Point[]
  /** Draws one ski track per run. */
  runs?: number
  /** Drawn on the snow, behind the trees. */
  children?: (m: Mountain) => ReactNode
}

/** A painted mountain that fills its box. */
export const Scene = memo(function Scene({ width: w, height: h, seed, light, summit, steep, peaks, cover, runs = 0, children }: SceneProps) {
  const id = useId().replace(/\W/g, '')
  const l = LIGHTS[light]
  const m = useMemo(() => paint(seed, w, h, { summit, steep, peaks, cover }), [seed, w, h, summit, steep, peaks, cover])
  const tracks = useMemo(() => (runs ? carve(m, seed, runs, w, h) : []), [m, seed, runs, w, h])
  const ramp = (name: string, colors: readonly string[], y1: number, y2: number) => (
    <LinearGradient id={id + name} gradientUnits="userSpaceOnUse" x1={0} y1={y1} x2={0} y2={y2}>
      {colors.map((c, i) => <Stop key={i} offset={i / (colors.length - 1)} stopColor={c} />)}
    </LinearGradient>
  )
  const url = (name: string) => `url(#${id}${name})`
  const thin = Math.max(1, w / 280)
  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} pointerEvents="none">
      <Defs>
        {ramp('sky', l.sky, 0, h * 0.62)}
        {ramp('snow', l.snow, m.summit.y, h)}
        {ramp('shade', l.shade, m.summit.y, h * 0.9)}
        <RadialGradient id={`${id}sun`} cx="50%" cy="50%" r="50%">
          {([[0, 1], [0.09, 1], [0.11, 0.45], [0.4, 0.14], [1, 0]] as const).map(([o, a]) => <Stop key={o} offset={o} stopColor={l.sun} stopOpacity={a} />)}
        </RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill={url('sky')} />
      <Circle cx={m.summit.x > w * 0.5 ? w * 0.14 : w * 0.86} cy={m.summit.y + h * 0.05} r={w * 0.46} fill={url('sun')} />
      <Path d={m.far[0]!} fill={l.far[0]} opacity={0.75} />
      <Path d={m.far[1]!} fill={l.far[1]} opacity={0.85} />
      <Path d={m.body} fill={url('snow')} />
      <Path d={m.shade} fill={url('shade')} />
      <Path d={m.deep} fill={l.deep} opacity={0.45} />
      <Path d={m.ribs} fill={url('snow')} opacity={0.9} />
      <Path d={m.rocks} fill={l.rock} opacity={0.7} />
      {tracks.map((d, i) => <Path key={i} d={d} fill="none" stroke="#ff6246" strokeWidth={thin} strokeLinecap="round" />)}
      {children?.(m)}
      {m.trees.map((d, i) => <Path key={i} d={d} fill={l.trees[i]!} />)}
    </Svg>
  )
})
