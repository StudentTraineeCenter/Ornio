import { useRequests } from '../api/friends'
import { useInbox, useLiveChat } from '../api/chat'
import { Users, MessagesSquare } from 'lucide-react'
import ProfilePicture from '../components/ProfilePicture'
import { BookOpen, Feather, Library, Menu, Moon, Sun, X } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, clearToken } from '../api/client'
import { useMe } from '../auth/useMe'
import { NavLink, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'

const prepinac = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive
      ? 'top-nav-active shadow-sm'
      : 'transition hover:bg-white/10'
  }`

export default function TopBar() {
  const { data: user, logoTarget } = useMe()
  useLiveChat(user?.profile_complete ? user.id : undefined)
  const inbox = useInbox()
  const unread = inbox.data?.reduce((total, item) => total + item.unread, 0) ?? 0
  const access = useQuery({
    queryKey: ['station-access', user?.id],
    queryFn: () => api<{ admin: boolean }>('/stations/access'),
    enabled: !!user?.profile_complete,
    retry: false,
  })
  const requests = useRequests(!!user?.profile_complete)
  const count = requests.data?.filter(item => item.incoming).length ?? 0
  const qc = useQueryClient()
  const navigate = useNavigate()

  function odhlasit() {
    clearToken()
    qc.clear()
    navigate('/prihlaseni')
  }

  const [otevreno, setOtevreno] = useState(false)
  const chatLink = user?.profile_complete && (
    <NavLink to="/chaty" className={prepinac} onClick={() => setOtevreno(false)}>
      <MessagesSquare size={16} /> Chaty
      {unread > 0 && <span className="rounded-full bg-lime px-2 text-xs text-[#123e33]">{unread}</span>}
    </NavLink>
  )
  const friendsLink = user?.profile_complete && (
    <NavLink to="/pratele" className={prepinac} onClick={() => setOtevreno(false)}>
      <Users size={16} /> Přátelé
      {count > 0 && <span aria-label={count + ' žádostí'} className="rounded-full bg-lime px-2 text-xs text-[#123e33]">{count}</span>}
    </NavLink>
  )
  const [tmavyRezim, setTmavyRezim] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('ornio-theme') === 'dark'
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', tmavyRezim)
    localStorage.setItem('ornio-theme', tmavyRezim ? 'dark' : 'light')
  }, [tmavyRezim])

  return (
    <header className="relative z-10 shrink-0 ornio-topbar text-white">
      <div className="flex items-center justify-between gap-1 px-2 py-3 md:px-6">
        <NavLink to={logoTarget} onClick={() => setOtevreno(false)} className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[#d1eee3]">
            <Feather size={20} />
          </span>
          <span className="ornio-logo text-2xl font-semibold text-white">Ornio</span>
        </NavLink>

        <nav className="hidden items-center gap-1 rounded-xl bg-night/5 p-1 md:flex">
          <NavLink to="/denik" className={prepinac}>
            <BookOpen size={16} />
            Deník
          </NavLink>
          <NavLink to="/encyklopedie" className={prepinac}>
            <Library size={16} />
            Encyklopedie
          </NavLink>
          {friendsLink}{chatLink}
        </nav>

        <div className="flex items-center gap-1">
          <button
            type="button"
            className="rounded-lg p-2 transition hover:bg-white/10"
            aria-label={tmavyRezim ? 'Přepnout na světlý režim' : 'Přepnout na tmavý režim'}
            aria-pressed={tmavyRezim}
            onClick={() => setTmavyRezim((aktualni) => !aktualni)}
          >
            {tmavyRezim ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="rounded-lg p-2 transition hover:bg-white/10 md:hidden"
            aria-label={otevreno ? 'Zavřít menu' : 'Otevřít menu'}
            aria-expanded={otevreno}
            onClick={() => setOtevreno((aktualni) => !aktualni)}
          >
            {otevreno ? <X size={20} /> : <Menu size={20} />}
          </button>
          {user ? (
            <details
              className="relative"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.open = false
                  event.currentTarget.querySelector('summary')?.focus()
                }
              }}
            >
              <summary
                aria-label={`Profil: ${user.username}`}
                className="grid size-9 cursor-pointer list-none place-items-center rounded-full bg-[#deebdc] text-sm font-semibold text-[#123e33]"
              >
                <ProfilePicture user={user} />
              </summary>
              <div className="absolute right-0 top-full mt-2 w-52 rounded-xl border border-line bg-cream p-3 text-sm text-night shadow-lg">
                <p className="truncate border-b border-line pb-2 font-semibold">{user.username}</p>
                <NavLink to="/profil" className="mt-2 block rounded-lg p-2 hover:bg-sand">Upravit profil</NavLink>
                {user.profile_complete && access.data && <NavLink to="/stanice" className="block rounded-lg p-2 hover:bg-sand">Stanice</NavLink>}
                {access.data?.admin && <NavLink to="/administrace" className="block rounded-lg p-2 hover:bg-sand">Administrace</NavLink>}
                <button type="button" className="mt-2 w-full rounded-lg p-2 text-left hover:bg-sand" onClick={odhlasit}>
                  Odhlásit
                </button>
              </div>
            </details>
          ) : (
            <NavLink to="/prihlaseni" className="rounded-lg px-2 py-2 text-sm hover:bg-white/10">
              Přihlásit se
            </NavLink>
          )}
        </div>
      </div>

      {otevreno && (
        <nav className="border-t border-line px-4 py-3 md:hidden">
          <div className="grid gap-1 rounded-xl bg-night/5 p-1">
            <NavLink to="/denik" className={prepinac} onClick={() => setOtevreno(false)}>
              <BookOpen size={16} />
              Deník
            </NavLink>
            <NavLink
              to="/encyklopedie"
              className={prepinac}
              onClick={() => setOtevreno(false)}
            >
              <Library size={16} />
              Encyklopedie
            </NavLink>
            {friendsLink}{chatLink}
          </div>
        </nav>
      )}
    </header>
  )
}
