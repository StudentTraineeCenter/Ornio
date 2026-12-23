import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Camera, ImagePlus, ArrowLeft, CalendarDays, Plus, Trash2 } from 'lucide-react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  createZapisnik,
  getPtaky,
  getZapisnik,
  updateZapisnik,
} from '../api'
import type {
  UUID,
  Viditelnost,
  ZapisnikDetail,
  ZapisnikInput,
} from '../types'

import TripMap from '../components/TripMap'
import { api } from '../api/client'
import { localTime } from '../lib/format'
import type { MapPoint } from '../types'

interface Radek {
  photo?: File
  id?: UUID
  chovani?: string
  count: string
  key: string
  ptakText: string
  ptak_id: UUID | ''
  cas: string
  poznamka: string
}

interface FormState {
  nazev: string
  lokalita_id: UUID | ''
  location?: MapPoint
  od: string
  dokdy: string
  poznamky: string
  excluded: boolean
  viditelnost: Viditelnost
  radky: Radek[]
}

const novyRadek = (cas: string): Radek => ({
  key: crypto.randomUUID(),
  ptakText: '',
  ptak_id: '',
  cas,
  count: '',
  poznamka: '',
})

const prazdny = (): FormState => ({
  nazev: '',
  lokalita_id: '',
  od: localTime(new Date().toISOString()).slice(0, 10) + 'T08:00',
  dokdy: localTime(new Date().toISOString()).slice(0, 10) + 'T10:00',
  poznamky: '',
  excluded: false,
  viditelnost: 'soukromy',
  radky: [],
})

const zDetailu = (z: ZapisnikDetail): FormState => ({
  nazev: z.nazev,
  lokalita_id: z.lokalita_id,
  location: z.lokalita.gps_lat != null && z.lokalita.gps_lon != null
    ? { gps_lat: z.lokalita.gps_lat, gps_lon: z.lokalita.gps_lon, nazev: z.lokalita.nazev }
    : undefined,
  od: localTime(z.cas_od),
  dokdy: localTime(z.cas_do),
  poznamky: z.poznamky,
  excluded: z.research_excluded,
  viditelnost: z.viditelnost,
  radky: z.spatreni.map((s) => ({
    id: s.id,
    chovani: s.chovani,
    count: s.bird_count?.toString() ?? '',
    key: s.id,
    ptakText: s.ptak.nazev_cz,
    ptak_id: s.ptak_id,
    cas: localTime(s.cas_pozorovani),
    poznamka: s.poznamka,
  })),
})

const pole =
  'w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm outline-none transition placeholder:text-muted focus:border-fern focus:ring-2 focus:ring-moss/40'

export default function ZapisnikFormPage() {
  const { zapisnikId } = useParams()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['zapisnik', zapisnikId],
    queryFn: () => getZapisnik(zapisnikId as UUID),
    enabled: !!zapisnikId,
  })

  if (zapisnikId && isLoading) return <p className="p-6 text-muted">Načítám...</p>
  if (zapisnikId && (isError || !data))
    return <p className="p-6 text-red-700">Výlet se nepodařilo načíst.</p>

  return (
    <ZapisnikForm
      key={zapisnikId ?? 'novy'}
      id={zapisnikId as UUID | undefined}
      initial={data ? zDetailu(data) : prazdny()}
    />
  )
}

