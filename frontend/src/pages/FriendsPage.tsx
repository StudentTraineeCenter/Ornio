import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { changeFriendship, listFriends, searchUsers, useRequests, type Action, type Person } from '../api/friends'
import ProfilePicture from '../components/ProfilePicture'
import { FriendNav } from '../components/FriendNav'

const labels = {
  send: 'Přidat do přátel', accept: 'Přijmout', reject: 'Odmítnout',
  cancel: 'Zrušit žádost', remove: 'Odebrat z přátel',
}

export default function FriendsPage() {
  const { pathname } = useLocation()
  return <Directory key={pathname} search={pathname.endsWith('/hledat')} inbox={pathname.endsWith('/zadosti')} />
}

function Directory({ search, inbox }: { search: boolean; inbox: boolean }) {
  const [query, setQuery] = useState('')
  const [term, setTerm] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  const qc = useQueryClient()
  const friends = useQuery({ queryKey: ['friends', 'list'], queryFn: listFriends, refetchInterval: 60000 })
  const requests = useRequests()
  const results = useQuery({
    queryKey: ['people', term],
    queryFn: () => searchUsers(term),
    enabled: search && !!term,
  })
  const change = useMutation({
    mutationFn: changeFriendship,
    onSettled: () => Promise.all(['friends', 'chat'].map(key => qc.invalidateQueries({ queryKey: [key] }))),
  })

  function card(person: Person) {
    const friend = friends.data?.find(item => item.id === person.id)
    const request = requests.data?.find(item => item.person.id === person.id)
    function button(action: Action) {
      const primary = action === 'accept' || action === 'send'
      return (
        <button disabled={change.isPending} type="button"
          className={'rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-50 ' +
            (primary ? 'bg-pine hover:brightness-110' : 'border border-line hover:bg-sand')}
          onClick={() => {
            if (action === 'remove' && !window.confirm('Odebrat uživatele ' + person.username + ' z přátel?')) return
            change.mutate({ action, id: request?.id ?? person.id })
          }}>
          {labels[action]}
        </button>
      )
    }
    return (
      <article key={person.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white/70 p-5">
        <span className="grid size-14 place-items-center rounded-full bg-pine font-semibold text-lime">
          <ProfilePicture user={person} />
        </span>
        <div className="min-w-0 flex-[1_1_12rem] break-words">
          <h3 className="text-xl">{person.username}</h3>
          {friend && <p className="text-sm text-muted">{friend.first_name} {friend.last_name}</p>}
          {person.bio && <p className="mt-1 whitespace-pre-wrap text-sm">{person.bio}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {friend && <Link className="rounded-xl bg-pine px-4 py-2 text-sm" to={'/chaty/' + person.id}>Napsat</Link>}
          {friend ? button('remove') : request?.incoming ? <>{button('accept')}{button('reject')}</>
            : request ? button('cancel') : button('send')}
        </div>
      </article>
    )
  }

  const error = friends.error ?? requests.error ?? results.error
  const loading = friends.isPending || requests.isPending ||
    (search && (term !== query.trim() || (!!term && results.isPending)))
  const people = search ? results.data : friends.data?.filter(person =>
    person.username.toLocaleLowerCase('cs').includes(query.trim().toLocaleLowerCase('cs')))
  const placeholder = search ? 'Zadejte uživatelské jméno' : 'Hledat mezi přáteli'

  return (
    <section className="mx-auto max-w-4xl space-y-5 p-4 md:p-8">
      <div className="md:hidden"><FriendNav /></div>
      <h1 className="text-3xl md:text-4xl">{search ? 'Najít uživatele' : inbox ? 'Žádosti o přátelství' : 'Moji přátelé'}</h1>
      {!inbox && <label className="flex items-center gap-3 rounded-xl border border-line bg-cream px-4 py-3 focus-within:ring-2 focus-within:ring-moss">
        <Search size={18} className="text-muted" />
        <input type="search" aria-label={placeholder} placeholder={placeholder} maxLength={50}
          className="min-w-0 flex-1 bg-transparent outline-none" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      {change.error && <p role="alert">{change.error.message}</p>}
      {change.isSuccess && <p role="status" className="text-fern">{{
        send: 'Žádost odeslána.', cancel: 'Žádost zrušena.', accept: 'Žádost přijata.',
        reject: 'Žádost odmítnuta.', remove: 'Přátelství odebráno.',
      }[change.variables.action]}</p>}
      {error ? <p role="alert">{error.message}</p> : loading ? <p role="status">Načítám…</p> :
        inbox ? [true, false].map(incoming => {
          const items = requests.data?.filter(item => item.incoming === incoming)
          return (
            <section key={String(incoming)} className="space-y-3">
              <h2 className="text-xl">{incoming ? 'Příchozí' : 'Odeslané'} ({items?.length})</h2>
              {items?.length ? items.map(item => card(item.person)) : <p className="text-muted">Žádné žádosti.</p>}
            </section>
          )
        }) : people?.length ? people.map(card) :
          <p className="text-muted">{query.trim() ? 'Nikdo nenalezen.' : search ?
            'Vyhledejte uživatele podle části jména.' : 'Zatím tu nikdo není. V části „Najít uživatele“ můžete poslat první žádost.'}</p>}
    </section>
  )
}
