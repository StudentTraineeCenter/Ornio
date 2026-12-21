import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Feather, Moon, Sun } from 'lucide-react'
import { useMe } from '../auth/useMe'
import BirdGallery from '../components/BirdGallery'
import './LandingPage.css'

export default function LandingPage() {
  const { data: user, logoTarget } = useMe()
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  function toggleTheme() {
    document.documentElement.classList.toggle('dark', !dark)
    localStorage.setItem('ornio-theme', dark ? 'light' : 'dark')
    setDark(!dark)
  }

  return (
    <div className="landing">
      <header className="landing-nav">
        <Link to={logoTarget} className="landing-brand"><Feather aria-hidden="true" />Ornio</Link>
        <button type="button" className="landing-icon" onClick={toggleTheme}
          aria-label={dark ? 'Zapnout světlý režim' : 'Zapnout tmavý režim'}>
          {dark ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        {user ? <Link className="landing-signup" to="/denik">Můj deník</Link> : (
          <>
            <Link to="/prihlaseni">Přihlásit se</Link>
            <Link className="landing-signup" to="/registrace">Registrace</Link>
          </>
        )}
      </header>
      <main className="landing-stage">
        <div className="landing-copy">
          <p className="landing-kicker">Ornitologický deník</p>
          <h1>Ptáci na<br /><em>dosah ruky.</em></h1>
          <p className="landing-intro">Poznejte druhy, které potkáváte v přírodě. Zapisujte si výlety a vraťte se ke každému pozorování ve svém deníku.</p>
          <Link className="landing-cta" to="/encyklopedie">
            Otevřít encyklopedii <ArrowUpRight aria-hidden="true" />
          </Link>
          {!user && (
            <p className="landing-prompt">
              <Link to="/prihlaseni">Přihlašte se</Link> a použivejte Ornio na maximální potenciál
            </p>
          )}
        </div>
        <BirdGallery />
      </main>
    </div>
  )
}
