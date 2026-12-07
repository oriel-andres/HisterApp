// Reglas del modo Bingo: colores, categorías por lado y corrección de respuestas.

export type Color = 'verde' | 'morado' | 'azul' | 'rosa' | 'amarillo'
export const COLORS: Color[] = ['verde', 'morado', 'azul', 'rosa', 'amarillo']

export const COLOR_STYLE: Record<Color, { bg: string; ring: string; text: string }> = {
  verde: { bg: 'bg-emerald-500', ring: 'ring-emerald-400', text: 'text-emerald-400' },
  morado: { bg: 'bg-violet-500', ring: 'ring-violet-400', text: 'text-violet-400' },
  azul: { bg: 'bg-sky-500', ring: 'ring-sky-400', text: 'text-sky-400' },
  rosa: { bg: 'bg-pink-400', ring: 'ring-pink-300', text: 'text-pink-300' },
  amarillo: { bg: 'bg-yellow-400', ring: 'ring-yellow-300', text: 'text-yellow-300' },
}

export type Side = 'A' | 'B'
export type CategoryKind = 'duracion' | 'decada' | 'anio' | 'antes2000' | 'titulo' | 'artista'
export type Category = { kind: CategoryKind; margin?: number; label: string }

export const CATEGORIES: Record<Side, Record<Color, Category>> = {
  A: {
    verde: { kind: 'duracion', margin: 30, label: 'Duración ±30 s' },
    morado: { kind: 'decada', label: 'Década' },
    azul: { kind: 'anio', margin: 2, label: 'Año ±2' },
    rosa: { kind: 'antes2000', label: '¿Antes o después del 2000?' },
    amarillo: { kind: 'anio', margin: 4, label: 'Año ±4' },
  },
  B: {
    verde: { kind: 'titulo', label: 'Título de la canción' },
    morado: { kind: 'decada', label: 'Década' },
    azul: { kind: 'artista', label: 'Artista o grupo' },
    rosa: { kind: 'anio', margin: 0, label: 'Año exacto' },
    amarillo: { kind: 'anio', margin: 3, label: 'Año ±3' },
  },
}

export const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]
export const decadeLabel = (d: number) => (d < 2000 ? `${String(d).slice(2)}s` : `${d}s`)

export type Cell = { c: Color; m: boolean }

export type RevealSong = { title: string; artists: string; year: number; durationMs: number; cover?: string }

export type RoundState = {
  color: Color
  /** respondiendo → respuestas (se ven, sin corregir) → revelada (canción + corrección) → corregida (marcan) */
  phase: 'respondiendo' | 'respuestas' | 'revelada' | 'corregida'
  /** Fin del tiempo de respuesta (epoch ms). */
  deadline: number
  /** Solo presente al revelar. */
  song?: RevealSong
}

export type BingoRoom = {
  id: string
  code: string
  side: Side
  status: 'lobby' | 'jugando' | 'terminada'
  round_no: number
  round: RoundState | null
  winner_id: string | null
  winning_line: number[] | null
  winners: { id: string; line: number[] }[] | null
}

export type BingoPlayer = {
  id: string
  room_id: string
  name: string
  board: Cell[]
  answered_round: number
  can_mark_round: number
  last_result: { round: number; correct: boolean; marks?: number } | null
  marks_left: number
  round_marks: number[]
}

export const LINES = [
  [0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24],
  [0, 5, 10, 15, 20], [1, 6, 11, 16, 21], [2, 7, 12, 17, 22], [3, 8, 13, 18, 23], [4, 9, 14, 19, 24],
  [0, 6, 12, 18, 24], [4, 8, 12, 16, 20],
]

/** Primera línea completa del tablero, o null. */
export const findLine = (board: Cell[]) => LINES.find((l) => l.every((i) => board[i]?.m)) ?? null

/** El jugador ya terminó de marcar en esta ronda (o no tiene dónde). */
export const doneMarking = (p: BingoPlayer, roundNo: number, color: Color) =>
  p.can_mark_round !== roundNo || p.marks_left <= 0 || !p.board.some((c) => c.c === color && !c.m)

export const fmtDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`

/** Texto legible de una respuesta guardada. */
export function answerLabel(cat: Category, value: string) {
  if (cat.kind === 'duracion') return fmtDuration(parseInt(value, 10) || 0)
  if (cat.kind === 'decada') return decadeLabel(parseInt(value, 10))
  if (cat.kind === 'antes2000') return value === 'antes' ? 'Antes del 2000' : 'Desde el 2000'
  return value
}

/** Valor correcto de la categoría, para mostrar al revelar. */
export function correctLabel(cat: Category, s: RevealSong) {
  switch (cat.kind) {
    case 'duracion':
      return `${fmtDuration(s.durationMs / 1000)} (${Math.round(s.durationMs / 1000)} s)`
    case 'decada':
      return decadeLabel(Math.floor(s.year / 10) * 10)
    case 'antes2000':
      return s.year < 2000 ? 'Antes del 2000' : 'Desde el 2000'
    case 'anio':
      return String(s.year)
    case 'titulo':
      return s.title
    case 'artista':
      return s.artists
  }
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*[-(\[].*$/, '')
    .replace(/^(the|los|las|el|la)\s+/, '')
    .replace(/[^a-z0-9ñ ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Casillas que gana la respuesta: 0, 1, o 2 (duración exacta al segundo),
 * o 'dudosa' cuando el anfitrión debe decidir (solo texto).
 */
export function marksFor(cat: Category, s: RevealSong, value: string): number | 'dudosa' {
  if (cat.kind === 'duracion') {
    const diff = Math.abs(parseInt(value, 10) - Math.round(s.durationMs / 1000))
    return diff === 0 ? 2 : diff <= (cat.margin ?? 30) ? 1 : 0
  }
  const g = grade(cat, s, value)
  return g === 'dudosa' ? g : g ? 1 : 0
}

/** true / false, o 'dudosa' cuando el anfitrión debe decidir (solo texto). */
export function grade(cat: Category, s: RevealSong, value: string): boolean | 'dudosa' {
  const n = parseInt(value, 10)
  switch (cat.kind) {
    case 'duracion':
      return Math.abs(n - s.durationMs / 1000) <= (cat.margin ?? 30)
    case 'decada':
      return n === Math.floor(s.year / 10) * 10
    case 'antes2000':
      return (value === 'antes') === s.year < 2000
    case 'anio':
      return Math.abs(n - s.year) <= (cat.margin ?? 0)
    case 'titulo':
    case 'artista': {
      const v = norm(value)
      if (!v) return false
      const targets = cat.kind === 'titulo' ? [s.title] : s.artists.split(',').concat(s.artists)
      const ts = targets.map(norm).filter(Boolean)
      if (ts.includes(v)) return true
      if (ts.some((t) => (t.includes(v) && v.length >= 3) || v.includes(t))) return 'dudosa'
      return false
    }
  }
}
