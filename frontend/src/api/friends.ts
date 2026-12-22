import { useQuery } from '@tanstack/react-query'
import { api } from './client'
import type { Uzivatel } from '../types'

export type Person = Pick<Uzivatel, 'id' | 'username' | 'avatar_url' | 'bio'>
export type Friend = Person & Pick<Uzivatel, 'first_name' | 'last_name'>
export type Invitation = { id: string; incoming: boolean; person: Person }

export function useRequests(enabled = true) {
  return useQuery({
    queryKey: ['friends', 'requests'],
    queryFn: () => api<Invitation[]>('/friends/requests'),
    enabled,
    refetchInterval: 60000,
  })
}

export const listFriends = () => api<Friend[]>('/friends')
export const searchUsers = (q: string) => api<Person[]>('/users/search?q=' + encodeURIComponent(q))

export type Action = 'send' | 'accept' | 'reject' | 'cancel' | 'remove'

export function changeFriendship({ action, id }: { action: Action; id: string }) {
  const requests = '/friends/requests'
  if (action === 'send') {
    return api(requests, { method: 'POST', body: JSON.stringify({ user_id: id }) })
  }
  if (action === 'remove') return api('/friends/' + id, { method: 'DELETE' })
  if (action === 'cancel') return api(requests + '/' + id, { method: 'DELETE' })
  return api(requests + '/' + id + '/' + action, { method: 'POST' })
}
