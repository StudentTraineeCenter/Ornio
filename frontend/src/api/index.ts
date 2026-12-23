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

function saveWithPhotos(path: string, method: 'PUT' | 'POST', input: SpatreniInput | ZapisnikInput) {
  const rows = 'spatreni' in input ? input.spatreni : [input]
  if (!rows.some(row => row.photo)) {
    return api<ZapisnikDetail>(path, { method, body: JSON.stringify(input) })
  }
  const body = new FormData()
  body.set('payload', JSON.stringify(input, (key, value) => key === 'photo' ? undefined : value))
  rows.forEach((row, i) => {
    if (row.photo) {
      body.append('positions', String(i))
      body.append('photos', row.photo)
    }
  })
  return api<ZapisnikDetail>(path + '/with-photos', { method, body })
}

export function addSpatreni(
  zapisnikId: UUID,
  input: SpatreniInput,
): Promise<ZapisnikDetail> {
  return saveWithPhotos(`/zapisniky/${zapisnikId}/spatreni`, 'POST', input)
}

export function deleteSpatreni(
  zapisnikId: UUID,
  spatreniId: UUID,
): Promise<void> {
  return api<void>(`/zapisniky/${zapisnikId}/spatreni/${spatreniId}`, {
    method: 'DELETE',
  })
}

export function createZapisnik(input: ZapisnikInput): Promise<ZapisnikDetail> {
  return saveWithPhotos('/zapisniky', 'POST', input)
}

export function updateZapisnik(
  id: UUID,
  input: ZapisnikInput,
): Promise<ZapisnikDetail> {
  return saveWithPhotos(`/zapisniky/${id}`, 'PUT', input)
}

export function deleteZapisnik(id: UUID): Promise<void> {
  return api<void>(`/zapisniky/${id}`, { method: 'DELETE' })
}
