import { useEffect, useState } from 'react'
import * as sp from '../spotify'
import { LIMITE_SEGUNDOS, pickSong, resolveTurn, type TitleBet } from '../game'
import { useStore } from '../store'
import type { Game, Song } from '../types'
import { Button, Card, ErrorBox } from '../ui'
import { useAsync } from '../useAsync'
import { useWakeLock } from '../useWakeLock'
import Scoreboard from '../components/Scoreboard'
import SongCard from '../components/SongCard'
import type { Screen } from '../App'

export default function GameScreen({ go }: { go: (s: Screen) => void }) {
  useWakeLock()
  const { game, decks, saveDeck, setGame } = useStore()
  const deck = decks.find((d) => d.id === game?.deckId)
  const { error, busy, run } = useAsync()
  const [guessed, setGuessed] = useState(false)
  // Hitster de título/autor: quiénes dieron su respuesta (antes de revelar) y su resultado (después).
  const [challengers, setChallengers] = useState<string[]>([])
  const [titleBets, setTitleBets] = useState<Record<string, TitleBet>>({})

  // Cuenta regresiva: solo avanza con la música sonando.
  useEffect(() => {
    const turn = game?.turn
    if (!game || !turn || turn.phase !== 'sonando') return
    const t = setTimeout(() => {
      const remaining = turn.remaining - 1
      if (remaining <= 0) {
        setGame({ ...game, turn: { ...turn, remaining: 0, phase: 'tiempo' } })
        sp.pause(game.deviceId).catch(() => {})
      } else {
        setGame({ ...game, turn: { ...turn, remaining } })
      }
    }, 1000)
    return () => clearTimeout(t)
  }, [game])

  if (!game || !deck) {
    return (
      <Card>
        <p>No hay partida en curso.</p>
        <Button onClick={() => go({ name: 'home' })}>Volver al inicio</Button>
      </Card>
    )
  }

  const songOf = (uri: string) => deck.songs.find((s) => s.uri === uri)

  if (game.status === 'iniciales') return <InitialCards game={game} songOf={songOf} setGame={setGame} />
  if (game.status === 'terminada') return <Finished game={game} songOf={songOf} go={go} setGame={setGame} />

  const turnPlayer = game.players[game.turnIndex]
  const turn = game.turn
  const current = turn ? songOf(turn.uri) : undefined

  /** Sortea y reproduce. Si `skipCost`, descuenta una ficha al jugador del turno. */
  const playNext = (skipCost = false) =>
    run(async () => {
      const song = pickSong(deck.songs, game.usedUris)
      if (!song) throw new Error('Ya sonaron todas las canciones del mazo. Puedes terminar la partida.')
      await sp.play(game.deviceId, song.uri)
      await saveDeck({
        ...deck,
        songs: deck.songs.map((s) => (s.uri === song.uri ? { ...s, playCount: s.playCount + 1 } : s)),
      })
      const players = skipCost
        ? game.players.map((p) => (p.id === turnPlayer.id ? { ...p, tokens: p.tokens - 1 } : p))
        : game.players
      setGuessed(false)
      setTitleBets({})
      setChallengers([])
      setGame({
        ...game,
        players,
        usedUris: [...game.usedUris, song.uri],
        turn: { uri: song.uri, phase: 'sonando', remaining: LIMITE_SEGUNDOS },
      })
    })

  const togglePause = () => {
    if (!turn) return
    const wasPlaying = turn.phase === 'sonando'
    const prev = game
    setGame({ ...game, turn: { ...turn, phase: wasPlaying ? 'pausa' : 'sonando' } })
    run(async () => {
      try {
        if (wasPlaying) await sp.pause(game.deviceId)
        else await sp.play(game.deviceId)
      } catch (e) {
        setGame(prev)
        throw e
      }
    })
  }

  const reveal = () => turn && setGame({ ...game, turn: { ...turn, phase: 'revelada' } })

  const assign = (winnerId: string | null) => {
    if (!current) return
    sp.pause(game.deviceId).catch(() => {})
    setGame(resolveTurn(game, current, winnerId, guessed, titleBets))
  }

  const endGame = () => confirm('¿Terminar la partida ahora?') && setGame({ ...game, status: 'terminada', turn: null })

  const others = game.players.filter((p) => p.id !== turnPlayer.id)
  const pendingBets = challengers.some((id) => !titleBets[id])
  const canSkip = game.tokensMode === 'real' || turnPlayer.tokens > 0
  const mm = turn ? Math.floor(turn.remaining / 60) : 0
  const ss = turn ? String(turn.remaining % 60).padStart(2, '0') : ''

  return (
    <>
      <div className="flex items-center justify-between pt-2">
        <button className="text-neutral-400 text-sm" onClick={() => go({ name: 'home' })}>
          ‹ Inicio
        </button>
        <span className="text-sm text-neutral-500">🔈 {game.deviceName}</span>
      </div>

      <Scoreboard game={game} />
      <ErrorBox error={error} />

      <Card className="items-stretch text-center">
        <p className="text-neutral-400">Turno de</p>
        <p className="text-3xl font-extrabold -mt-2">{turnPlayer.name}</p>

        {!turn && (
          <Button variant="primary" big onClick={() => playNext()} disabled={busy}>
            {busy ? 'Conectando…' : '▶ Siguiente canción'}
          </Button>
        )}

        {turn && turn.phase !== 'revelada' && (
          <>
            <div className={`text-6xl font-bold tabular-nums ${turn.remaining <= 15 ? 'text-red-400' : ''}`}>
              {mm}:{ss}
            </div>
            {turn.phase === 'tiempo' ? (
              <p className="text-neutral-400">Se acabó el tiempo</p>
            ) : (
              <Button onClick={togglePause} disabled={busy}>
                {turn.phase === 'sonando' ? '⏸ Pausar' : '▶ Reanudar'}
              </Button>
            )}
            {game.tokensMode === 'app' && others.some((p) => p.tokens > 0) && (
              <div className="rounded-xl bg-neutral-800/60 p-3 flex flex-col gap-2">
                <p className="font-semibold">Hitster de título/autor</p>
                <p className="text-xs text-neutral-400">
                  {turnPlayer.name} dice título y autor. Quien apostó y no está de acuerdo da su respuesta antes de
                  revelar (si está de acuerdo, recupera su ficha y no se marca).
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {others.map((p) => {
                    const on = challengers.includes(p.id)
                    return (
                      <Button
                        key={p.id}
                        className="!px-3 !py-1.5 text-sm"
                        variant={on ? 'primary' : 'secondary'}
                        disabled={p.tokens <= 0}
                        onClick={() => setChallengers(on ? challengers.filter((x) => x !== p.id) : [...challengers, p.id])}
                      >
                        {on ? '✓ ' : ''}
                        {p.name} respondió
                      </Button>
                    )
                  })}
                </div>
              </div>
            )}
            <Button variant="reveal" big onClick={reveal}>
              Revelar
            </Button>
            <Button onClick={() => playNext(game.tokensMode === 'app')} disabled={!canSkip || busy}>
              ⏭ Saltar canción{game.tokensMode === 'app' && ` (−1 ficha de ${turnPlayer.name})`}
            </Button>
          </>
        )}

        {turn?.phase === 'revelada' && current && (
          <>
            <SongCard song={current} />
            {game.tokensMode === 'app' && (
              <label className="flex items-center justify-center gap-2 py-1">
                <input type="checkbox" className="w-5 h-5" checked={guessed} onChange={(e) => setGuessed(e.target.checked)} />
                {turnPlayer.name} adivinó artista y título (+1 ficha)
              </label>
            )}
            {challengers.length > 0 && (
              <div className="rounded-xl bg-neutral-800/60 p-3 flex flex-col gap-2 text-left">
                <p className="font-semibold text-center">Hitster de título/autor</p>
                {challengers.map((id) => {
                  const p = game.players.find((x) => x.id === id)!
                  const bet = titleBets[id]
                  return (
                    <div key={id} className="flex items-center gap-2">
                      <span className="flex-1 truncate">{p.name}</span>
                      {(['acerto', 'fallo'] as const).map((b) => (
                        <Button
                          key={b}
                          className="!px-3 !py-1.5 text-sm"
                          variant={bet === b ? (b === 'acerto' ? 'primary' : 'danger') : 'secondary'}
                          onClick={() => setTitleBets({ ...titleBets, [id]: b })}
                        >
                          {b === 'acerto' ? 'Acertó +1' : 'Falló −1'}
                        </Button>
                      ))}
                    </div>
                  )
                })}
              </div>
            )}
            <p className="font-semibold mt-2">¿Quién se queda con la carta?</p>
            {pendingBets && <p className="text-sm text-amber-400">Primero marca el resultado del Hitster de título/autor.</p>}
            <Button variant="primary" big onClick={() => assign(turnPlayer.id)} disabled={pendingBets}>
              {turnPlayer.name} acertó
            </Button>
            {game.players
              .filter((p) => p.id !== turnPlayer.id)
              .map((p) => {
                const noTokens = game.tokensMode === 'app' && p.tokens <= 0
                return (
                  <Button key={p.id} onClick={() => assign(p.id)} disabled={noTokens || pendingBets}>
                    ¡Hitster! {p.name} la robó{game.tokensMode === 'app' && (noTokens ? ' (sin fichas)' : ' (−1 ficha)')}
                  </Button>
                )
              })}
            <Button variant="danger" onClick={() => assign(null)} disabled={pendingBets}>
              Nadie
            </Button>
          </>
        )}
      </Card>

      <Button variant="ghost" onClick={endGame}>
        Terminar partida
      </Button>
    </>
  )
}

