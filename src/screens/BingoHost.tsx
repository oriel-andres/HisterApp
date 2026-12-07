// Modo Bingo: anfitrión + pantalla para la TV (pensado para un notebook).
import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import * as sp from '../spotify'
import { pickSong } from '../game'
import { rpc } from '../supabase'
import { useStore } from '../store'
import {
  answerLabel,
  CATEGORIES,
  COLORS,
  COLOR_STYLE,
  correctLabel,
  grade,
  type Color,
  type RevealSong,
  type RoundState,
  type Side,
} from '../bingo'
import { useBingoRoom, useCountdown } from '../useBingoRoom'
import BingoBoard from '../components/BingoBoard'
import { Button, Card, ErrorBox, Header, inputCls } from '../ui'
import { useAsync } from '../useAsync'
import type { Screen } from '../App'

type Session = {
  roomId: string
  code: string
  hostToken: string
  deckId: string
  deviceId: string
  seconds: number
  usedUris: string[]
  /** Canción en juego (solo la conoce el anfitrión hasta revelar). */
  song?: RevealSong & { uri: string }
}

const KEY = 'bingo_host'
const loadSession = (): Session | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}

export default function BingoHost({ go }: { go: (s: Screen) => void }) {
  const [session, setSessionState] = useState<Session | null>(loadSession)
  const setSession = (s: Session | null) => {
    setSessionState(s)
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  }
  if (!session) return <Config go={go} onCreated={setSession} />
  return <Room session={session} setSession={setSession} go={go} />
}

// ---------------------------------------------------------------- Configuración

function Config({ go, onCreated }: { go: (s: Screen) => void; onCreated: (s: Session) => void }) {
  const { decks } = useStore()
  const [deckId, setDeckId] = useState(decks[0]?.id ?? '')
  const [side, setSide] = useState<Side>('A')
  const [seconds, setSeconds] = useState(25)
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

  const create = () =>
    run(async () => {
      const r = await rpc<{ room_id: string; code: string; host_token: string }>('bingo_create_room', { p_side: side })
      onCreated({ roomId: r.room_id, code: r.code, hostToken: r.host_token, deckId, deviceId, seconds, usedUris: [] })
    })

  return (
    <>
      <Header title="🎱 Bingo · nueva sala" onBack={() => go({ name: 'home' })} />
      <ErrorBox error={error} />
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
        <h2 className="font-semibold">Tablero</h2>
        <div className="flex gap-2">
          {(['A', 'B'] as const).map((s) => (
            <Button key={s} className="flex-1" variant={side === s ? 'primary' : 'secondary'} onClick={() => setSide(s)}>
              Lado {s} · {s === 'A' ? 'fácil' : 'difícil'}
            </Button>
          ))}
        </div>
        <ul className="text-sm flex flex-col gap-1">
          {COLORS.map((c) => (
            <li key={c} className="flex items-center gap-2">
              <span className={`w-4 h-4 rounded ${COLOR_STYLE[c].bg}`} />
              {CATEGORIES[side][c].label}
            </li>
          ))}
        </ul>
        <label className="flex items-center justify-between">
          Segundos para responder
          <input
            type="number"
            className="w-20 rounded-lg bg-neutral-800 border border-neutral-700 px-2 py-1.5 text-center"
            value={seconds}
            onChange={(e) => setSeconds(Math.max(10, parseInt(e.target.value, 10) || 25))}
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
      </Card>
      <Button variant="primary" big onClick={create} disabled={!deckId || !deviceId || busy}>
        Crear sala
      </Button>
    </>
  )
}

// ---------------------------------------------------------------- Sala

type Review = { playerId: string; name: string; value: string | null; ok: boolean; doubtful: boolean }

