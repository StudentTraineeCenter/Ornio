import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../api/client'
import type { MapPoint } from '../types'

type Result = { label: string; lat: number; lon: number }

export default function TripMap({ initial, onChange }: {
  initial?: MapPoint
  onChange: (point: MapPoint | null) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const marker = useRef<L.Marker | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [point, setPoint] = useState(initial)
  const version = useRef(0)

  useEffect(() => {
    const m = L.map(box.current!).setView([49.8, 15.5], 7)
    map.current = m
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    }).addTo(m)
    const pin = L.marker([0, 0], {
      draggable: true,
      icon: L.divIcon({ className: 'rounded-full border-4 border-white bg-[#12634e] shadow-lg', iconSize: [24, 24] }),
    })
    marker.current = pin
    if (initial) {
      pin.setLatLng([initial.gps_lat, initial.gps_lon]).addTo(m)
      m.setView(pin.getLatLng(), 13)
    }
    m.on('click', e => m.fire('pick', { latlng: e.latlng.wrap() }))
    pin.on('dragend', () => m.fire('pick', { latlng: pin.getLatLng().wrap() }))
    const observer = new ResizeObserver(() => m.invalidateSize())
    observer.observe(box.current!)
    return () => {
      marker.current = null
      observer.disconnect()
      m.remove()
      map.current = null
    }
  }, [initial])

  useEffect(() => {
    const m = map.current!
    async function pick(e: L.LeafletEvent) {
      const { lat, lng } = (e as L.LeafletMouseEvent).latlng
      const id = ++version.current
      marker.current!.setLatLng([lat, lng]).addTo(m)
      setResults([])
      setStatus('Hledám obec…')
      setPoint(undefined)
      onChange(null)
      let town = null
      try {
        town = (await api<{ town: string | null }>(`/lokality/reverse?lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`)).town
      } catch {
        // The coordinates are still usable without a municipality.
      }
      if (id !== version.current || map.current !== m) return
      const value = { gps_lat: lat, gps_lon: lng, nazev: town || 'Obec nezjištěna' }
      setPoint(value)
      onChange(value)
      setStatus('')
    }
    m.on('pick', pick)
    return () => { m.off('pick', pick) }
  }, [onChange])

  function locate() {
    if (!navigator.geolocation) {
      setStatus('Poloha není dostupná. Vyberte místo na mapě.')
      return
    }
    const id = ++version.current
    setStatus('Zjišťuji polohu…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id === version.current) select(coords.latitude, coords.longitude)
      },
      () => {
        if (id === version.current) setStatus('Polohu nelze zjistit. Vyberte místo na mapě.')
      },
      { timeout: 10000 },
    )
  }

  function select(lat: number, lon: number) {
    const m = map.current
    if (!m) return
    m.setView([lat, lon], 14)
    m.fire('pick', { latlng: L.latLng(lat, lon) })
  }

  async function search() {
    if (busy || query.trim().length < 2) return
    setBusy(true)
    setResults([])
    setStatus('Vyhledávám…')
    try {
      const items = await api<Result[]>(`/lokality/search?q=${encodeURIComponent(query.trim())}`)
      setResults(items)
      setStatus(items.length ? 'Vyberte místo ze seznamu.' : 'Nic nenalezeno. Zkuste jiný název.')
    } catch {
      setStatus('Vyhledávání není dostupné. Vyberte místo na mapě.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="min-w-0 space-y-2 text-sm">
      <legend className="mb-2 font-medium">Lokalita výletu</legend>
      <div className="flex gap-2">
        <input aria-label="Vyhledat místo" placeholder="Obec, rybník, hora…" maxLength={150}
          className="min-w-0 flex-1 rounded-xl border border-line bg-cream px-3 py-2"
          value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void search() } }} />
        <button type="button" className="rounded-xl bg-pine px-4 disabled:opacity-50"
          disabled={busy || query.trim().length < 2} onClick={search}>Hledat</button>
      </div>
      <button type="button" className="font-medium text-fern underline" onClick={locate}>
        Použít moji polohu
      </button>
      <p className="text-xs text-muted">Pro určení obce se souřadnice vybraného bodu odešlou službě Nominatim (OpenStreetMap).</p>
      <p role="status">{status}</p>
      {results.map(r => <button key={r.lat + ':' + r.lon} type="button"
        className="block w-full rounded-lg p-2 text-left hover:bg-sand"
        onClick={() => select(r.lat, r.lon)}>{r.label}</button>)}
      <div ref={box} aria-label="Mapa lokality" className="isolate z-0 h-72 rounded-xl" />
      <p>Vyberte bod kliknutím nebo přetáhněte značku.</p>
      {point && <p className="font-medium tabular-nums">{point.nazev} · {point.gps_lat.toFixed(5)}, {point.gps_lon.toFixed(5)}</p>}
    </fieldset>
  )
}
