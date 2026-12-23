import { Navigate, BrowserRouter, Route, Routes } from 'react-router-dom'
import RequireAuth from './auth/requirementArch'
import AppLayout from './layout/AppLayout'
import AuthPage from './pages/AuthPage'
import Prazdno from './pages/Prazdno'
import { lazy, Suspense } from 'react'
import LandingPage from './pages/LandingPage'
import PtakPage from './pages/PtakPage'

const Research = lazy(() => import('./pages/Research'))
const MapPage = lazy(() => import('./pages/MapPage'))
const Directory = lazy(() => import('./pages/Directory'))
const StationChat = lazy(() => import('./pages/StationChat'))
const StationsPage = lazy(() => import('./pages/StationsPage'))
const ChatPage = lazy(() => import('./pages/ChatPage'))
const FriendsPage = lazy(() => import('./pages/FriendsPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))
const ZapisnikPage = lazy(() => import('./pages/ZapisnikPage'))
const ZapisnikFormPage = lazy(() => import('./pages/ZapisnikFormPage'))

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<p role="status" className="p-6">Načítám…</p>}>
        <Routes>
          <Route index element={<LandingPage />} />
          <Route path="prihlaseni" element={<AuthPage mode="login" />} />
          <Route path="registrace" element={<AuthPage mode="register" />} />
          <Route path="profil" element={<ProfilePage />} />
          <Route element={<RequireAuth />}>
            <Route path="stanice-verejne/:id?" element={<Directory />} />
            <Route path="vyzkum/:station?" element={<Research />} />
            <Route path="mapa" element={<MapPage />} />
            <Route path="stanice" element={<StationsPage />} />
            <Route path="vyzkum/ochrana" element={<Navigate to="/administrace/ochrana" replace />} />
            <Route path="administrace/ochrana" element={<StationsPage admin protection />} />
            <Route path="administrace" element={<StationsPage admin />} />
          </Route>
          <Route element={<AppLayout />}>
            <Route
              path="encyklopedie"
              element={<Prazdno text="Vyberte druh v seznamu vlevo." />}
            />
            <Route path="encyklopedie/:ptakId" element={<PtakPage />} />
            <Route element={<RequireAuth />}>
              <Route path="chaty/stanice/:sid/:customer?" element={<StationChat />} />
              <Route path="chaty/:peer?" element={<ChatPage />} />
              <Route path="pratele" element={<FriendsPage />} />
              <Route path="pratele/hledat" element={<FriendsPage />} />
              <Route path="pratele/zadosti" element={<FriendsPage />} />
              <Route
                path="denik"
                element={<Prazdno text="Vyberte výlet v seznamu vlevo." />}
              />
              <Route path="denik/novy" element={<ZapisnikFormPage />} />
              <Route path="denik/:zapisnikId" element={<ZapisnikPage />} />
              <Route
                path="denik/:zapisnikId/upravit"
                element={<ZapisnikFormPage />}
              />
            </Route>
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
