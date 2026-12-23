import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Bird, SlidersHorizontal, X } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../api/client'
import { useMe } from '../auth/useMe'
import TopBar from '../layout/TopBar'
import { photos } from '../lib/birdPhotos'
import { datePart, datum } from '../lib/format'
import type { Viditelnost } from '../types'
import './MapPage.css'

type Species = { id: string; name: string; latin: string }
type Trip = {
  id: string; author: string; name: string; start: string; end: string
  visibility: Viditelnost; mine: boolean; friend: boolean; approximate: boolean
  lat: number; lon: number; birds: Species[]
}

const visibility = { soukromy: 'Soukromý', pratele: 'Pro přátele', verejny: 'Veřejný' }
const field = 'w-full min-w-0 rounded-xl border border-line bg-cream px-3 py-2 text-sm'
const position = (trip: Trip): L.LatLngTuple => [trip.lat, trip.lon]

function cover(trip: Trip, species: string) {
  return trip.birds.find(b => b.id === species && photos[b.latin]) ??
    trip.birds.find(b => photos[b.latin])
}

// Group in projected pixels so neighbouring pins separate as the user zooms.
function clusters(map: L.Map, trips: Trip[]) {
  const cells = new Map<string, { point: L.Point; trips: Trip[] }>()
  const size = 60
  for (const trip of trips) {
    const point = map.project(position(trip))
    const x = Math.floor(point.x / size)
    const y = Math.floor(point.y / size)
    let group = cells.get(x + ':' + y)
    for (let dx = -1; !group && dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const near = cells.get((x + dx) + ':' + (y + dy))
        if (near && near.point.distanceTo(point) < size) {
          group = near
          break
        }
      }
    }
    if (group) group.trips.push(trip)
    else cells.set(x + ':' + y, { point, trips: [trip] })
  }
  return cells.values()
}

function markerIcon(group: Trip[], species: string) {
  const node = document.createElement('div')
  node.className = 'trip-pin'
  node.textContent = '✦'
  const bird = group.map(t => cover(t, species)).find(Boolean)
  if (bird) {
    const [url, author, license] = photos[bird.latin]
    const img = document.createElement('img')
    img.alt = bird.name
    img.title = bird.name + ' · ' + author + ' · Wikimedia Commons · ' + license
    img.onerror = () => img.remove()
    img.src = url
    node.append(img)
  }
  if (group.length > 1) {
    const count = document.createElement('strong')
    count.textContent = String(group.length)
    node.append(count)
  }
  return L.divIcon({ html: node, className: 'trip-marker', iconSize: [48, 48] })
}

function TripDetails({ trip, species }: { trip: Trip; species: string }) {
  const bird = cover(trip, species)
  const photo = bird && photos[bird.latin]
  return (
    <article className="space-y-2 border-t border-line py-4">
      <p className="text-sm text-muted">@{trip.author} · {visibility[trip.visibility]}</p>
      <h2 className="text-xl">{trip.name}</h2>
      <p className="text-sm">{datum(trip.start)}{datePart(trip.start) !== datePart(trip.end) && ' – ' + datum(trip.end)}</p>
      {trip.approximate && <p className="text-sm font-semibold text-fern">Přibližná poloha kvůli ochraně ptáků</p>}
      {photo && <p className="text-xs text-muted">Foto · <a className="hover:underline" href={'https://commons.wikimedia.org/wiki/File:' + photo[0].split('/').at(-2)}>{photo[1]}</a> · <a href={photo[3] || photo[0]}>{photo[2]}</a></p>}
      {trip.birds.length === 0 && <p className="text-sm text-muted">Zatím bez pozorování</p>}
      {trip.birds.map(b => <Link key={b.id} to={'/encyklopedie/' + b.id} className="flex items-center gap-2 rounded-lg bg-sand p-2 hover:bg-fern/15">
        <Bird size={17} /> {b.name}
      </Link>)}
    </article>
  )
}

