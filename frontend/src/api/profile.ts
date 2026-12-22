import { api } from './client'
import type { Uzivatel } from '../types'

export function updateProfile(body: FormData) {
  const avatar = body.get('avatar')
  if (avatar instanceof File && !avatar.name) body.delete('avatar')
  return api<Uzivatel>('/profiles/me', { method: 'PUT', body })
}