function InitialCards({
  game,
  songOf,
  setGame,
}: {
  game: Game
  songOf: (uri: string) => Song | undefined
  setGame: (g: Game) => void
}) {
  const player = game.players[game.initialIndex]
  const card = player.cards[0]
  const song = songOf(card.uri)
  const last = game.initialIndex === game.players.length - 1
  return (
    <>
      <p className="text-center text-neutral-400 pt-8">Carta inicial</p>
      <p className="text-center text-3xl font-extrabold -mt-2">{player.name}</p>
      <Card>
        <SongCard song={{ ...card, cover: song?.cover }} />
        <p className="text-center text-sm text-neutral-400">Anota el año en tu primer papel.</p>
      </Card>
      <Button
        variant="primary"
        big
        onClick={() => setGame(last ? { ...game, status: 'jugando' } : { ...game, initialIndex: game.initialIndex + 1 })}
      >
        {last ? '¡A jugar!' : `Siguiente: ${game.players[game.initialIndex + 1].name}`}
      </Button>
    </>
  )
}

function Finished({
  game,
  songOf,
  go,
  setGame,
}: {
  game: Game
  songOf: (uri: string) => Song | undefined
  go: (s: Screen) => void
  setGame: (g: Game | null) => void
}) {
  const winner = game.players.find((p) => p.id === game.winnerId)
  const ranking = [...game.players].sort((a, b) => b.cards.length - a.cards.length)
  const leave = (s: Screen) => {
    setGame(null)
    go(s)
  }
  return (
    <>
      <div className="text-center pt-8">
        <div className="text-6xl">🏆</div>
        <h1 className="text-3xl font-extrabold mt-2">{winner ? `¡Ganó ${winner.name}!` : 'Partida terminada'}</h1>
      </div>

      {ranking.map((p) => {
        const propias = p.cards.filter((c) => c.how === 'turno').length
        const robadas = p.cards.filter((c) => c.how === 'hitster').length
        return (
          <Card key={p.id}>
            <div className="flex justify-between font-semibold">
              <span>{p.name}</span>
              <span>🃏 {p.cards.length}</span>
            </div>
            <p className="text-sm text-neutral-400">
              {propias} acertadas en su turno · {robadas} robadas con Hitster
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[...p.cards]
                .sort((a, b) => a.year - b.year)
                .map((c) => (
                  <span
                    key={c.uri}
                    title={`${c.title} — ${c.artists}`}
                    className={`rounded-md px-2 py-0.5 text-sm tabular-nums ${c.how === 'hitster' ? 'bg-amber-900' : 'bg-neutral-800'}`}
                  >
                    {c.year}
                  </span>
                ))}
            </div>
          </Card>
        )
      })}

      {game.unclaimed.length > 0 && (
        <Card>
          <h2 className="font-semibold">Nadie las acertó</h2>
          {game.unclaimed.map((uri) => {
            const s = songOf(uri)
            return (
              s && (
                <p key={uri} className="text-sm">
                  <b className="tabular-nums">{s.year}</b> · {s.title} — {s.artists}
                </p>
              )
            )
          })}
        </Card>
      )}

      <Button variant="primary" big onClick={() => leave({ name: 'setup' })}>
        Nueva partida
      </Button>
      <Button onClick={() => leave({ name: 'home' })}>Inicio</Button>
    </>
  )
}
