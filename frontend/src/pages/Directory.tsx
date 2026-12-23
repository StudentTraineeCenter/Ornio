import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, Landmark, ArrowLeft } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api } from '../api/client'
import { PrivateImage } from '../components/ChatPhoto'
import { imagePath, useTeam, type Station } from '../api/team'
import { useMe } from '../auth/useMe'
import TopBar from '../layout/TopBar'
import { ContourLines } from '../layout/AppLayout'

function Location({ station }: { station: Station }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const point: L.LatLngTuple = [station.latitude, station.longitude]
    const map = L.map(host.current!).setView(point, 13)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    }).addTo(map)
    L.circleMarker(point, { color: '#fff', fillColor: '#14634e', fillOpacity: 1 }).addTo(map)
    return () => { map.remove() }
  }, [station.latitude, station.longitude])
  return <div ref={host} className="isolate h-72 rounded-xl" aria-label="Poloha stanice" />
}

export default function Directory() {
  const { id } = useParams()
  const { state } = useLocation()
  const fromMyStations = !!id && state?.fromMyStations === true
  const { data: user } = useMe()
  const invitations = useTeam().data?.filter(item => !item.accepted).length ?? 0
  const [query, setQuery] = useState('')
  const directory = useQuery({ queryKey: ['directory'], queryFn: () => api<Station[]>('/directory') })
  const results = directory.data?.filter(s => id ? id === s.id : s.name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <div className="flex min-h-dvh flex-col bg-cream text-night">
      <TopBar />
      <main className="ornio-terrain relative isolate flex-1">
        <ContourLines />
        <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-8">
          <header className="flex flex-wrap items-center justify-between gap-3">
            {id ? <Link to={fromMyStations ? '/stanice' : '/stanice-verejne'}
              state={fromMyStations ? { stationId: id } : undefined} className="flex items-center gap-2">
              <ArrowLeft size={18} />{fromMyStations ? 'Moje stanice' : 'Všechny stanice'}
            </Link>
              : <h1 className="text-3xl">Ornitologické stanice</h1>}
            {user && !fromMyStations && <Link className="rounded-xl bg-pine px-4 py-2" to="/stanice">Moje stanice {invitations ? '· Pozvánky (' + invitations + ')' : ''}</Link>}
          </header>
          {!id && <input type="search" aria-label="Hledat stanici" placeholder="Hledat stanici…" value={query}
            onChange={event => setQuery(event.target.value)} className="w-full rounded-xl border border-line bg-cream p-3" />}
          {directory.isLoading && <p>Načítám…</p>}
          {directory.error && <p role="alert">{directory.error.message}</p>}
          {!results?.length && directory.data && <p>Žádná ověřená stanice nenalezena.</p>}
          <div className={id ? '' : 'grid gap-5 md:grid-cols-2'}>
            {results?.map(s => (
              <article key={s.id} className="overflow-hidden rounded-2xl border border-line bg-sand shadow-sm">
                <div className={'bg-linear-to-r from-[#103b32] to-[#488978] ' + (id ? 'h-56' : 'h-32')}>
                  {s.cover && <PrivateImage alt="" path={imagePath(s, 'cover')} className="size-full object-cover" />}
                </div>
                <div className="space-y-4 px-6 pb-6 [overflow-wrap:anywhere]">
                  <div className="relative -mt-10 grid size-20 place-items-center overflow-hidden rounded-2xl border-4 border-sand bg-pine text-lime">
                    {s.logo ? <PrivateImage alt="" className="size-full object-cover" path={imagePath(s, 'logo')} /> : <Landmark size={34} />}
                  </div>
                  <span className="flex items-center gap-2 text-sm text-fern"><BadgeCheck size={18} />Ověřená stanice</span>
                  <h2 className="text-2xl">{id ? s.name : <Link to={'/stanice-verejne/' + s.id}>{s.name}</Link>}</h2>
                  <p className={id ? 'whitespace-pre-wrap' : 'line-clamp-3'}>{s.description}</p>
                  {id && <>
                    <p><a className="underline" href={s.website} target="_blank" rel="noreferrer">{s.website}</a> · {s.email}</p>
                    <Location station={s} />
                  </>}
                  <div className="flex flex-wrap items-center gap-4">
                    {!id && <Link className="rounded-xl border border-fern bg-fern/15 px-4 py-2 font-semibold transition hover:bg-fern/25 focus-visible:outline-2 focus-visible:outline-fern"
                      to={'/stanice-verejne/' + s.id}>Zobrazit profil</Link>}
                    <Link className="rounded-xl bg-pine px-4 py-2" to={user ? '/chaty/stanice/' + s.id : '/prihlaseni'}>
                      {user ? 'Napsat stanici' : 'Přihlásit se a napsat'}
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}
