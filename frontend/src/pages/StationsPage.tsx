import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import StationTeam from '../components/StationTeam'
import { useTeam } from '../api/team'
import { Landmark, MapPin, ShieldCheck } from 'lucide-react'
import { api, API_URL, getToken } from '../api/client'
import TopBar from '../layout/TopBar'
import { ContourLines } from '../layout/AppLayout'
import TripMap from '../components/TripMap'
import type { MapPoint } from '../types'

const statuses = { pending: 'K ověření', approved: 'Schválené', rejected: 'Zamítnuté', suspended: 'Pozastavené' }
const actions = { approve: 'Schválit', reject: 'Zamítnout', suspend: 'Pozastavit', restore: 'Obnovit' }
type Action = keyof typeof actions
type Status = keyof typeof statuses
type Station = {
  id: string; name: string; applicant: string; website: string; email: string
  latitude: number; longitude: number; status: Status; reason: string | null
  proposed_name?: string; proposed_lat?: number; proposed_lon?: number
  has_document: boolean; created_at: string
}
const eventLabels = { ...actions, submitted: 'Podání žádosti', change: 'Návrh změny', change_approve: 'Změna schválena', change_reject: 'Změna zamítnuta' }
type Entry = { station_id: string; username: string; action: keyof typeof eventLabels; reason: string | null; created_at: string }
type Result = { applications: Station[]; admin?: boolean; events?: Entry[] }
const field = 'mt-1 block w-full rounded-xl border border-line bg-cream px-3 py-2'
const panel = 'space-y-4 rounded-2xl border border-line bg-sand p-5 md:p-6'
const button = 'rounded-xl border border-line px-4 py-2 text-sm font-medium disabled:opacity-50'
const date = (value: string) => new Date(value).toLocaleString('cs')

function Application({ previous, close }: { previous?: Station; close: () => void }) {
  const qc = useQueryClient()
  const [point, setPoint] = useState<MapPoint | null>(() => previous ? {
    gps_lat: previous.latitude, gps_lon: previous.longitude, nazev: previous.name,
  } : null)
  const [initial] = useState(point)
  const submit = useMutation({
    mutationFn: (body: FormData) => api('/stations', { method: 'POST', body }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['stations'] })
      close()
    },
  })
  return (
    <form className={panel} onSubmit={event => {
      event.preventDefault()
      if (!point) return
      const data = new FormData(event.currentTarget)
      data.set('latitude', String(point.gps_lat))
      data.set('longitude', String(point.gps_lon))
      if (!(data.get('document') as File).name) data.delete('document')
      submit.mutate(data)
    }}>
      <h2 className="text-2xl">Žádost o ověření stanice</h2>
      <label className="block">Název stanice<input className={field} name="name" required maxLength={150} defaultValue={previous?.name} /></label>
      <div className="grid gap-4 md:grid-cols-2">
        <label>Oficiální web<input className={field} name="website" type="url" required pattern="https?://.+" placeholder="https://" maxLength={500} defaultValue={previous?.website} /></label>
        <label>Kontaktní e-mail<input className={field} name="email" type="email" required maxLength={254} defaultValue={previous?.email} /></label>
      </div>
      <TripMap initial={initial ?? undefined} onChange={setPoint} />
      <label className="block">Doklad o zastupování stanice (nepovinné PDF do 5 MB)
        <input className={field} name="document" type="file" accept="application/pdf" />
      </label>
      <p className="text-sm text-muted">Doklad je dostupný jen správcům Ornio. Nepřikládejte osobní doklady. Po schválení se stanete správcem stanice.</p>
      {!point && <p>Vyberte polohu stanice na mapě.</p>}
      {submit.error && <p role="alert">{submit.error.message}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={button + ' bg-pine'} disabled={!point || submit.isPending}>{submit.isPending ? 'Odesílám…' : 'Odeslat k ověření'}</button>
        <button className={button} type="button" disabled={submit.isPending} onClick={close}>Zrušit</button>
      </div>
    </form>
  )
}

