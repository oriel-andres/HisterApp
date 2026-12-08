import { useEffect, useState } from 'react'
import * as sp from '../spotify'
import { LIMITE_SEGUNDOS, pickSong, resolveTurn } from '../game'
import { useStore } from '../store'
import type { Game, Player, Song, Turn } from '../types'
import { Button, Card, ErrorBox } from '../ui'
import { bumpPlayCount, gameDeckIds, poolOf } from '../decks'
import { useAsync } from '../useAsync'
import { useWakeLock } from '../useWakeLock'
import Scoreboard from '../components/Scoreboard'
import SongCard from '../components/SongCard'
import type { Screen } from '../App'

// Colores que distinguen las dos revisiones del turno.
const TITLE = { box: 'border-violet-500/70 bg-violet-950/40', on: 'bg-violet-500 text-black font-semibold', label: 'text-violet-300' }
const TIME = { box: 'border-sky-500/70 bg-sky-950/40', on: 'bg-sky-400 text-black font-semibold', label: 'text-sky-300' }
type Theme = typeof TITLE

const NOBODY = '__nadie__'

function Section({ theme, icon, title, hint, children }: { theme: Theme; icon: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className={`rounded-xl border-2 p-3 flex flex-col gap-2 text-left ${theme.box}`}>
      <p className={`font-bold ${theme.label}`}>
        {icon} {title}
      </p>
      {hint && <p className="text-xs text-neutral-400">{hint}</p>}
      {children}
    </div>
  )
}

