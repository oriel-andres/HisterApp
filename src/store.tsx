// Estado global simple con Context: mazos + partida en curso, persistidos en IndexedDB.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import * as db from './db'
import type { Deck, Game } from './types'

type Store = {
  loaded: boolean
  decks: Deck[]
  saveDeck: (deck: Deck) => Promise<void>
  deleteDeck: (id: string) => Promise<void>
  game: Game | null
  setGame: (game: Game | null) => void
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false)
  const [decks, setDecks] = useState<Deck[]>([])
  const [game, setGameState] = useState<Game | null>(null)

  useEffect(() => {
    Promise.all([db.loadDecks(), db.loadGame()]).then(([d, g]) => {
      setDecks(d)
      // Si la app se cerró con música sonando, se retoma en pausa.
      if (g?.turn?.phase === 'sonando') g = { ...g, turn: { ...g.turn, phase: 'pausa' } }
      setGameState(g)
      setLoaded(true)
    })
  }, [])

  const store: Store = {
    loaded,
    decks,
    saveDeck: async (deck) => {
      await db.saveDeck(deck)
      setDecks((prev) => [deck, ...prev.filter((d) => d.id !== deck.id)].sort((a, b) => b.createdAt - a.createdAt))
    },
    deleteDeck: async (id) => {
      await db.deleteDeck(id)
      setDecks((prev) => prev.filter((d) => d.id !== id))
    },
    game,
    setGame: (g) => {
      setGameState(g)
      db.saveGame(g)
    },
  }

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore fuera de StoreProvider')
  return s
}