function Review({ station, events }: { station: Station; events: Entry[] }) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')
  const options: Record<Status, Action[]> = {
    pending: ['approve', 'reject'], approved: ['suspend'], suspended: ['restore'], rejected: [],
  }
  const decision = useMutation({
    mutationFn: (action: Action) => api('/stations/' + station.id + '/decision', {
      method: 'POST', body: JSON.stringify({ action, reason }),
    }),
    onSuccess: () => qc.invalidateQueries(),
  })
  const review = useMutation({
    mutationFn: (action: 'approve' | 'reject') => api('/team/' + station.id + '/review', {
      method: 'POST', body: JSON.stringify({ action, reason }),
    }),
    onSuccess: () => qc.invalidateQueries(),
  })
  const download = useMutation({
    mutationFn: async () => {
      const response = await fetch(API_URL + '/stations/' + station.id + '/document', {
        headers: { Authorization: 'Bearer ' + getToken() },
      })
      if (!response.ok) throw new Error('Dokument se nepodařilo stáhnout.')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(await response.blob())
      link.download = 'stanice.pdf'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    },
  })
  return (
    <div className="space-y-3 border-t border-line pt-4">
      {station.proposed_name && station.status === 'approved' && <div className="space-y-2 rounded-xl bg-cream p-4">
        <p>Navrhovaná změna · {station.proposed_name} · {station.proposed_lat}, {station.proposed_lon}</p>
        <button className={button} disabled={review.isPending} onClick={() => review.mutate('approve')}>Schválit změnu</button>
        <button className={button} disabled={review.isPending || !reason.trim()} onClick={() => review.mutate('reject')}>Zamítnout změnu</button>
        {review.error && <p role="alert">{review.error.message}</p>}
      </div>}
      {station.has_document && <button className={button} disabled={download.isPending} onClick={() => download.mutate()}>Stáhnout doklad (PDF)</button>}
      {options[station.status].length > 0 && <>
        <label className="block text-sm">Důvod pro žadatele (povinný při zamítnutí nebo pozastavení)
          <textarea className={field} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        <div className="flex gap-2">
          {options[station.status].map(action => (
            <button key={action} className={button + (['approve', 'restore'].includes(action) ? ' bg-pine' : '')}
              disabled={decision.isPending || (['reject', 'suspend'].includes(action) && !reason.trim())}
              onClick={() => { if (window.confirm(actions[action] + ' – ' + station.name + '?')) decision.mutate(action) }}>
              {actions[action]}
            </button>
          ))}
        </div>
      </>}
      {(decision.error || download.error) && <p role="alert">{decision.error?.message ?? download.error?.message}</p>}
      <details className="text-sm">
        <summary className="cursor-pointer">Historie rozhodnutí ({events.length})</summary>
        {events.map(entry => <p key={entry.created_at} className="mt-2">
          {date(entry.created_at)} · {entry.username} · {eventLabels[entry.action]} {entry.reason}
        </p>)}
      </details>
    </div>
  )
}

