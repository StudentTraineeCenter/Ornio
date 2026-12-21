import { useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { getPtak } from '../api'
import type { UUID } from '../types'

const mesice = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']

export default function PtakPage() {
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
    data.hnizdi_od_mesic <= data.hnizdi_do_mesic
      ? m >= data.hnizdi_od_mesic && m <= data.hnizdi_do_mesic
      : m >= data.hnizdi_od_mesic || m <= data.hnizdi_do_mesic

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
      </SpeciesPhoto>

      <div className="mt-6 space-y-6 border-t border-line pt-6">
        <Blok nadpis="Jak ho poznat" text={data.jak_poznat} />
        <Blok nadpis="Rozšíření" text={data.rozsireni} />
        <Blok nadpis="Potrava" text={data.potrava} />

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
const photos: Record<string, [url: string, author: string, license: string, licenseUrl: string]> = {
  'Alcedo atthis': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Alcedo_atthis_-England-8_%28cropped%29.jpg/500px-Alcedo_atthis_-England-8_%28cropped%29.jpg',
    "Tony Wood", 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0',
  ],
  'Anas platyrhynchos': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Anas_platyrhynchos_male_female_quadrat.jpg/500px-Anas_platyrhynchos_male_female_quadrat.jpg',
    "Richard Bartz", 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5',
  ],
  'Apus apus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Common_Swift_2025_07_18_02_%28cropped%29.jpg/500px-Common_Swift_2025_07_18_02_%28cropped%29.jpg',
    "Alexis Lours", 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0',
  ],
  'Ardea cinerea': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Il_pescatore_solitario.jpg/500px-Il_pescatore_solitario.jpg',
    "Giacomo Cimino (foto.giacomocimino.workers.dev · @giacomociminoph)", 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0',
  ],
  'Buteo buteo': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Common_Buzzard_by_caroline_legg_%28cropped%29.jpg/500px-Common_Buzzard_by_caroline_legg_%28cropped%29.jpg',
    "caroline legg", 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0',
  ],
  'Chroicocephalus ridibundus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Chroicocephalus_ridibundus_%28summer%29.jpg/500px-Chroicocephalus_ridibundus_%28summer%29.jpg',
    "Hans Hillewaert", 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0',
  ],
  'Ciconia ciconia': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/13/White_stork_%28Ciconia_ciconia%29_Bia%C5%82owieza.jpg/500px-White_stork_%28Ciconia_ciconia%29_Bia%C5%82owieza.jpg',
    "Charles J. Sharp", 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0',
  ],
  'Columba livia domestica': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Golab_miejski.jpg/500px-Golab_miejski.jpg',
    "Cezary Piwowarski", 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0',
  ],
  'Columba palumbus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Columba_palumbus_EM1B1397_%2827445478998%29.jpg/500px-Columba_palumbus_EM1B1397_%2827445478998%29.jpg',
    "Bengt Nyman from Vaxholm, Sweden", 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0',
  ],
  'Cuculus canorus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b9/Cuckoo_%2851169010335%29.jpg/500px-Cuckoo_%2851169010335%29.jpg',
    "Andy  Morffew from Itchen Abbas, Hampshire, UK", 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0',
  ],
  'Cygnus olor': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/CygneVaires.jpg/500px-CygneVaires.jpg',
    "Sanchezn", 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0',
  ],
  'Dendrocopos major': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/Great_spotted_woodpecker_%28Dendrocopos_major%29_male_Drenthe.jpg/500px-Great_spotted_woodpecker_%28Dendrocopos_major%29_male_Drenthe.jpg',
    "Charles J. Sharp", 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0',
  ],
  'Dryocopus martius': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/%D0%96%D0%B5%D0%BB%D0%BD%D0%B0_%28Dryocopus_martius%2C_fem%29%2C_%C2%AB%D0%93%D0%BE%D1%80%D0%BE%D0%B4%D1%81%D0%BA%D0%B0%D1%8F_%D1%88%D1%83%D0%BC%D0%B0%D1%88%D0%B5%D1%88%D0%B0%D1%8F%C2%BB.jpg/500px-%D0%96%D0%B5%D0%BB%D0%BD%D0%B0_%28Dryocopus_martius%2C_fem%29%2C_%C2%AB%D0%93%D0%BE%D1%80%D0%BE%D0%B4%D1%81%D0%BA%D0%B0%D1%8F_%D1%88%D1%83%D0%BC%D0%B0%D1%88%D0%B5%D1%88%D0%B0%D1%8F%C2%BB.jpg',
    "Dion Art", 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0',
  ],
  'Emberiza citrinella': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Goldammer_Emberiza_citrinella.jpg/500px-Goldammer_Emberiza_citrinella.jpg',
    "Andreas Trepte", 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5',
  ],
  'Erithacus rubecula': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f3/Erithacus_rubecula_with_cocked_head.jpg/500px-Erithacus_rubecula_with_cocked_head.jpg',
    "Francis C. Franklin", 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0',
  ],
  'Falco tinnunculus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Common_kestrel_falco_tinnunculus.jpg/500px-Common_kestrel_falco_tinnunculus.jpg',
    "Andreas Trepte", 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5',
  ],
  'Fringilla coelebs': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a0/Male_Chaffinch_-_Fringilla_coelebs.jpg/500px-Male_Chaffinch_-_Fringilla_coelebs.jpg',
    "caroline legg", 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0',
  ],
  'Fulica atra': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d9/Eurasian_Coot_2023_11_25_03.jpg/500px-Eurasian_Coot_2023_11_25_03.jpg',
    "Alexis Lours", 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0',
  ],
  'Haliaeetus albicilla': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/NZ7_5265_%2852812350718%29.jpg/500px-NZ7_5265_%2852812350718%29.jpg',
    "Bengt Nyman from Vaxholm, Sweden", 'CC BY-SA 2.0', 'https://creativecommons.org/licenses/by-sa/2.0',
  ],
  'Hirundo rustica': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Rauchschwalbe_Hirundo_rustica.jpg/500px-Rauchschwalbe_Hirundo_rustica.jpg',
    "Andreas Trepte", 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5',
  ],
  'Parus major': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Great_tit_%28Parus_major%29%2C_Parc_du_Rouge-Cloitre%2C_For%C3%AAt_de_Soignes%2C_Brussels_%2826194636951%29.jpg/500px-Great_tit_%28Parus_major%29%2C_Parc_du_Rouge-Cloitre%2C_For%C3%AAt_de_Soignes%2C_Brussels_%2826194636951%29.jpg',
    "Frank Vassen from Brussels, Belgium", 'CC BY 2.0', 'https://creativecommons.org/licenses/by/2.0',
  ],
  'Phalacrocorax carbo': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/2021-05-05_Phalacrocorax_carbo_carbo%2C_Killingworth_Lake%2C_Northumberland_1-1.jpg/500px-2021-05-05_Phalacrocorax_carbo_carbo%2C_Killingworth_Lake%2C_Northumberland_1-1.jpg',
    "MPF", 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0',
  ],
  'Phasianus colchicus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Phasianus_colchicus_Oulu_20200524_02.jpg/500px-Phasianus_colchicus_Oulu_20200524_02.jpg',
    "Estormiz", 'CC0', 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
  ],
  'Pica pica': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/Eurasian_magpie_2024_03_03_02.jpg/500px-Eurasian_magpie_2024_03_03_02.jpg',
    "Alexis Lours", 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0',
  ],
  'Podiceps cristatus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Podiceps_cristatus_2_-_Lake_Dulverton.jpg/500px-Podiceps_cristatus_2_-_Lake_Dulverton.jpg',
    "JJ Harrison (https://www.jjharrison.com.au/)", 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0',
  ],
  'Strix aluco': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Strix_aluco_3_%28Martin_Mecnarowski%29.jpg/500px-Strix_aluco_3_%28Martin_Mecnarowski%29.jpg',
    "Martin Mecnarowski (http://www.photomecan.eu/)", 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/',
  ],
  'Turdus merula': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Common_Blackbird.jpg/500px-Common_Blackbird.jpg',
    "Andreas Trepte", 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5',
  ],
  'Vanellus vanellus': [
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Northern-Lapwing-Vanellus-vanellus.jpg/500px-Northern-Lapwing-Vanellus-vanellus.jpg',
    "Andreas Trepte", 'CC BY-SA 2.5', 'https://creativecommons.org/licenses/by-sa/2.5',
  ],
}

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
