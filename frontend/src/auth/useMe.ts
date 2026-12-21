import { useQuery } from '@tanstack/react-query'
import { getMe } from '../api/auth'
import { getToken } from '../api/client'

export function useMe() {
  const token = getToken()
  const query = useQuery({
    queryKey: ['me'],
    queryFn: getMe,
    enabled: !!token,
    retry: false,
  })

  const logoTarget = token && (query.data || query.isPending) ? '/denik' : '/'
  return { ...query, logoTarget }
}