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
  pickColor,
  COLOR_STYLE,
  correctLabel,
  doneMarking,
  findLine,
  marksFor,
  type Color,
  type RevealSong,
  type RoundState,
  type Side,
} from '../bingo'
import { useBingoRoom, useCountdown } from '../useBingoRoom'
import BingoBoard from '../components/BingoBoard'
import { Button, Card, ErrorBox, Header, inputCls } from '../ui'
import { bumpPlayCount, poolOf } from '../decks'
import DeckPicker from '../components/DeckPicker'
import { useAsync } from '../useAsync'
import type { Screen } from '../App'

type Session = {
  roomId: string
  code: string
  hostToken: string
  deckIds: string[]
  /** Colores ya sorteados, para equilibrar la ruleta. */
  colorHistory?: Color[]
  deviceId: string
  seconds: number
  startAt: number
  usedUris: string[]
  /** Canción en juego (solo la conoce el anfitrión hasta revelar). */
  song?: RevealSong & { uri: string }
}

const KEY = 'bingo_host'
const loadSession = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return s ? { startAt: 10, ...s } : null
  } catch {
    return null
  }
}

/** Margen tras el fin del tiempo para que lleguen los envíos automáticos. */
const GRACE_MS = 1500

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

function Choice({ options, value, onChange, suffix }: { options: number[]; value: number; onChange: (n: number) => void; suffix: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <Button key={o} className="!px-3 !py-1.5" variant={value === o ? 'primary' : 'secondary'} onClick={() => onChange(o)}>
          {o} {suffix}
        </Button>
      ))}
    </div>
  )
}

function Config({ go, onCreated }: { go: (s: Screen) => void; onCreated: (s: Session) => void }) {
  const { decks } = useStore()
  const [deckIds, setDeckIds] = useState<string[]>(decks[0] ? [decks[0].id] : [])
  const [side, setSide] = useState<Side>('A')
  const [seconds, setSeconds] = useState(45)
  const [startAt, setStartAt] = useState(10)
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
      onCreated({ roomId: r.room_id, code: r.code, hostToken: r.host_token, deckIds, deviceId, seconds, startAt, usedUris: [] })
    })

  return (
    <>
      <Header title="🎱 Bingo · nueva sala" onBack={() => go({ name: 'home' })} />
      <ErrorBox error={error} />
      <Card>
        <h2 className="font-semibold">Mazo</h2>
        <DeckPicker decks={decks} value={deckIds} onChange={setDeckIds} />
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
      </Card>
      <Card>
        <h2 className="font-semibold">Tiempo para responder</h2>
        <Choice options={[25, 45, 60, 90, 120]} value={seconds} onChange={setSeconds} suffix="s" />
        <h2 className="font-semibold mt-2">La canción empieza en el segundo</h2>
        <Choice options={[0, 10, 20, 30]} value={startAt} onChange={setStartAt} suffix="" />
        <p className="text-xs text-neutral-400">Saltar la intro ayuda a reconocerla antes.</p>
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
      <Button variant="primary" big onClick={create} disabled={!poolOf(decks, deckIds).length || !deviceId || busy}>
        Crear sala
      </Button>
    </>
  )
}

// ---------------------------------------------------------------- Sala

type Answer = { playerId: string; name: string; value: string | null }
type Review = Answer & { marks: number; auto: number | 'dudosa' }

