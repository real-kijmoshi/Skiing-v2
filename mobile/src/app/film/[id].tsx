import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, PixelRatio, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Asset } from 'expo-asset'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { DaySummary } from '@shared/types'
import { useGet } from '../../lib/api'
import { compose } from '../../lib/camera'
import { Film, widthOf, type Story } from '../../lib/film'
import { clock, date } from '../../lib/format'
import { feel } from '../../lib/haptics'
import { lightAt } from '../../lib/light'
import { record } from '../../lib/movie'
import { places, useResort, useTerrain, useTrack } from '../../lib/track'
import { linesOf } from '../../ui/Mountain'
import { Button, Icon, Message, T, tap } from '../../ui/parts'
import { EDGE, GLASS, Lit } from '../../ui/theme'

const NONE: DaySummary = { id: 0, name: '', location: null, startedAt: 0, endedAt: 0, creatorId: 0, memberCount: 0, mine: { runs: 0, distance: 0, vertical: 0, maxSpeed: 0, skiTime: 0, jumps: 0, bestAir: 0 } }

/** The day as a short video: watch it here, then send it to anyone. */
export default function FilmScreen() {
  const { id: day_, leg } = useLocalSearchParams<{ id: string; leg?: string }>(), id = Number(day_)
  const { width: wide, height: tall } = useWindowDimensions()
  const inset = useSafeAreaInsets()
  const { data, error, reload } = useGet<DaySummary[]>('/days')
  const day = data?.find((d) => d.id === id), skied = (day?.mine.runs ?? 0) > 0
  const all = useTrack(day ?? NONE), resort = useResort(id, skied), terrain = useTerrain(id, skied)
  const [gl, setGl] = useState<ExpoWebGLRenderingContext | null>(null)
  const [letters, setLetters] = useState<unknown>(null)
  const [film, setFilm] = useState<Film | null>(null)
  const [failed, setFailed] = useState(false)
  const [done, setDone] = useState<number | null>(null)
  const file = useRef<string | null>(null), stop = useRef<AbortController | null>(null)
  // As tall as a story on any network, in the space above the button.
  const foot = inset.bottom + 96, height = Math.min(tall - inset.top - 52 - foot, ((wide - EDGE * 2) * 16) / 9), width = Math.round((height * 9) / 16)

  useEffect(() => { void Asset.fromModule(require('../../../assets/letters.png')).downloadAsync().then(async (a) => { if (Platform.OS !== 'web') return setLetters(a); const i = new Image(); i.crossOrigin = 'anonymous'; i.src = a.uri; await i.decode(); setLetters(i) }).catch(() => setFailed(true)) }, [])
  const story = useMemo<Story | null>(() => {
    if (!day || !all) return null
    const legs = all.filter((l) => l.kind === 'run' && (!leg || l.id === leg)), one = leg ? legs[0] : undefined, names = places(all, resort)
    if (!legs.length) return null
    // The letters of the video are the European ones.
    const known = (s: string | null | undefined) => (s && widthOf(s, 1) > 0 ? s : null), mountain = known(day.location) ?? known(resort?.name)
    return { title: one ? names.get(one.id)?.name ?? `Run ${one.run!.n}` : known(day.name) ?? 'Ski day', under: [mountain, one ? `${date(day.startedAt)}, ${clock(one.startedAt)}` : date(day.startedAt)].filter(Boolean).join(', '), legs, total: one ? one.run!.vertical : day.mine.vertical, names: new Map([...names].map(([k, p]) => [k, p.name])), credit: resort?.pistes.length ? '© OpenStreetMap contributors' : null }
  }, [day, all, resort, leg])
  useEffect(() => {
    if (!gl || !letters || !terrain || !story) return
    const points = story.legs.flatMap((l) => l.points), mid = points[points.length >> 1]!
    try {
      const whole = compose(points, terrain, { width: 360, height: 640, top: 120, bottom: 210, left: 30, right: 30 }, 110, true)
      const f = new Film(gl as unknown as WebGL2RenderingContext, terrain, lightAt(mid.t, mid.lat, mid.lon), linesOf(resort, story.legs, leg ?? null), story, whole, letters)
      file.current = null
      setFilm(f)
      return () => { stop.current?.abort(); setFilm(null); f.dispose() }
    } catch (e) { console.warn('Film:', e); setFailed(true) }
  }, [gl, letters, terrain, story])
  // It plays over and over until you make the file. Then the phone needs all its strength for that.
  const making = done !== null
  useEffect(() => {
    if (!film || !gl || making) return
    let frame = 0
    const began = Date.now(), scale = Platform.OS === 'web' ? (gl.drawingBufferWidth || width) / width : PixelRatio.get()
    const tick = () => { film.draw(((Date.now() - began) / 1000) % (film.long + 0.6), width, height, scale); gl.endFrameEXP?.(); frame = requestAnimationFrame(tick) }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [film, gl, making, width, height])

  async function share() {
    if (!film || !gl || !story) return
    const { shareAsync } = await import('expo-sharing')
    try {
      if (!file.current) {
        stop.current = new AbortController()
        setDone(0)
        file.current = await record(gl, film, story.title, setDone, stop.current.signal)
        feel.done()
      }
      setDone(null)
      await shareAsync(file.current, { mimeType: 'video/mp4', UTI: 'public.mpeg-4' })
    } catch (e) {
      if (stop.current?.signal.aborted) return
      console.warn('Video:', e)
      Alert.alert('The video did not work', 'Free some space on your phone and try again.')
    } finally { setDone(null) }
  }
  const close = () => { stop.current?.abort(); if (router.canGoBack()) router.back(); else router.replace(`/day/${id}`) }
  const none = failed || terrain === null || (data && !day) || (day && !skied)
  return (
    <Lit value={GLASS}><View style={[styles.page, { paddingTop: inset.top }]}>
      <StatusBar style="light" />
      <View style={styles.top}><T kind="heading" accessibilityRole="header" style={styles.fill} numberOfLines={1}>{leg ? 'Your run as a video' : 'Your day as a video'}</T><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => { tap(); close() }} style={styles.icon}><Icon name={{ ios: 'xmark', android: 'close' }} size={22} /></Pressable></View>
      <View style={styles.stage}>
        <View accessible accessibilityLabel={story ? `Video of ${story.title}` : undefined} style={[styles.film, { width, height }]}>
          {!none && <GLView style={StyleSheet.absoluteFill} msaaSamples={4} onContextCreate={setGl} />}
          {(!film || none) && <View style={[StyleSheet.absoluteFill, styles.wait]}><Message retry={error ? reload : undefined}>{error ?? (none ? 'There is no mountain to film for this day.' : 'Getting your day ready…')}</Message></View>}
          {making && <View style={[StyleSheet.absoluteFill, styles.wait, styles.veil]}><T kind="huge" style={styles.figure}>{Math.round(done * 100)}%</T><T>Keep the app open for a moment</T><View style={styles.track}><View style={[styles.bar, { width: `${done * 100}%` }]} /></View></View>}
        </View>
      </View>
      <View style={[styles.foot, { paddingBottom: inset.bottom + 16 }]}>{making ? <Button kind="tinted" title="Cancel" onPress={() => { stop.current?.abort(); setDone(null) }} /> : <Button icon={{ ios: 'square.and.arrow.up', android: 'share' }} title="Share the video" disabled={!film} onPress={() => void share()} />}</View>
    </View></Lit>
  )
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#0d1730' }, fill: { flex: 1 }, top: { flexDirection: 'row', alignItems: 'center', paddingLeft: EDGE, paddingRight: 10, height: 52 }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' }, film: { borderRadius: 26, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: GLASS.bg }, wait: { alignItems: 'center', justifyContent: 'center', padding: EDGE, gap: 10 }, veil: { backgroundColor: 'rgba(13,23,48,0.78)' }, figure: { fontVariant: ['tabular-nums'] },
  track: { width: 160, height: 5, borderRadius: 3, backgroundColor: GLASS.fill, overflow: 'hidden' }, bar: { height: 5, backgroundColor: '#f23a0f' }, foot: { paddingHorizontal: EDGE, paddingTop: 14 },
})
