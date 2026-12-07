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

/** Máximo de páginas de 10 resultados por consulta (Spotify no entrega más de ~1000). */
const MAX_PAGES_PER_QUERY = 100

/**
 * Busca hasta reunir `count` canciones válidas (año, versión, sin duplicados y
 * respetando el máximo por artista). Recorre los estilos por turnos, una página
 * a la vez, para que el mazo quede mezclado. onProgress(encontradas válidas).
 */
export async function generate(
  opts: GeneratorOptions,
  exclude: Set<string>,
  onProgress: (found: number) => void,
): Promise<sp.Track[]> {
  const yearFilter = `year:${opts.yearFrom}-${opts.yearTo}`
  const queries = (opts.genres.length ? opts.genres : ['']).map((g) => ({
    q: [opts.keywords.trim(), g && `genre:"${g}"`, yearFilter].filter(Boolean).join(' '),
    page: 0,
    done: false,
  }))

  const result: sp.Track[] = []
  const seenUri = new Set(exclude)
  const seenTitle = new Set<string>()
  const perArtist = new Map<string, number>()

  while (result.length < opts.count && queries.some((q) => !q.done)) {
    for (const query of queries) {
      if (query.done || result.length >= opts.count) continue
      const { items, hasMore } = await sp.searchTracks(query.q, query.page * sp.SEARCH_PAGE)
      query.page++
      if (!hasMore || !items.length || query.page >= MAX_PAGES_PER_QUERY) query.done = true

      for (const t of items) {
        if (result.length >= opts.count) break
        // Con "populares", descartar las de baja popularidad si Spotify entrega el dato.
        if (opts.popularOnly && typeof t.popularity === 'number' && t.popularity < 40) continue
        const artist = t.artists[0]?.name ?? ''
        const key = `${norm(t.name)}|${norm(artist)}`
        if (seenUri.has(t.uri) || seenTitle.has(key)) continue
        if (opts.excludeVersions && (VERSION_RE.test(t.name) || VERSION_RE.test(t.album.name))) continue
        const year = parseInt(t.album.release_date.slice(0, 4), 10)
        if (year < opts.yearFrom || year > opts.yearTo) continue
        if ((perArtist.get(artist) ?? 0) >= opts.maxPerArtist) continue
        seenUri.add(t.uri)
        seenTitle.add(key)
        perArtist.set(artist, (perArtist.get(artist) ?? 0) + 1)
        result.push(t)
      }
      onProgress(result.length)
    }
  }
  // La búsqueda de Spotify ordena por relevancia (favorece lo más escuchado);
  // sin "populares" se mezcla para no dejar siempre los mismos primeros.
  return opts.popularOnly ? result : [...result].sort(() => Math.random() - 0.5)
}