export default function MapPage() {
  const { data: user } = useMe()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const [scope, setScope] = useState('all')
  const [friend, setFriend] = useState('')
  const [species, setSpecies] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [filters, setFilters] = useState(false)
  const [selection, select] = useState<string[]>([])
  const query = useQuery({
    queryKey: ['map-trips', user?.id],
    queryFn: ({ signal }) => api<Trip[]>('/map/trips', { signal }),
    enabled: !!user?.id,
    refetchInterval: 30000,
    gcTime: 0,
    retry: false,
  })
  const { trips, friends, birds } = useMemo(() => {
    const data = query.isError ? [] : query.data ?? []
    const friends = [...new Set(data.filter(t => t.friend).map(t => t.author))].sort((a,b) => a.localeCompare(b,'cs'))
    const birds = [...new Map(data.flatMap(t => t.birds.map(b => [b.id, b] as const))).values()]
      .sort((a,b) => a.name.localeCompare(b.name,'cs'))
    const trips = data.filter(t =>
      (scope === 'all' || (scope === 'mine' && t.mine) || (scope === 'public' && t.visibility === 'verejny') ||
        (scope === 'friends' && t.friend && (!friend || t.author === friend))) &&
      (!species || t.birds.some(b => b.id === species)) &&
      (!start || datePart(t.end) >= start) && (!end || datePart(t.start) <= end))
    return { trips, friends, birds }
  }, [query.data, query.isError, scope, friend, species, start, end])

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false }).setView([49.8, 15.5], 7)
    map.current = m
    L.control.zoom({ position: 'bottomleft' }).addTo(m)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, className: 'trip-tiles',
      attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    }).addTo(m)
    const observer = new ResizeObserver(() => m.invalidateSize())
    observer.observe(box.current!)
    return () => { observer.disconnect(); m.remove(); map.current = null }
  }, [])

  const bounds = trips.length ? L.latLngBounds(trips.map(position)).toBBoxString() : ''
  useEffect(() => {
    if (!bounds) return
    const [west, south, east, north] = bounds.split(',').map(Number)
    map.current?.fitBounds([[south, west], [north, east]], { padding: [55, 85], maxZoom: 12, animate: false })
  }, [bounds])

  useEffect(() => {
    const m = map.current!
    const markers = L.layerGroup().addTo(m)
    function draw() {
      markers.clearLayers()
      for (const { trips: group } of clusters(m, trips)) {
        const title = group.length > 1 ? 'Počet výletů: ' + group.length : group[0].name
        const marker = L.marker(position(group[0]), { icon: markerIcon(group, species), title }).addTo(markers)
        marker.getElement()?.setAttribute('aria-label', title)
        marker.on('click', () => {
          const area = L.latLngBounds(group.map(position))
          if (group.length > 1 && !area.getNorthEast().equals(area.getSouthWest()) &&
              m.getBoundsZoom(area, false, L.point(100, 160)) > m.getZoom()) {
            m.fitBounds(area, { maxZoom: 19, padding: [50, 80] })
            select([])
            return
          }
          setFilters(false)
          select(group.map(t => t.id))
        })
      }
    }
    draw()
    m.on('zoomend', draw)
    return () => { m.off('zoomend', draw); markers.remove() }
  }, [trips, species])

  const selected = new Set(selection)
  const details = trips.filter(t => selected.has(t.id))
  const active = scope !== 'all' || species || start || end
  return (
    <div className="flex h-dvh flex-col bg-cream text-night">
      <TopBar />
      <main className="relative isolate min-h-0 flex-1 overflow-hidden" aria-label="Mapa výletů">
        <div ref={box} className="absolute inset-0 z-0" />
        <div className="absolute top-3 left-3 right-3 z-10 max-h-[85%] overflow-auto rounded-2xl border border-line bg-cream shadow-lg sm:right-auto sm:w-88">
          <button type="button" className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={filters}
            onClick={() => { select([]); setFilters(!filters) }}>
            <SlidersHorizontal size={19} />
            <span className="font-semibold">{active ? 'Upravit filtry' : 'Filtry'}</span>
            <span role="status" className="ml-auto text-sm text-muted">{query.isPending ? 'Načítám…' : query.isError ? 'Chyba načítání' : 'Výlety · ' + trips.length}</span>
          </button>
          {query.isError && <button className="p-3" onClick={() => query.refetch()}>Zkusit znovu</button>}
          {filters && <div className="grid gap-3 border-t border-line p-4 text-sm">
            <label>Výlety<select className={field} value={scope} onChange={e => setScope(e.target.value)}>
              <option value="all">Všechny dostupné</option><option value="mine">Moje</option>
              <option value="friends">Od přátel</option><option value="public">Veřejné</option>
            </select></label>
            {scope === 'friends' && <label>Přítel<select className={field} value={friend} onChange={e => setFriend(e.target.value)}>
              <option value="">Všichni přátelé</option>{friends.map(f => <option key={f}>{f}</option>)}
            </select></label>}
            <label>Druh<select className={field} value={species} onChange={e => setSpecies(e.target.value)}>
              <option value="">Všechny druhy</option>{birds.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0">Od<input className={field} type="date" max={end} value={start} onChange={e => setStart(e.target.value)} /></label>
              <label className="min-w-0">Do<input className={field} type="date" min={start} value={end} onChange={e => setEnd(e.target.value)} /></label>
            </div>
            {end && start > end && <p role="alert">Začátek musí být před koncem.</p>}
            <div className="flex items-center justify-between">
              <button onClick={() => { setScope('all'); setFriend(''); setSpecies(''); setStart(''); setEnd('') }}>Zrušit filtry</button>
              <button className="rounded-xl bg-pine px-4 py-2 font-semibold" onClick={() => setFilters(false)}>Zobrazit mapu</button>
            </div>
          </div>}
        </div>
        {details.length > 0 && <section className="absolute right-3 bottom-7 left-3 z-10 max-h-[52%] overflow-auto rounded-2xl border border-line bg-cream px-5 shadow-lg sm:left-auto sm:max-h-[75%] sm:w-88">
          <div className="sticky top-0 flex items-center justify-between bg-cream py-3 font-semibold">
            {details.length === 1 ? 'Detail výletu' : 'Výlety · ' + details.length}
            <button aria-label="Zavřít detail" className="p-2" onClick={() => select([])}><X size={18} /></button>
          </div>
          {details.map(t => <TripDetails key={t.id} trip={t} species={species} />)}
        </section>}
      </main>
    </div>
  )
}
