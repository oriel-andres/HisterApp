import { useState } from 'react'
import * as sp from '../spotify'
import { trackToSong } from '../songs'
import DeckGenerator from '../components/DeckGenerator'
import { useStore } from '../store'
import type { Deck, Song } from '../types'
import { Button, Card, ErrorBox, Header, inputCls } from '../ui'
import { gameDeckIds } from '../decks'
import { useAsync } from '../useAsync'
import { originalYear } from '../musicbrainz'
import type { Screen } from '../App'

export default function DeckEditor({ id, go }: { id: string; go: (s: Screen) => void }) {
  const { decks, saveDeck, deleteDeck, game } = useStore()
  const deck = decks.find((d) => d.id === id)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<sp.Track[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [filter, setFilter] = useState('')
  const { error, busy, run } = useAsync()

  if (!deck) return <Header title="Mazo no encontrado" onBack={() => go({ name: 'decks' })} />

  const update = (patch: Partial<Deck>) => saveDeck({ ...deck, ...patch })
  const updateSong = (uri: string, patch: Partial<Song>) =>
    update({ songs: deck.songs.map((s) => (s.uri === uri ? { ...s, ...patch } : s)) })

  const search = (more = false) =>
    run(async () => {
      const { items, hasMore } = await sp.searchTracks(query, more ? results.length : 0)
      setResults(more ? [...results, ...items] : items)
      setHasMore(hasMore)
    })
  const inDeck = new Set(deck.songs.map((s) => s.uri))
  const shown = deck.songs.filter((s) => `${s.title} ${s.artists}`.toLowerCase().includes(filter.toLowerCase()))
  const inUse = !!game && gameDeckIds(game).includes(deck.id) && game.status !== 'terminada'

  return (
    <>
      <Header title="Editar mazo" onBack={() => go({ name: 'decks' })} />
      <ErrorBox error={error} />

      <Card>
        <input className={`${inputCls} font-semibold`} value={deck.name} onChange={(e) => update({ name: e.target.value })} />
        <p className="text-sm text-neutral-400">
          {deck.songs.length} canciones · revisa los años: Spotify a veces trae el de un remaster o recopilatorio.
        </p>
        <FixYears deck={deck} onDone={(songs) => update({ songs })} />
      </Card>

      <DeckGenerator
        existing={inDeck}
        onAdd={(songs) => update({ songs: [...songs, ...deck.songs.filter((s) => !songs.some((n) => n.uri === s.uri))] })}
      />

      <Card>
        <h2 className="font-semibold">Buscar canciones una a una</h2>
        <div className="flex gap-2">
          <input
            className={inputCls}
            placeholder="Buscar en Spotify"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && query && search()}
          />
          <Button onClick={() => search()} disabled={!query || busy}>
            Buscar
          </Button>
        </div>
        {results.map((t) => {
          const s = trackToSong(t)
          const added = inDeck.has(s.uri)
          return (
            <div key={t.uri} className="flex items-center gap-3">
              {s.cover && <img src={s.cover} alt="" className="w-10 h-10 rounded" />}
              <div className="flex-1 min-w-0">
                <div className="truncate">{s.title}</div>
                <div className="text-sm text-neutral-400 truncate">
                  {s.artists} · {s.year}
                </div>
              </div>
              <Button disabled={added} onClick={() => update({ songs: [s, ...deck.songs] })}>
                {added ? '✓' : '+'}
              </Button>
            </div>
          )
        })}
        {hasMore && results.length > 0 && (
          <Button onClick={() => search(true)} disabled={busy}>
            Cargar más resultados
          </Button>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold">Canciones</h2>
        <input className={inputCls} placeholder="Filtrar" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {shown.map((s) => (
          <div key={s.uri} className="flex items-center gap-3 border-t border-neutral-800 pt-3">
            {s.cover && <img src={s.cover} alt="" className="w-10 h-10 rounded" />}
            <div className="flex-1 min-w-0">
              <div className="truncate">{s.title}</div>
              <div className="text-sm text-neutral-400 truncate">
                {s.artists} · sonó {s.playCount}×
              </div>
            </div>
            <input
              type="number"
              inputMode="numeric"
              className={`w-20 rounded-lg bg-neutral-800 border px-2 py-1.5 text-center ${s.year !== s.spotifyYear ? 'border-amber-500' : 'border-neutral-700'}`}
              value={s.year || ''}
              onChange={(e) => updateSong(s.uri, { year: parseInt(e.target.value, 10) || 0 })}
              title={s.year !== s.spotifyYear ? `Spotify decía ${s.spotifyYear}` : 'Año'}
            />
            <button
              className="text-neutral-500 px-1"
              aria-label="Quitar"
              onClick={() => update({ songs: deck.songs.filter((x) => x.uri !== s.uri) })}
            >
              ✕
            </button>
          </div>
        ))}
      </Card>

      <Button
        onClick={() =>
          confirm('¿Reiniciar el contador? Todas las canciones vuelven a contar como nuevas.') &&
          update({ songs: deck.songs.map((s) => ({ ...s, playCount: 0 })) })
        }
      >
        Reiniciar contador de reproducciones
      </Button>
      <Button
        variant="danger"
        disabled={inUse}
        onClick={async () => {
          if (!confirm(`¿Eliminar el mazo "${deck.name}"?`)) return
          await deleteDeck(deck.id)
          go({ name: 'decks' })
        }}
      >
        {inUse ? 'Mazo en uso en la partida actual' : 'Eliminar mazo'}
      </Button>
    </>
  )
}

/** Corrige con MusicBrainz los años que siguen siendo los de Spotify (no editados a mano). */
function FixYears({ deck, onDone }: { deck: Deck; onDone: (songs: Song[]) => void }) {
  const [state, setState] = useState<{ done: number; total: number; fixed: number } | null>(null)
  const pending = deck.songs.filter((s) => s.year === s.spotifyYear)
  const running = state !== null && state.done < state.total

  const start = async () => {
    const years = new Map<string, number>()
    let fixed = 0
    setState({ done: 0, total: pending.length, fixed })
    for (let i = 0; i < pending.length; i++) {
      const s = pending[i]
      try {
        const y = await originalYear(s.title, s.artists)
        if (y && y < s.year) {
          years.set(s.uri, y)
          fixed++
        }
      } catch {
        /* sin conexión con MusicBrainz: se deja como está */
      }
      setState({ done: i + 1, total: pending.length, fixed })
    }
    // Se aplica sobre el mazo al terminar; solo cambia las que no se editaron entretanto.
    onDone(deck.songs.map((s) => (years.has(s.uri) && s.year === s.spotifyYear ? { ...s, year: years.get(s.uri)! } : s)))
  }

  if (state && !running) {
    return <p className="text-sm text-emerald-400">✓ Años revisados: {state.fixed} corregidos (marcados en ámbar).</p>
  }
  return (
    <Button onClick={start} disabled={running || !pending.length}>
      {running ? `Revisando años… ${state!.done} de ${state!.total}` : `🔎 Corregir años con MusicBrainz (${pending.length})`}
    </Button>
  )
}