function ZapisnikForm({ id, initial }: { id?: UUID; initial: FormState }) {
  const [f, setF] = useState<FormState>(initial)
  const [chyba, setChyba] = useState('')
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { data: sharingEnabled } = useQuery({
    queryKey: ['research', 'me'],
    queryFn: () => api<{ preference: { enabled: boolean } | null }>('/research/me'),
    select: data => data.preference?.enabled === true,
  })

  const [initialPoint] = useState(initial.location)
  const { data: ptaky } = useQuery({
    queryKey: ['ptaky', ''],
    queryFn: () => getPtaky(''),
  })

  const ulozit = useMutation({
    mutationFn: (input: ZapisnikInput) =>
      id ? updateZapisnik(id, input) : createZapisnik(input),
    onSuccess: async (z) => {
      await qc.invalidateQueries({ queryKey: ['zapisniky'] })
      qc.setQueryData(['zapisnik', z.id], z)
      navigate(`/denik/${z.id}`)
    },
  })

  const nastav = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setF((p) => ({ ...p, [k]: v }))

  const zmenRadek = (key: string, zmena: Partial<Radek>) =>
    setF((p) => ({
      ...p,
      radky: p.radky.map((r) => (r.key === key ? { ...r, ...zmena } : r)),
    }))

  const pridejRadek = () =>
    setF((p) => ({ ...p, radky: [...p.radky, novyRadek(p.od)] }))

  const odeberRadek = (key: string) =>
    setF((p) => ({ ...p, radky: p.radky.filter((r) => r.key !== key) }))

  // Druh se zadává do pole s našeptávačem, ID se dohledá podle názvu
  const vyberDruh = (key: string, text: string) => {
    const nalezen = ptaky?.find(
      (d) => d.nazev_cz.toLowerCase() === text.trim().toLowerCase(),
    )
    zmenRadek(key, { ptakText: text, ptak_id: nalezen ? nalezen.id : '' })
  }

  const odeslat = (e: FormEvent) => {
    e.preventDefault()
    if (!f.nazev.trim()) return setChyba('Vyplň název výletu.')
    if (!f.lokalita_id && !f.location) return setChyba('Vyber lokalitu na mapě.')
    if (!f.od || !f.dokdy) return setChyba('Vyber začátek a konec.')
    if (f.radky.some(r => !r.cas || r.cas < f.od || r.cas > f.dokdy))
      return setChyba('Spatření musí být v rozmezí výletu.')
    if (f.dokdy < f.od)
      return setChyba('Konec výletu nemůže být před jeho začátkem.')
    if (f.radky.some((r) => !r.ptak_id))
      return setChyba('U každého spatření vyber druh z nabídky.')

    setChyba('')
    ulozit.mutate({
      nazev: f.nazev.trim(),
      ...(f.lokalita_id ? { lokalita_id: f.lokalita_id } : { location: f.location }),
      cas_od: new Date(f.od).toISOString(),
      cas_do: new Date(f.dokdy).toISOString(),
      poznamky: f.poznamky,
      research_excluded: f.excluded,
      viditelnost: f.viditelnost,
      spatreni: f.radky.map((r) => ({
        id: r.id,
        photo: r.photo,
        chovani: r.chovani,
        bird_count: r.count ? Number(r.count) : null,
        ptak_id: r.ptak_id as UUID,
        cas_pozorovani: new Date(r.cas).toISOString(),
        poznamka: r.poznamka,
      })),
    })
  }

  const zpet = id ? `/denik/${id}` : '/denik'

  return (
    <form onSubmit={odeslat} className="mx-auto max-w-5xl p-4 md:p-8">
      <Link
        to={zpet}
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-fern"
      >
        <ArrowLeft size={16} />
        Zpět
      </Link>

      <h2 className="ornio-form-header mb-6 rounded-2xl p-6 text-3xl text-white md:p-8">
        {id ? 'Upravit výlet' : 'Nový výlet'}
      </h2>

      <div className="space-y-5 rounded-2xl border border-line bg-white/60 p-4 md:p-6">
        <Popisek text="Název výletu">
          <input
            className={pole}
            value={f.nazev}
            onChange={(e) => nastav('nazev', e.target.value)}
            placeholder="např. Ranní procházka u rybníka"
          />
        </Popisek>

        <TripMap initial={initialPoint} onChange={location =>
          setF(prev => ({ ...prev, lokalita_id: '', location: location ?? undefined }))
        } />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-fern">Od</span>
            <DateTimePicker aria-label="Od"
              className={pole}
              value={f.od}
              onChange={(od) => {
                const sameDay = f.od.slice(0, 10) === f.dokdy.slice(0, 10)
                setF({ ...f, od, dokdy: sameDay && od ? od.slice(0, 10) + f.dokdy.slice(10) : f.dokdy })
              }}
            />
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-fern">Do</span>
            <DateTimePicker aria-label="Do"
              className={pole}
              min={f.od}
              value={f.dokdy}
              onChange={value => nastav('dokdy', value)}
            />
          </div>
        </div>

        <Popisek text="Viditelnost">
          <select
            className={pole}
            value={f.viditelnost}
            onChange={(e) => nastav('viditelnost', e.target.value as Viditelnost)}
          >
            <option value="soukromy">Soukromý (jen já)</option>
            <option value="pratele">Pro přátele</option>
            <option value="verejny">Veřejný</option>
          </select>
          {f.viditelnost !== 'soukromy' && (
            <span className="mt-1 block text-sm text-muted">
              {f.viditelnost === 'pratele' ? 'Přátelé' : 'Všichni přihlášení uživatelé'} na mapě uvidí
              název, autora, termín, polohu a druhy ptáků. Poznámky zůstanou soukromé.
            </span>
          )}
        </Popisek>

        {sharingEnabled && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={f.excluded} onChange={event => nastav('excluded', event.target.checked)} />
            Vyloučit výlet z výzkumu a odvolat jeho dosavadní příspěvky
          </label>
        )}
        <Popisek text="Poznámky">
          <textarea
            rows={4}
            className={pole}
            value={f.poznamky}
            onChange={(e) => nastav('poznamky', e.target.value)}
            placeholder="Počasí, dojmy, cokoli dalšího..."
          />
        </Popisek>

        {id && (
          <section>
            <h3 className="mb-3 font-sans text-lg font-semibold text-night">Pozorování</h3>

            <datalist id="ptaky-nabidka">
              {ptaky?.map((d) => (
                <option key={d.id} value={d.nazev_cz} />
              ))}
            </datalist>

            <div className="space-y-3">
              {f.radky.map((r) => (
                <div
                  key={r.key}
                  className="rounded-xl border border-line bg-white/60 p-3"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      list="ptaky-nabidka"
                      className={`${pole} ${
                        r.ptakText && !r.ptak_id ? 'border-red-400' : ''
                      }`}
                      value={r.ptakText}
                      onChange={(e) => vyberDruh(r.key, e.target.value)}
                      placeholder="Druh (začni psát...)"
                    />
                    <DateTimePicker
                      className={pole}
                      min={f.od} max={f.dokdy}
                      aria-label="Datum a čas spatření" value={r.cas}
                      onChange={cas => zmenRadek(r.key, { cas })}
                    />
                  </div>
                  <div className="mt-3 flex gap-3">
                    <button
                      type="button"
                      onClick={() => odeberRadek(r.key)}
                      aria-label="Odebrat spatření"
                      className="shrink-0 rounded-xl border border-line px-3 text-muted transition hover:border-red-300 hover:text-red-700"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <input
                    className={`${pole} mt-3`}
                    type="number" min={1} max={2147483647} step={1} aria-label="Počet jedinců"
                    placeholder="Počet jedinců (nepovinné)" value={r.count}
                    onChange={event => zmenRadek(r.key, { count: event.target.value })}
                  />
                  <input className={pole + ' mt-3'}
                    value={r.poznamka}
                    onChange={(e) =>
                      zmenRadek(r.key, { poznamka: e.target.value })
                    }
                    placeholder="Poznámka ke spatření (nepovinné)"
                  />
                  {!r.id && <SightingPhoto photo={r.photo} onChange={photo => zmenRadek(r.key, { photo })} />}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={pridejRadek}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-dashed border-moss px-4 py-2 text-sm font-medium text-fern transition hover:bg-lime/40"
            >
              <Plus size={16} />
              Přidat spatření
            </button>
          </section>
        )}
      </div>

      {chyba && <p className="mt-5 text-sm text-red-700">{chyba}</p>}
      {ulozit.isError && (
        <p className="mt-5 text-sm text-red-700">Uložení se nepodařilo.</p>
      )}

      <div className="mt-6 flex gap-3">
        <button
          type="submit"
          disabled={ulozit.isPending}
          className="rounded-xl bg-pine px-5 py-2.5 text-sm font-medium text-cream transition hover:bg-night disabled:opacity-60"
        >
          {ulozit.isPending ? 'Ukládám...' : 'Uložit'}
        </button>
        <Link
          to={zpet}
          className="rounded-xl border border-line px-5 py-2.5 text-sm font-medium text-muted transition hover:bg-sand"
        >
          Zrušit
        </Link>
      </div>
    </form>
  )
}

function Popisek({
  text,
  children,
}: {
  text: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-fern">{text}</span>
      {children}
    </label>
  )
}

const two = (n: number) => String(n).padStart(2, '0')

export function DateTimePicker({ value, min, max, onChange, className, 'aria-label': label }: {
  value: string
  min?: string
  max?: string
  onChange: (value: string) => void
  className: string
  'aria-label'?: string
}) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const [hour, minute] = value.slice(11).split(':').map(Number)
  const lower = min?.slice(0, 10) === value.slice(0, 10) ? min : undefined
  const upper = max?.slice(0, 10) === value.slice(0, 10) ? max : undefined
  const [month, setMonth] = useState(value.slice(0, 7))
  const [year, number] = month.split('-').map(Number)
  const first = new Date(year, number - 1, 1)
  const offset = (first.getDay() + 6) % 7
  const days = new Date(year, number, 0).getDate()
  const day = value.slice(0, 10)
  const time = value.slice(11)
  const display = new Date(value).toLocaleDateString('cs-CZ')

  function move(delta: number) {
    const next = new Date(year, number - 1 + delta, 1)
    setMonth(next.getFullYear() + '-' + two(next.getMonth() + 1))
  }

  function choose(date: string, clock: string) {
    const next = date + 'T' + clock
    onChange(min && next < min ? min : max && next > max ? max : next)
  }

  return (
    <div className="min-w-0">
      <button type="button" popoverTarget={id} aria-haspopup="dialog"
        aria-label={label && label + ' ' + display + ' ' + time}
        className={className + ' flex items-center justify-between gap-2'}
        onClick={e => {
          setMonth(day.slice(0, 7))
          const rect = e.currentTarget.getBoundingClientRect()
          const style = panel.current!.style
          style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 336)) + 'px'
          style.top = Math.max(8, Math.min(rect.bottom + 5, window.innerHeight - 490)) + 'px'
        }}>
        {display} · {time}
        <CalendarDays size={18} className="text-fern" />
      </button>
      <div id={id} ref={panel} popover="auto" role="dialog" aria-label="Datum a čas"
        className="fixed inset-auto m-0 max-h-[calc(100dvh-16px)] w-80 max-w-[calc(100vw-16px)] overflow-auto rounded-2xl border border-line bg-cream p-3 text-sm text-night shadow-xl">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Předchozí měsíc" className="size-9 text-xl" onClick={() => move(-1)}>‹</button>
          <strong aria-live="polite">{first.toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' })}</strong>
          <button type="button" aria-label="Další měsíc" className="size-9 text-xl" onClick={() => move(1)}>›</button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {['Po','Út','St','Čt','Pá','So','Ne'].map(d => <span className="py-2 text-xs text-muted" key={d}>{d}</span>)}
          {Array.from({ length: days }, (_, i) => {
            const date = month + '-' + two(i + 1)
            return <button type="button" key={date} style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              disabled={!!((min && date < min.slice(0, 10)) || (max && date > max.slice(0, 10)))}
              aria-pressed={day === date}
              className={'h-9 rounded-lg disabled:opacity-30 ' + (day === date ? 'bg-pine' : 'hover:bg-moss/25')}
              onClick={() => choose(date, time)}>{i + 1}</button>
          })}
        </div>
        <div className="mt-2 flex items-center gap-2 border-t border-line pt-2">
          <div className="relative flex items-center rounded-xl bg-sand px-1 tabular-nums">
            <div className="pointer-events-none absolute inset-x-1 top-1/2 h-8 -translate-y-1/2 rounded-lg bg-moss/25" />
            <TimeWheel label="Hodiny" value={hour}
              min={lower ? Number(lower.slice(11, 13)) : 0}
              max={upper ? Number(upper.slice(11, 13)) : 23}
              onChange={h => choose(day, two(h) + ':' + two(minute))} />
            <span aria-hidden="true" className="relative font-bold">:</span>
            <TimeWheel label="Minuty" value={minute}
              min={lower?.slice(11, 13) === two(hour) ? Number(lower.slice(14)) : 0}
              max={upper?.slice(11, 13) === two(hour) ? Number(upper.slice(14)) : 59}
              onChange={m => choose(day, two(hour) + ':' + two(m))} />
          </div>
          <button type="button" className="ml-auto rounded-lg bg-pine px-4 py-2" onClick={() => panel.current?.hidePopover()}>Hotovo</button>
        </div>
      </div>
    </div>
  )
}

