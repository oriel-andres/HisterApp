// Lógica pura del juego (sin React ni Spotify), fácil de probar y de extender.
import type { CardWon, Deck, Game, Player, Song, TokensMode } from './types'

export const LIMITE_SEGUNDOS = 120
export const FICHAS_INICIALES = 2

export const uid = () => crypto.randomUUID()

/** Peso de sorteo: las canciones que nunca han sonado salen con más probabilidad. */
export function weightOf(playCount: number) {
  if (playCount === 0) return 4
  if (playCount === 1) return 2
  return 1
}

/** Sorteo ponderado entre las canciones que aún no salen en esta partida. */
export function pickSong(songs: Song[], used: string[]): Song | null {
  const usedSet = new Set(used)
  const pool = songs.filter((s) => !usedSet.has(s.uri))
  if (!pool.length) return null
  const total = pool.reduce((acc, s) => acc + weightOf(s.playCount), 0)
  let r = Math.random() * total
  for (const s of pool) {
    r -= weightOf(s.playCount)
    if (r < 0) return s
  }
  return pool[pool.length - 1]
}

export const toCard = (s: Song, how: CardWon['how'], fromPlayerId?: string): CardWon => ({
  uri: s.uri,
  title: s.title,
  artists: s.artists,
  year: s.year,
  how,
  fromPlayerId,
})

export function createGame(opts: {
  deck: Deck
  names: string[]
  tokensMode: TokensMode
  target: number
  deviceId: string
  deviceName: string
}): Game {
  // Carta inicial: solo un año al azar dentro del rango de años del mazo (sin canción).
  const years = opts.deck.songs.map((s) => s.year).filter((y) => y > 0)
  const min = years.length ? Math.min(...years) : 1960
  const max = years.length ? Math.max(...years) : 2020
  const taken = new Set<number>()
  const players: Player[] = opts.names.map((name) => {
    let year = 0
    for (let i = 0; i < 20; i++) {
      year = min + Math.floor(Math.random() * (max - min + 1))
      if (!taken.has(year)) break
    }
    taken.add(year)
    const id = uid()
    const card: CardWon = { uri: `inicial:${id}`, title: 'Año inicial', artists: '', year, how: 'inicial' }
    return { id, name, cards: [card], tokens: FICHAS_INICIALES }
  })
  return {
    id: uid(),
    deckId: opts.deck.id,
    deviceId: opts.deviceId,
    deviceName: opts.deviceName,
    players,
    tokensMode: opts.tokensMode,
    target: opts.target,
    turnIndex: 0,
    usedUris: [],
    turn: null,
    unclaimed: [],
    status: 'iniciales',
    initialIndex: 0,
    startedAt: Date.now(),
  }
}

export type TurnOutcome = {
  /** Quién se queda con la carta (línea de tiempo). null = nadie. */
  cardWinnerId: string | null
  /** Quién acertó título y autor. null = nadie. */
  titleWinnerId: string | null
  titleChallengers: string[]
  timelineBettors: string[]
}

/**
 * Cierra el turno. Fichas (solo modo "en la app"):
 * - Título/autor: responden en orden (jugador de turno, luego retadores en el orden
 *   marcado) y la ronda se corta en el primero que acierta. Quien acierta gana 1;
 *   los retadores que respondieron antes y fallaron pierden su ficha; los que no
 *   alcanzaron a responder la recuperan (sin cambio).
 * - Línea de tiempo: todo el que puso ficha la pierde, gane o no la carta.
 */
export function resolveTurn(game: Game, song: Song, o: TurnOutcome): Game {
  const turnPlayer = game.players[game.turnIndex]
  const app = game.tokensMode === 'app'
  const answerOrder = [turnPlayer.id, ...o.titleChallengers]
  // Si nadie acertó, todos respondieron y fallaron.
  const winnerPos = o.titleWinnerId ? answerOrder.indexOf(o.titleWinnerId) : answerOrder.length
  const players = game.players.map((p) => {
    let cards = p.cards
    let tokens = p.tokens
    if (p.id === o.cardWinnerId) {
      const how = p.id === turnPlayer.id ? 'turno' : 'hitster'
      cards = [...cards, toCard(song, how, how === 'hitster' ? turnPlayer.id : undefined)]
    }
    if (app) {
      if (p.id === turnPlayer.id && o.titleWinnerId === p.id) tokens += 1
      const pos = o.titleChallengers.includes(p.id) ? answerOrder.indexOf(p.id) : -1
      if (pos > 0) tokens += pos === winnerPos ? 1 : pos < winnerPos ? -1 : 0
      if (o.timelineBettors.includes(p.id)) tokens -= 1
    }
    return { ...p, cards, tokens: Math.max(0, tokens) }
  })
  const winner = players.find((p) => p.cards.length >= game.target)
  return {
    ...game,
    players,
    unclaimed: o.cardWinnerId ? game.unclaimed : [...game.unclaimed, song.uri],
    turn: null,
    turnIndex: winner ? game.turnIndex : (game.turnIndex + 1) % players.length,
    status: winner ? 'terminada' : 'jugando',
    winnerId: winner?.id,
  }
}
