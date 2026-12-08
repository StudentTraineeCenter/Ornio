<<<<<<< HEAD
import { api } from './client'
import type {
  Lokalita,
  Ptaka,
  PtakaDetail,
  SpatreniInput,
  UUID,
  ZapisnikDetail,
  ZapisnikInput,
  ZapisnikSeznam,
} from '../types'

export function getZapisniky(): Promise<ZapisnikSeznam[]> {
  return api<ZapisnikSeznam[]>('/zapisniky')
}

export function getZapisnik(id: UUID): Promise<ZapisnikDetail> {
  return api<ZapisnikDetail>(`/zapisniky/${id}`)
}

export function getPtaky(q = ''): Promise<Ptaka[]> {
  const params = new URLSearchParams({ q })
  return api<Ptaka[]>(`/ptaky?${params}`)
}

export function getPtak(id: UUID): Promise<PtakaDetail> {
  return api<PtakaDetail>(`/ptaky/${id}`)
}

export function getHnizdiciPtak(
  mesic = new Date().getMonth() + 1,
): Promise<Ptaka[]> {
  const params = new URLSearchParams({ mesic: String(mesic) })
  return api<Ptaka[]>(`/ptaky/hnizdici?${params}`)
}

export function getLokality(): Promise<Lokalita[]> {
  return api<Lokalita[]>('/lokality')
}

export function addSpatreni(
  zapisnikId: UUID,
  input: SpatreniInput,
): Promise<ZapisnikDetail> {
  return api<ZapisnikDetail>(`/zapisniky/${zapisnikId}/spatreni`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function createZapisnik(input: ZapisnikInput): Promise<ZapisnikDetail> {
  return api<ZapisnikDetail>('/zapisniky', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateZapisnik(
  id: UUID,
  input: ZapisnikInput,
): Promise<ZapisnikDetail> {
  return api<ZapisnikDetail>(`/zapisniky/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function deleteZapisnik(id: UUID): Promise<void> {
  return api<void>(`/zapisniky/${id}`, { method: 'DELETE' })
}
=======
import { ptaky, lokality, spatreni, typyPtaku, zapisniky, USER_ID } from '../mocks/data'

import type {
  Ptaka,
  PtakaDetail,
  UUID,
  ZapisnikDetail,
  ZapisnikSeznam,
  Lokalita,
  Zapisnik,
  ZapisnikInput,
  SpatreniInput,
} from '../types'

// Simulace zpoždění sítě, ať vidíme načítání
const latency = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms))

export async function getZapisniky(): Promise<ZapisnikSeznam[]> {
  await latency()
  return zapisniky
    .map((z) => ({
      ...z,
      lokalita: lokality.find((l) => l.id === z.lokalita_id)!,
    }))
    .sort((a, b) => b.cas_od.localeCompare(a.cas_od))
}

export async function getZapisnik(id: UUID): Promise<ZapisnikDetail> {
  await latency()
  const zapisnik = zapisniky.find((z) => z.id === id)
  if (!zapisnik) throw new Error('Výlet nenalezen')

  return {
    ...zapisnik,
    lokalita: lokality.find((l) => l.id === zapisnik.lokalita_id)!,
    spatreni: spatreni
      .filter((s) => s.zapisnik_id === id)
      .sort((a, b) => a.cas_pozorovani.localeCompare(b.cas_pozorovani))
      .map((s) => ({ ...s, ptak: ptaky.find((ptak) => ptak.id === s.ptak_id)! })),
  }
}

export async function getPtaky(q = ''): Promise<Ptaka[]> {
  await latency(150)
  const hledane = q.trim().toLowerCase()
  return ptaky.filter(
    (ptak) =>
      ptak.nazev_cz.toLowerCase().includes(hledane) ||
      ptak.nazev_lat.toLowerCase().includes(hledane),
  )
}

export async function getPtak(id: UUID): Promise<PtakaDetail> {
  await latency()
  const ptak = ptaky.find((item) => item.id === id)
  if (!ptak) throw new Error('Pták nenalezen')

  return {
    ...ptak,
    typ_ptaka: typyPtaku.find((t) => t.id === ptak.typ_ptaka_id)!,
  }
}

export async function getHnizdiciPtak(mesic = new Date().getMonth() + 1,): Promise<Ptaka[]> {
  await latency(150)
  return ptaky.filter((ptak) =>
    ptak.hnizdi_od_mesic <= ptak.hnizdi_do_mesic
      ? mesic >= ptak.hnizdi_od_mesic && mesic <= ptak.hnizdi_do_mesic
      : mesic >= ptak.hnizdi_od_mesic || mesic <= ptak.hnizdi_do_mesic,
  )
}

export async function getLokality(): Promise<Lokalita[]>{
  await latency(100)
  return lokality
}

function ulozSpatreni(zapisnik_id: UUID, radky: SpatreniInput[]) {
  for (let i = spatreni.length - 1; i >= 0; i--) {
    if (spatreni[i].zapisnik_id === zapisnik_id) {
      spatreni.splice(i, 1)
    }
  }

  radky.forEach((r) => {
    spatreni.push({ id: crypto.randomUUID(), zapisnik_id, chovani: '', ...r })
  })
}

export async function addSpatreni(
  zapisnik_id: UUID,
  input: SpatreniInput,
): Promise<ZapisnikDetail> {
  await latency()
  if (!zapisniky.some((z) => z.id === zapisnik_id)) {
    throw new Error('Výlet nenalezen')
  }
  spatreni.push({ id: crypto.randomUUID(), zapisnik_id, chovani: '', ...input })
  return getZapisnik(zapisnik_id)
}

export async function createZapisnik(input: ZapisnikInput): Promise<ZapisnikDetail> {
  await latency()
  const { spatreni: radky, ...data } = input
  const novy: Zapisnik = { id: crypto.randomUUID(), user_id: USER_ID, ...data }
  zapisniky.push(novy)
  ulozSpatreni(novy.id, radky)
  return getZapisnik(novy.id)
}

export async function updateZapisnik(
  id: UUID,
  input: ZapisnikInput,
): Promise<ZapisnikDetail> {
  await latency()
  const zapisnik = zapisniky.find((z) => z.id === id)
  if(!zapisnik) throw new Error('Výlet nenalezen')
  const { spatreni: radky, ...data } = input
  Object.assign(zapisnik, data)
  ulozSpatreni(id, radky)
  return getZapisnik(id)
}

export async function deleteZapisnik(id: UUID): Promise<void> {
  await latency()
  const index = zapisniky.findIndex((z) => z.id === id)
  if (index === -1) throw new Error('Výlet nenalezen')
  zapisniky.splice(index, 1)
  ulozSpatreni(id, [])
}
>>>>>>> origin/master
