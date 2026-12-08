// Varios mazos en una partida: se juntan sus canciones (sin repetir) y el
// contador de reproducciones se actualiza en cada mazo que tenga la canción.
import type { Deck, Game, Song } from './types'

export const gameDeckIds = (g: Game) => g.deckIds ?? [g.deckId]

export function poolOf(decks: Deck[], ids: string[]): Song[] {
  const seen = new Set<string>()
  const out: Song[] = []
  for (const d of decks.filter((d) => ids.includes(d.id)))
    for (const s of d.songs)
      if (!seen.has(s.uri)) {
        seen.add(s.uri)
        out.push(s)
      }
  return out
}

export async function bumpPlayCount(decks: Deck[], ids: string[], uri: string, save: (d: Deck) => Promise<void>) {
  for (const d of decks.filter((d) => ids.includes(d.id) && d.songs.some((s) => s.uri === uri)))
    await save({ ...d, songs: d.songs.map((s) => (s.uri === uri ? { ...s, playCount: s.playCount + 1 } : s)) })
}
