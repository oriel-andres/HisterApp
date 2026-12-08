// Modelo de datos de HitsterApp. Todo se guarda localmente en IndexedDB.

export type Song = {
  uri: string
  title: string
  artists: string
  /** Año usado en el juego (editable por el usuario). */
  year: number
  /** Año que entregó Spotify, para saber si fue corregido. */
  spotifyYear: number
  cover?: string
  /** Veces que ha sonado en partidas (para priorizar las nuevas). */
  playCount: number
}

export type Deck = {
  id: string
  name: string
  sourcePlaylistId?: string
  createdAt: number
  /** Fechas (ISO) en que se jugó con este mazo. */
  playedOn: string[]
  songs: Song[]
}

export type TokensMode = 'real' | 'app'

export type CardWon = {
  uri: string
  title: string
  artists: string
  year: number
  how: 'inicial' | 'turno' | 'hitster'
  /** Si fue robada con Hitster: de quién era el turno. */
  fromPlayerId?: string
}

export type Player = { id: string; name: string; cards: CardWon[]; tokens: number }

export type TurnPhase = 'sonando' | 'pausa' | 'tiempo' | 'revelada'

export type Turn = {
  uri: string
  phase: TurnPhase
  remaining: number
  /** Hitster de título/autor: jugadores que dieron su respuesta, en el orden en que responden. */
  titleChallengers?: string[]
  /** Hitster de línea de tiempo: jugadores que pusieron ficha en otra posición. */
  timelineBettors?: string[]
}

export type Game = {
  id: string
  /** Primer mazo (partidas antiguas solo tienen este). */
  deckId: string
  deckIds?: string[]
  deviceId: string
  deviceName: string
  players: Player[]
  tokensMode: TokensMode
  target: number
  turnIndex: number
  usedUris: string[]
  /** Canción en juego en este turno (null = esperando "Siguiente canción"). */
  turn: Turn | null
  /** Canciones que nadie ganó. */
  unclaimed: string[]
  status: 'iniciales' | 'jugando' | 'terminada'
  /** Índice del jugador al que se le está mostrando la carta inicial. */
  initialIndex: number
  startedAt: number
  winnerId?: string
  /** Estado justo antes de confirmar el último turno, para poder deshacerlo. */
  undo?: Game
}
