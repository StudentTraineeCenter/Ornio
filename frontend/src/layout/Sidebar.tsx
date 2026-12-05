import { Plus } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { clearToken } from '../api/client'
import { useMe } from '../auth/useMe'
import DruhSearch from '../components/DruhSearch'
import HnizdiciWidget from '../components/HnizdiciWidget'
import ZapisnikList from '../components/ZapisnikList'

export default function Sidebar() {
  const { pathname } = useLocation()
  const jeEncyklopedie = pathname.startsWith('/encyklopedie')
  const { data: user } = useMe()
  const qc = useQueryClient()
  const navigate = useNavigate()

  const odhlasit = () => {
    clearToken()
    qc.clear()
    navigate('/prihlaseni')
  }

  return (
    <>
      {jeEncyklopedie ? (
        <div className="flex-1 overflow-y-auto">
          <DruhSearch />
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto">
            <div className="p-3 pb-0">
              <Link
                to="/denik/novy"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-pine px-3 py-2.5 text-sm font-medium text-cream transition hover:bg-night"
              >
                <Plus size={16} />
                Nový výlet
              </Link>
            </div>
            <ZapisnikList />
          </div>
          <HnizdiciWidget />
        </>
      )}
      <div className="flex items-center justify-between border-t border-line p-3 text-sm">
        {user ? (
          <>
            <span className="truncate font-medium">{user.username}</span>
            <button onClick={odhlasit} className="text-fern hover:underline">
              Odhlásit
            </button>
          </>
        ) : (
          <Link to="/prihlaseni" className="text-fern hover:underline">
            Přihlásit se
          </Link>
        )}
      </div>
    </>
  )
}