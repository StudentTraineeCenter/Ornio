import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LocateFixed, ShieldCheck } from 'lucide-react'
import { api } from '../api/client'
import type { Station } from '../api/team'
import TopBar from '../layout/TopBar'
import { ContourLines } from '../layout/AppLayout'
import ResearchDashboard from '../components/ResearchDashboard'

type Settings = {
  preference: { enabled: boolean; station_id: string | null } | null
  records: { sighting_id: string; observed: string; name: string; nazev_cz: string; withdrawn_at: string | null }[]
  exports: { exported_at: string; name: string; records: number }[]
}
type Species = { id: string; nazev_cz: string; sensitive: boolean }
const button = 'rounded-xl border border-line px-4 py-2 text-sm font-semibold disabled:opacity-50'
const panel = 'space-y-4 rounded-2xl border border-line bg-sand p-5 md:p-6'
const date = (value: string) => new Date(value).toLocaleString('cs')

function Sharing() {
  const qc = useQueryClient()
  const mine = useQuery({ queryKey: ['research', 'me'], queryFn: () => api<Settings>('/research/me') })
  const directory = useQuery({ queryKey: ['directory'], queryFn: () => api<Station[]>('/directory') })
  const [nearest, setNearest] = useState<Station>()
  const [location, setLocation] = useState('')
  const [selection, setSelection] = useState<string>()
  const [enabled, setEnabled] = useState<boolean>()
  const [history, setHistory] = useState(false)
  const [withdraw, setWithdraw] = useState(false)
  const sharing = enabled ?? mine.data?.preference?.enabled ?? false
  const selected = selection ?? mine.data?.preference?.station_id ?? ''
  const stations = directory.data ?? []
  const save = useMutation({
    mutationFn: (id?: string) => id ? api('/research/me/' + id, { method: 'DELETE' }) :
      api('/research/me', { method: 'PUT', body: JSON.stringify({
        enabled: sharing, station_id: sharing ? selected : null,
        historical: sharing && history, withdraw_all: !sharing && withdraw,
      }) }),
    onSuccess: async (_, id) => {
      await qc.invalidateQueries({ queryKey: ['research'] })
      if (!id) {
        setEnabled(undefined)
        setSelection(undefined)
        setHistory(false)
        setWithdraw(false)
      }
    },
  })

  function suggest() {
    if (!navigator.geolocation) return setLocation('Poloha není dostupná.')
    setLocation('Zjišťuji polohu…')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const rad = Math.PI / 180
      const distance = (s: Station) => Math.sin((s.latitude - coords.latitude) * rad / 2) ** 2 +
        Math.cos(s.latitude * rad) * Math.cos(coords.latitude * rad) *
        Math.sin((s.longitude - coords.longitude) * rad / 2) ** 2
      setNearest([...stations].sort((a, b) => distance(a) - distance(b))[0])
      setLocation('')
    }, () => setLocation('Polohu nelze zjistit. Vyberte stanici ručně.'), { timeout: 10000 })
  }

  if (mine.error || directory.error) return <p role="alert">{mine.error?.message ?? directory.error?.message}</p>
  if (!mine.data || !directory.data) return <p>Načítám…</p>
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/profil">← Upravit profil</Link>
      <h1 className="text-3xl">Výzkum a sdílení dat</h1>
      <fieldset disabled={save.isPending} className={panel} onChange={() => save.reset()}>
        <p className="text-sm text-fern">Aktuální stav · {mine.data.preference?.enabled ? 'Zapnuto' : 'Vypnuto'}</p>
        <label className="flex items-center gap-3 font-semibold">
          <input type="checkbox" className="size-5" checked={sharing} onChange={e => setEnabled(e.target.checked)} />
          Sdílet nová pozorování s vybranou stanicí
        </label>
        <p className="text-sm">I ze soukromých výletů sdílíte druh, čas, počet jedinců a souřadnice výletu. U chráněných druhů se poloha skryje. Jméno, poznámky ani fotky neposíláme. Výlet můžete z výzkumu vyloučit v deníku.</p>
        <p className="text-sm text-muted">Příspěvky zachycují stav při odeslání. Změna stanice ani vypnutí sdílení nepřesune ani neodvolá starší příspěvky. Odvolání nevymaže již stažené exporty.</p>
        {sharing ? <>
          <select aria-label="Stanice" className="w-full rounded-xl border border-line bg-cream p-3" value={selected} onChange={e => setSelection(e.target.value)}>
            <option value="">Vyberte stanici…</option>
            {stations.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {!stations.length ? <p>Nejsou dostupné žádné stanice.</p> :
            <button type="button" className={button + ' flex items-center gap-2'} onClick={suggest}><LocateFixed size={16} />Najít nejbližší stanici</button>}
          {location && <p role="status">{location}</p>}
          {nearest && <div className="rounded-xl bg-cream p-3">Vaše nejbližší stanice je {nearest.name}. <button className="font-semibold underline" onClick={() => setSelection(nearest.id)}>Vybrat</button></div>}
          <label className="flex gap-2"><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} />Zahrnout také starší, dosud nesdílená pozorování</label>
        </> : mine.data.records.some(r => !r.withdrawn_at) && <label className="flex gap-2">
          <input type="checkbox" checked={withdraw} onChange={e => setWithdraw(e.target.checked)} />Odvolat všechny příspěvky u všech stanic
        </label>}
        <button className={button + ' bg-pine'} disabled={sharing && !stations.some(s => s.id === selected)}
          onClick={() => {
            if (sharing || !withdraw || window.confirm('Odvolat všechny příspěvky?')) save.mutate(undefined)
          }}>Uložit nastavení</button>
        {save.isSuccess && <p role="status">Uloženo</p>}
        {save.error && <p role="alert">{save.error.message}</p>}
      </fieldset>
      <section className={panel}>
        <h2 className="text-xl">Moje příspěvky ({mine.data.records.length})</h2>
        {mine.data.records.map(row => <div key={row.sighting_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <div><strong>{row.nazev_cz}</strong><p className="text-sm text-muted">{date(row.observed)} · {row.name}</p></div>
          {row.withdrawn_at ? <span>Odvoláno</span> : <button disabled={save.isPending} className={button}
            onClick={() => { if (window.confirm('Odvolat tento příspěvek?')) save.mutate(row.sighting_id) }}>Odvolat</button>}
        </div>)}
      </section>
      <section className={panel}>
        <h2 className="text-xl">Exporty s mými příspěvky ({mine.data.exports.length})</h2>
        {mine.data.exports.map(row => <p key={row.exported_at}>{date(row.exported_at)} · {row.name} · Záznamů: {row.records}</p>)}
      </section>
    </div>
  )
}

