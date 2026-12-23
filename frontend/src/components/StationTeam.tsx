import { Crown, Globe, MessagesSquare, Microscope, Settings, UserPlus, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api/client'
import { roles, useTeam, type Member, type Membership } from '../api/team'
import type { MapPoint } from '../types'
import TripMap from './TripMap'

const actionStyle = 'inline-flex items-center gap-2 rounded-full bg-pine px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:brightness-115 focus-visible:outline-2 focus-visible:outline-offset-2'
const button = 'rounded-xl border border-line bg-cream px-3 py-2 text-sm disabled:opacity-50'
const field = 'block w-full rounded-xl border border-line bg-cream p-2'
const options = Object.entries(roles).map(([key, label]) => <option key={key} value={key}>{label}</option>)

function TeamCard({ station: s }: { station: Membership }) {
  const [open, setOpen] = useState(false)
  const card = useRef<HTMLElement>(null)
  const { state } = useLocation()
  useEffect(() => {
    if (state?.stationId === s.id) card.current?.scrollIntoView({ block: 'start' })
  }, [state, s.id])
  const [initial] = useState({ gps_lat: s.latitude, gps_lon: s.longitude, nazev: s.name })
  const [point, setPoint] = useState<MapPoint | null>(initial)
  const path = '/team/' + s.id
  const qc = useQueryClient()
  const staff = useQuery({
    queryKey: ['team', 'staff', s.id],
    queryFn: () => api<(Member & { user_id: string; username: string })[]>(path + '/staff'),
    enabled: open && s.accepted && s.role === 'admin',
  })
  const invite = useMutation({
    mutationFn: (data: FormData) => api(path + '/staff', {
      method: 'POST', body: JSON.stringify(Object.fromEntries(data)),
    }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['team', 'staff', s.id] }),
  })
  const change = useMutation({
    mutationFn: ({ route, body, method = 'POST' }: { route: string; body?: FormData | string; method?: string }) =>
      api(path + route, { method, body }),
    onSuccess: async () => {
      await Promise.all(['team', 'directory', 'stations', 'chat'].map(key => qc.invalidateQueries({ queryKey: [key] })))
    },
  })
  return (
    <article ref={card} className="scroll-mt-4 space-y-4 rounded-2xl border border-line bg-sand p-5">
      <h2 className="text-xl">{s.name} · {s.owner ? 'Vlastník' : roles[s.role]}</h2>
      <fieldset disabled={change.isPending} className="min-w-0 space-y-4">
        {!s.accepted ? <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => change.mutate({ route: '/respond/accept' })}>Přijmout pozvánku</button>
          <button className={button} onClick={() => change.mutate({ route: '/respond/decline' })}>Odmítnout</button>
        </div> : <div className="flex flex-wrap items-center gap-3">
          <Link className={actionStyle} to={'/stanice-verejne/' + s.id} state={{ fromMyStations: true }}><Globe size={17} />Veřejný profil</Link>
          {s.role !== 'operator' && <Link className={actionStyle} to={'/vyzkum/' + s.id}><Microscope size={17} aria-hidden="true" />Výzkum</Link>}
          {s.role !== 'researcher' && <Link className={actionStyle} to={'/chaty?stanice=' + s.id}><MessagesSquare size={17} />Zprávy stanice</Link>}
          {s.role === 'admin' && <button className={actionStyle} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X size={17} /> : <Settings size={17} />}{open ? 'Zavřít správu' : 'Spravovat stanici'}
          </button>}
        </div>}
        {open && s.role === 'admin' && s.accepted && <>
          <form className="space-y-3 rounded-2xl border border-fern/40 bg-fern/10 p-4" onSubmit={event => {
            event.preventDefault()
            const form = event.currentTarget
            invite.mutate(new FormData(form), { onSuccess: () => form.reset() })
          }}>
            <h3 className="flex items-center gap-2 text-xl"><UserPlus size={20} />Pozvat člena týmu</h3>
            <p className="text-sm text-muted">Zadejte přesné uživatelské jméno v Ornio. Pozvaný uživatel najde pozvánku v části Moje stanice.</p>
            <fieldset disabled={invite.isPending} className="flex min-w-0 flex-wrap items-end gap-3 text-sm">
              <label className="min-w-0 flex-[2_1_12rem]">Uživatelské jméno
                <input name="username" required maxLength={50} placeholder="např. jan_novak" className={field + ' mt-1'} />
              </label>
              <label className="flex-[1_1_9rem]">Role
                <select className={field + ' mt-1'} name="role" defaultValue="operator">{options}</select>
              </label>
              <button className={actionStyle}>{invite.isPending ? 'Odesílám…' : 'Odeslat pozvánku'}</button>
            </fieldset>
            {invite.error && <p role="alert">{invite.error.message}</p>}
            {invite.isSuccess && <p role="status" className="font-semibold text-fern">Pozvánka odeslána · {String(invite.variables.get('username'))}</p>}
          </form>
          <h3 className="text-xl">Tým stanice · {staff.data?.filter(m => m.accepted).length ?? '…'}</h3>
          {staff.error && <p role="alert">{staff.error.message}</p>}
          {staff.data?.map(m => {
            const update = (action: string) => {
              if (window.confirm('Potvrdit změnu pro ' + m.username + '?')) change.mutate({ route: '/staff/' + m.user_id + '/' + action })
            }
            return <div key={m.user_id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-cream p-4 shadow-sm">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-pine font-semibold text-lime" aria-hidden="true">
                {m.username.slice(0, 2).toLocaleUpperCase('cs')}
              </span>
              <div className="min-w-0 flex-1 basis-32">
                <strong className="block break-all text-lg">{m.username}</strong>
                <span className="text-sm text-muted">{m.accepted ? 'Aktivní člen' : 'Čeká na přijetí pozvánky'}</span>
              </div>
              {m.owner ? <span className="inline-flex items-center gap-2 rounded-full bg-fern/15 px-3 py-1.5 text-sm font-semibold text-fern">
                <Crown size={16} />Vlastník
              </span> : <>
                <select className={button} aria-label={'Role ' + m.username} value={m.role} onChange={event => update(event.target.value)}>{options}</select>
                {s.owner && m.accepted && m.role === 'admin' && <button className={button} onClick={() => update('transfer')}>Převést vlastnictví</button>}
                <button className={button} onClick={() => update('remove')}>{m.accepted ? 'Odebrat' : 'Zrušit pozvánku'}</button>
              </>}
            </div>
          })}
          <h3 className="border-t border-line pt-5 text-xl">Profil stanice</h3>
          {(['logo', 'cover'] as const).map(kind => <label key={kind} className="block">
            {kind === 'logo' ? 'Logo (do 5 MB)' : 'Úvodní fotka (do 12 MB)'}
            <input className={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
              const image = event.target.files?.[0]
              if (!image) return
              const body = new FormData()
              body.set('image', image)
              change.mutate({ route: '/images/' + kind, method: 'PUT', body })
              event.target.value = ''
            }} />
          </label>)}
          <form className="space-y-3" onSubmit={event => {
            event.preventDefault()
            if (!point) return
            change.mutate({ route: '', method: 'PUT', body: JSON.stringify({
              ...Object.fromEntries(new FormData(event.currentTarget)), latitude: point.gps_lat, longitude: point.gps_lon,
            }) })
          }}>
            <label className="block">Název<input name="name" className={field} defaultValue={s.name} required maxLength={150} /></label>
            <label className="block">O stanici<textarea name="description" className={field} defaultValue={s.description} maxLength={2000} /></label>
            <label className="block">Web<input name="website" type="url" required className={field} defaultValue={s.website} /></label>
            <label className="block">E-mail<input name="email" type="email" required className={field} defaultValue={s.email} /></label>
            <TripMap initial={initial} onChange={setPoint} />
            <p className="text-sm">Změna názvu nebo polohy vyžaduje nové ověření. Výběrem obrázku jej rovnou zveřejníte.</p>
            {s.proposed_name && <p>Čeká na ověření · {s.proposed_name}</p>}
            {s.change_reason && <p>{s.change_reason}</p>}
            <button className={button} disabled={!point}>Uložit profil</button>
          </form>
        </>}
      </fieldset>
      {change.error && <p role="alert">{change.error.message}</p>}
      {change.isSuccess && <p role="status">Uloženo</p>}
    </article>
  )
}

export default function StationTeam() {
  const team = useTeam()
  if (team.error) return <p role="alert">{team.error.message}</p>
  if (team.data?.length === 0) return <p className="text-muted">Stanici můžete přihlásit k ověření nebo přijmout pozvánku do týmu.</p>
  return team.data?.map(s => <TeamCard key={s.id + s.role + s.name + s.latitude + s.longitude} station={s} />)
}
