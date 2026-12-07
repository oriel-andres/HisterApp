import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { BingoPlayer, BingoRoom } from './bingo'

/** Sala y jugadores sincronizados en tiempo real. */
export function useBingoRoom(roomId: string | null) {
  const [room, setRoom] = useState<BingoRoom | null>(null)
  const [players, setPlayers] = useState<BingoPlayer[]>([])

  useEffect(() => {
    if (!roomId) return
    let alive = true
    const load = async () => {
      const [r, p] = await Promise.all([
        supabase.from('bingo_rooms').select('*').eq('id', roomId).single(),
        supabase.from('bingo_players').select('*').eq('room_id', roomId).order('joined_at'),
      ])
      if (!alive) return
      if (r.data) setRoom(r.data as BingoRoom)
      if (p.data) setPlayers(p.data as BingoPlayer[])
    }
    load()
    const ch = supabase
      .channel(`sala-${roomId}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bingo_rooms', filter: `id=eq.${roomId}` }, (e) => {
        if (e.new && 'id' in e.new) setRoom(e.new as BingoRoom)
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bingo_players', filter: `room_id=eq.${roomId}` }, (e) => {
        const row = e.new as BingoPlayer
        if (!row?.id) return
        setPlayers((prev) => {
          const i = prev.findIndex((x) => x.id === row.id)
          if (i < 0) return [...prev, row]
          const next = [...prev]
          next[i] = row
          return next
        })
      })
      .subscribe((status) => status === 'SUBSCRIBED' && load())
    // Al volver de segundo plano (celular bloqueado) se recarga el estado,
    // y cada 10 s como respaldo por si se pierde algún evento en tiempo real.
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    const poll = setInterval(load, 10000)
    return () => {
      alive = false
      clearInterval(poll)
      supabase.removeChannel(ch)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [roomId])

  return { room, players }
}

/** Segundos restantes hasta deadline (actualiza cada 250 ms). */
export function useCountdown(deadline: number | undefined) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!deadline) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [deadline])
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0
}
