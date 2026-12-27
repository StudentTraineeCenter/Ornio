import { useMe } from '../auth/useMe'
import { photos } from '../lib/birdPhotos'
import { useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { getPtak } from '../api'
import type { UUID } from '../types'

const statusLabels = {
  Ex: 'Vymizelý jako hnízdící druh déle než 30 let',
  H: 'Pravidelně hnízdící', NH: 'Nepravidelně hnízdící', VH: 'Výjimečně hnízdící',
  T: 'Pravidelně protahující', NT: 'Nepravidelně protahující',
  Z: 'Pravidelně zimující', NZ: 'Nepravidelně zimující', I: 'Druh introdukovaný v Evropě',
}

const mesice = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']

export default function PtakPage() {
  const { data: user } = useMe()
  const { ptakId } = useParams()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['ptak', ptakId],
    queryFn: () => getPtak(ptakId as UUID),
    enabled: !!ptakId,
  })

  if (isLoading) return <p className="p-6 text-muted">Načítám...</p>
  if (isError || !data)
    return <p className="p-6 text-red-700">Druh se nepodařilo načíst.</p>

  const hnizdi = (m: number) =>
    data.hnizdi_od <= data.hnizdi_do
      ? m >= data.hnizdi_od && m <= data.hnizdi_do
      : m >= data.hnizdi_od || m <= data.hnizdi_do

  return (
    <article className="mx-auto max-w-5xl p-4 md:p-8">
      <Link
        to="/encyklopedie"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-fern md:hidden"
      >
        <ArrowLeft size={16} />
        Zpět na encyklopedii
      </Link>

      <SpeciesPhoto key={data.nazev_lat} species={data.nazev_lat} name={data.nazev_cz}>
        <span className="text-xs font-semibold tracking-widest uppercase">{data.typ_ptaka.nazev}</span>
        <h2 className="mt-3 text-3xl md:text-4xl lg:text-5xl">{data.nazev_cz}</h2>
        <p className="mt-1 text-lg italic">{data.nazev_lat}</p>
        {data.nazev_sk && <p className="mt-1" lang="sk">{data.nazev_sk}</p>}
      </SpeciesPhoto>
      {user?.profile_complete && <Link className="mt-4 inline-block rounded-xl bg-pine px-4 py-2 text-sm"
        to={'/chaty?druh=' + data.id}>Sdílet v chatu</Link>}

      <div className="mt-6 space-y-6 border-t border-line pt-6">
        <Blok nadpis="Poznávání v přírodě" text={data.poznavani_v_prirode} />
        <Blok nadpis="Rozšíření a biotop" text={data.rozsireni_a_biotop} />
        {data.biologie && <Blok nadpis="Biologie" text={data.biologie} />}
        <Blok nadpis="Potrava" text={data.potrava} />

        {data.status.length > 0 && <section>
          <h3 className="mb-2 text-lg font-semibold">Status</h3>
          <ul className="flex flex-wrap gap-2">
            {data.status.map(code => <li key={code} className="rounded-lg bg-sand px-3 py-2 text-sm">
              <strong>{code}</strong> · {statusLabels[code]}
            </li>)}
          </ul>
        </section>}
        <section>
          <h3 className="mb-3 font-sans text-lg font-semibold text-night">
            Doba hnízdění
          </h3>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
            {mesice.map((nazev, i) => (
              <div
                key={nazev}
                className={`rounded-lg py-2 text-center text-xs font-medium ${
                  hnizdi(i + 1)
                    ? 'bg-fern text-cream'
                    : 'bg-sand text-muted'
                }`}
              >
                {nazev}
              </div>
            ))}
          </div>
        </section>
      </div>
      <footer className="mt-8 border-t border-line pt-4 text-sm text-muted">
        <strong>Zdroj informací o druzích</strong>
        <p>ŠŤASTNÝ, Karel a KRIŠTÍN, Anton. Ptáci Česka a Slovenska: Ottův obrazový atlas : se zvukovými záznamy. Praha: Ottovo nakladatelství, 2021. ISBN 978-80-7451-866-9.</p>
      </footer>
    </article>
  )
}

function Blok({ nadpis, text }: { nadpis: string; text: string }) {
  return (
    <section>
      <h3 className="mb-2 font-sans text-lg font-semibold text-night">{nadpis}</h3>
      <p className="leading-relaxed">{text}</p>
    </section>
  )
}
// Wikimedia Commons thumbnails, indexed by scientific name.
function SpeciesPhoto({ species, name, children }: {
  species: string
  name: string
  children: ReactNode
}) {
  const [failed, setFailed] = useState(false)
  const photo = photos[species]
  if (!photo || failed) {
    return (
      <header className="ornio-detail-header rounded-2xl p-8 text-white">
        {children}
      </header>
    )
  }

  const [url, author, license, licenseUrl] = photo
  const source = 'https://commons.wikimedia.org/wiki/File:' + url.split('/').at(-2)
  return (
    <figure>
      <header className="ornio-detail-header relative isolate overflow-hidden rounded-2xl text-white">
        <img src={url} alt="" className="absolute inset-0 -z-20 size-full scale-110 object-cover blur-xl" />
        <div className="relative -z-10 h-64 lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-[56%]">
          <img
            src={url}
            alt={name}
            onError={() => setFailed(true)}
            className="size-full object-contain lg:object-right"
          />
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-[#051f1b]/95 via-[#051f1b]/25 to-black/10 lg:bg-linear-to-r lg:via-[#051f1b]/55 lg:via-45%" />
        <div className="relative bg-[#051f1b]/60 p-6 break-words lg:flex lg:min-h-80 lg:w-[48%] lg:flex-col lg:justify-center lg:bg-transparent lg:p-8">
          {children}
        </div>
      </header>
      <figcaption className="mt-2 text-right text-xs text-muted">
        <a className="hover:underline" href={source} target="_blank" rel="noopener noreferrer">{author} · Wikimedia Commons</a>
        {' · '}
        <a className="hover:underline" href={licenseUrl || source} target="_blank" rel="noopener noreferrer">{license}</a>
      </figcaption>
    </figure>
  )
}
