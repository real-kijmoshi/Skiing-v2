import { useMemo, useState } from 'react'
import { router } from 'expo-router'
import { inSun, middle, shapeOf } from '../lib/slopes'
import type { Difficulty } from '@shared/types'
import { account } from '../lib/account'
import { km, metres } from '../lib/format'
import { inOrder, letterOf, place, useGround, useMountain, useNow, useSlopes, useSpot } from '../lib/place'
import { PISTE_COLORS } from '../ui/map-types'
import { Page } from '../ui/Page'
import { Group, Message, Row, T } from '../ui/parts'
import { Segments } from '../ui/Segments'
import { Sign } from '../ui/Sign'

type Show = 'all' | 'new' | 'sun'
const PARTS: [Difficulty, string][] = [['green', 'Green'], ['blue', 'Blue'], ['red', 'Red'], ['black', 'Black'], ['freeride', 'Freeride'], ['unknown', 'Without a colour']]
const LIFTS: Record<string, string> = { gondola: 'Gondola', cable_car: 'Cable car', chair_lift: 'Chairlift', drag_lift: 'Drag lift', 't-bar': 'T-bar', 'j-bar': 'J-bar', platter: 'Platter lift', rope_tow: 'Rope tow', magic_carpet: 'Magic carpet', mixed_lift: 'Chairs and cabins' }
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Everything on this mountain by name, the way it stands on the signs. */
export default function Pistes() {
  const { spot } = useSpot()
  const { data, failed } = useMountain(spot)
  const ground = useGround(spot)
  const { slopes, visits } = useSlopes(data)
  const [words, setWords] = useState('')
  const [show, setShow] = useState<Show>('all')
  const step = Math.floor(useNow() / 600_000) * 600_000
  const me = account.login?.id
  const shapes = useMemo(() => new Map(ground ? slopes.map((s) => [s.name, shapeOf(s, ground)]) : []), [slopes, ground])
  const times = (name: string) => visits.get(name)?.filter((v) => v.userId === me).length ?? 0
  const q = plain(words.trim())
  const found = useMemo(() => slopes.filter((s) => plain(s.name).includes(q) && (show !== 'new' || !times(s.name)) && (show !== 'sun' || (!!ground && inSun(ground, middle(s), step)))).sort(inOrder), [slopes, visits, q, show, ground, step])
  const lifts = useMemo(() => (show !== 'all' ? [] : [...new Map((data?.resort?.lifts ?? []).flatMap((l) => (l.name && plain(l.name).includes(q) ? [[l.name, l] as const] : []))).values()].sort((a, b) => a.name!.localeCompare(b.name!, undefined, { numeric: true }))), [data, q, show])
  // The mountain is right behind this page, so the piste opens there.
  const open = (name: string) => { place.show(name); router.dismissTo('/'); router.push('/slope') }
  return (
    <Page title={spot?.name ?? data?.resort?.name ?? 'Pistes'} search={{ placeholder: 'Pistes and lifts', onChange: setWords }}>
      <Segments<Show> options={[['all', 'All'], ['new', 'Not skied'], ['sun', 'In the sun']]} value={show} onChange={setShow} />
      {!data && <Message>{failed ? 'No connection to your server.' : 'Loading…'}</Message>}
      {data && !slopes.length && !lifts.length && <Message>Nobody has mapped the pistes here yet, or the map is out of reach right now.</Message>}
      {slopes.length > 0 && !found.length && !lifts.length && <Message>{q ? `Nothing here is called “${words.trim()}”.` : show === 'new' ? 'You have skied every piste on this mountain.' : 'No piste has sun at the moment.'}</Message>}
      {PARTS.map(([d, label]) => {
        const part = found.filter((s) => s.difficulty === d)
        return part.length > 0 && <Group key={d} title={label} inset={66} action={<T kind="small" dim>{part.filter((s) => times(s.name)).length} of {part.length} skied</T>}>
          {part.map((s) => {
            const n = times(s.name), shape = shapes.get(s.name), { sign, title } = letterOf(s.name)
            return <Row key={s.name} left={<Sign size={38} label={sign} color={PISTE_COLORS[d]} />} title={title} detail={shape && `${km(shape.length)} km, ${metres(shape.top - shape.bottom)} m down`} value={n ? `${n}×` : undefined} chevron onPress={() => open(s.name)} />
          })}
        </Group>
      })}
      {lifts.length > 0 && <Group title="Lifts">{lifts.map((l) => <Row key={l.name} title={l.name!} value={LIFTS[l.kind] ?? 'Lift'} />)}</Group>}
      {slopes.length > 0 && <T kind="note" dim>Pistes and lifts © OpenStreetMap contributors</T>}
    </Page>
  )
}
