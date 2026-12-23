export type UUID = `${string}-${string}-${string}-${string}-${string}`

export type Viditelnost = 'soukromy' | 'pratele' | 'verejny'

// Tabulky z databaze

export interface Typ_ptaka {
  id: UUID
  nazev: string
}

export interface Ptaka {
  id: UUID
  typ_ptaka_id: UUID
  nazev_cz: string
  nazev_lat: string
  nazev_sk: string | null
  biologie: string
  status: ('Ex' | 'H' | 'NH' | 'VH' | 'T' | 'NT' | 'Z' | 'NZ' | 'I')[]
  poznavani_v_prirode: string
  rozsireni_a_biotop: string
  potrava: string
  hnizdi_od: number
  hnizdi_do: number
}

export interface Lokalita {
  id: UUID
  nazev: string
  okres: string
  gps_lat: number | null
  gps_lon: number | null
  typ_biotopu: string
}

export interface Zapisnik {
  research_excluded: boolean
  id: UUID
  user_id: UUID
  lokalita_id: UUID
  nazev: string
  cas_od: string // ISO datum a čas
  cas_do: string
  poznamky: string
  viditelnost: Viditelnost
}

export interface Spatreni {
  has_photo?: boolean
  bird_count: number | null
  id: UUID
  zapisnik_id: UUID
  ptak_id: UUID
  chovani: string
  cas_pozorovani: string
  poznamka: string
}

// Odpovedi API (data spojena pres JOIN v backend)

export interface ZapisnikSeznam extends Zapisnik {
  lokalita: Lokalita
}

export interface SpatreniSPtakem extends Spatreni {
  ptak: Ptaka
}

export interface ZapisnikDetail extends ZapisnikSeznam {
  spatreni: SpatreniSPtakem[]
}

export interface PtakaDetail extends Ptaka {
  typ_ptaka: Typ_ptaka
}

// Data odesilana z formulare

export interface SpatreniInput{
  photo?: File
  bird_count?: number | null
  id?: UUID
  chovani?: string
  ptak_id: UUID
  cas_pozorovani: string
  poznamka: string
}

export type MapPoint = { gps_lat: number; gps_lon: number; nazev: string }

export interface ZapisnikInput{
  research_excluded: boolean
  nazev: string
  lokalita_id?: UUID
  location?: MapPoint
  cas_od: string
  cas_do: string
  poznamky: string
  viditelnost: Viditelnost
  spatreni: SpatreniInput[]
}

export interface Uzivatel {
  first_name: string | null
  last_name: string | null
  bio: string | null
  avatar_url: string | null
  show_online: boolean
  profile_complete: boolean
  id: UUID
  username: string
  email: string
  created_at: string
}