/** Botón de opción (toggle o selección única) con el color de su sección. */
function Option({ theme, on, onClick, disabled, children }: { theme: Theme; on: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-lg px-3 py-2.5 text-left flex items-center gap-2 disabled:opacity-40 ${on ? theme.on : 'bg-neutral-800 border border-neutral-700'}`}
    >
      {children}
    </button>
  )
}

export default function GameScreen({ go }: { go: (s: Screen) => void }) {
  useWakeLock()
  const { game, decks, saveDeck, setGame } = useStore()
  const deckIds = game ? gameDeckIds(game) : []
  const songs = poolOf(decks, deckIds)
  const { error, busy, run } = useAsync()
  // Resultados elegidos después de revelar (NOBODY = nadie).
  const [titleWinner, setTitleWinner] = useState<string | null>(null)
  const [cardWinner, setCardWinner] = useState<string | null>(null)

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

  if (!game || !songs.length) {
    return (
      <Card>
        <p>No hay partida en curso.</p>
        <Button onClick={() => go({ name: 'home' })}>Volver al inicio</Button>
      </Card>
    )
  }

  const songOf = (uri: string) => songs.find((s) => s.uri === uri)

  if (game.status === 'iniciales') return <InitialCards game={game} setGame={setGame} />
  if (game.status === 'terminada') return <Finished game={game} songOf={songOf} go={go} setGame={setGame} />

  const app = game.tokensMode === 'app'
  const turnPlayer = game.players[game.turnIndex]
  const turn = game.turn
  const current = turn ? songOf(turn.uri) : undefined
  const others = game.players.filter((p) => p.id !== turnPlayer.id)
  const byId = (id: string) => game.players.find((p) => p.id === id)!
  const challengers = turn?.titleChallengers ?? []
  const bettors = turn?.timelineBettors ?? []

  const updateTurn = (patch: Partial<Turn>) => turn && setGame({ ...game, turn: { ...turn, ...patch } })
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

  /** Sortea y reproduce. Si `skipCost`, descuenta una ficha al jugador del turno. */
  const playNext = (skipCost = false) =>
    run(async () => {
      const song = pickSong(songs, game.usedUris)
      if (!song) throw new Error('Ya sonaron todas las canciones del mazo. Puedes terminar la partida.')
      await sp.play(game.deviceId, song.uri)
      await bumpPlayCount(decks, deckIds, song.uri, saveDeck)
      const players = skipCost
        ? game.players.map((p) => (p.id === turnPlayer.id ? { ...p, tokens: p.tokens - 1 } : p))
        : game.players
      setTitleWinner(null)
      setCardWinner(null)
      setGame({
        ...game,
        undo: undefined,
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

  const confirmTurn = () => {
    if (!current || !cardWinner || (app && !titleWinner)) return
    sp.pause(game.deviceId).catch(() => {})
    const before = { ...game, undo: undefined }
    setGame({
      ...resolveTurn(game, current, {
        cardWinnerId: cardWinner === NOBODY ? null : cardWinner,
        titleWinnerId: titleWinner === NOBODY ? null : titleWinner,
        titleChallengers: challengers,
        timelineBettors: bettors,
      }),
      undo: before,
    })
    setTitleWinner(null)
    setCardWinner(null)
  }

  const endGame = () => confirm('¿Terminar la partida ahora?') && setGame({ ...game, status: 'terminada', turn: null })

  // Fichas que un jugador ya comprometió en este turno (para no apostar sin fichas).
  const committed = (id: string) => (challengers.includes(id) ? 1 : 0) + (bettors.includes(id) ? 1 : 0)
  const canBet = (p: Player, alreadyOn: boolean) => !app || alreadyOn || p.tokens - committed(p.id) > 0

  const canSkip = !app || turnPlayer.tokens > 0
  const mm = turn ? Math.floor(turn.remaining / 60) : 0
  const ss = turn ? String(turn.remaining % 60).padStart(2, '0') : ''

  // Candidatos después de revelar.
  const titleCandidates = [turnPlayer, ...challengers.map(byId)]
  const cardCandidates = app ? [turnPlayer, ...bettors.map(byId)] : [turnPlayer, ...others]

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
        {!turn && game.undo && (
          <Button onClick={() => setGame(game.undo!)}>↩ Deshacer: volver a corregir el turno anterior</Button>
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

            {app && (
              <Section
                theme={TITLE}
                icon="🎤"
                title="Hitster de título y autor"
                hint={`Marca a quienes apuestan (responden en el orden marcado). Cuando ${turnPlayer.name} diga título y autor, desmarca a quien piense lo mismo: recupera su ficha. Los que siguen marcados dan su respuesta antes de revelar.`}
              >
                {others.map((p) => {
                  const pos = challengers.indexOf(p.id)
                  return (
                    <Option
                      key={p.id}
                      theme={TITLE}
                      on={pos >= 0}
                      disabled={!canBet(p, pos >= 0)}
                      onClick={() => updateTurn({ titleChallengers: toggle(challengers, p.id) })}
                    >
                      <span className="w-6 font-bold tabular-nums">{pos >= 0 ? `${pos + 1}º` : ''}</span>
                      {p.name} respondió
                    </Option>
                  )
                })}
              </Section>
            )}

            {app && (
              <Section theme={TIME} icon="📅" title="Hitster de línea de tiempo" hint="Marca a quienes pusieron ficha en otra posición de la línea de tiempo.">
                {others.map((p) => {
                  const on = bettors.includes(p.id)
                  return (
                    <Option
                      key={p.id}
                      theme={TIME}
                      on={on}
                      disabled={!canBet(p, on)}
                      onClick={() => updateTurn({ timelineBettors: toggle(bettors, p.id) })}
                    >
                      <span className="w-6">{on ? '✓' : ''}</span>
                      {p.name} puso ficha
                    </Option>
                  )
                })}
              </Section>
            )}

            <Button
              variant="reveal"
              big
              onClick={() => {
                // Al revelar se detiene la música para resolver el turno en silencio.
                if (turn.phase === 'sonando') sp.pause(game.deviceId).catch(() => {})
                updateTurn({ phase: 'revelada' })
              }}
            >
              Revelar
            </Button>
            <Button onClick={() => playNext(app)} disabled={!canSkip || busy}>
              ⏭ Saltar canción{app && ` (−1 ficha de ${turnPlayer.name})`}
            </Button>
          </>
        )}

        {turn?.phase === 'revelada' && current && (
          <>
            <SongCard song={current} />

            {app && (
              <Section theme={TITLE} icon="🎤" title="Título y autor: ¿quién acertó?">
                {titleCandidates.map((p, i) => (
                  <Option key={p.id} theme={TITLE} on={titleWinner === p.id} onClick={() => setTitleWinner(p.id)}>
                    <span className="w-6 font-bold tabular-nums">{i === 0 ? '▶' : `${i}º`}</span>
                    <span className="flex-1">{p.name}</span>
                    <span className="text-sm">+1 ficha</span>
                  </Option>
                ))}
                <Option theme={TITLE} on={titleWinner === NOBODY} onClick={() => setTitleWinner(NOBODY)}>
                  <span className="w-6" />
                  Nadie
                </Option>
                {challengers.length > 0 && (
                  <p className="text-xs text-neutral-400">
                    Los retadores que no acierten pierden su ficha.
                  </p>
                )}
              </Section>
            )}

            <Section theme={TIME} icon="📅" title="Línea de tiempo: ¿quién se queda con la carta?">
              {cardCandidates.map((p) => (
                <Option key={p.id} theme={TIME} on={cardWinner === p.id} onClick={() => setCardWinner(p.id)}>
                  <span className="w-6">{p.id === turnPlayer.id ? '▶' : '⚡'}</span>
                  <span className="flex-1">{p.name}</span>
                  <span className="text-sm">{p.id === turnPlayer.id ? 'acertó' : '¡Hitster!'}</span>
                </Option>
              ))}
              <Option theme={TIME} on={cardWinner === NOBODY} onClick={() => setCardWinner(NOBODY)}>
                <span className="w-6" />
                Nadie
              </Option>
              {app && bettors.length > 0 && (
                <p className="text-xs text-neutral-400">Todos los que pusieron ficha en la línea de tiempo la pierden, ganen o no.</p>
              )}
            </Section>

            <Button variant="primary" big onClick={confirmTurn} disabled={!cardWinner || (app && !titleWinner)}>
              Confirmar y siguiente turno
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

function InitialCards({ game, setGame }: { game: Game; setGame: (g: Game) => void }) {
  return (
    <>
      <div className="text-center pt-8">
        <p className="text-neutral-400">Año inicial de cada línea de tiempo</p>
        <p className="text-sm text-neutral-500">Anótenlo en su primer papel.</p>
      </div>
      <div className="rounded-2xl bg-neutral-900 divide-y divide-neutral-800">
        {game.players.map((p) => (
          <div key={p.id} className="flex items-center justify-between px-5 py-4">
            <span className="text-xl font-semibold">{p.name}</span>
            <span className="text-4xl font-black text-amber-400 tabular-nums">{p.cards[0].year}</span>
          </div>
        ))}
      </div>
      <Button variant="primary" big onClick={() => setGame({ ...game, status: 'jugando' })}>
        ¡A jugar!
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

      {game.undo && <Button onClick={() => setGame(game.undo!)}>↩ Deshacer el último turno</Button>}
      <Button variant="primary" big onClick={() => leave({ name: 'setup' })}>
        Nueva partida
      </Button>
      <Button onClick={() => leave({ name: 'home' })}>Inicio</Button>
    </>
  )
}
