import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { API_URL, getToken } from '../api/client'

export default function ChatPhoto({ path }: { path: string }) {
  return <PrivateImage path={path} alt="Fotografie v chatu" className="mb-2 h-52 w-72 max-w-full rounded-lg object-contain" />
}

export function PrivateImage({ path, alt, className }: { path: string; alt: string; className: string }) {
  const photo = useQuery({
    queryKey: ['private-image', path],
    queryFn: async ({ signal }) => {
      const response = await fetch(API_URL + path, {
        headers: { Authorization: 'Bearer ' + getToken() }, signal,
      })
      if (!response.ok) throw new Error('Fotografie není dostupná.')
      return response.blob()
    },
    staleTime: Infinity,
    gcTime: 0,
  })
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!photo.data || !image.current) return
    const url = URL.createObjectURL(photo.data)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [photo.data])
  return photo.error ? <span>{photo.error.message}</span> :
    <img ref={image} alt={alt} className={className} />
}
