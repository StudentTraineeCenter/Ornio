import { useMe } from '../auth/useMe'
import { useState, type FormEvent } from 'react'
import { ContourLines } from '../layout/AppLayout'
import { Feather } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { login, register } from '../api/auth'
import { ApiError } from '../api/client'

const pole =
  'w-full rounded-xl border border-line bg-white/70 px-3 py-2 text-base md:text-sm outline-none transition focus:border-fern focus:ring-2 focus:ring-moss/40'

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { logoTarget } = useMe()
  const jeRegistrace = mode === 'register'
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [chyba, setChyba] = useState('')
  const navigate = useNavigate()
  const qc = useQueryClient()

  const odeslat = useMutation({
    mutationFn: async () => {
      if (jeRegistrace) await register({ username, email, password })
      await login(username, password)
    },
    onSuccess: async () => {
      qc.clear()
      navigate('/denik', { replace: true })
    },
    onError: (e) => {
      if (e instanceof ApiError && e.status === 401)
        setChyba('Špatné jméno nebo heslo.')
      else if (e instanceof ApiError && e.status === 422)
        setChyba('Jméno musí mít aspoň 3 znaky a heslo aspoň 8 znaků.')
      else if (e instanceof ApiError) setChyba(e.message)
      else setChyba('Spojení se serverem se nepovedlo.')
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (jeRegistrace && password !== confirmation) {
      setChyba('Hesla se neshodují.')
      return
    }
    setChyba('')
    odeslat.mutate()
  }

  return (
    <div className="ornio-terrain relative isolate flex min-h-dvh items-center justify-center p-4">
      <ContourLines />
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-line bg-sand p-6"
      >
        <Link to={logoTarget} className="flex w-fit items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pine text-lime">
            <Feather size={20} />
          </span>
          <h1 className="text-2xl font-semibold text-night">Ornio</h1>
        </Link>
        {jeRegistrace && <p className="text-sm text-muted">Krok 1 ze 2 · Účet</p>}
        <h2 className="ornio-logo text-lg font-medium">
          {jeRegistrace ? 'Vytvořit účet' : 'Přihlášení'}
        </h2>

        <input
          className={pole}
          placeholder="Uživatelské jméno"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
        />
        {jeRegistrace && (
          <input
            type="email"
            className={pole}
            placeholder="E-mail"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        )}
        <input
          type="password"
          className={pole}
          placeholder="Heslo"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={jeRegistrace ? 'new-password' : 'current-password'}
          minLength={jeRegistrace ? 8 : undefined}
          required
        />
        {jeRegistrace && (
          <input
            type="password"
            className={pole}
            placeholder="Potvrzení hesla"
            aria-label="Potvrzení hesla"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            autoComplete="new-password"
            required
          />
        )}

        {chyba && <p role="alert" className="text-sm text-red-700">{chyba}</p>}

        <button
          type="submit"
          disabled={odeslat.isPending}
          className="w-full rounded-xl bg-pine px-4 py-2.5 text-sm font-medium text-cream transition hover:brightness-110 disabled:opacity-60"
        >
          {odeslat.isPending
            ? 'Chvilku...'
            : jeRegistrace
              ? 'Zaregistrovat se'
              : 'Přihlásit se'}
        </button>

        <p className="text-center text-sm text-muted">
          {jeRegistrace ? (
            <>
              Už máš účet?{' '}
              <Link to="/prihlaseni" className="font-semibold text-pine underline">
                Přihlásit se
              </Link>
            </>
          ) : (
            <>
              Nemáš účet?{' '}
              <Link to="/registrace" className="font-semibold text-pine underline">
                Zaregistrovat se
              </Link>
            </>
          )}
        </p>
        <p className="text-center text-sm">
          <Link to="/encyklopedie" className="text-fern underline">
            Procházet encyklopedii bez účtu
          </Link>
        </p>
      </form>
    </div>
  )
}