function Protection() {
  const qc = useQueryClient()
  const birds = useQuery({ queryKey: ['research', 'protection'], queryFn: () => api<Species[]>('/research/species'), retry: false })
  const update = useMutation({
    mutationFn: (b: Species) => api('/research/species/' + b.id + '?sensitive=' + !b.sensitive, { method: 'PUT' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['research'] }),
  })
  return <section className={panel}>
    <Link to="/administrace">← Administrace</Link>
    <h1 className="flex items-center gap-2 text-2xl"><ShieldCheck />Ochrana citlivých druhů</h1>
    <p>Zaškrtnuté druhy skryjí polohu celého výletu v mapách i exportech všech stanic. Nové druhy jsou automaticky chráněné.</p>
    {(birds.error || update.error) && <p role="alert">{birds.error?.message ?? update.error?.message}</p>}
    {birds.data?.map(b => <label key={b.id} className="flex items-center gap-3 border-t border-line pt-3">
      <input type="checkbox" checked={b.sensitive} disabled={update.isPending} onChange={() => {
        if (!b.sensitive || window.confirm('Povolit sdílení souřadnic pro druh ' + b.nazev_cz + '?')) update.mutate(b)
      }} />{b.nazev_cz}
    </label>)}
  </section>
}

export default function Research() {
  const { station } = useParams()
  return <div className={`flex min-h-dvh flex-col bg-cream text-night ${station ? 'ornio-admin' : ''}`}>
    <TopBar />
    <main className="ornio-terrain relative isolate flex-1">
      <ContourLines />
      <div className="mx-auto max-w-6xl p-4 md:p-8">
        {!station ? <Sharing /> : station === 'ochrana' ? <Protection /> : <ResearchDashboard key={station} station={station} />}
      </div>
    </main>
  </div>
}
