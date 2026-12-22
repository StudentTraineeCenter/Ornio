import { useState } from 'react'
import { Link, NavLink, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useInbox } from '../api/chat'
import ProfilePicture from './ProfilePicture'

export default function ChatList() {
  const [query, setQuery] = useState('')
  const [params] = useSearchParams()
  const inbox = useInbox()
  const bird = params.get('druh')
  const rows = inbox.data?.filter(item => (!bird || item.friend) &&
    item.person.username.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="sticky top-0 z-10 space-y-3 border-b border-line bg-sand p-4">
        <h2 className="text-xl">{bird ? 'Vyberte příjemce' : 'Chaty'}</h2>
        <label className="flex items-center gap-2 rounded-xl border border-line bg-cream px-3 py-2">
          <Search size={16} />
          <input aria-label="Hledat chat" type="search" placeholder="Hledat chat…" value={query}
            onChange={event => setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </label>
      </div>
      {inbox.error && <p role="alert" className="p-4">{inbox.error.message}</p>}
      {inbox.isLoading && <p className="p-4">Načítám…</p>}
      {rows?.length === 0 && <p className="p-4 text-sm">{query ? 'Žádné výsledky.' :
        <Link to="/pratele/hledat">Najít přátele →</Link>}</p>}
      <div className="space-y-1 p-2">
        {rows?.map(({ person, preview, online, sent_at, unread, friend }) => (
          <NavLink key={person.id} to={'/chaty/' + person.id + (bird ? '?druh=' + encodeURIComponent(bird) : '')}
            className={({ isActive }) => 'flex items-center gap-3 rounded-xl p-3 ' + (isActive ? 'bg-cream shadow-sm' : 'hover:bg-cream')}>
            <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-pine text-lime">
              <ProfilePicture user={person} />
              {online && <span title="Online" className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-cream bg-emerald-500" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1">
                <strong className="flex-1 truncate">{person.username}</strong>
                {sent_at && <time className="text-xs text-muted">{new Date(sent_at).toLocaleString('cs', {
                  day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
                })}</time>}
              </span>
              <span className="flex items-center gap-2 text-sm">
                <span className="flex-1 truncate text-muted">{preview || (friend ? 'Začít konverzaci' : 'Archiv')}</span>
                {unread > 0 && <strong className="rounded-full bg-pine px-2 text-xs text-lime">{unread}</strong>}
              </span>
            </span>
          </NavLink>
        ))}
      </div>
    </div>
  )
}
