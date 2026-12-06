import { useEffect, useState } from 'react'
import * as sp from '../spotify'
import { createGame } from '../game'
import { useStore } from '../store'
import type { TokensMode } from '../types'
import { Button, Card, ErrorBox, Header, inputCls } from '../ui'
import { useAsync } from '../useAsync'
import type { Screen } from '../App'

export default function Setup({ go }: { go: (s: Screen) => void }) {
  const { decks, saveDeck, setGame } = useStore()
  const [names, setNames] = useState<string[]>([])
  const [newName, setNewName] = useState('')
  const [deckId, setDeckId] = useState(decks[0]?.id ?? '')
  const [tokensMode, setTokensMode] = useState<TokensMode>('real')
  const [target, setTarget] = useState(10)
  const [devices, setDevices] = useState<sp.Device[]>([])
  const [deviceId, setDeviceId] = useState('')
  const { error, busy, run } = useAsync()

  const loadDevices = () =>
    run(async () => {
      const list = await sp.getDevices()
      setDevices(list)
      setDeviceId((cur) => cur || (list.find((d) => d.is_active) ?? list[0])?.id || '')
    })
  useEffect(() => {
    loadDevices()
  }, [])

  const addName = () => {
    const n = newName.trim()
    if (n && !names.includes(n)) setNames([...names, n])
    setNewName('')
  }

  const deck = decks.find((d) => d.id === deckId)
  const needed = names.length + 1
  const problems = [
    names.length < 2 && 'Agrega al menos 2 jugadores.',
    deck && deck.songs.length < needed && `El mazo necesita al menos ${needed} canciones.`,
    !deviceId && 'Elige dónde suena la música.',
  ].filter(Boolean) as string[]

  const start = () =>
    run(async () => {
      if (!deck) return
      const device = devices.find((d) => d.id === deviceId)!
      const game = createGame({ deck, names, tokensMode, target, deviceId, deviceName: device.name })
      // Las cartas iniciales cuentan como canciones que ya sonaron.
      const initial = new Set(game.usedUris)
      await saveDeck({
        ...deck,
        playedOn: [...deck.playedOn, new Date().toISOString()],
        songs: deck.songs.map((s) => (initial.has(s.uri) ? { ...s, playCount: s.playCount + 1 } : s)),
      })
      setGame(game)
      go({ name: 'game' })
    })

  return (
    <>
      <Header title="Nueva partida" onBack={() => go({ name: 'home' })} />
      <ErrorBox error={error} />

      <Card>
        <h2 className="font-semibold">Jugadores (en orden de turno)</h2>
        {names.map((n, i) => (
          <div key={n} className="flex items-center gap-2">
            <span className="text-neutral-500 w-5">{i + 1}.</span>
            <span className="flex-1">{n}</span>
            <button className="text-neutral-500 px-2" onClick={() => setNames(names.filter((x) => x !== n))} aria-label={`Quitar ${n}`}>
              ✕
            </button>
          </div>
        ))}
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="Nombre"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addName()}
          />
          <Button onClick={addName} disabled={!newName.trim()}>
            Agregar
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="font-semibold">Mazo</h2>
        <select className={inputCls} value={deckId} onChange={(e) => setDeckId(e.target.value)}>
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.songs.length})
            </option>
          ))}
        </select>
      </Card>

      <Card>
        <h2 className="font-semibold">Reglas</h2>
        <div className="flex gap-2">
          {(['real', 'app'] as const).map((m) => (
            <Button key={m} className="flex-1" variant={tokensMode === m ? 'primary' : 'secondary'} onClick={() => setTokensMode(m)}>
              {m === 'real' ? 'Fichas reales' : 'Fichas en la app'}
            </Button>
          ))}
        </div>
        <label className="flex items-center justify-between">
          Cartas para ganar
          <input
            type="number"
            inputMode="numeric"
            className="w-20 rounded-lg bg-neutral-800 border border-neutral-700 px-2 py-1.5 text-center"
            value={target}
            min={2}
            onChange={(e) => setTarget(Math.max(2, parseInt(e.target.value, 10) || 10))}
          />
        </label>
      </Card>

      <Card>
        <h2 className="font-semibold">¿Dónde suena la música?</h2>
        {devices.length > 0 && (
          <select className={inputCls} value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.type})
              </option>
            ))}
          </select>
        )}
        <Button onClick={loadDevices} disabled={busy}>
          Buscar dispositivos
        </Button>
        <p className="text-sm text-neutral-400">¿No aparece? Abre Spotify en el parlante o TV y vuelve a buscar.</p>
      </Card>

      <Card className="border border-amber-700/60">
        <p className="text-sm">
          📵 <b>Cierra la app de Spotify en este teléfono</b> antes de empezar; si no, el título aparece en la pantalla de
          bloqueo y en el reloj.
        </p>
      </Card>

      {problems.map((p) => (
        <p key={p} className="text-sm text-amber-400 text-center">
          {p}
        </p>
      ))}
      <Button variant="primary" big onClick={start} disabled={problems.length > 0 || busy}>
        Comenzar
      </Button>
    </>
  )
}
