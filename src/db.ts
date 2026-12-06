import { openDB } from 'idb'
import type { Deck, Game } from './types'

// Dos almacenes: los mazos y un "kv" con la partida en curso.
const dbPromise = openDB('histerapp', 1, {
  upgrade(db) {
    db.createObjectStore('decks', { keyPath: 'id' })
    db.createObjectStore('kv')
  },
})

export async function loadDecks(): Promise<Deck[]> {
  const decks = await (await dbPromise).getAll('decks')
  return decks.sort((a, b) => b.createdAt - a.createdAt)
}

export const saveDeck = async (deck: Deck) => (await dbPromise).put('decks', deck)
export const deleteDeck = async (id: string) => (await dbPromise).delete('decks', id)

export const loadGame = async (): Promise<Game | null> => (await (await dbPromise).get('kv', 'game')) ?? null
export async function saveGame(game: Game | null) {
  const db = await dbPromise
  if (game) await db.put('kv', game, 'game')
  else await db.delete('kv', 'game')
}
