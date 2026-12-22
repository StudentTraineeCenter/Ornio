import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bird, Camera, ImagePlus, MessagesSquare, Pencil, Send, Trash2, X } from 'lucide-react'
import { getPtaky } from '../api'
import { API_URL, api, getToken } from '../api/client'
import { typing, useInbox, type History, type Message } from '../api/chat'
import ProfilePicture from '../components/ProfilePicture'

function Photo({ id }: { id: number }) {
  const photo = useQuery({
    queryKey: ['chat-photo', id],
    queryFn: async ({ signal }) => {
      const response = await fetch(API_URL + '/chat/photos/' + id, {
        headers: { Authorization: 'Bearer ' + getToken() }, signal,
      })
      if (!response.ok) throw new Error('Fotografie není dostupná.')
      return response.blob()
    },
    staleTime: Infinity,
    gcTime: 0,
  })
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!photo.data || !image.current) return
    const url = URL.createObjectURL(photo.data)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [photo.data])
  return photo.error ? <span>{photo.error.message}</span> :
    <img ref={image} alt="Fotografie v chatu" className="mb-2 h-52 w-72 max-w-full rounded-lg object-contain" />
}

export default function ChatPage() {
  const { peer } = useParams()
  const [params] = useSearchParams()
  if (peer) return <Conversation key={peer} peer={peer} />
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <MessagesSquare size={48} strokeWidth={1.3} className="text-fern" />
      <h1 className="text-3xl">{params.has('druh') ? 'Komu chcete poslat tento druh?' : 'Vaše konverzace'}</h1>
      <p className="text-muted">Vyberte přítele v seznamu vlevo.</p>
      <Link to="/pratele/hledat" className="rounded-xl bg-pine px-5 py-3">Najít přátele</Link>
    </div>
  )
}

