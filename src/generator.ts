// Generador de mazos: arma una lista de canciones a partir de filtros usando la búsqueda de Spotify.
import * as sp from './spotify'
import { originalYear } from './musicbrainz'
import { trackToSong } from './songs'
import type { Song } from './types'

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
  /** Filtrar por el año original (MusicBrainz) en vez del año del álbum. */
  originalYear: boolean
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
  'bolero',
  'ranchera',
  'tango',
  'trova',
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

export type Progress = { found: number; checked: number }

/**
 * Busca hasta reunir `count` canciones válidas (año, versión, sin duplicados y
 * respetando el máximo por artista). Recorre las consultas por turnos, una página
 * a la vez, para que el mazo quede mezclado.
 *
 * Con `originalYear`, el filtro de años usa el año del primer lanzamiento
 * (MusicBrainz) en vez del año del álbum de Spotify, que en recopilatorios y
 * remasters es muy posterior. Por eso la búsqueda en Spotify va sin filtro de año.
 */
export async function generate(
  opts: GeneratorOptions,
  exclude: Set<string>,
  onProgress: (p: Progress) => void,
  shouldStop: () => boolean = () => false,
): Promise<Song[]> {
  const useMb = opts.originalYear
  const yearFilter = `year:${opts.yearFrom}-${opts.yearTo}`
  const base = opts.keywords.trim()
  // Spotify entrega muy pocos resultados para una consulta solo con año, así que
  // "ningún estilo" se traduce en una consulta por cada estilo sugerido.
  const genres = opts.genres.length || base ? opts.genres : GENRE_SUGGESTIONS
  const qs = genres.length
    ? genres.flatMap((g) => [
        `${base} genre:"${g}" ${yearFilter}`,
        // Con año original: el estilo como palabra clave y sin filtro de año
        // (encuentra recopilatorios tipo "Boleros de oro").
        ...(useMb && opts.genres.length ? [`${base} ${g}`] : []),
      ])
    : [`${base} ${yearFilter}`, ...(useMb ? [base] : [])]
  const queries = [...new Set(qs.map((q) => q.replace(/\s+/g, ' ').trim()))]
    .filter(Boolean)
    .map((q) => ({ q, page: 0, done: false }))
  if (!queries.length) throw new Error('Elige al menos un estilo o escribe una palabra clave.')

  const result: Song[] = []
  const seenUri = new Set(exclude)
  const seenTitle = new Set<string>()
  const perArtist = new Map<string, number>()
  const maxChecks = opts.count * 6
  let checked = 0

  while (result.length < opts.count && queries.some((q) => !q.done) && checked < maxChecks && !shouldStop()) {
    for (const query of queries) {
      if (query.done || result.length >= opts.count || shouldStop()) continue
      const { items, hasMore } = await sp.searchTracks(query.q, query.page * sp.SEARCH_PAGE)
      query.page++
      if (!hasMore || !items.length || query.page >= MAX_PAGES_PER_QUERY) query.done = true

      for (const t of items) {
        if (result.length >= opts.count || shouldStop()) break
        if (opts.popularOnly && typeof t.popularity === 'number' && t.popularity < 40) continue
        const artist = t.artists[0]?.name ?? ''
        const key = `${norm(t.name)}|${norm(artist)}`
        if (seenUri.has(t.uri) || seenTitle.has(key)) continue
        seenUri.add(t.uri)
        seenTitle.add(key)
        if (opts.excludeVersions && (VERSION_RE.test(t.name) || VERSION_RE.test(t.album.name))) continue
        if ((perArtist.get(artist) ?? 0) >= opts.maxPerArtist) continue

        const song = trackToSong(t)
        // El año original nunca es posterior al del álbum: si el álbum ya es
        // anterior al rango, se descarta sin consultar.
        if (song.spotifyYear < opts.yearFrom) continue
        if (useMb) {
          checked++
          const mb = await originalYear(t.name, artist)
          if (mb && mb < song.year) song.year = mb
          onProgress({ found: result.length, checked })
        }
        if (song.year < opts.yearFrom || song.year > opts.yearTo) continue

        perArtist.set(artist, (perArtist.get(artist) ?? 0) + 1)
        result.push(song)
        onProgress({ found: result.length, checked })
      }
    }
  }
  // La búsqueda de Spotify ordena por relevancia (favorece lo más escuchado);
  // sin "populares" se mezcla para no dejar siempre los mismos primeros.
  return opts.popularOnly ? result : [...result].sort(() => Math.random() - 0.5)
}
