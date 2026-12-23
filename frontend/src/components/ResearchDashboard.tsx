import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import L from 'leaflet'
import { HeatLayer } from 'leaflet.heat'
import 'leaflet/dist/leaflet.css'
import { getPtaky } from '../api'
import { api, API_URL, getToken } from '../api/client'

type Point = [number, number, number]
type Report = {
  name: string; records: number; trips: number; contributors: number; counted: number
  individuals: number; species: Record<string, number>; months: Record<string, number>
  points: Point[]; hidden: number
  exports: { exported_at: string; filters: string; records: number }[]
}
const panel = 'rounded-2xl border border-line bg-sand p-4 md:p-5'
const field = 'mt-1 block w-full min-w-0 rounded-xl border border-line bg-cream p-2'

function Heatmap({ points }: { points: Point[] }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const map = L.map(box.current!).setView([49.8, 15.5], 7)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      className: 'trip-tiles',
      maxZoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    }).addTo(map)
    if (points.length) {
      map.fitBounds(points.map(([lat, lon]) => [lat, lon] as L.LatLngTuple), { maxZoom: 12, padding: [40, 40] })
      const heat = new HeatLayer(points, {
        radius: 27, blur: 20, minOpacity: 0.4, maxZoom: map.getZoom(),
        max: points.reduce((n, p) => Math.max(n, p[2]), 1),
        gradient: { 0.3: '#2458bc', 0.55: '#42b9eb', 0.75: '#ffce47', 1: '#c63827' },
      })
      if (heat instanceof L.Layer) heat.addTo(map)
    }
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(box.current!)
    return () => { observer.disconnect(); map.remove() }
  }, [points])
  return <div ref={box} aria-label="Mapa hustoty pozorování" className="isolate h-[45vh] min-h-72 rounded-xl" />
}

function Bars({ title, entries }: { title: string; entries: [string, number][] }) {
  const peak = entries.reduce((n, [, value]) => Math.max(n, value), 1)
  return <section className={panel}>
    <h2 className="mb-4 text-xl">{title}</h2>
    <div className="max-h-80 space-y-3 overflow-y-auto">
      {!entries.length && <p>Žádná data pro vybrané období.</p>}
      {entries.map(([key, n]) => <div key={key}>
        <div className="flex justify-between gap-2 text-sm"><span>{key}</span><strong>{n}</strong></div>
        <div className="mt-1 h-2 rounded-full bg-cream"><div className="h-full rounded-full bg-fern" style={{ width: n / peak * 100 + '%' }} /></div>
      </div>)}
    </div>
  </section>
}

