import { NavLink } from 'react-router-dom'
import { Inbox, UserSearch, Users } from 'lucide-react'
import { useMe } from '../auth/useMe'
import { useRequests } from '../api/friends'

export function FriendNav() {
  const { data: user } = useMe()
  const { data } = useRequests(!!user?.profile_complete)
  const count = data?.filter(item => item.incoming).length ?? 0
  return (
    <nav aria-label="Přátelé" className="flex flex-wrap gap-1 md:flex-col">
      {[
        { to: '/pratele', title: 'Moji přátelé', Icon: Users },
        { to: '/pratele/hledat', title: 'Najít uživatele', Icon: UserSearch },
        { to: '/pratele/zadosti', title: count ? 'Žádosti (' + count + ')' : 'Žádosti', Icon: Inbox },
      ].map(({ to, title, Icon }) => (
        <NavLink key={to} to={to} end className={({ isActive }) =>
          'flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium ' +
          (isActive ? 'top-nav-active' : 'hover:bg-cream')}>
          <Icon size={16} />{title}
        </NavLink>
      ))}
    </nav>
  )
}
