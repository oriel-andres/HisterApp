// Generador de mazos: arma una lista de canciones a partir de filtros usando la búsqueda de Spotify.
import * as sp from './spotify'

export type GeneratorOptions = {
  count: number
  yearFrom: number
  yearTo: number
  /** Géneros de Spotify (ej. "rock en espanol"). Vacío = cualquier género. */
  genres: string[]
  /** Texto libre adicional (artista, palabra clave). */
  keywords: string
  popularOnly: boolean
  excludeVersions: boolean
  maxPerArtist: number
}

/** Géneros sugeridos (nombres tal como los usa Spotify, sin tildes ni ñ). */
export const GENRE_SUGGESTIONS = [
  'rock en espanol',
  'latin rock',
  'latin pop',
  'latin alternative',
  'cumbia',
  'salsa',
  'merengue',
  'bachata',
  'reggaeton',
  'latin hip hop',
  'bolero',
  'nueva cancion',
  'rock',
  'classic rock',
  'pop',
  'dance pop',
  'disco',
  'new wave',
  'synthpop',
  'soul',
  'funk',
  'hip hop',
  'grunge',
  'britpop',
  'hard rock',
  'metal',
  'country',
  'r&b',
]

// Versiones que suelen arruinar el juego (año equivocado o grabación poco reconocible).
const VERSION_RE = /\b(live|en vivo|ao vivo|en directo|karaoke|instrumental|acoustic|ac[uú]stic[oa]|demo|cover|tribute|re-?recorded)\b/i

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*[-(\[].*$/, '') // quita "- Remastered 2011", "(feat. ...)" etc.
    .trim()

/** Cuántas páginas de 10 pedir como máximo por consulta (para no abusar de la API). */
const MAX_PAGES_PER_QUERY = 30

export async function generate(
  opts: GeneratorOptions,
  exclude: Set<string>,
  onProgress: (found: number) => void,
): Promise<sp.Track[]> {
  const yearFilter = `year:${opts.yearFrom}-${opts.yearTo}`
  const queries = (opts.genres.length ? opts.genres : ['']).map((g) =>
    [opts.keywords.trim(), g && `genre:"${g}"`, yearFilter].filter(Boolean).join(' '),
  )
  // Pedimos más de lo necesario para poder filtrar y elegir los más populares.
  const wanted = Math.ceil((opts.count * 2.5) / queries.length)

  const candidates: sp.Track[] = []
  const seenUri = new Set(exclude)
  const seenTitle = new Set<string>()

  for (const q of queries) {
    let taken = 0
    for (let page = 0; page < MAX_PAGES_PER_QUERY && taken < wanted; page++) {
      const { items, hasMore } = await sp.searchTracks(q, page * sp.SEARCH_PAGE)
      for (const t of items) {
        const key = `${norm(t.name)}|${norm(t.artists[0]?.name ?? '')}`
        if (seenUri.has(t.uri) || seenTitle.has(key)) continue
        if (opts.excludeVersions && (VERSION_RE.test(t.name) || VERSION_RE.test(t.album.name))) continue
        const year = parseInt(t.album.release_date.slice(0, 4), 10)
        if (year < opts.yearFrom || year > opts.yearTo) continue
        seenUri.add(t.uri)
        seenTitle.add(key)
        candidates.push(t)
        taken++
      }
      onProgress(candidates.length)
      if (!hasMore) break
    }
  }

  // Orden: por popularidad si Spotify la entrega; si no, se mantiene el orden de
  // relevancia de la búsqueda (que ya favorece lo más escuchado).
  const hasPopularity = candidates.some((t) => typeof t.popularity === 'number')
  let ordered = candidates
  if (opts.popularOnly && hasPopularity) {
    ordered = [...candidates].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
  } else if (!opts.popularOnly) {
    ordered = [...candidates].sort(() => Math.random() - 0.5)
  }

  // Variedad: máximo N canciones por artista.
  const perArtist = new Map<string, number>()
  const result: sp.Track[] = []
  for (const t of ordered) {
    const artist = t.artists[0]?.name ?? ''
    const n = perArtist.get(artist) ?? 0
    if (n >= opts.maxPerArtist) continue
    perArtist.set(artist, n + 1)
    result.push(t)
    if (result.length >= opts.count) break
  }
  return result
}
