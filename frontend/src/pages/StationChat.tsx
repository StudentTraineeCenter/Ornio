import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import ChatPhoto from '../components/ChatPhoto'
import { getPtaky } from '../api'
import { ArrowLeft, Landmark, Send, ImagePlus, Bird, Camera } from 'lucide-react'
import { api } from '../api/client'

type History = {
  name: string; assigned: string | null; mine: boolean; customer: string | null; more: boolean
  messages: { id: number; photo: boolean; bird_id: string | null; species: string | null; body: string; created_at: string; team: boolean; operator: string | null }[]
}

export default function StationChat() {
  const { sid, customer } = useParams()
  return <Room key={sid + ':' + customer} sid={sid!} customer={customer} />
}

function Room({ sid, customer }: { sid: string; customer?: string }) {
  const base = '/station-chat/' + sid
  const suffix = customer ? '?customer=' + customer : ''
  const back = '/chaty' + (customer ? '?stanice=' + sid : '')
  const qc = useQueryClient()
  const [file, setFile] = useState<File>()
  const [choose, setChoose] = useState(false)
  const [bird, setBird] = useState('')
  const birds = useQuery({ queryKey: ['chat-birds'], queryFn: () => getPtaky(), enabled: choose })
  const [body, setBody] = useState('')
  const bottom = useRef<HTMLDivElement>(null)
  const query = useInfiniteQuery({
    queryKey: ['chat', 'station-room', sid, customer],
    queryFn: ({ pageParam }) => api<History>(base + suffix + (pageParam ? (customer ? '&' : '?') + 'before=' + pageParam : '')),
    initialPageParam: 0,
    getNextPageParam: page => page.more ? page.messages[0]?.id : undefined,
    refetchInterval: 15000, retry: false, gcTime: 0,
  })
  const info = query.data?.pages[0]
  const messages = query.data?.pages.slice().reverse().flatMap(p => p.messages) ?? []
  const last = messages.at(-1)?.id
  useEffect(() => {
    const node = bottom.current
    if (!last || !node) return
    node.scrollIntoView()
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && !document.hidden) {
        void api(base + '/read/' + last + suffix, { method: 'POST' })
          .then(() => qc.invalidateQueries({ queryKey: ['chat', 'station-inbox'] })).catch(() => undefined)
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [base, last, suffix, qc])
  const action = useMutation({
    mutationFn: (assign: boolean) => {
      if (assign) return api(base + '/assign/' + customer + '?release=' + !!info?.mine, { method: 'POST' })
      const data = new FormData()
      data.set('body', body)
      if (file) data.set('image', file)
      if (bird) data.set('bird_id', bird)
      return api(base + suffix, { method: 'POST', body: data })
    },
    onSuccess: (_, assign) => {
      if (!assign) {
        setBody('')
        setFile(undefined)
        setChoose(false)
        setBird('')
      }
      return qc.invalidateQueries({ queryKey: ['chat'] })
    },
  })
  if (query.error) return <p className="p-5" role="alert">{query.error.message} <Link to={back}>Zpět</Link></p>
  if (!info) return <p className="p-5">Načítám…</p>
  const blocked = !!info.assigned && !info.mine
  return (
    <section className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-cream/80 p-4">
        <Link to={back} aria-label="Zpět" className="md:hidden"><ArrowLeft /></Link>
        <Landmark />
        <div className="mr-auto">
          <h1 className="text-xl">{info.customer || info.name}</h1>
          <Link className="text-sm text-fern" to={'/stanice-verejne/' + sid}>{customer ? 'Odpovídáte za ' + info.name : 'Ověřená stanice'}</Link>
        </div>
        {customer && <button className="rounded-xl border border-line p-2 text-sm" disabled={blocked || action.isPending} onClick={() => action.mutate(true)}>
          {blocked ? 'Řeší ' + info.assigned : info.mine ? 'Uvolnit konverzaci' : 'Převzít konverzaci'}
        </button>}
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {query.hasNextPage && <button disabled={query.isFetching} onClick={() => query.fetchNextPage()}>Starší zprávy</button>}
        {!messages.length && <p className="text-center text-muted">Zprávu uvidí správci a operátoři stanice.</p>}
        {messages.map(m => <article key={m.id} className={'w-fit max-w-[85%] rounded-2xl border border-line p-3 md:max-w-[min(75%,48rem)] ' +
          (m.team === !!customer ? 'ml-auto bg-[var(--station-bubble,#15483e)] text-white' : 'bg-cream')}>
          {m.photo && <ChatPhoto path={base + '/photos/' + m.id + suffix} />}
          {m.species && <Link className="underline" to={'/encyklopedie/' + m.bird_id}>{m.species}</Link>}
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
          <small>{m.operator && m.operator + ' · '}{new Date(m.created_at).toLocaleString('cs')}</small>
        </article>)}
        <div ref={bottom} />
      </div>
      {action.error && <p role="alert">{action.error.message}</p>}
      {!blocked && <form className="flex flex-wrap items-center gap-2 border-t border-line bg-sand p-4" onSubmit={event => {
        event.preventDefault()
        if (!action.isPending && (body.trim() || bird || file)) action.mutate(false)
      }}>
        {file && <button className="w-full truncate" type="button" onClick={() => setFile(undefined)}>{file.name} ×</button>}
        {choose && <select className="w-full rounded-xl bg-cream p-2" aria-label="Druh" value={bird} onChange={event => setBird(event.target.value)}>
          <option value="">Vyberte druh…</option>
          {birds.data?.map(b => <option key={b.id} value={b.id}>{b.nazev_cz}</option>)}
        </select>}
        {[false, true].map(camera => <label key={String(camera)} className="cursor-pointer p-1 focus-within:ring-2">
          {camera ? <Camera size={19} /> : <ImagePlus size={19} />}
          <input type="file" className="sr-only" aria-label={camera ? 'Vyfotit' : 'Přiložit fotku'}
            accept="image/jpeg,image/png,image/webp" capture={camera ? 'environment' : undefined} disabled={action.isPending}
            onChange={event => { setFile(event.target.files?.[0]); event.target.value = '' }} />
        </label>)}
        <button type="button" aria-label="Sdílet druh" disabled={action.isPending} onClick={() => { setChoose(!choose); setBird('') }}><Bird size={19} /></button>
        <textarea value={body} onChange={e => setBody(e.target.value)} maxLength={4000} aria-label="Zpráva" disabled={action.isPending}
          placeholder={customer ? 'Odpovědět za stanici…' : 'Napsat stanici…'} className="min-w-0 flex-1 rounded-xl border border-line bg-cream p-3"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit() } }} />
        <button className="rounded-xl bg-pine p-3 disabled:opacity-50" aria-label="Odeslat" disabled={action.isPending || (!body.trim() && !bird && !file)}><Send size={20} /></button>
      </form>}
    </section>
  )
}
