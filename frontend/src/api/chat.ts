import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, API_URL, getToken } from './client'
import { useMe } from '../auth/useMe'
import type { Person } from './friends'

export type Thread = {
  person: Person
  friend: boolean
  online: boolean
  unread: number
  preview: string
  sent_at: string | null
}

export type Message = {
  id: number
  mine: boolean
  body: string
  photo: boolean
  edited: boolean
  sent_at: string
  species: string | null
  bird_id: string | null
}

export type History = { messages: Message[]; more: boolean; read: number; friend: boolean }

export function useInbox() {
  const { data: user } = useMe()
  return useQuery({
    queryKey: ['chat', 'inbox', user?.id],
    queryFn: () => api<Thread[]>('/chat'),
    enabled: !!user?.profile_complete,
    refetchInterval: 30000,
  })
}

let socket: WebSocket | undefined
let lastTyping = 0

export function typing(peer: string) {
  if (socket?.readyState === WebSocket.OPEN && Date.now() - lastTyping > 1500) {
    socket.send(peer)
    lastTyping = Date.now()
  }
}

export function useLiveChat(user?: string) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!user) return
    let stopped = false
    let retry = 1000
    let timer: number
    const url = new URL(API_URL + '/chat/live', location.origin)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    function connect() {
      const token = getToken()
      if (!token || stopped) return
      const ws = new WebSocket(url)
      socket = ws
      ws.onopen = () => ws.send(token)
      ws.onmessage = event => {
        if (stopped) return
        retry = 1000
        const data = JSON.parse(event.data)
        if (data.event === 'refresh') void qc.invalidateQueries({ queryKey: ['chat'] })
        if (data.event === 'typing') window.dispatchEvent(new CustomEvent('ornio-typing', { detail: data.peer }))
      }
      ws.onclose = event => {
        if (stopped) return
        if (event.code === 4401) {
          void qc.invalidateQueries({ queryKey: ['me'] })
          return
        }
        timer = window.setTimeout(connect, retry)
        retry = Math.min(30000, retry * 2)
      }
    }
    connect()
    const pulse = window.setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) socket.send('ping')
    }, 25000)
    return () => {
      stopped = true
      clearTimeout(timer)
      clearInterval(pulse)
      socket?.close()
      socket = undefined
    }
  }, [qc, user])
}