function Room({ session, setSession, go }: { session: Session; setSession: (s: Session | null) => void; go: (s: Screen) => void }) {
  const { decks, saveDeck } = useStore()
  const deckIds = session.deckIds ?? [(session as unknown as { deckId: string }).deckId]
  const songs = poolOf(decks, deckIds)
  const { room, players } = useBingoRoom(session.roomId)
  const { error, busy, run } = useAsync()
  const [spinColor, setSpinColor] = useState<Color | null>(null)
  const [answers, setAnswers] = useState<Answer[] | null>(null)
  const [review, setReview] = useState<Review[] | null>(null)
  const [qr, setQr] = useState('')
  const closing = useRef(false)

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

  const fetchAnswers = async () => {
    if (!room) return
    const rows = await rpc<{ player_id: string; value: string }[]>('bingo_host_answers', {
      p_room: session.roomId,
      p_token: session.hostToken,
      p_round_no: room.round_no,
    })
    const list = players.map((p) => ({ playerId: p.id, name: p.name, value: rows.find((r) => r.player_id === p.id)?.value ?? null }))
    setAnswers(list)
    return list
  }

  /** Girar la bola, sortear canción y abrir la ronda. */
  const spin = () =>
    run(async () => {
      if (!room || !songs.length) return
      setAnswers(null)
      setReview(null)
      const song = pickSong(songs, session.usedUris)
      if (!song) throw new Error('Ya sonaron todas las canciones del mazo.')
      const color = pickColor(players.map((p) => p.board), session.colorHistory ?? [])
      const spinning = (async () => {
        for (let i = 0; i < 14; i++) {
          setSpinColor(COLORS[i % COLORS.length])
          await new Promise((r) => setTimeout(r, 80 + i * 12))
        }
        setSpinColor(color)
      })()
      const durationMs = await sp.getTrackDurationMs(song.uri)
      await spinning
      await sp.play(session.deviceId, song.uri, Math.min(session.startAt * 1000, Math.max(0, durationMs - 30000)))
      await bumpPlayCount(decks, deckIds, song.uri, saveDeck)
      setSession({
        ...session,
        usedUris: [...session.usedUris, song.uri],
        colorHistory: [...(session.colorHistory ?? []), color],
        song: { uri: song.uri, title: song.title, artists: song.artists, year: song.year, durationMs, cover: song.cover },
      })
      const r: RoundState = { color, phase: 'respondiendo', deadline: Date.now() + session.seconds * 1000 }
      await update({ status: 'jugando', round_no: room.round_no + 1, round: r })
      setSpinColor(null)
    })

  /** Fin del tiempo: se detiene la música y se muestran las respuestas (sin corregir). */
  const closeAnswers = () =>
    run(async () => {
      if (!round || closing.current) return
      closing.current = true
      try {
        sp.pause(session.deviceId).catch(() => {})
        await update({ round: { ...round, phase: 'respuestas' } })
        await fetchAnswers()
      } finally {
        closing.current = false
      }
    })

  // Cerrar automáticamente (con un pequeño margen para los envíos automáticos).
  useEffect(() => {
    if (round?.phase !== 'respondiendo') return
    if (allAnswered) {
      closeAnswers()
      return
    }
    const wait = round.deadline + GRACE_MS - Date.now()
    const t = setTimeout(closeAnswers, Math.max(0, wait))
    return () => clearTimeout(t)
  }, [round?.phase, round?.deadline, allAnswered])

  // Si se recargó la página en medio de la corrección, recuperar las respuestas.
  useEffect(() => {
    if ((round?.phase === 'respuestas' || round?.phase === 'revelada') && !answers && players.length) run(async () => void (await fetchAnswers()))
  }, [round?.phase, players.length])

  /** Revelar la canción y corregir automáticamente. */
  const reveal = () =>
    run(async () => {
      if (!round || !session.song || !cat) return
      const list = answers ?? (await fetchAnswers()) ?? []
      const { uri: _uri, ...song } = session.song
      await update({ round: { ...round, phase: 'revelada', song } })
      setReview(
        list.map((a) => {
          const auto = a.value === null ? 0 : marksFor(cat, song, a.value)
          return { ...a, auto, marks: auto === 'dudosa' ? 0 : auto }
        }),
      )
    })

  // Recuperar la corrección tras recargar.
  useEffect(() => {
    if (round?.phase === 'revelada' && !review && answers && round.song && cat)
      setReview(answers.map((a) => {
        const auto = a.value === null ? 0 : marksFor(cat, round.song!, a.value)
        return { ...a, auto, marks: auto === 'dudosa' ? 0 : auto }
      }))
  }, [round?.phase, answers])

  const confirmResults = () =>
    run(async () => {
      if (!room || !round || !review) return
      await rpc('bingo_host_results', {
        p_room: session.roomId,
        p_token: session.hostToken,
        p_round_no: room.round_no,
        p_marks: Object.fromEntries(review.map((r) => [r.playerId, r.marks])),
      })
      await update({ round: { ...round, phase: 'corregida' } })
    })

  const pendingMarkers = room && round?.phase === 'corregida' ? players.filter((p) => !doneMarking(p, room.round_no, round.color)) : []
  const bingoPlayers = round?.phase === 'corregida' ? players.filter((p) => findLine(p.board)) : []

  const declareBingo = () =>
    run(async () => {
      sp.pause(session.deviceId).catch(() => {})
      await update({ status: 'terminada', winners: bingoPlayers.map((p) => ({ id: p.id, line: findLine(p.board) })) })
    })

  const close = () => {
    if (!confirm('¿Cerrar la sala? Los jugadores quedarán desconectados.')) return
    sp.pause(session.deviceId).catch(() => {})
    if (room && room.status !== 'terminada') update({ status: 'terminada' }).catch(() => {})
    setSession(null)
    go({ name: 'home' })
  }

  if (!room) return <p className="pt-10 text-center text-neutral-400">Conectando con la sala…</p>

  const winners = (room.winners ?? []).map((w) => ({ ...w, player: players.find((p) => p.id === w.id) }))
  const toggleMarks = (i: number) =>
    setReview(
      (review ?? []).map((x, j) => {
        if (j !== i) return x
        // Duración: 0 → 1 → 2 → 0. Resto: 0 ↔ 1.
        const max = cat?.kind === 'duracion' ? 2 : 1
        return { ...x, auto: x.auto === 'dudosa' ? 0 : x.auto, marks: (x.marks + 1) % (max + 1) }
      }),
    )
  const doubtful = review?.some((r) => r.auto === 'dudosa') ?? false

  return (
    <div className="flex flex-col gap-4">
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
          <p className="text-3xl font-black">
            {winners.length ? `¡BINGO! ${winners.map((w) => w.player?.name).join(' y ')}` : 'Sala cerrada'}
          </p>
          <Button variant="primary" big className="w-full" onClick={() => (setSession(null), go({ name: 'bingo' }))}>
            Nueva sala
          </Button>
        </Card>
      )}

      {room.status === 'jugando' && (
        <Card className="items-center text-center">
          {spinColor ? (
            <>
              <div className={`w-40 h-40 rounded-full ${COLOR_STYLE[spinColor].bg} shadow-2xl`} />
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
                  <Button onClick={closeAnswers} disabled={busy}>
                    Cerrar respuestas ya
                  </Button>
                </>
              )}

              {round.phase === 'respuestas' && (
                <div className="w-full flex flex-col gap-1.5 text-left">
                  <p className="text-center text-neutral-400">Respuestas</p>
                  {(answers ?? []).map((a) => (
                    <div key={a.playerId} className="flex items-center gap-3 rounded-lg px-3 py-2 bg-neutral-800">
                      <span className="font-semibold flex-1">{a.name}</span>
                      <span className="text-lg">{a.value === null ? '— sin respuesta —' : answerLabel(cat, a.value)}</span>
                    </div>
                  ))}
                  <Button variant="reveal" big onClick={reveal} disabled={busy || !answers}>
                    Revelar y corregir
                  </Button>
                </div>
              )}

              {(round.phase === 'revelada' || round.phase === 'corregida') && round.song && (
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
                      onClick={() => toggleMarks(i)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                        r.auto === 'dudosa' ? 'bg-amber-900/60 border border-amber-500' : r.marks ? 'bg-emerald-900/60' : 'bg-neutral-800'
                      }`}
                    >
                      <span className="text-xl">{r.auto === 'dudosa' ? '❓' : r.marks ? '✅' : '❌'}</span>
                      <span className="font-semibold flex-1">{r.name}</span>
                      <span className="text-neutral-300">{r.value === null ? '— sin respuesta —' : answerLabel(cat, r.value)}</span>
                      {r.marks === 2 && <span className="text-xs bg-amber-400 text-black rounded px-1.5 py-0.5 font-bold">¡EXACTO! ×2</span>}
                    </button>
                  ))}
                  <Button variant="primary" big onClick={confirmResults} disabled={busy || doubtful}>
                    {doubtful ? 'Decide las dudosas ❓' : 'Confirmar resultados'}
                  </Button>
                </div>
              )}

              {round.phase === 'corregida' &&
                (bingoPlayers.length > 0 && pendingMarkers.length === 0 ? (
                  <Button variant="reveal" big className="w-full" onClick={declareBingo} disabled={busy}>
                    🎉 ¡BINGO! {bingoPlayers.map((p) => p.name).join(' y ')}
                  </Button>
                ) : (
                  <>
                    {pendingMarkers.length > 0 && (
                      <p className="text-amber-400">Esperando que marquen: {pendingMarkers.map((p) => p.name).join(', ')}</p>
                    )}
                    <Button variant="primary" big className="w-full" onClick={spin} disabled={busy || pendingMarkers.length > 0}>
                      Girar siguiente 🎲
                    </Button>
                    <p className="text-xs text-neutral-500">Hasta que gires, cada jugador puede cambiar la casilla que marcó.</p>
                  </>
                ))}
            </>
          ) : null}
        </Card>
      )}

      {/* Tableros de todos (vista para la TV) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {players.map((p) => {
          const marked = p.board.filter((c) => c.m).length
          const answered = room.status === 'jugando' && p.answered_round === room.round_no
          const win = winners.find((w) => w.id === p.id)
          return (
            <div key={p.id} className={`rounded-xl bg-neutral-900 p-2 flex flex-col gap-1.5 ${win ? 'ring-4 ring-amber-400' : ''}`}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold truncate">{p.name}</span>
                <span className="text-neutral-400">{round?.phase === 'respondiendo' ? (answered ? '✓' : '…') : `${marked}/25`}</span>
              </div>
              <BingoBoard board={p.board} size="sm" highlight={win?.line ?? null} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