function Room({ session, setSession, go }: { session: Session; setSession: (s: Session | null) => void; go: (s: Screen) => void }) {
  const { decks, saveDeck } = useStore()
  const deck = decks.find((d) => d.id === session.deckId)
  const { room, players } = useBingoRoom(session.roomId)
  const { error, busy, run } = useAsync()
  const [spinColor, setSpinColor] = useState<Color | null>(null)
  const [review, setReview] = useState<Review[] | null>(null)
  const [qr, setQr] = useState('')
  const revealing = useRef(false)

  const joinUrl = `${window.location.origin}${import.meta.env.BASE_URL}#/jugar?sala=${session.code}`
  useEffect(() => {
    QRCode.toDataURL(joinUrl, { margin: 1, width: 320 }).then(setQr)
  }, [joinUrl])

  const round = room?.round ?? null
  const remaining = useCountdown(round?.phase === 'respondiendo' ? round.deadline : undefined)
  const cat = room && round ? CATEGORIES[room.side][round.color] : null
  const allAnswered = !!room && players.length > 0 && players.every((p) => p.answered_round === room.round_no)

  const update = (patch: Record<string, unknown>) =>
    rpc('bingo_host_update', { p_room: session.roomId, p_token: session.hostToken, p_patch: patch })

  /** Girar la bola, sortear canción y abrir la ronda. */
  const spin = () =>
    run(async () => {
      if (!room || !deck) return
      setReview(null)
      const song = pickSong(deck.songs, session.usedUris)
      if (!song) throw new Error('Ya sonaron todas las canciones del mazo.')
      // Animación de la bola mientras se prepara la canción.
      const color = COLORS[Math.floor(Math.random() * COLORS.length)]
      const spinning = (async () => {
        for (let i = 0; i < 14; i++) {
          setSpinColor(COLORS[i % COLORS.length])
          await new Promise((r) => setTimeout(r, 80 + i * 12))
        }
        setSpinColor(color)
      })()
      const durationMs = await sp.getTrackDurationMs(song.uri)
      await spinning
      await sp.play(session.deviceId, song.uri)
      await saveDeck({
        ...deck,
        songs: deck.songs.map((s) => (s.uri === song.uri ? { ...s, playCount: s.playCount + 1 } : s)),
      })
      const next: Session = {
        ...session,
        usedUris: [...session.usedUris, song.uri],
        song: { uri: song.uri, title: song.title, artists: song.artists, year: song.year, durationMs, cover: song.cover },
      }
      setSession(next)
      const r: RoundState = { color, phase: 'respondiendo', deadline: Date.now() + session.seconds * 1000 }
      await update({ status: 'jugando', round_no: room.round_no + 1, round: r })
      setSpinColor(null)
    })

  /** Cierra la ronda: detiene la música, publica la canción y corrige. */
  const reveal = () =>
    run(async () => {
      if (!room || !round || !session.song || !cat || revealing.current) return
      revealing.current = true
      try {
        sp.pause(session.deviceId).catch(() => {})
        const { uri: _uri, ...song } = session.song
        await update({ round: { ...round, phase: 'revelada', song } })
        const answers = await rpc<{ player_id: string; value: string }[]>('bingo_host_answers', {
          p_room: session.roomId,
          p_token: session.hostToken,
          p_round_no: room.round_no,
        })
        setReview(
          players.map((p) => {
            const a = answers.find((x) => x.player_id === p.id)
            const g = a ? grade(cat, song, a.value) : false
            return { playerId: p.id, name: p.name, value: a?.value ?? null, ok: g === true, doubtful: g === 'dudosa' }
          }),
        )
      } finally {
        revealing.current = false
      }
    })

  // Revelar automáticamente al acabar el tiempo o cuando todos respondieron.
  useEffect(() => {
    if (round?.phase === 'respondiendo' && (remaining === 0 || allAnswered) && !busy) reveal()
  }, [round?.phase, remaining, allAnswered])

  const confirmResults = () =>
    run(async () => {
      if (!room || !round || !review) return
      await rpc('bingo_host_results', {
        p_room: session.roomId,
        p_token: session.hostToken,
        p_round_no: room.round_no,
        p_correct: review.filter((r) => r.ok).map((r) => r.playerId),
      })
      await update({ round: { ...round, phase: 'corregida' } })
      setReview(null)
    })

  const close = () => {
    if (!confirm('¿Cerrar la sala? Los jugadores quedarán desconectados.')) return
    sp.pause(session.deviceId).catch(() => {})
    if (room && room.status !== 'terminada') update({ status: 'terminada' }).catch(() => {})
    setSession(null)
    go({ name: 'home' })
  }

  if (!room) return <p className="pt-10 text-center text-neutral-400">Conectando con la sala…</p>

  const winner = players.find((p) => p.id === room.winner_id)

  return (
    <div className="flex flex-col gap-4 lg:max-w-none">
      <div className="flex items-center justify-between pt-2">
        <button className="text-neutral-400 text-sm" onClick={close}>
          ✕ Cerrar sala
        </button>
        <span className="text-neutral-400 text-sm">
          Sala <b className="text-white tracking-widest">{session.code}</b> · Lado {room.side}
        </span>
      </div>
      <ErrorBox error={error} />

      {room.status === 'lobby' && (
        <Card className="items-center text-center">
          <p className="text-neutral-400">Entra desde tu celular</p>
          {qr && <img src={qr} alt="QR para unirse" className="w-56 h-56 rounded-xl bg-white p-2" />}
          <p className="text-sm text-neutral-400 break-all">{joinUrl}</p>
          <p className="text-6xl font-black tracking-[.3em]">{session.code}</p>
          <p className="text-neutral-400">{players.length} conectados</p>
          <Button variant="primary" big className="w-full" disabled={!players.length || busy} onClick={spin}>
            Comenzar y girar 🎲
          </Button>
        </Card>
      )}

      {room.status === 'terminada' && (
        <Card className="items-center text-center border border-amber-500">
          <div className="text-6xl">🏆</div>
          <p className="text-3xl font-black">{winner ? `¡${winner.name} hizo BINGO!` : 'Sala cerrada'}</p>
          <Button variant="primary" big className="w-full" onClick={() => (setSession(null), go({ name: 'bingo' }))}>
            Nueva sala
          </Button>
        </Card>
      )}

      {room.status === 'jugando' && (
        <Card className="items-center text-center">
          {spinColor ? (
            <>
              <div className={`w-40 h-40 rounded-full ${COLOR_STYLE[spinColor].bg} shadow-2xl transition-colors`} />
              <p className="text-neutral-400">Girando…</p>
            </>
          ) : round && cat ? (
            <>
              <p className="text-neutral-400">Ronda {room.round_no}</p>
              <div className={`rounded-2xl px-6 py-4 ${COLOR_STYLE[round.color].bg} text-black`}>
                <p className="text-3xl font-black">{cat.label}</p>
              </div>

              {round.phase === 'respondiendo' && (
                <>
                  <div className={`text-7xl font-bold tabular-nums ${remaining <= 5 ? 'text-red-400' : ''}`}>{remaining}</div>
                  <p className="text-neutral-400">
                    Respondieron {players.filter((p) => p.answered_round === room.round_no).length} de {players.length}
                  </p>
                  <Button variant="reveal" onClick={reveal} disabled={busy}>
                    Revelar ya
                  </Button>
                </>
              )}

              {round.phase !== 'respondiendo' && round.song && (
                <>
                  <div className="flex items-center gap-4 text-left">
                    {round.song.cover && <img src={round.song.cover} alt="" className="w-28 h-28 rounded-xl" />}
                    <div>
                      <div className="text-5xl font-black text-amber-400">{round.song.year}</div>
                      <div className="text-xl font-bold">{round.song.title}</div>
                      <div className="text-neutral-300">{round.song.artists}</div>
                    </div>
                  </div>
                  <p className="text-lg">
                    Respuesta: <b>{correctLabel(cat, round.song)}</b>
                  </p>
                </>
              )}

              {round.phase === 'revelada' && review && (
                <div className="w-full flex flex-col gap-1.5 text-left">
                  <p className="text-sm text-neutral-400 text-center">Toca para corregir si hace falta</p>
                  {review.map((r, i) => (
                    <button
                      key={r.playerId}
                      onClick={() => setReview(review.map((x, j) => (j === i ? { ...x, ok: !x.ok, doubtful: false } : x)))}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                        r.doubtful ? 'bg-amber-900/60 border border-amber-500' : r.ok ? 'bg-emerald-900/60' : 'bg-neutral-800'
                      }`}
                    >
                      <span className="text-xl">{r.doubtful ? '❓' : r.ok ? '✅' : '❌'}</span>
                      <span className="font-semibold flex-1">{r.name}</span>
                      <span className="text-neutral-300">{r.value === null ? '— sin respuesta —' : answerLabel(cat, r.value)}</span>
                    </button>
                  ))}
                  <Button
                    variant="primary"
                    big
                    onClick={confirmResults}
                    disabled={busy || review.some((r) => r.doubtful)}
                  >
                    {review.some((r) => r.doubtful) ? 'Decide las dudosas ❓' : 'Confirmar resultados'}
                  </Button>
                </div>
              )}

              {round.phase === 'corregida' && (
                <Button variant="primary" big className="w-full" onClick={spin} disabled={busy}>
                  Girar siguiente 🎲
                </Button>
              )}
            </>
          ) : null}
        </Card>
      )}

      {/* Tableros de todos (vista para la TV) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {players.map((p) => {
          const marked = p.board.filter((c) => c.m).length
          const answered = room.status === 'jugando' && p.answered_round === room.round_no
          return (
            <div key={p.id} className={`rounded-xl bg-neutral-900 p-2 flex flex-col gap-1.5 ${p.id === room.winner_id ? 'ring-4 ring-amber-400' : ''}`}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold truncate">{p.name}</span>
                <span className="text-neutral-400">
                  {round?.phase === 'respondiendo' ? (answered ? '✓' : '…') : `${marked}/25`}
                </span>
              </div>
              <BingoBoard board={p.board} size="sm" highlight={p.id === room.winner_id ? room.winning_line : null} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
