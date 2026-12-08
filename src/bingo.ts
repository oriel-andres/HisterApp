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

// Palabras que no cuentan al comparar textos ("Jarabe Palo" = "Jarabe de Palo").
const STOPWORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'the', 'a', 'of', 'and', 'feat', 'ft'])
const words = (s: string) => norm(s.replace(/&/g, ' ')).split(' ').filter((w) => w && !STOPWORDS.has(w))

function levenshtein(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return d[b.length]
}

/**
 * Corrección flexible de título/artista:
 * - Se ignoran tildes, mayúsculas, signos y palabras como "de", "la", "the".
 * - Correcta si coincide o la diferencia es de pocas letras (≥ 85 % de parecido).
 * - Dudosa (decide el anfitrión) si se parece bastante (≥ 60 %) o comparte una
 *   palabra importante, o si una contiene a la otra.
 */
export function gradeText(value: string, targets: string[]): boolean | 'dudosa' {
  const v = words(value).join(' ')
  if (!v) return false
  let best = 0
  let shared = false
  for (const t of targets) {
    const tw = words(t)
    const tj = tw.join(' ')
    if (!tj) continue
    if (tj === v) return true
    best = Math.max(best, 1 - levenshtein(v, tj) / Math.max(v.length, tj.length))
    const vw = v.split(' ')
    if (tw.some((w) => w.length >= 4 && vw.includes(w)) || (v.length >= 3 && tj.includes(v)) || v.includes(tj)) shared = true
  }
  if (best >= 0.85) return true
  if (best >= 0.6 || shared) return 'dudosa'
  return false
}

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
      const targets = cat.kind === 'titulo' ? [s.title] : s.artists.split(',').concat(s.artists)
      return gradeText(value, targets)
    }
  }
}

/**
 * Sorteo equilibrado del color de la ruleta.
 * - Se descartan los colores que ya nadie puede marcar (todos tienen tachadas sus casillas de ese color).
 * - Peso = casillas libres de ese color (sumadas entre jugadores) × penalización por repetición:
 *   cada vez que un color ya salió de más respecto a lo esperado, su peso se divide (deuda: los
 *   colores que han salido poco suben). Repetir el color anterior pesa un tercio.
 * Así ningún color queda "olvidado" y no se repite tanto el mismo.
 */
export function pickColor(boards: Cell[][], history: Color[]): Color {
  const free = (c: Color) => boards.reduce((n, b) => n + b.filter((x) => x.c === c && !x.m).length, 0)
  let candidates = COLORS.filter((c) => free(c) > 0)
  if (!candidates.length) candidates = COLORS
  const expected = history.length / candidates.length
  const last = history[history.length - 1]
  const weights = candidates.map((c) => {
    const times = history.filter((h) => h === c).length
    const excess = times - expected // > 0: ha salido de más
    let w = Math.sqrt(free(c) || 1) * Math.pow(3, -excess)
    if (c === last) w /= 3
    return w
  })
  let r = Math.random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i]
    if (r <= 0) return candidates[i]
  }
  return candidates[candidates.length - 1]
}
