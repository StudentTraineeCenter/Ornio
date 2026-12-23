import { useQuery } from '@tanstack/react-query'
import { useMe } from '../auth/useMe'
import { api } from './client'

export type Station = {
  id: string; name: string; description: string; email: string; website: string
  latitude: number; longitude: number; logo: string | null; cover: string | null
}
export const roles = { admin: 'Správce', researcher: 'Výzkumník', operator: 'Operátor' }
export type Member = { role: keyof typeof roles; accepted: boolean; owner: boolean }
export type Membership = Station & Member & { proposed_name: string | null; change_reason: string | null }
type Thread = { station_id: string; customer_id: string; name: string; username: string
  assigned: string | null; team: boolean; unread: number; preview: string }

export function useTeam() {
  const { data } = useMe()
  return useQuery({
    queryKey: ['team', data?.id],
    queryFn: () => api<Membership[]>('/team'),
    enabled: !!data?.profile_complete, refetchInterval: 30000,
  })
}

export function useStationInbox() {
  const { data } = useMe()
  return useQuery({
    queryKey: ['chat', 'station-inbox', data?.id],
    queryFn: () => api<Thread[]>('/station-chat'),
    enabled: !!data?.profile_complete, refetchInterval: 30000,
  })
}

export const imagePath = (s: Station, kind: 'logo' | 'cover') =>
  '/directory/' + s.id + '/images/' + kind + '?v=' + s[kind]
