import type { Difficulty, Resort } from '@shared/types'
import { memo, useMemo } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg'
import type { Leg } from '../lib/timeline'
import { LEG_COLORS, PISTE_COLORS } from './map-types'
import { useC } from './parts'

/** Your track on a drawn piste map, north up. Android and web; the iPhone shows Apple Maps. */
export const TrackMap = memo(function TrackMap({ legs, resort, width: w, height: h }: { legs: Leg[] | null; resort: Resort | null; width: number; height: number }) {
  const c = useC()
  const drawn = useMemo(() => {
    const all = legs?.flatMap((l) => l.points) ?? []
    if (all.length < 2) return null
    const k = Math.cos((all[0]!.lat * Math.PI) / 180)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of all) { x0 = Math.min(x0, p.lon * k); x1 = Math.max(x1, p.lon * k); y0 = Math.min(y0, p.lat); y1 = Math.max(y1, p.lat) }
    const z = Math.min((w - 48) / (x1 - x0 || 1e-4), (h - 40) / (y1 - y0 || 1e-4))
    const xy = (p: { lat: number; lon: number }) => [w / 2 + (p.lon * k - (x0 + x1) / 2) * z, h / 2 - (p.lat - (y0 + y1) / 2) * z] as const
    const line = (l: Leg) => l.points.map((p, i) => { const [x, y] = xy(p); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}` }).join('')
    const path = (line: [number, number][]) => line.map(([lat, lon], i) => { const [x, y] = xy({ lat, lon }); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}` }).join('')
    const pistes = new Map<Difficulty, string>()
    for (const p of resort?.pistes ?? []) pistes.set(p.difficulty, (pistes.get(p.difficulty) ?? '') + path(p.line))
    return { pistes: [...pistes], cables: (resort?.lifts ?? []).map((l) => path(l.line)).join(''), runs: legs!.filter((l) => l.kind === 'run').map(line).join(''), lifts: legs!.filter((l) => l.kind === 'lift').map(line).join(''), start: xy(all[0]!), end: xy(all.at(-1)!) }
  }, [legs, resort, w, h])
  const [a, b] = c.dark ? ['#1c2f61', '#122047'] : ['#f7fbff', '#d3e4f7']
  return (
    <View style={{ width: w, height: h }}>
      <Svg width={w} height={h}>
        <Defs><LinearGradient id="snow" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={a!} /><Stop offset="1" stopColor={b!} /></LinearGradient></Defs>
        <Rect width={w} height={h} fill="url(#snow)" />
        {drawn && <>
          <Path d={drawn.cables} fill="none" stroke={c.dim} strokeWidth={1} opacity={0.6} />
          {drawn.pistes.map(([d, path]) => <Path key={d} d={path} fill="none" stroke={PISTE_COLORS[d]} strokeWidth={1.8} opacity={0.5} strokeLinejoin="round" />)}
          <Path d={drawn.lifts} fill="none" stroke={c.dark ? '#7fb2ff' : LEG_COLORS.lift} strokeWidth={1.6} strokeDasharray="5 4" />
          <Path d={drawn.runs} fill="none" stroke={LEG_COLORS.run} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={drawn.start[0]} cy={drawn.start[1]} r={4.5} fill="#ffffff" stroke="#0c1c3a" strokeWidth={2} />
          <Circle cx={drawn.end[0]} cy={drawn.end[1]} r={4.5} fill="#0c1c3a" stroke="#ffffff" strokeWidth={2} />
        </>}
      </Svg>
    </View>
  )
})
