import { useQuery } from '@tanstack/react-query'
import { getMe } from '../api/auth'
import { getToken } from '../api/client'

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: getMe,
    enabled: !!getToken(),
    retry: false,
  })
}