export default function StationsPage({ admin = false, protection = false }: { admin?: boolean; protection?: boolean }) {
  const [filter, setFilter] = useState<Status>('pending')
  const [form, setForm] = useState<Station | true | null>(null)
  const query = useQuery({
    enabled: !protection,
    queryKey: ['stations', admin],
    queryFn: () => api<Result>(admin ? '/stations/admin' : '/stations/mine'),
    retry: false,
  })
  const rows = query.data?.applications ?? []
  const pendingChanges = rows.filter(row => row.status === 'approved' && row.proposed_name)
  const team = useTeam()
  const visible = rows.filter(row => admin
    ? row.status === filter
    : row.status !== 'approved' || !team.data?.some(station => station.id === row.id))
  return (
    <div className="ornio-admin flex h-dvh flex-col bg-cream text-night">
      <TopBar />
      <main className="ornio-terrain relative isolate flex-1 overflow-y-auto">
        <ContourLines />
        <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-8">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              {!admin && <Link className="text-sm font-semibold hover:underline" to="/stanice-verejne">← Všechny stanice</Link>}
              <h1 className="flex items-center gap-3 text-3xl"><Landmark />{admin ? 'Administrace' : 'Moje stanice'}</h1>
            </div>
            {!admin && !form && <button className={button + ' bg-pine'} onClick={() => setForm(true)}>Přihlásit stanici</button>}
          </header>
          {admin && <nav aria-label="Administrace" className="flex flex-wrap gap-2 border-b border-line pb-5">
            <Link aria-current={!protection ? 'page' : undefined} className={button + ' inline-flex items-center gap-2 ' + (!protection ? 'bg-pine' : 'bg-sand')} to="/administrace">
              <Landmark size={18} /> Ověřování stanic
            </Link>
            <Link aria-current={protection ? 'page' : undefined} className={button + ' inline-flex items-center gap-2 ' + (protection ? 'bg-pine' : 'bg-sand')} to="/administrace/ochrana">
              <ShieldCheck size={18} /> Ochrana druhů
            </Link>
          </nav>}
          {protection ? <Protection /> : <>
          {admin && <nav className="flex flex-wrap gap-2">
            {(Object.keys(statuses) as Status[]).map(status => (
              <button key={status} aria-pressed={status === filter} className={button + (status === filter ? ' bg-pine' : ' bg-cream')}
                onClick={() => setFilter(status)}>{statuses[status]} ({rows.filter(row => row.status === status).length})</button>
            ))}
          </nav>}
          {admin && pendingChanges.length > 0 && <button className={button} onClick={() => setFilter('approved')}>
            Změny k ověření ({pendingChanges.length}) →
          </button>}
          {!admin && !form && <StationTeam />}
          {!admin && form && <Application key={form === true ? 'new' : form.id} previous={form === true ? undefined : form} close={() => setForm(null)} />}
          {query.isLoading && <p>Načítám…</p>}
          {query.error && <p role="alert">{query.error.message}</p>}
          {query.data && !visible.length && !form && admin && <p className={panel}>V této kategorii nejsou žádné stanice.</p>}
          {!admin && visible.length > 0 && <h2 className="text-2xl">Moje žádosti</h2>}
          {visible.map(row => (
            <article key={row.id} className={panel + ' [overflow-wrap:anywhere]'}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-2xl">{row.name}</h2>
                <span className="rounded-full bg-cream px-3 py-1 text-sm">{statuses[row.status]}</span>
              </div>
              <p className="text-sm text-muted">@{row.applicant} · {date(row.created_at)}</p>
              <p><a className="underline" href={row.website} target="_blank" rel="noopener noreferrer">{row.website}</a> · {row.email}</p>
              <p className="flex items-center gap-2"><MapPin size={16} />{row.latitude.toFixed(5)}, {row.longitude.toFixed(5)}</p>
              {row.reason && <p className="rounded-xl bg-cream p-3">{row.reason}</p>}
              {admin && <Review station={row} events={query.data?.events?.filter(e => e.station_id === row.id) ?? []} />}
              {!admin && !form && row.status === 'rejected' && <button className={button} onClick={() => { setForm(row); document.querySelector('main')?.scrollTo(0, 0) }}>Podat znovu</button>}
            </article>
          ))}
          </>}
        </div>
      </main>
    </div>
  )
}

type Species = { id: string; nazev_cz: string; nazev_lat: string; category: string; sensitive: boolean | null }
const levels = { unknown: 'Nezařazený', sensitive: 'Citlivý', common: 'Běžný' }
type Level = keyof typeof levels
const levelOf = (b: Species): Level => b.sensitive === null ? 'unknown' : b.sensitive ? 'sensitive' : 'common'
const options = Object.entries(levels).map(([key, label]) => <option key={key} value={key}>{label}</option>)
const control = 'max-w-full rounded-xl border border-line bg-cream px-3 py-2 text-sm'
const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

