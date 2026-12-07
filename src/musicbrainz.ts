// Año original de una canción según MusicBrainz (base de datos pública y gratuita).
// Spotify entrega el año del álbum, que en recopilatorios y remasters suele ser
// muy posterior. MusicBrainz registra la fecha del primer lanzamiento de cada grabación.
// Límite de MusicBrainz: 1 consulta por segundo.

const CACHE_KEY = 'mb_years'
type Cache = Record<string, number | null>

let cache: Cache = {}
try {
  cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')
} catch {
  /* sin caché */
}
const saveCache = () => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {
    /* lleno o bloqueado: no es crítico */
  }
}

let last = 0
async function throttle() {
  const wait = last + 1100 - Date.now()
  if (wait > 0) await new Promise((r) => setTimeout(r, wait))
  last = Date.now()
}

const simplify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Quita "- Remastered 2011", "(En Vivo)", "(feat. X)", etc. */
export const cleanTitle = (t: string) => t.replace(/\s*[-([].*$/, '').trim() || t

const esc = (s: string) => s.replace(/(["\\])/g, '\\$1')

type Recording = { score: number; title: string; 'first-release-date'?: string; 'artist-credit'?: { name: string }[] }

/**
 * Año del primer lanzamiento, o null si MusicBrainz no lo tiene.
 * Toma el año más antiguo entre las grabaciones con el mismo título y artista.
 */
export async function originalYear(title: string, artist: string): Promise<number | null> {
  const t = cleanTitle(title)
  const a = artist.split(',')[0].trim()
  const key = `${simplify(t)}|${simplify(a)}`
  if (key in cache) return cache[key]

  const query = `recording:"${esc(t)}" AND artist:"${esc(a)}"`
  const url = `https://musicbrainz.org/ws/2/recording?fmt=json&limit=25&query=${encodeURIComponent(query)}`
  let data: { recordings?: Recording[] } | null = null
  for (let attempt = 0; attempt < 3 && !data; attempt++) {
    await throttle()
    const res = await fetch(url, { headers: { Accept: 'application/json' } })
    if (res.status === 503 || res.status === 429) {
      await new Promise((r) => setTimeout(r, 2000))
      continue
    }
    if (!res.ok) return null
    data = await res.json()
  }
  if (!data) return null

  const st = simplify(t)
  const years = (data.recordings ?? [])
    .filter((r) => r.score >= 80 && simplify(cleanTitle(r.title)) === st)
    .map((r) => parseInt(r['first-release-date']?.slice(0, 4) ?? '', 10))
    .filter((y) => y > 1900)
  const year = years.length ? Math.min(...years) : null
  cache[key] = year
  saveCache()
  return year
}
