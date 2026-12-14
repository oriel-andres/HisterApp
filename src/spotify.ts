// Cliente mínimo de Spotify: login OAuth PKCE (sin servidor) + llamadas a la Web API.

const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined
// En GitHub Pages la app vive en /HisterApp/, en local en /
const REDIRECT_URI = window.location.origin + import.meta.env.BASE_URL
const SCOPES = [
  'user-read-playback-state',
  'user-modify-playback-state',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ')

const K = { verifier: 'sp_verifier', token: 'sp_token' }

type Token = { access_token: string; refresh_token: string; expires_at: number }

export const hasClientId = () => !!CLIENT_ID && !CLIENT_ID.startsWith('pega_aqui')

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function login() {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(64)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  localStorage.setItem(K.verifier, verifier)
  const params = new URLSearchParams({
    client_id: CLIENT_ID!,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    code_challenge_method: 'S256',
    code_challenge: base64url(new Uint8Array(digest)),
    scope: SCOPES,
  })
  window.location.href = `https://accounts.spotify.com/authorize?${params}`
}

export function logout() {
  localStorage.removeItem(K.token)
}

async function requestToken(body: Record<string, string>): Promise<Token> {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID!, ...body }),
  })
  if (!res.ok) throw new Error(`Error de token: ${await res.text()}`)
  const j = await res.json()
  const prev = readToken()
  const token: Token = {
    access_token: j.access_token,
    refresh_token: j.refresh_token ?? prev?.refresh_token ?? '',
    expires_at: Date.now() + (j.expires_in - 60) * 1000,
  }
  localStorage.setItem(K.token, JSON.stringify(token))
  return token
}

function readToken(): Token | null {
  try {
    return JSON.parse(localStorage.getItem(K.token) ?? 'null')
  } catch {
    return null
  }
}

/** Si la URL trae ?code=..., lo canjea por un token. */
export async function handleRedirect() {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const error = params.get('error')
  if (code || error) window.history.replaceState({}, '', import.meta.env.BASE_URL)
  if (error) throw new Error(`Spotify rechazó el login: ${error}`)
  if (!code) return
  await requestToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: localStorage.getItem(K.verifier) ?? '',
  })
}

export const isLoggedIn = () => !!readToken()

async function accessToken() {
  const t = readToken()
  if (!t) throw new Error('No hay sesión')
  if (Date.now() < t.expires_at) return t.access_token
  return (await requestToken({ grant_type: 'refresh_token', refresh_token: t.refresh_token })).access_token
}

export async function api<T = unknown>(path: string, init: RequestInit = {}, attempt = 0): Promise<T | null> {
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
  })
  // Límite de peticiones: esperar lo que indique Spotify y reintentar.
  if (res.status === 429 && attempt < 3) {
    const wait = Math.min(30, parseInt(res.headers.get('Retry-After') ?? '2', 10) || 2)
    await new Promise((r) => setTimeout(r, wait * 1000))
    return api<T>(path, init, attempt + 1)
  }
  if (res.status === 204 || res.status === 202) return null
  const text = await res.text()
  if (!res.ok) {
    if (res.status === 403 && /not registered/i.test(text))
      throw new Error(
        'Tu cuenta de Spotify no está autorizada para usar HitsterApp. Pídele al dueño de la app que te agregue ' +
          '(con el email de tu cuenta de Spotify) y luego cierra sesión y vuelve a entrar. ' +
          'Ojo: en un plan familiar cada miembro tiene su propia cuenta y hay que agregarla aparte.',
      )
    throw new Error(`Spotify ${res.status}: ${text}`)
  }
  // Algunos endpoints del reproductor responden 200 con un cuerpo que no es JSON.
  try {
    return text ? (JSON.parse(text) as T) : null
  } catch {
    return null
  }
}

// ---------- Tipos y helpers de la API ----------

export type Device = { id: string; name: string; type: string; is_active: boolean }

export type Track = {
  uri: string
  name: string
  artists: { name: string }[]
  album: { name: string; release_date: string; images: { url: string }[] }
  /** 0-100. Spotify puede omitirlo en apps en modo desarrollo. */
  popularity?: number
}

// Spotify limita la búsqueda a 10 resultados por petición (apps en modo desarrollo);
// para obtener más se pagina con offset (máximo ~1000).
export const SEARCH_PAGE = 10

export async function searchTracks(q: string, offset = 0) {
  const res = await api<{ tracks: { items: Track[]; next: string | null } }>(
    `/search?type=track&limit=${SEARCH_PAGE}&offset=${offset}&q=${encodeURIComponent(q)}`,
  )
  return { items: res?.tracks.items ?? [], hasMore: !!res?.tracks.next }
}

export async function getPlaylistName(playlistId: string) {
  return (await api<{ name: string }>(`/playlists/${playlistId}?fields=name`))?.name ?? 'Mi playlist'
}

export async function getTrackDurationMs(uri: string) {
  const id = uri.split(':').pop()
  return (await api<{ duration_ms: number }>(`/tracks/${id}`))?.duration_ms ?? 0
}

export async function getDevices() {
  return (await api<{ devices: Device[] }>('/me/player/devices'))?.devices ?? []
}

export function playlistIdFrom(input: string) {
  const m = input.match(/playlist[/:]([A-Za-z0-9]+)/)
  return m ? m[1] : input.trim()
}

/** Carga todas las canciones de una playlist (paginando de a 100). */
export async function getPlaylistTracks(playlistId: string): Promise<Track[]> {
  const tracks: Track[] = []
  // Spotify renombró /tracks a /items en 2025; se intenta /items y si falla /tracks.
  let next: string | null = null
  for (const endpoint of ['items', 'tracks']) {
    try {
      next = `/playlists/${playlistId}/${endpoint}?limit=100`
      tracks.length = 0
      while (next) {
        type Page = { items: { track?: Track | null; item?: Track | null }[]; next: string | null }
        const page: Page | null = await api<Page>(next)
        for (const it of page?.items ?? []) {
          const t = it.track ?? it.item
          if (t?.uri?.startsWith('spotify:track:')) tracks.push(t)
        }
        next = page?.next ? page.next.replace('https://api.spotify.com/v1', '') : null
      }
      return tracks
    } catch (e) {
      if (endpoint === 'tracks') {
        if (String(e).includes('403'))
          throw new Error(
            'Spotify no deja a esta app leer listas de otras personas (solo las tuyas o colaborativas). ' +
              'En Spotify abre la lista → ⋯ → Agregar a otra playlist → Nueva playlist, y luego importa esa copia.',
          )
        throw e
      }
    }
  }
  return tracks
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Activa el dispositivo (necesario para parlantes "dormidos" como Alexa). */
export const transfer = (deviceId: string) =>
  api('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [deviceId], play: false }) })

export async function play(deviceId: string, uri?: string, positionMs = 0) {
  const doPlay = () =>
    api(`/me/player/play?device_id=${deviceId}`, {
      method: 'PUT',
      body: uri ? JSON.stringify({ uris: [uri], position_ms: positionMs }) : undefined,
    })
  try {
    return await doPlay()
  } catch (e) {
    if (!(e instanceof Error) || !e.message.startsWith('Spotify 404')) throw e
    // Dispositivo inactivo: transferir, esperar a que despierte y reintentar.
    await transfer(deviceId)
    for (let i = 0; i < 3; i++) {
      await sleep(1500)
      try {
        return await doPlay()
      } catch (err) {
        if (i === 2) throw err
      }
    }
  }
}

export const pause = (deviceId: string) => api(`/me/player/pause?device_id=${deviceId}`, { method: 'PUT' })
