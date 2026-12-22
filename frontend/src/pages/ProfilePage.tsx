import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Feather } from 'lucide-react'
import { clearToken, getToken } from '../api/client'
import { updateProfile } from '../api/profile'
import { useMe } from '../auth/useMe'
import ProfilePicture from '../components/ProfilePicture'
import { ContourLines } from '../layout/AppLayout'

const field = 'mt-1 block w-full rounded-xl border border-line bg-cream px-3 py-2 focus:ring-2 focus:ring-moss'

export default function ProfilePage() {
  const { data: user, isLoading, logoTarget } = useMe()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [remove, setRemove] = useState(false)
  const save = useMutation({
    mutationFn: updateProfile,
    onSuccess(updated) {
      qc.setQueryData(['me'], updated)
      navigate('/denik', { replace: true })
    },
  })

  if (isLoading) return <p role="status">Načítám…</p>
  if (!getToken() || !user) return <Navigate to="/prihlaseni" replace />

  return (
    <main className="ornio-terrain relative isolate flex min-h-screen items-center justify-center p-4 text-night">
      <ContourLines />
      <form className="w-full max-w-lg space-y-5 rounded-2xl border border-line bg-sand p-6 shadow-sm sm:p-8"
        onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          form.set('show_online', String(form.has('show_online')))
          save.mutate(form)
        }}>
        <Link to={logoTarget} className="flex w-fit items-center gap-2 text-xl font-semibold">
          <Feather className="size-9 rounded-xl bg-pine p-2 text-lime" /> Ornio
        </Link>
        <header>
          {!user.profile_complete && <p className="mb-1 text-sm text-muted">Krok 2 ze 2 · Profil</p>}
          <h1 className="text-3xl">{user.profile_complete ? 'Upravit profil' : 'Dokončete svůj profil'}</h1>
          <p className="mt-2 break-all text-muted">@{user.username}</p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Jméno<input className={field} name="first_name" autoComplete="given-name"
            required maxLength={100} defaultValue={user.first_name ?? ''} /></label>
          <label>Příjmení<input className={field} name="last_name" autoComplete="family-name"
            required maxLength={100} defaultValue={user.last_name ?? ''} /></label>
        </div>
        <div className="flex items-center gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-pine font-semibold text-lime">
            <ProfilePicture user={user} />
          </span>
          <label className="min-w-0">Profilová fotka (nepovinná)
            <input type="file" name="avatar" disabled={remove} accept="image/jpeg,image/png,image/webp"
              className="my-1 block w-full text-sm file:mr-2 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-cream file:p-2" />
            <span className="text-xs text-muted">JPG, PNG nebo WebP do 5 MB</span>
          </label>
        </div>
        {user.avatar_url && <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="remove_avatar" checked={remove}
            onChange={event => setRemove(event.target.checked)} /> Odebrat fotku
        </label>}
        <label className="block">O mně (nepovinné)
          <textarea className={field} name="bio" maxLength={500} rows={3} defaultValue={user.bio ?? ''} />
        </label>
        <p className="text-sm text-muted">Uživatelské jméno, fotka a text „O mně“ jsou veřejné. Jméno a příjmení uvidí i vaši přátelé. E-mail vidíte jen vy.</p>
        {save.error && <p role="alert">{save.error.message}</p>}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show_online" defaultChecked={user.show_online} />
          Ukazovat přátelům, že jsem online
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button disabled={save.isPending} className="rounded-xl bg-pine px-5 py-3 font-semibold disabled:opacity-60">
            {save.isPending ? 'Ukládám…' : user.profile_complete ? 'Uložit změny' : 'Pokračovat do deníku'}
          </button>
          {user.profile_complete ? <Link to="/denik">Zrušit</Link> :
            <button type="button" onClick={() => {
              clearToken()
              qc.clear()
              navigate('/prihlaseni', { replace: true })
            }}>Odhlásit se</button>}
        </div>
      </form>
    </main>
  )
}
