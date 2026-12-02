import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import { kEur } from '../core/ppr'
import type { Development, Listing } from '../core/types'
import type { AreaStat } from '../data/BookProvider'

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

/** Sequential blue ramp (light → dark) for sold-price medians. */
const RAMP = ['#cde2fb', '#9ec5f4', '#6da7ec', '#3987e5', '#1c5cab']

export interface Layers { listings: boolean; sold: boolean; devs: boolean }

interface Props {
  listings?: Listing[]
  developments?: Development[]
  areas?: AreaStat[]
  layers?: Layers
  height?: number
  focus?: { lat: number; lng: number } | null
  onArea?(a: AreaStat): void
  onListing?(l: Listing): void
  onDevelopment?(d: Development): void
  /** Picker mode: tap to set a point. */
  pick?: { lat?: number; lng?: number; onPick(p: { lat: number; lng: number }): void }
}

export default function HomeMap({ listings = [], developments = [], areas = [], layers = { listings: true, sold: true, devs: true }, height = 420, focus, onArea, onListing, onDevelopment, pick }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const groups = useRef<{ sold: L.LayerGroup; listings: L.LayerGroup; devs: L.LayerGroup; pick: L.LayerGroup } | null>(null)
  const cb = useRef({ onArea, onListing, onDevelopment, pick })
  cb.current = { onArea, onListing, onDevelopment, pick }

  /* create once */
  useEffect(() => {
    if (!box.current || map.current) return
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches)
    const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([pick?.lat ?? 53.28, pick?.lng ?? -6.25], pick?.lat ? 14 : 10)
    // OpenStreetMap standard tiles: fine for a personal, low-traffic app with attribution (tile usage policy).
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, className: dark ? 'll-tiles-dark' : 'll-tiles',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m)
    groups.current = { sold: L.layerGroup().addTo(m), listings: L.layerGroup().addTo(m), devs: L.layerGroup().addTo(m), pick: L.layerGroup().addTo(m) }
    m.on('click', e => cb.current.pick?.onPick({ lat: e.latlng.lat, lng: e.latlng.lng }))
    m.on('zoomend', () => box.current?.classList.toggle('ll-zoomed', m.getZoom() >= 11))
    box.current.classList.toggle('ll-zoomed', m.getZoom() >= 11)
    map.current = m
    const ro = new ResizeObserver(() => m.invalidateSize())
    ro.observe(box.current)
    return () => { ro.disconnect(); m.remove(); map.current = null; groups.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /* sold-price bubbles */
  useEffect(() => {
    const g = groups.current?.sold
    if (!g) return
    g.clearLayers()
    if (!layers.sold || !areas.length) return
    const sorted = areas.map(a => a.median).sort((a, b) => a - b)
    const q = (v: number) => Math.min(4, Math.floor((sorted.filter(x => x <= v).length / sorted.length) * 5))
    for (const a of areas) {
      const r = Math.max(6, Math.min(22, 4 + Math.sqrt(a.n) * 1.4))
      const c = L.circleMarker([a.lat, a.lng], { radius: r, color: '#ffffff', weight: 1.5, fillColor: RAMP[q(a.median)], fillOpacity: 0.85 })
      c.bindTooltip(`<b>${esc(a.area)}</b> ${esc(kEur(a.median))}<br><span>${a.n} 套成交${a.new_n ? ` · 新房 ${a.new_n}` : ''}</span>`, { direction: 'top', className: 'll-tip' })
      c.on('click', () => cb.current.onArea?.(a))
      g.addLayer(c)
      if (a.n >= 8) g.addLayer(L.marker([a.lat, a.lng], { interactive: false, icon: L.divIcon({ className: 'll-area', html: esc(kEur(a.median)), iconSize: [0, 0] }) }))
    }
  }, [areas, layers.sold])

  /* my listings */
  useEffect(() => {
    const g = groups.current?.listings
    if (!g) return
    g.clearLayers()
    if (!layers.listings) return
    for (const l of listings) {
      if (l.lat == null || l.lng == null) continue
      const icon = L.divIcon({ className: '', html: `<span class="ll-pin ll-${esc(l.status)}">${esc(kEur(l.price || 0))}</span>`, iconSize: [0, 0] })
      const m = L.marker([l.lat, l.lng], { icon, zIndexOffset: 1000 })
      m.bindTooltip(esc(l.address), { direction: 'top', offset: [0, -14], className: 'll-tip' })
      m.on('click', () => cb.current.onListing?.(l))
      g.addLayer(m)
    }
  }, [listings, layers.listings])

  /* developments */
  useEffect(() => {
    const g = groups.current?.devs
    if (!g) return
    g.clearLayers()
    if (!layers.devs) return
    for (const d of developments) {
      if (d.lat == null || d.lng == null) continue
      const label = d.priceFrom ? `新 ${kEur(d.priceFrom)}+` : '新盘'
      const m = L.marker([d.lat, d.lng], { icon: L.divIcon({ className: '', html: `<span class="ll-pin ll-dev">${esc(label)}</span>`, iconSize: [0, 0] }), zIndexOffset: 500 })
      m.bindTooltip(esc(d.name), { direction: 'top', offset: [0, -14], className: 'll-tip' })
      m.on('click', () => cb.current.onDevelopment?.(d))
      g.addLayer(m)
    }
  }, [developments, layers.devs])

  /* picker pin */
  useEffect(() => {
    const g = groups.current?.pick
    if (!g) return
    g.clearLayers()
    if (pick?.lat != null && pick?.lng != null) {
      g.addLayer(L.marker([pick.lat, pick.lng], { icon: L.divIcon({ className: '', html: '<span class="ll-pin ll-offer">这里</span>', iconSize: [0, 0] }) }))
    }
  }, [pick?.lat, pick?.lng])

  useEffect(() => { if (focus && map.current) map.current.flyTo([focus.lat, focus.lng], Math.max(map.current.getZoom(), 13), { duration: 0.6 }) }, [focus])

  return <div ref={box} className="ll-map relative z-0 overflow-hidden rounded-[12px]" style={{ height }} role="region" aria-label="房源与成交价地图" />
}
