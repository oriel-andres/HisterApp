import { useEffect, useRef, useState } from 'react'
import * as sp from './spotify'

const LIMITE_SEGUNDOS = 120

export default function App() {
  const [loggedIn, setLoggedIn] = useState(sp.isLoggedIn())
  const [error, setError] = useState('')
  const [devices, setDevices] = useState<sp.Device[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [playlistInput, setPlaylistInput] = useState('')
  const [tracks, setTracks] = useState<sp.Track[]>([])
  const [current, setCurrent] = useState<sp.Track | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [remaining, setRemaining] = useState(LIMITE_SEGUNDOS)
  const usedUris = useRef(new Set<string>())

  const run = async (fn: () => Promise<unknown>) => {
    setError('')
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  useEffect(() => {
    run(async () => {
      await sp.handleRedirect()
      setLoggedIn(sp.isLoggedIn())
    })
  }, [])

  // Cuenta regresiva: solo corre mientras la música suena.
  useEffect(() => {
    if (!playing) return
    if (remaining <= 0) {
      setPlaying(false)
      run(() => sp.pause(deviceId))
      return
    }
    const t = setTimeout(() => setRemaining((r) => r - 1), 1000)
    return () => clearTimeout(t)
  }, [playing, remaining, deviceId])

  const loadDevices = () =>
    run(async () => {
      const list = await sp.getDevices()
      setDevices(list)
      const active = list.find((d) => d.is_active) ?? list[0]
      if (active && !deviceId) setDeviceId(active.id)
    })

  const loadPlaylist = () =>
    run(async () => {
      const list = await sp.getPlaylistTracks(sp.playlistIdFrom(playlistInput))
      if (!list.length) throw new Error('La playlist no tiene canciones (o no se pudo leer).')
      usedUris.current.clear()
      setTracks(list)
    })

  const nextSong = () =>
    run(async () => {
      const pool = tracks.filter((t) => !usedUris.current.has(t.uri))
      if (!pool.length) throw new Error('Ya sonaron todas las canciones de la playlist.')
      const track = pool[Math.floor(Math.random() * pool.length)]
      await sp.play(deviceId, track.uri)
      usedUris.current.add(track.uri)
      setCurrent(track)
      setRevealed(false)
      setRemaining(LIMITE_SEGUNDOS)
      setPlaying(true)
    })

  // El reloj se detiene/reanuda al instante; si Spotify falla, se revierte.
  const togglePause = () => {
    const wasPlaying = playing
    setPlaying(!wasPlaying)
    run(async () => {
      try {
        if (wasPlaying) await sp.pause(deviceId)
        else await sp.play(deviceId)
      } catch (e) {
        setPlaying(wasPlaying)
        throw e
      }
    })
  }

  if (!sp.hasClientId()) {
    return (
      <main>
        <h1>HisterApp · prueba técnica</h1>
        <p className="card">
          Falta configurar el Client ID de Spotify. Copia <code>.env.example</code> como{' '}
          <code>.env.local</code>, pega tu Client ID y reinicia <code>npm run dev</code>.
        </p>
      </main>
    )
  }

  if (!loggedIn) {
    return (
      <main>
        <h1>HisterApp · prueba técnica</h1>
        {error && <p className="error">{error}</p>}
        <button className="big" onClick={() => run(sp.login)}>
          Iniciar sesión con Spotify
        </button>
      </main>
    )
  }

  const mm = Math.floor(remaining / 60)
  const ss = String(remaining % 60).padStart(2, '0')

  return (
    <main>
      <h1>HisterApp · prueba técnica</h1>
      {error && <p className="error">{error}</p>}

      <section className="card">
        <h2>1. Dispositivo de salida</h2>
        <button onClick={loadDevices}>Buscar dispositivos</button>
        {devices.length > 0 && (
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.type}){d.is_active ? ' · activo' : ''}
              </option>
            ))}
          </select>
        )}
        <p className="hint">¿No aparece tu parlante o TV? Abre Spotify en él (o selecciónalo una vez desde la app de Spotify) y vuelve a buscar.</p>
      </section>

      <section className="card">
        <h2>2. Playlist</h2>
        <input
          placeholder="Link de una playlist tuya de Spotify"
          value={playlistInput}
          onChange={(e) => setPlaylistInput(e.target.value)}
        />
        <button onClick={loadPlaylist} disabled={!playlistInput}>
          Cargar
        </button>
        {tracks.length > 0 && (
          <p className="hint">
            {tracks.length} canciones cargadas · {usedUris.current.size} ya sonaron
          </p>
        )}
      </section>

      <section className="card">
        <h2>3. Jugar</h2>
        <button className="big" onClick={nextSong} disabled={!deviceId || !tracks.length}>
          {current ? 'Siguiente canción' : 'Primera canción'}
        </button>

        {current && (
          <>
            <div className={`timer ${remaining <= 15 ? 'low' : ''}`}>
              {mm}:{ss}
            </div>
            <button onClick={togglePause} disabled={remaining <= 0}>
              {playing ? '⏸ Pausar' : '▶ Reanudar'}
            </button>

            {revealed ? (
              <div className="reveal">
                {current.album.images[0] && <img src={current.album.images[0].url} alt="" />}
                <div className="year">{current.album.release_date.slice(0, 4)}</div>
                <div className="title">{current.name}</div>
                <div>{current.artists.map((a) => a.name).join(', ')}</div>
              </div>
            ) : (
              <button className="big reveal-btn" onClick={() => setRevealed(true)}>
                Revelar
              </button>
            )}
          </>
        )}
      </section>

      <button
        className="link"
        onClick={() => {
          sp.logout()
          setLoggedIn(false)
        }}
      >
        Cerrar sesión
      </button>
    </main>
  )
}