export default function ResearchDashboard({ station }: { station: string }) {
  const qc = useQueryClient()
  const [bird, setBird] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const birds = useQuery({ queryKey: ['research', 'birds'], queryFn: () => getPtaky() })
  const params = new URLSearchParams()
  if (bird) params.set('bird', bird)
  if (start) params.set('start', start)
  if (end) params.set('end', end)
  const base = '/research/' + station
  const report = useQuery({
    queryKey: ['research', station, bird, start, end],
    queryFn: () => api<Report>(base + '/dashboard?' + params),
    refetchInterval: 30000, retry: false, gcTime: 0,
  })
  const download = useMutation({
    mutationFn: async () => {
      const result = await fetch(API_URL + base + '/export?' + params, { headers: { Authorization: 'Bearer ' + getToken() } })
      if (!result.ok) throw new Error('Export se nezdařil.')
      const anchor = document.createElement('a')
      anchor.href = URL.createObjectURL(await result.blob())
      anchor.download = 'ornio-' + new Date().toISOString().slice(0, 10) + '.csv'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(anchor.href), 5000)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['research'] }),
  })
  const data = report.error ? undefined : report.data
  function period(month: boolean) {
    const today = new Date()
    const year = today.getFullYear()
    const m = today.getMonth()
    const prefix = year + '-' + String(m + 1).padStart(2, '0') + '-'
    setStart(month ? prefix + '01' : year + '-01-01')
    setEnd(month ? prefix + new Date(year, m + 1, 0).getDate() : year + '-12-31')
  }
  return <div className="space-y-5">
    <Link to="/stanice">← Moje stanice</Link>
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-sm text-fern">{data?.name}</p><h1 className="text-3xl">Výzkum a pozorování</h1></div>
      <button className="flex items-center gap-2 rounded-xl bg-pine px-4 py-3 disabled:opacity-50"
        disabled={!data?.records || download.isPending} onClick={() => download.mutate()}><Download size={18} />Export CSV</button>
    </header>
    <div className={panel}>
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <label>Druh<select className={field} value={bird} onChange={e => setBird(e.target.value)}>
          <option value="">Všechny druhy</option>
          {birds.data?.map(b => <option key={b.id} value={b.id}>{b.nazev_cz}</option>)}
        </select></label>
        <label>Od<input type="date" className={field} value={start} onChange={e => setStart(e.target.value)} /></label>
        <label>Do<input type="date" className={field} value={end} onChange={e => setEnd(e.target.value)} /></label>
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm font-medium text-fern">
        <button onClick={() => period(true)}>Tento měsíc</button>
        <button onClick={() => period(false)}>Tento rok</button>
        <button onClick={() => { setStart(''); setEnd('') }}>Celé období</button>
      </div>
    </div>
    {report.isLoading && <p>Načítám…</p>}
    {(report.error || download.error || birds.error) && <p role="alert">{report.error?.message ?? download.error?.message ?? birds.error?.message}</p>}
    {data && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.entries({ Pozorování: data.records, Druhy: Object.keys(data.species).length, Výpravy: data.trips, Přispěvatelé: data.contributors }).map(([label, value]) =>
          <div className={panel} key={label}><p className="text-sm text-muted">{label}</p><strong className="text-3xl">{value}</strong></div>)}
      </div>
      <section className={panel + ' space-y-3'}>
        <h2 className="text-xl">Hustota pozorování</h2>
        <p className="text-sm">Mapa ukazuje četnost záznamů, nikoli velikost populace. U citlivých druhů je poloha zaokrouhlena na 0,1°. Skrytá nebo chybějící poloha: {data.hidden}.</p>
        {data.points.length === 0 && (
          <div role="status" className="rounded-xl border border-line bg-cream p-4">
            <strong>{data.records ? 'Pro mapu nejsou dostupné žádné polohy.' : 'Výběru neodpovídají žádná pozorování.'}</strong>
            <p className="mt-1 text-sm text-muted">
              {data.records
                ? 'Dosud nezařazený druh skryje polohu celého výletu. Zařazení druhů spravuje administrátor v sekci Ochrana citlivých druhů. Záznamy bez souřadnic se také nezobrazují.'
                : 'Zkontrolujte filtr druhu a období nebo zda stanice obdržela příspěvky.'}
            </p>
          </div>
        )}
        {data.points.length > 0 && <Heatmap points={data.points} />}
        <div className="flex items-center gap-3 text-xs">Méně záznamů<span className="h-2 w-32 rounded-full bg-[linear-gradient(to_right,#2458bc,#42b9eb_40%,#ffce47_70%,#c63827)]" />Více záznamů</div>
        <p className="text-sm">Součet nahlášených jedinců: {data.counted ? data.individuals : '—'} · Počet uveden u {data.counted} z {data.records} pozorování.</p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <Bars title="Pozorování podle druhů" entries={Object.entries(data.species).sort((a,b) => b[1]-a[1])} />
        <Bars title="Pozorování podle měsíců" entries={Object.entries(data.months).sort(([a],[b]) => a.localeCompare(b))} />
      </div>
      <details className={panel}><summary className="cursor-pointer">Historie exportů ({data.exports.length})</summary>
        {data.exports.map(row => <p className="mt-3 text-sm" key={row.exported_at}>{new Date(row.exported_at).toLocaleString('cs')} · {row.filters} · Záznamů: {row.records}</p>)}
      </details>
    </>}
  </div>
}
