import { createElement } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { getToken } from '../api/client'
import { useMe } from './useMe'

export default function RequireAuth() {
  const { data: user, isLoading } = useMe()

  if (!getToken()) {
    return createElement(Navigate, { to: '/prihlaseni', replace: true })
  }
  if (isLoading) {
    return createElement('p', { className: 'p-6 text-muted' }, 'Načítám...')
  }
  if (!user) {
    return createElement(Navigate, { to: '/prihlaseni', replace: true })
  }

  if (!user.profile_complete) {
    return createElement(Navigate, { to: '/profil', replace: true })
  }
  return createElement(Outlet)
}
