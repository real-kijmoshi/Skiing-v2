import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import Svg, { Line, Path } from 'react-native-svg'
import { distance } from '@shared/geo'
import { even, liftTo, middle, noonAt, sameName, shapeOf, sunOn, type Slope } from '../lib/slopes'
import { heightAt, type Terrain } from '@shared/terrain'
import type { Visit } from '@shared/types'
import { account } from '../lib/account'
import { clock, date, initials, km, kmh, metres } from '../lib/format'
import { clockIn, letterOf, offsetOf, place, useGround, useMountain, useNow, useSlopes, useSpot } from '../lib/place'
import { PISTE_COLORS } from '../ui/map-types'
import { Avatar, Group, Message, Row, Stats, T, useC } from '../ui/parts'
import { Sheet } from '../ui/Sheet'
import { Sign } from '../ui/Sign'
import { GLASS, Lit } from '../ui/theme'

const KIND = { green: 'Green piste', blue: 'Blue piste', red: 'Red piste', black: 'Black piste', freeride: 'Freeride route', unknown: 'Piste' }
const DAY = 86_400_000

/** One piste as a place: what it is like, when it has sun, and who of you has been down it. */
export default function SlopeSheet() {
  return <Lit value={GLASS}><About /></Lit>
}
function About() {
  const { slope: name } = place.useValue()
  // It keeps its piste while it slides away.
  const [kept, keep] = useState(name)
  if (name && name !== kept) keep(name)
  const { spot } = useSpot()
  const { data } = useMountain(spot)
  const ground = useGround(spot)
  const { slopes, visits } = useSlopes(data)
  const now = useNow()
  useEffect(() => () => place.show(null), [])
  const slope = slopes.find((s) => kept && sameName(s.name, kept))
  const me = account.login?.id
  const facts = useMemo(() => {
    if (!slope || !ground) return null
    const noon = noonAt(now, middle(slope).lon), today = sunOn(slope, ground, noon)
    // Once today's sun is gone, tomorrow's is what helps.
    const over = !today || today[1] < now
    return { shape: shapeOf(slope, ground), sun: over ? sunOn(slope, ground, noon + DAY) : today, tomorrow: over, lift: liftTo(slope, ground, data?.resort?.lifts ?? []) }
  }, [slope, ground, Math.floor(now / 600_000)])
  if (!slope) return <Sheet title={kept ?? 'Piste'}><Message>{data ? 'This piste is not on the map any more.' : 'Loading…'}</Message></Sheet>

  const { sign, title } = letterOf(slope.name)
  const all = visits.get(slope.name) ?? [], mine = all.filter((v) => v.userId === me)
  const best = new Map<number, Visit>()
  for (const v of all) if (v.userId !== me && (best.get(v.userId)?.maxSpeed ?? -1) < v.maxSpeed) best.set(v.userId, v)
  const offset = offsetOf(spot!, data), sun = facts?.sun
  const lit = sun && !facts.tomorrow && sun[0] <= now
  return (
    <Sheet title={title} sign={<Sign size={52} label={sign} color={PISTE_COLORS[slope.difficulty]} />}>
      <View style={styles.lead}>
        <T>{mine.length ? `You have skied it ${mine.length === 1 ? 'once' : mine.length === 2 ? 'twice' : `${mine.length} times`}, last on ${date(mine[0]!.startedAt)}.` : best.size ? `New to you. ${[...best.values()].map((v) => v.username).slice(0, 2).join(' and ')} ${best.size === 1 ? 'has' : 'have'} been down.` : 'You haven’t skied this one yet.'}</T>
        <T kind="small" dim>{[KIND[slope.difficulty], facts && `faces ${facts.shape.faces}`].filter(Boolean).join(', ')}</T>
      </View>
      {facts && <Stats items={[['Down', metres(facts.shape.top - facts.shape.bottom), 'm'], ['Long', km(facts.shape.length), 'km'], ['Steepest', `${Math.round(facts.shape.steepest)}°`]]} />}
      {ground && <Profile slope={slope} ground={ground} />}
      {facts && <Group>
        <Row title="Sun" value={!sun ? 'None this time of year' : lit ? `Now, until ${clockIn(sun[1], offset)}` : `${facts.tomorrow ? 'Tomorrow ' : ''}${clockIn(sun[0], offset)} to ${clockIn(sun[1], offset)}`} />
        {facts.lift && <Row title="Lift to the top" value={facts.lift.name!} />}
      </Group>}
      {mine.length > 0 && <Group title="Your runs" note="The top speed of the whole run, which may go on over other pistes.">
        {mine.slice(0, 6).map((v) => <Row key={`${v.dayId}/${v.n}`} title={date(v.startedAt)} detail={clock(v.startedAt)} value={`${kmh(v.maxSpeed)} km/h`} valueDetail={`${metres(v.vertical)} m down`} chevron onPress={() => { router.back(); router.push(`/day/${v.dayId}`) }} />)}
      </Group>}
      {best.size > 0 && <Group title="Friends who skied it" inset={70}>
        {[...best.values()].map((v) => <Row key={v.userId} left={<Avatar text={initials(v.username)} />} title={v.username} detail={`${date(v.startedAt)}, ${clock(v.startedAt)}`} value={`${kmh(v.maxSpeed)} km/h`} chevron onPress={() => { router.back(); router.push(`/day/${v.dayId}`) }} />)}
      </Group>}
      <T kind="note" dim>Piste © OpenStreetMap contributors. Heights and sun are worked out from elevation data, so take them as a good guess.</T>
    </Sheet>
  )
}

const H = 92
/** The longest piece of the piste from the side, at one scale for all, so a steep one looks steep. */
function Profile({ slope, ground }: { slope: Slope; ground: Terrain }) {
  const c = useC()
  const [width, setWidth] = useState(0)
  const drawn = useMemo(() => {
    if (!width) return null
    const line = slope.lines.reduce((a, b) => (b.length > a.length ? b : a)), pts = even(line, 40).map((p) => ({ ...p, alt: heightAt(ground, p.lat, p.lon) }))
    if (pts[0]!.alt < pts.at(-1)!.alt) pts.reverse()
    let far = 0
    const along = pts.map((p, i) => (far += i ? distance(pts[i - 1]!, p) : 0)), hi = Math.max(...pts.map((p) => p.alt)), lo = Math.min(...pts.map((p) => p.alt))
    const k = Math.min(width / Math.max(1, far), (H - 14) / Math.max(20, hi - lo)), at = pts.map((p, i) => `${i ? 'L' : 'M'}${(along[i]! * k).toFixed(1)} ${(6 + (hi - p.alt) * k).toFixed(1)}`).join('')
    return { at, end: far * k, foot: 6 + (hi - lo) * k }
  }, [slope, ground, width])
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={drawn && { height: drawn.foot + 6 }}>
      {drawn && <Svg width={width} height={drawn.foot + 6}>
        <Path d={`${drawn.at}L${drawn.end} ${drawn.foot + 6}L0 ${drawn.foot + 6}Z`} fill={c.fill} /><Path d={drawn.at} fill="none" stroke={PISTE_COLORS[slope.difficulty]} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        <Line x1={0} x2={width} y1={drawn.foot + 5} y2={drawn.foot + 5} stroke={c.line} strokeWidth={1} />
      </Svg>}
    </View>
  )
}
const styles = StyleSheet.create({ lead: { gap: 2, marginTop: -10 } })
