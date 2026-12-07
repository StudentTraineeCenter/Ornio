import type { Uzivatel } from '../types'
import { api, clearToken, setToken } from './client'

interface TokenOdpoved {
  access_token: string
  token_type: string
}

export async function login(username: string, password: string) {
  clearToken() // starý token nesmí jít s přihlašovacím požadavkem
  const telo = new URLSearchParams({ username, password })
  const odpoved = await api<TokenOdpoved>('/auth/login', {
    method: 'POST',
    body: telo,
  })
  setToken(odpoved.access_token)
}

export const register = (data: {
  username: string
  email: string
  password: string
}) =>
  api<Uzivatel>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
  })

export const getMe = () => api<Uzivatel>('/auth/me')