function Protection() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const birds = useQuery({ queryKey: ['research', 'protection'], queryFn: () => api<Species[]>('/research/species'), retry: false })
  const update = useMutation({
    mutationFn: (change: { ids: string[]; level: Level }) =>
      api('/research/species', { method: 'PUT', body: JSON.stringify(change) }),
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['research'] }),
      qc.invalidateQueries({ queryKey: ['map-trips'] }),
    ]),
  })
  const all = birds.data ?? []
  const groups = new Map<string, Species[]>()
  const term = normalize(search.trim())
  for (const bird of all) {
    if (filter && levelOf(bird) !== filter) continue
    if (!normalize([bird.category, bird.nazev_cz, bird.nazev_lat].join(' ')).includes(term)) continue
    const group = groups.get(bird.category) ?? []
    group.push(bird)
    groups.set(bird.category, group)
  }

  const visible = [...groups.values()].flat()
  function apply(list: Species[], level: Level) {
    const changed = list.filter(b => levelOf(b) !== level)
    if (!changed.length) return
    const target = list === visible ? 'Výsledky filtru' : list.length === 1 ? list[0].nazev_cz : list[0].category
    if (!window.confirm(target + ' · ' + levels[level] + ' · Počet změn: ' + changed.length +
      '\n' + changed.slice(0, 30).map(b => b.nazev_cz).join(', ') + (changed.length > 30 ? '…' : '') +
      '\nZměna platí i pro starší výlety. Pokračovat?')) return
    update.mutate({ ids: changed.map(b => b.id), level })
  }

  return <section className="space-y-4">
    <h2 className="text-2xl">Ochrana citlivých druhů</h2>
    <p className="text-sm text-muted">Běžný druh umožňuje přesnou polohu, citlivý přibližnou a nezařazený ji skryje. Pro celý výlet platí nejvyšší ochrana na sdílené mapě, ve výzkumu i v nových exportech.</p>
    <div className="flex flex-wrap gap-3">
      <input type="search" aria-label="Hledat druh nebo skupinu" placeholder="Český nebo latinský název, skupina…" className={control + ' min-w-0 flex-auto'} value={search} onChange={e => setSearch(e.target.value)} />
      <select aria-label="Filtrovat podle ochrany" className={control} value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">Všechny druhy ({all.length})</option>{options}
      </select>
    </div>
    <p className="text-sm">Nezařazeno: {all.filter(b => b.sensitive === null).length} · Hromadné změny respektují vyhledávání a filtr.</p>
    {visible.length > 0 && <label className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-sand p-4 font-semibold">
      Všechny výsledky včetně sbalených skupin ({visible.length})
      <select className={control} value="" disabled={update.isPending} onChange={e => apply(visible, e.target.value as Level)}>
        <option value="" disabled>Hromadně nastavit…</option>{options}
      </select>
    </label>}
    {(birds.error || update.error) && <p role="alert">{birds.error?.message ?? update.error?.message}</p>}
    {birds.isPending && <p>Načítám…</p>}
    {birds.isSuccess && !groups.size && <p>Výběru neodpovídají žádné druhy.</p>}
    {update.isSuccess && <p role="status">Uloženo · Počet změn: {update.variables.ids.length}</p>}
    {[...groups].map(([category, list]) => <details key={category} className={panel} open={!!term || !!filter}>
      <summary className="cursor-pointer font-semibold">{category} ({list.length})</summary>
      <label className="flex flex-wrap items-center justify-between gap-2 font-semibold">
        Nastavit pro zobrazené ({list.length})
        <select className={control} value="" disabled={update.isPending} onChange={e => apply(list, e.target.value as Level)}>
          <option value="" disabled>Vybrat ochranu…</option>{options}
        </select>
      </label>
      {list.map(b => <label key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <span>{b.nazev_cz}<i className="block text-sm text-muted">{b.nazev_lat}</i></span>
        <select className={control} value={levelOf(b)} disabled={update.isPending} onChange={e => apply([b], e.target.value as Level)}>{options}</select>
      </label>)}
    </details>)}
  </section>
}