function Conversation({ peer }: { peer: string }) {
  const qc = useQueryClient()
  const inbox = useInbox()
  const thread = inbox.data?.find(item => item.person.id === peer)
  const [params, setParams] = useSearchParams()
  const [body, setBody] = useState('')
  const [photo, setPhoto] = useState<File>()
  const [edit, setEdit] = useState<Message>()
  const [writing, setWriting] = useState(false)
  const [choose, setChoose] = useState(params.has('druh'))
  const species = params.get('druh')
  const birds = useQuery({ queryKey: ['chat-birds'], queryFn: () => getPtaky(), enabled: choose })
  const path = '/chat/' + encodeURIComponent(peer)
  const endpoint = path + '/messages'
  const history = useInfiniteQuery({
    queryKey: ['chat', 'history', peer],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<History>(endpoint + (pageParam ? '?before=' + pageParam : '')),
    getNextPageParam: page => page.more ? page.messages[0]?.id : undefined,
    refetchInterval: 30000,
    retry: false,
  })
  const newest = history.data?.pages[0]
  const messages = history.data?.pages.slice().reverse().flatMap(page => page.messages) ?? []
  const latest = messages.at(-1)?.id
  const bottom = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const nearEnd = useRef(true)
  const [readError, setReadError] = useState(false)

  useEffect(() => {
    let timer: number
    function receive(event: Event) {
      if ((event as CustomEvent).detail !== peer) return
      setWriting(true)
      clearTimeout(timer)
      timer = window.setTimeout(() => setWriting(false), 3500)
    }
    window.addEventListener('ornio-typing', receive)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('ornio-typing', receive)
    }
  }, [peer])

  useEffect(() => {
    if (!latest) return
    if (nearEnd.current) bottom.current?.scrollIntoView()
    function read() {
      if (!document.hidden && nearEnd.current && thread?.unread) {
        api(path + '/read/' + latest, { method: 'POST' })
          .then(() => {
            setReadError(false)
            void qc.invalidateQueries({ queryKey: ['chat', 'inbox'] })
          }).catch(() => setReadError(true))
      }
    }
    const el = viewport.current
    function scroll() {
      if (!el) return
      const previous = nearEnd.current
      nearEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
      if (!previous && nearEnd.current) read()
    }
    read()
    el?.addEventListener('scroll', scroll)
    document.addEventListener('visibilitychange', read)
    return () => {
      el?.removeEventListener('scroll', scroll)
      document.removeEventListener('visibilitychange', read)
    }
  }, [latest, path, qc, thread?.unread])

  function reset() {
    setBody('')
    setPhoto(undefined)
    setEdit(undefined)
    setChoose(false)
    if (species) setParams({}, { replace: true })
  }

  const save = useMutation({
    mutationFn: async (remove?: number) => {
      if (remove) return api(endpoint + '/' + remove, { method: 'DELETE' })
      const data = new FormData()
      data.set('body', body)
      if (!edit && photo) data.set('photo', photo)
      if (!edit && choose && species) data.set('bird_id', species)
      return api(endpoint + (edit ? '/' + edit.id : ''), { method: edit ? 'PATCH' : 'POST', body: data })
    },
    onSuccess: (_, remove) => {
      if (!remove || remove === edit?.id) reset()
      if (!remove && !edit) nearEnd.current = true
      return qc.invalidateQueries({ queryKey: ['chat'] })
    },
  })

  const allowed = newest?.friend && thread?.friend
  return (
    <section className="flex h-full w-full flex-col">
      <header className="border-b border-line bg-cream/80">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link to="/chaty" aria-label="Zpět na chaty" className="md:hidden"><ArrowLeft /></Link>
          {thread && <span className="grid size-11 shrink-0 place-items-center rounded-full bg-pine text-lime">
            <ProfilePicture user={thread.person} />
          </span>}
          <div className="min-w-0">
            <h1 className="truncate text-xl">{thread?.person.username ?? 'Chat'}</h1>
            <p aria-live="polite" className="text-sm text-fern">{writing && allowed ? 'Píše…' : thread?.online ? 'Online' : ''}</p>
          </div>
        </div>
      </header>
      <div ref={viewport} className="min-h-0 flex-1 overflow-y-auto">
        <div className="space-y-4 p-4 md:p-6">
          {history.hasNextPage && <button className="mx-auto block rounded-xl border border-line bg-cream px-4 py-2"
            disabled={history.isFetching} onClick={() => history.fetchNextPage()}>Starší zprávy</button>}
          {history.isLoading && <p>Načítám…</p>}
          {newest && !messages.length && <p className="mt-10 text-center text-muted">Zatím žádné zprávy.</p>}
          {messages.map(m => (
            <article key={m.id} className={'w-fit max-w-[88%] min-w-0 rounded-2xl border border-line px-4 py-3 md:max-w-[min(75%,48rem)] ' +
              (m.mine ? 'ml-auto rounded-br-sm bg-[#15483e] text-white' : 'rounded-bl-sm bg-cream')}>
              {m.photo && <Photo id={m.id} />}
              {m.species && <Link className="mb-1 flex items-center gap-2 font-semibold underline" to={'/encyklopedie/' + m.bird_id}>
                <Bird size={18} />{m.species}</Link>}
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs opacity-85">
                <time>{new Date(m.sent_at).toLocaleString('cs', { dateStyle: 'short', timeStyle: 'short' })}</time>
                {m.edited && <span>upraveno</span>}
                {m.mine && newest && newest.read >= m.id && <span>Přečteno</span>}
                {m.mine && allowed && m.body && <button aria-label="Upravit zprávu" className="p-1"
                  disabled={save.isPending} onClick={() => {
                    if ((body || photo || species) && !window.confirm('Zahodit rozepsanou zprávu?')) return
                    reset()
                    setEdit(m)
                    setBody(m.body)
                  }}><Pencil size={14} /></button>}
                {m.mine && <button aria-label="Smazat zprávu" className="p-1" disabled={save.isPending}
                  onClick={() => { if (window.confirm('Smazat zprávu pro oba účastníky?')) save.mutate(m.id) }}>
                  <Trash2 size={14} /></button>}
              </div>
            </article>
          ))}
          <div ref={bottom} />
        </div>
      </div>
      {(save.error || history.error || inbox.error || readError) && <p role="alert" className="p-2">
        {save.error?.message ?? history.error?.message ?? inbox.error?.message ?? 'Potvrzení přečtení se nezdařilo.'}</p>}
      {newest && !newest.friend && <p className="p-4 text-center">Historie zůstává dostupná. Psát můžete jen přátelům.</p>}
      {allowed && <form className="border-t border-line bg-sand" onSubmit={event => {
        event.preventDefault()
        if (!save.isPending) save.mutate(undefined)
      }}>
        <fieldset disabled={save.isPending} className="mx-auto w-full max-w-5xl min-w-0 space-y-2 p-3 md:p-4">
          {edit && <button type="button" onClick={reset}>Zrušit úpravu ×</button>}
          {photo && <button type="button" className="max-w-full truncate" onClick={() => setPhoto(undefined)}>{photo.name} ×</button>}
          {choose && <div className="flex items-center gap-2">
            <select className="min-w-0 flex-1 rounded-xl border border-line bg-cream p-2" aria-label="Sdílet druh"
              value={species ?? ''} onChange={event => setParams(event.target.value ? { druh: event.target.value } : {}, { replace: true })}>
              <option value="">{birds.error ? 'Druhy nelze načíst' : 'Vyberte druh…'}</option>
              {birds.data?.map(bird => <option key={bird.id} value={bird.id}>{bird.nazev_cz}</option>)}
            </select>
            <button type="button" aria-label="Odebrat druh" onClick={() => { setChoose(false); setParams({}, { replace: true }) }}><X /></button>
          </div>}
          <div className="flex flex-wrap items-center gap-1">
            {!edit && <>
              {[false, true].map(camera => (
                <label key={String(camera)} className="cursor-pointer rounded-lg p-2 hover:bg-cream focus-within:ring-2" title={camera ? 'Vyfotit' : 'Přiložit fotku'}>
                  {camera ? <Camera size={20} /> : <ImagePlus size={20} />}
                  <input aria-label={camera ? 'Vyfotit' : 'Přiložit fotku'} className="sr-only" type="file"
                    accept="image/jpeg,image/png,image/webp" capture={camera ? 'environment' : undefined}
                    onChange={event => { setPhoto(event.target.files?.[0]); event.target.value = '' }} />
                </label>
              ))}
              <button type="button" className="rounded-lg p-2 hover:bg-cream" aria-label="Sdílet druh" onClick={() => setChoose(true)}><Bird size={20} /></button>
            </>}
            <textarea rows={2} className="min-w-0 flex-1 resize-none rounded-xl border border-line bg-cream px-3 py-2"
              aria-label="Zpráva" placeholder="Napsat zprávu…" value={body} maxLength={4000}
              onChange={event => { setBody(event.target.value); typing(peer) }}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  if (body.trim() || photo || (choose && species)) event.currentTarget.form?.requestSubmit()
                }
              }} />
            <button aria-label={edit ? 'Uložit změny' : 'Odeslat'} disabled={!body.trim() && !photo && !species}
              className="rounded-xl bg-pine p-3 disabled:opacity-40"><Send size={20} /></button>
          </div>
        </fieldset>
      </form>}
    </section>
  )
}
