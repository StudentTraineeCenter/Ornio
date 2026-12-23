import { useRequests } from '../api/friends'
import { useInbox, useLiveChat } from '../api/chat'
import { useStationInbox, useTeam } from '../api/team'
import { Users, MessagesSquare, Landmark, UserRoundPen, ShieldCheck, LogOut, ChevronRight } from 'lucide-react'
import ProfilePicture from '../components/ProfilePicture'
import { BookOpen, Feather, Library, Map, Menu, Moon, Sun, X } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, clearToken } from '../api/client'
import { useMe } from '../auth/useMe'
import { NavLink, useMatch, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'

const profileAction = ({ isActive }: { isActive: boolean }) =>
  'flex min-h-12 items-center gap-3 rounded-xl border px-3 font-semibold transition focus-visible:outline-2 focus-visible:outline-fern ' +
  (isActive ? 'border-fern bg-fern/15' : 'border-line bg-sand hover:border-fern hover:bg-fern/10')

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
  const stations = useStationInbox()
  const invites = useTeam().data?.filter(item => !item.accepted).length ?? 0
  const unread = [...(inbox.data ?? []), ...(stations.data ?? [])].reduce((total, item) => total + item.unread, 0)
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
  const myStations = useMatch('/stanice')
  const directoryLink = <NavLink to="/stanice-verejne" className={({ isActive }) => prepinac({ isActive: isActive || !!myStations })} onClick={() => setOtevreno(false)}>
    <Landmark size={16} /> Stanice {invites > 0 && <span>({invites})</span>}
  </NavLink>
  const mapLink = (
    <NavLink to="/mapa" className={prepinac} onClick={() => setOtevreno(false)}>
      <Map size={16} /> Mapa
    </NavLink>
  )
  const chatLink = (
    <NavLink to="/chaty" className={prepinac} onClick={() => setOtevreno(false)}>
      <MessagesSquare size={16} /> Chaty
      {unread > 0 && <span className="rounded-full bg-lime px-2 text-xs text-[color:var(--nav-ink,#123e33)]">{unread}</span>}
    </NavLink>
  )
  const friendsLink = (
    <NavLink to="/pratele" className={prepinac} onClick={() => setOtevreno(false)}>
      <Users size={16} /> Přátelé
      {count > 0 && <span aria-label={count + ' žádostí'} className="rounded-full bg-lime px-2 text-xs text-[color:var(--nav-ink,#123e33)]">{count}</span>}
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
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-[color:var(--nav-icon,#d1eee3)]">
            <Feather size={20} />
          </span>
          <span className="ornio-logo text-2xl font-semibold text-white">Ornio</span>
        </NavLink>

        <nav className="hidden items-center gap-1 rounded-xl bg-night/5 p-1 lg:flex">
          <NavLink to="/encyklopedie" className={prepinac}>
            <Library size={16} />
            Encyklopedie
          </NavLink>
          <NavLink to="/denik" className={prepinac}>
            <BookOpen size={16} />
            Deník
          </NavLink>
          {mapLink}{friendsLink}{chatLink}{directoryLink}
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
            className="rounded-lg p-2 transition hover:bg-white/10 lg:hidden"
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
                className="grid size-9 cursor-pointer list-none place-items-center rounded-full bg-[var(--nav-badge,#deebdc)] text-sm font-semibold text-[color:var(--nav-ink,#123e33)]"
              >
                <ProfilePicture user={user} />
              </summary>
              <div
                className="absolute right-0 top-full mt-3 w-72 max-w-[calc(100vw-1rem)] rounded-2xl border border-line bg-cream p-3 text-sm text-night shadow-xl"
                onClick={event => {
                  if (event.target instanceof Element && event.target.closest('a,button')) {
                    const menu = event.currentTarget.closest('details')
                    if (menu) menu.open = false
                    setOtevreno(false)
                  }
                }}
              >
                <div className="mb-3 flex items-center gap-3 px-1 pt-1">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-pine font-semibold text-lime">
                    <ProfilePicture user={user} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-muted">Přihlášený účet</p>
                    <p className="truncate text-base font-semibold">{user.username}</p>
                  </div>
                </div>
                <nav aria-label="Nabídka profilu" className="grid gap-2">
                  <NavLink to="/profil" className={profileAction}>
                    <UserRoundPen size={19} className="text-fern" />Upravit profil
                    <ChevronRight className="ml-auto text-muted" size={16} />
                  </NavLink>
                  {user.profile_complete && access.data && (
                    <NavLink to="/stanice" className={profileAction}>
                      <Landmark size={19} className="text-fern" />Moje stanice
                      {invites > 0 && <span className="rounded-full bg-pine px-2 text-xs text-lime">{invites}</span>}
                      <ChevronRight className="ml-auto text-muted" size={16} />
                    </NavLink>
                  )}
                  {access.data?.admin && (
                    <NavLink to="/administrace" className={profileAction}>
                      <ShieldCheck size={19} className="text-fern" />Administrace
                      <ChevronRight className="ml-auto text-muted" size={16} />
                    </NavLink>
                  )}
                </nav>
                <div className="mt-3 border-t border-line pt-2">
                  <button type="button" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-semibold hover:bg-rose-500/10 focus-visible:outline-2" onClick={odhlasit}>
                    <LogOut size={19} className="text-rose-500" />Odhlásit se
                  </button>
                </div>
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
        <nav className="border-t border-line px-4 py-3 lg:hidden">
          <div className="grid gap-1 rounded-xl bg-night/5 p-1">
            <NavLink
              to="/encyklopedie"
              className={prepinac}
              onClick={() => setOtevreno(false)}
            >
              <Library size={16} />
              Encyklopedie
            </NavLink>
            <NavLink to="/denik" className={prepinac} onClick={() => setOtevreno(false)}>
              <BookOpen size={16} />
              Deník
            </NavLink>
            {mapLink}{friendsLink}{chatLink}{directoryLink}
          </div>
        </nav>
      )}
    </header>
  )
}
