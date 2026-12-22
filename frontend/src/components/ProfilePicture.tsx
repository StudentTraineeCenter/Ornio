import { useState } from 'react'
import { API_URL } from '../api/client'
import type { Uzivatel } from '../types'

export default function ProfilePicture({ user }: { user: Pick<Uzivatel, 'username' | 'avatar_url'> }) {
  const [failed, setFailed] = useState<string | null>(null)
  const url = user.avatar_url
  if (!url || failed === url) return <>{user.username.slice(0, 2).toLocaleUpperCase('cs')}</>
  return (
    <img alt="" src={API_URL + url} className="size-full rounded-full object-cover"
      onError={() => setFailed(url)} />
  )
}
