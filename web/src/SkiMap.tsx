import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { Fix, Member } from '../../shared/types'
import { initials } from './format'

interface Props { members: Member[]; meId: number; selected: number; talkers: number[]; trail: Fix[]; onSelect: (id: number) => void }

export function SkiMap({ members, meId, selected, talkers, trail, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map>(null)
  const line = useRef<L.Polyline[]>([])
  const pins = useRef(new Map<number, L.Marker>())
  const placed = useRef(false)
  const select = useRef(onSelect)
  select.current = onSelect

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false, preferCanvas: true }).setView([46.5, 9.5], 5)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m)
    L.tileLayer('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '<a href="https://www.opensnowmap.org">OpenSnowMap</a>' }).addTo(m)
    m.attributionControl.setPrefix(false)
    line.current = [
      L.polyline([], { color: '#fff', weight: 7, interactive: false }).addTo(m),
      L.polyline([], { color: '#ff5a1f', weight: 3.5, interactive: false }).addTo(m),
    ]
    map.current = m
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(box.current!)
    const markers = pins.current
    return () => { resize.disconnect(); m.remove(); map.current = null; markers.clear(); placed.current = false }
  }, [])

  useEffect(() => {
    const m = map.current!
    for (const [id, pin] of pins.current) if (!members.some((p) => p.id === id)) { pin.remove(); pins.current.delete(id) }
    for (const p of members) {
      if (!p.last) continue
      const at: L.LatLngTuple = [p.last.lat, p.last.lon]
      let pin = pins.current.get(p.id)
      if (!pin) {
        pin = L.marker(at, { title: p.username, alt: p.username }).addTo(m).on('click', () => select.current(p.id))
        pins.current.set(p.id, pin)
      }
      const label = document.createElement('span')
      label.textContent = initials(p.username)
      const state = `pin${p.id === meId ? ' me' : ''}${p.id === selected ? ' selected' : ''}${talkers.includes(p.id) ? ' talking' : ''}`
      if (pin.options.icon?.options.className !== state) pin.setIcon(L.divIcon({ className: state, html: label, iconSize: [36, 36] }))
      pin.setLatLng(at).setZIndexOffset(p.id === selected ? 1000 : 0)
    }
    if (!placed.current && pins.current.size) { placed.current = true; fit() }
  }, [members, meId, selected, talkers])

  useEffect(() => {
    const points = trail.map((f): L.LatLngTuple => [f.lat, f.lon])
    line.current.forEach((l) => l.setLatLngs(points))
  }, [trail])

  function fit() {
    const points = [...pins.current.values()].map((p) => p.getLatLng())
    if (points.length) map.current?.fitBounds(L.latLngBounds(points), { padding: [60, 60], maxZoom: 15 })
  }

  return (
    <div className="map">
      <div ref={box} className="leaflet" />
      <button className="fit" onClick={fit}>Show everyone</button>
    </div>
  )
}
