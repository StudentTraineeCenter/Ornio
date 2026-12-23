import { PrivateImage } from '../components/ChatPhoto'
import { DateTimePicker, SightingPhoto } from './ZapisnikFormPage'
import { useId, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { addSpatreni, deleteSpatreni, deleteZapisnik, getPtaky, getZapisnik } from '../api'
import { cas, datum, datePart, localTime } from '../lib/format'
import type { SpatreniInput, UUID, Viditelnost } from '../types'

const viditelnostText: Record<Viditelnost, string> = {
  soukromy: 'Soukromý',
  pratele: 'Pro přátele',
  verejny: 'Veřejný',
}

export default function ZapisnikPage() {
  const { zapisnikId } = useParams()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['zapisnik', zapisnikId],
    queryFn: () => getZapisnik(zapisnikId as UUID),
    enabled: !!zapisnikId,
  })

  const navigate = useNavigate()
  const qc = useQueryClient()

  const smazat = useMutation({
  mutationFn: () => deleteZapisnik(zapisnikId as UUID),
  onSuccess: async () => {
    await qc.invalidateQueries({ queryKey: ['zapisniky'] })
    navigate('/denik')
  },
  })

  const smazatSpatreni = useMutation({
    mutationFn: ({ tripId, sightingId }: { tripId: UUID; sightingId: UUID }) =>
      deleteSpatreni(tripId, sightingId),
    onSuccess: async (_, { tripId }) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['zapisnik', tripId] }),
        qc.invalidateQueries({ queryKey: ['zapisniky'] }),
      ])
    },
  })

  if (isLoading) return <p className="p-6 text-muted">Načítám...</p>
  if (isError || !data)
    return <p className="p-6 text-red-700">Výlet se nepodařilo načíst.</p>

  return (
    <article className="mx-auto max-w-5xl p-4 md:p-8">
      <Link
        to="/denik"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-fern md:hidden"
      >
        <ArrowLeft size={16} />
        Zpět na výlety
      </Link>

      <header className="ornio-detail-header mb-6 rounded-2xl p-6 text-white md:p-8">
        <span className="inline-block rounded-full bg-lime px-3 py-1 text-xs font-medium text-pine">
          {viditelnostText[data.viditelnost]}
        </span>
        <h2 className="mt-3 break-words text-3xl md:text-4xl lg:text-5xl">{data.nazev}</h2>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <p className="flex flex-wrap items-center gap-2">
            <CalendarDays size={18} className="text-lime" />
            {datum(data.cas_od)}, {cas(data.cas_od)} – {datePart(data.cas_od) !== datePart(data.cas_do) && datum(data.cas_do) + ", "}{cas(data.cas_do)}
          </p>
          <p className="flex flex-wrap items-center gap-2">
            <MapPin size={18} className="text-lime" />
            {data.lokalita.nazev}
            {data.lokalita.gps_lat != null && data.lokalita.gps_lon != null &&
              <span className="tabular-nums">· {data.lokalita.gps_lat.toFixed(5)}, {data.lokalita.gps_lon.toFixed(5)}</span>}
          </p>
        </div>
      </header>

      <section className="mb-8">
        <h3 className="mb-3 font-sans text-lg font-semibold text-night">Pozorování <span className="ml-1 text-sm text-muted">({data.spatreni.length})</span></h3>
        {data.spatreni.length === 0 ? (
          <p className="text-muted">Zatím žádná spatření.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white/60">
            {[...data.spatreni].sort((a, b) => Date.parse(a.cas_pozorovani) - Date.parse(b.cas_pozorovani)).map((s) => (
              <li key={s.id} className="flex items-center pr-2">
                <Link
                  to={`/encyklopedie/${s.ptak_id}`}
                  className="group flex min-w-0 flex-1 items-center gap-2 break-words px-3 py-4 sm:gap-4 sm:px-4 no-underline transition hover:border-moss hover:bg-lime/40"
                >
                  <span className="w-12 shrink-0 text-sm font-medium tabular-nums text-muted">
                    {datePart(data.cas_od) !== datePart(data.cas_do) && <span className="block text-xs">{datum(s.cas_pozorovani)}</span>}
                    {cas(s.cas_pozorovani)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-medium">
                      {s.ptak.nazev_cz}{s.bird_count != null && ' · ' + s.bird_count + ' ks'}
                    </span>
                    <span className="mt-2 block text-sm text-muted">
                      <span className="font-medium text-fern">Poznámky:</span>{' '}
                      {s.poznamka || 'bez poznámky'}
                    </span>
                  </span>
                  <ArrowRight
                    size={18}
                    className="shrink-0 text-fern transition group-hover:translate-x-1"
                  />
                </Link>
                {s.has_photo && <PrivateImage path={`/zapisniky/${data.id}/spatreni/${s.id}/photo`}
                  alt={s.ptak.nazev_cz} className="my-auto w-16 shrink-0 rounded-lg object-contain sm:w-32" />}
                <button
                  type="button"
                  title="Smazat spatření"
                  aria-label={`Smazat spatření: ${s.ptak.nazev_cz} v ${cas(s.cas_pozorovani)}`}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-red-100 hover:text-red-800 disabled:opacity-50"
                  disabled={smazatSpatreni.isPending}
                  onClick={() => {
                    if (window.confirm(`Smazat spatření „${s.ptak.nazev_cz}“ v ${cas(s.cas_pozorovani)}? Tuto akci nelze vrátit.`)) {
                      smazatSpatreni.mutate({ tripId: data.id, sightingId: s.id })
                    }
                  }}
                >
                  <Trash2 size={17} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {smazatSpatreni.isError && smazatSpatreni.variables.tripId === data.id && (
          <p role="alert" className="mt-3 text-sm text-night">Spatření se nepodařilo smazat. Zkuste to znovu.</p>
        )}
        <PridatSpatreni zapisnikId={data.id} key={data.id + data.cas_od} start={localTime(data.cas_od)} end={localTime(data.cas_do)} />
      </section>

      <section>
        <h3 className="mb-3 font-sans text-lg font-semibold text-night">Poznámky</h3>
        <p className="whitespace-pre-line rounded-xl border border-line bg-white/60 p-4 leading-relaxed">
          {data.poznamky || 'Bez poznámek.'}
        </p>
      </section>
      <div className="mt-8 flex gap-3">
  <Link
    to={`/denik/${data.id}/upravit`}
    className="inline-flex items-center gap-1.5 rounded-xl bg-pine px-4 py-2.5 text-sm font-medium text-cream transition hover:bg-night"
  >
    <Pencil size={16} />
    Upravit
  </Link>
  <button
    type="button"
    disabled={smazat.isPending}
    onClick={() => {
      if (window.confirm('Opravdu smazat tento výlet?')) smazat.mutate()
    }}
    className="inline-flex items-center gap-1.5 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted transition hover:border-red-300 hover:text-red-700"
  >
    <Trash2 size={16} />
    Smazat
  </button>
</div>
    </article>
  )
}

function PridatSpatreni({
  zapisnikId,
  start, end,
}: {
  zapisnikId: UUID
  start: string
  end: string
}) {
  const [otevreno, setOtevreno] = useState(false)
  const [ptakId, setPtakId] = useState<UUID | ''>('')
  const [casPozorovani, setCasPozorovani] = useState(start)
  const [photo, setPhoto] = useState<File>()
  const [count, setCount] = useState('')
  const [poznamka, setPoznamka] = useState('')
  const [chyba, setChyba] = useState('')
  const queryClient = useQueryClient()

  const pridat = useMutation({
    mutationFn: (input: SpatreniInput) => addSpatreni(zapisnikId, input),
    onSuccess: (zapisnik) => {
      queryClient.setQueryData(['zapisnik', zapisnikId], zapisnik)
      setPtakId('')
      setPhoto(undefined)
      setCount('')
      setPoznamka('')
      setOtevreno(false)
      setChyba('')
    },
  })

  const odeslat = (event: FormEvent) => {
    event.preventDefault()
    if (!ptakId) {
      setChyba('Vyber druh ptáka.')
      return
    }

    if (casPozorovani < start || casPozorovani > end) {
      setChyba('Spatření musí být v rozmezí výletu.')
      return
    }
    pridat.mutate({
      photo,
      ptak_id: ptakId,
      cas_pozorovani: new Date(casPozorovani).toISOString(),
      bird_count: count ? Number(count) : null,
      poznamka: poznamka.trim(),
    })
  }

  if (!otevreno) {
    return (
      <button
        type="button"
        onClick={() => setOtevreno(true)}
        className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-dashed border-moss px-4 py-2 text-sm font-medium text-fern transition hover:bg-lime/40"
      >
        <Plus size={16} />
        Přidat spatření
      </button>
    )
  }

  return (
    <form
      onSubmit={odeslat}
      className="mt-4 rounded-xl border border-line bg-white/60 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <SpeciesPicker value={ptakId} onSelect={id => {
          setPtakId(id)
          setChyba('')
        }} />
        <DateTimePicker min={start} max={end} aria-label="Datum a čas spatření"
          value={casPozorovani}
          onChange={setCasPozorovani}
          className="w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm"
        />
      </div>
      <input
        type="number" min={1} max={2147483647} step={1} aria-label="Počet jedinců"
        placeholder="Počet jedinců (nepovinné)" value={count} onChange={event => setCount(event.target.value)}
        className="mt-3 w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm"
      />
      <input
        value={poznamka}
        onChange={(event) => setPoznamka(event.target.value)}
        placeholder="Poznámka (nepovinná)"
        className="mt-3 w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-sm"
      />
      <SightingPhoto photo={photo} onChange={setPhoto} />
      {chyba && <p className="mt-3 text-sm text-red-700">{chyba}</p>}
      {pridat.isError && (
        <p className="mt-3 text-sm text-red-700">{pridat.error.message}</p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={pridat.isPending}
          className="rounded-xl bg-pine px-4 py-2 text-sm font-medium text-cream disabled:opacity-60"
        >
          {pridat.isPending ? 'Přidávám...' : 'Přidat'}
        </button>
        <button
          type="button"
          disabled={pridat.isPending} onClick={() => { setPhoto(undefined); setOtevreno(false) }}
          className="rounded-xl border border-line px-4 py-2 text-sm text-muted"
        >
          Zrušit
        </button>
      </div>
    </form>
  )
}

function letters(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

function SpeciesPicker({ value, onSelect }: { value: UUID | ''; onSelect: (id: UUID | '') => void }) {
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const { data: birds = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['ptaky', ''],
    queryFn: () => getPtaky(''),
  })
  const selected = birds.find(bird => bird.id === value)
  const term = letters(query)
  const matches = birds.filter(bird =>
    letters(bird.nazev_cz).includes(term) || letters(bird.nazev_lat).includes(term),
  )

  function close() {
    setOpen(false)
    setQuery('')
    setActive(0)
  }

  function choose(id: UUID) {
    onSelect(id)
    close()
  }

  return (
    <div className="relative min-w-0" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) close()
    }}>
      <div className="relative">
        <input role="combobox" aria-label="Druh ptáka" autoComplete="off"
          aria-expanded={open} aria-controls={open ? listId : undefined} aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? listId + '-' + active : undefined}
          className="w-full rounded-xl border border-line bg-white/70 py-2 pr-9 pl-3 text-sm focus:border-fern focus:ring-2 focus:ring-moss/40"
          placeholder={open ? 'Hledat druh…' : 'Vyber druh...'}
          value={open ? query : selected?.nazev_cz ?? ''}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={event => {
            setOpen(true)
            setQuery(event.target.value)
            setActive(0)
            if (value) onSelect('')
          }}
          onKeyDown={event => {
            if (event.key === 'Escape') close()
            if (event.key === 'Enter' && open) {
              event.preventDefault()
              if (matches[active]) choose(matches[active].id)
            }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setOpen(true)
              const next = Math.max(0, Math.min(matches.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)))
              setActive(next)
              document.getElementById(listId + '-' + next)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
        <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2" />
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-moss bg-cream text-sm text-night shadow-lg">
          <ul id={listId} role="listbox" aria-label="Druhy z encyklopedie"
            className="max-h-60 overflow-y-auto overscroll-contain">
            {matches.map((bird, i) => (
              <li key={bird.id} id={listId + '-' + i} role="option" aria-selected={value === bird.id}
                className={'cursor-pointer px-3 py-2 hover:bg-moss/25 ' + (active === i ? 'bg-moss/25' : '')}
                onMouseDown={event => event.preventDefault()}
                onClick={() => choose(bird.id)}>
                <span className="block font-medium">{bird.nazev_cz}</span>
                <span className="text-xs text-muted italic">{bird.nazev_lat}</span>
              </li>
            ))}
          </ul>
          {!matches.length && <div role="status" className="p-3">
            {isLoading ? 'Načítám druhy…' : isError ? (
              <button type="button" className="underline" onClick={() => void refetch()}>
                Druhy se nepodařilo načíst. Zkusit znovu
              </button>
            ) : 'Žádný druh nenalezen.'}
          </div>}
        </div>
      )}
    </div>
  )
}