const rowHeight = 32

function TimeWheel({ label, value, min, max, onChange }: {
  label: string
  value: number
  min: number
  max: number
  onChange: (next: number) => void
}) {
  const wheel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; start: number; moved: boolean } | null>(null)
  const [offset, setOffset] = useState(0)
  const clamp = (n: number) => Math.min(max, Math.max(min, n))

  useEffect(() => {
    const node = wheel.current!
    function scroll(event: WheelEvent) {
      if (event.ctrlKey || !event.deltaY) return
      event.preventDefault()
      const next = Math.min(max, Math.max(min, value + Math.sign(event.deltaY)))
      if (next !== value) onChange(next)
    }
    node.addEventListener('wheel', scroll, { passive: false })
    return () => node.removeEventListener('wheel', scroll)
  }, [value, min, max, onChange])

  return (
    <div ref={wheel} role="spinbutton" tabIndex={0} aria-label={label}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      className="relative h-[160px] w-16 cursor-grab touch-none overflow-hidden rounded-lg select-none focus-visible:outline-2 focus-visible:outline-fern active:cursor-grabbing"
      onKeyDown={e => {
        const keys: Record<string, number> = {
          ArrowUp: value + 1, ArrowDown: value - 1, Home: min, End: max,
        }
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault()
          onChange(clamp(keys[e.key]))
        }
      }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { y: e.clientY, start: value, moved: false }
      }}
      onPointerMove={e => {
        const active = drag.current
        if (!active || !e.isPrimary) return
        const delta = active.y - e.clientY
        if (Math.abs(delta) > 4) active.moved = true
        if (!active.moved) return
        const position = clamp(active.start + delta / rowHeight)
        const next = Math.round(position)
        setOffset((next - position) * rowHeight)
        if (next !== value) onChange(next)
      }}
      onPointerUp={e => {
        if (!e.isPrimary || !drag.current) return
        if (!drag.current.moved) {
          const y = e.clientY - e.currentTarget.getBoundingClientRect().top
          onChange(clamp(value + Math.floor(y / rowHeight) - 2))
        }
        drag.current = null
        setOffset(0)
      }}
      onLostPointerCapture={() => { drag.current = null; setOffset(0) }}>
      <div aria-hidden="true" className="transition-transform duration-150 motion-reduce:transition-none"
        style={{ transform: `translateY(${(2 - value + min) * rowHeight + offset}px)`, transitionDuration: offset ? '0ms' : undefined }}>
        {Array.from({ length: max - min + 1 }, (_, index) => {
          const n = index + min
          const distance = Math.abs(n - value)
          return <div key={n} className={'flex h-[32px] items-center justify-center ' +
            (distance === 0 ? 'text-xl font-semibold' : distance === 1 ? 'text-base opacity-65' : 'text-sm opacity-35')}>
            {two(n)}
          </div>
        })}
      </div>
    </div>
  )
}

