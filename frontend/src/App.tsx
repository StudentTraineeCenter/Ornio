import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './auth/requirementArch'
import AppLayout from './layout/AppLayout'
import AuthPage from './pages/AuthPage'
import Prazdno from './pages/Prazdno'
import ZapisnikPage from './pages/ZapisnikPage'
import PtakPage from './pages/PtakPage'
import ZapisnikFormPage from './pages/ZapisnikFormPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="prihlaseni" element={<AuthPage mode="login" />} />
        <Route path="registrace" element={<AuthPage mode="register" />} />
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/encyklopedie" replace />} />
          <Route
            path="encyklopedie"
            element={<Prazdno text="Vyberte druh v seznamu vlevo." />}
          />
          <Route path="encyklopedie/:ptakId" element={<PtakPage />} />
          <Route element={<RequireAuth />}>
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
    </BrowserRouter>
  )
}