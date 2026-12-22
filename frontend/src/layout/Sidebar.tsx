import ChatList from '../components/ChatList'
import { FriendNav } from '../components/FriendNav'
import { Plus } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import DruhSearch from '../components/DruhSearch'
import HnizdiciWidget from '../components/HnizdiciWidget'
import ZapisnikList from '../components/ZapisnikList'

export default function Sidebar() {
  const { pathname } = useLocation()
  const jeEncyklopedie = pathname.startsWith('/encyklopedie')
  return (
    <>
      {pathname.startsWith('/chaty') ? <ChatList /> : pathname.startsWith('/pratele') ? (
        <div className="flex-1 overflow-y-auto p-4">
          <h2 className="mb-4 text-xl">Přátelé</h2>
          <FriendNav />
        </div>
      ) : jeEncyklopedie ? (
        <div className="flex-1 overflow-y-auto">
          <DruhSearch />
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-line p-4">
              <h2 className="text-xl">Mé výlety</h2>
              <Link
                to="/denik/novy"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-pine px-3 py-2.5 text-sm font-medium text-cream transition hover:brightness-110"
              >
                <Plus size={16} />
                Nový výlet
              </Link>
            </div>
            <ZapisnikList />
          </div>
        </>
      )}
      <HnizdiciWidget />
    </>
  )
}