export function SightingPhoto({ photo, onChange }: { photo?: File; onChange: (file?: File) => void }) {
  const preview = useRef<HTMLImageElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!photo || !preview.current) return
    const url = URL.createObjectURL(photo)
    preview.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [photo])
  return <div className="mt-3 space-y-2 text-sm">
    <div className="flex flex-wrap gap-2">
      {[false, true].map(camera => <label key={String(camera)}
        className="flex cursor-pointer items-center gap-2 rounded-xl border border-moss bg-sand px-3 py-2 font-semibold hover:border-fern focus-within:ring-2 focus-within:ring-fern">
        {camera ? <Camera size={18} /> : <ImagePlus size={18} />}
        {camera ? 'Vyfotit' : 'Vybrat fotku'}
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp"
          capture={camera ? 'environment' : undefined} onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            if (file.size > 12 * 1024 * 1024) return setError('Maximální velikost je 12 MB.')
            if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('Vyberte JPG, PNG nebo WebP.')
            setError('')
            onChange(file)
          }} />
      </label>)}
    </div>
    <p className="text-xs text-muted">Soukromá fotka · JPG, PNG nebo WebP do 12 MB</p>
    {error && <p role="alert">{error}</p>}
    {photo && <div className="flex items-center gap-3">
      <img ref={preview} alt="Náhled fotografie" className="h-24 w-32 rounded-lg object-contain" />
      <button type="button" className="underline" onClick={() => { setError(''); onChange() }}>Odebrat fotku</button>
    </div>}
  </div>
}
