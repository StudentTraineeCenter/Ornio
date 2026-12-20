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

      <header className="ornio-detail-header relative flex min-h-52 flex-col justify-center overflow-hidden rounded-2xl bg-linear-to-r from-[#0d332b] via-[#365644] to-[#a1af87] p-6 md:p-8">
        {data.nazev_lat === 'Alcedo atthis' && (
          <svg viewBox="0 0 300 180" aria-hidden="true" className="absolute right-0 bottom-0 h-32 md:h-40 lg:h-52"><path stroke="#574833" strokeWidth="9" d="M75 186L300 130"/>
            <path fill="#154e59" d="M126 84L246 151L165 127Z"/>
            <path fill="#cf6425" d="M105 63Q81 122 163 139L196 126L141 52Z"/>
            <path fill="#087e89" d="M97 60Q99 9 149 36Q165 43 170 73L218 143L149 108Z"/>
            <path fill="#19b3c0" d="M137 69Q165 50 196 104L226 143Z"/>
            <path fill="#14536a" d="M139 77Q168 61 184 96L214 139Q129 119 139 77"/>
            <path fill="#fdf1cf" d="M97 65L144 57L105 95ZM140 60L164 48L169 61Z"/>
            <path fill="#d77932" d="M105 53L147 49L133 66Z"/>
            <path fill="#142e35" d="M22 69L119 51L117 62Z"/>
            <circle cx="115" cy="52" r="7" fill="#10232a"/>
            <circle cx="113" cy="50" r="2" fill="white"/>
            <path stroke="#e87338" strokeWidth="4" d="M149 133L145 158L135 162M163 134L163 155L153 158"/>
            <path stroke="#52c6cf" strokeWidth="3" strokeDasharray="3 5" fill="none" d="M106 42Q131 27 151 47M143 83L171 91M149 95L182 106"/>
            </svg>
        )}
        <div className={data.nazev_lat === 'Alcedo atthis' ? 'relative pb-28 md:mr-52 md:pb-0 lg:mr-72' : 'relative max-w-[70%]'}>
          <span className="text-xs font-semibold tracking-widest uppercase">{data.typ_ptaka.nazev}</span>
          <h2 className="mt-3 text-3xl md:text-4xl lg:text-5xl">{data.nazev_cz}</h2>
          <p className="mt-1 text-lg italic">{data.nazev_lat}</p>
        </div>
      </header>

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