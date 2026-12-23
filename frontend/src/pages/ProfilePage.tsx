import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ChevronRight, Feather, Microscope, ShieldCheck, Trash2, Undo2 } from 'lucide-react'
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
    <main className="ornio-terrain relative isolate min-h-screen px-5 py-6 sm:px-[6%] lg:py-10 text-night">
      <ContourLines />
      <form className="w-full space-y-8"
        onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          form.set('show_online', String(form.has('show_online')))
          if (remove) form.set('remove_avatar', 'true')
          save.mutate(form)
        }}>
        <Link to={logoTarget} className="flex w-fit items-center gap-2 text-xl font-semibold">
          <Feather className="size-9 rounded-xl bg-pine p-2 text-lime" /> Ornio
        </Link>
        <header className="border-b border-line pb-6">
          {!user.profile_complete && <p className="mb-1 text-sm text-muted">Krok 2 ze 2 · Profil</p>}
          <h1 className="text-3xl sm:text-4xl">{user.profile_complete ? 'Upravit profil' : 'Dokončete svůj profil'}</h1>
          <p className="mt-2 break-all text-muted">@{user.username}</p>
        </header>
        <div className="grid gap-8 lg:grid-cols-[3fr_2fr] lg:gap-x-[5%]">
          <section className="min-w-0 space-y-5" aria-labelledby="about">
            <h2 id="about" className="text-2xl">O vás</h2>
            <div className="flex items-center gap-4">
              <span className="grid size-20 shrink-0 place-items-center rounded-full bg-pine font-semibold text-lime">
                <ProfilePicture user={remove ? { username: user.username, avatar_url: null } : user} />
              </span>
              <label className="min-w-0">Profilová fotka (nepovinná)
                <input type="file" name="avatar" disabled={remove} accept="image/jpeg,image/png,image/webp"
                  className="my-1 block w-full text-sm file:mr-2 file:cursor-pointer file:rounded-lg file:border file:border-line file:bg-cream file:p-2" />
                <span className="text-xs text-muted">JPG, PNG nebo WebP do 5 MB</span>
              </label>
            </div>
            {user.avatar_url && (
              <div className="space-y-2">
                <button type="button" disabled={save.isPending} onClick={() => setRemove(!remove)}
                  className="flex items-center gap-2 rounded-xl border border-line bg-cream px-4 py-2 text-sm font-semibold hover:border-fern">
                  {remove ? <Undo2 size={16} /> : <Trash2 size={16} />}
                  {remove ? 'Zrušit odebrání' : 'Odebrat fotku'}
                </button>
                {remove && <p role="status" className="font-medium text-fern">
                  Fotka se odebere až po uložení profilu.
                </p>}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label>Jméno<input className={field} name="first_name" autoComplete="given-name"
                required maxLength={100} defaultValue={user.first_name ?? ''} /></label>
              <label>Příjmení<input className={field} name="last_name" autoComplete="family-name"
                required maxLength={100} defaultValue={user.last_name ?? ''} /></label>
            </div>
            <label className="block">O mně (nepovinné)
              <textarea className={field} name="bio" maxLength={500} rows={5} defaultValue={user.bio ?? ''} />
            </label>
          </section>
          <section className="space-y-6 border-t border-line pt-7 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-[10%]" aria-labelledby="privacy">
            <h2 id="privacy" className="flex items-center gap-2 text-2xl text-[#a32929] [:root.dark_&]:text-[#ffa8a8]">
              <ShieldCheck className="shrink-0" aria-hidden="true" /> Soukromí a bezpečnost
            </h2>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-moss bg-sand p-4 font-semibold transition-colors hover:border-fern focus-within:ring-2 focus-within:ring-fern">
              <input className="size-5 shrink-0 accent-fern" type="checkbox" name="show_online" defaultChecked={user.show_online} />
              Ukazovat přátelům, že jsem online
            </label>
            {user.profile_complete && (
              <Link className="ornio-research-link group flex items-center gap-3 rounded-xl border border-moss p-4 font-semibold transition-colors hover:border-fern focus-visible:outline-none focus-within:ring-2 focus-within:ring-fern" to="/vyzkum">
                <Microscope size={20} className="shrink-0" aria-hidden="true" />
                Výzkum a sdílení dat
                <ChevronRight className="ml-auto size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            )}
            <p className="text-sm text-muted">Uživatelské jméno, fotka a text „O mně“ jsou veřejné. Jméno a příjmení uvidí i vaši přátelé. E-mail vidíte jen vy.</p>
          </section>
        </div>
        {save.error && <p role="alert">{save.error.message}</p>}
        <div className="flex flex-wrap items-center gap-6 border-t border-line pt-6">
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
