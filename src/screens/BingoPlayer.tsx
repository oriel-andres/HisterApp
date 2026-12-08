// Modo Bingo: pantalla del jugador (celular). No requiere Spotify.
import { useEffect, useRef, useState } from 'react'
import { rpc, hasSupabase } from '../supabase'
import { answerLabel, CATEGORIES, COLOR_STYLE, correctLabel, DECADES, decadeLabel, findLine, type Category } from '../bingo'
import { useBingoRoom, useCountdown } from '../useBingoRoom'
import BingoBoard from '../components/BingoBoard'
import { Button, Card, ErrorBox, inputCls } from '../ui'
import { useAsync } from '../useAsync'

type Me = { playerId: string; roomId: string; token: string; name: string; code: string }

const codeFromHash = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('sala')?.toUpperCase() ?? ''
const meKey = (code: string) => `bingo_jugador_${code}`
const loadMe = (code: string): Me | null => {
  try {
    return code ? JSON.parse(localStorage.getItem(meKey(code)) ?? 'null') : null
  } catch {
    return null
  }
}

export default function BingoPlayer() {
  const [code, setCode] = useState(codeFromHash)
  const [me, setMe] = useState<Me | null>(() => loadMe(codeFromHash()))
  const [name, setName] = useState('')
  const { error, busy, run } = useAsync()

  if (!hasSupabase) return <p className="p-6">Falta configurar Supabase.</p>

  const join = () =>
    run(async () => {
      const c = code.trim().toUpperCase()
      const r = await rpc<{ player_id: string; room_id: string; token: string }>('bingo_join', { p_code: c, p_name: name.trim() })
      const m = { playerId: r.player_id, roomId: r.room_id, token: r.token, name: name.trim(), code: c }
      localStorage.setItem(meKey(c), JSON.stringify(m))
      window.location.hash = `#/jugar?sala=${c}`
      setMe(m)
    })

  if (!me) {
    return (
      <main className="mx-auto max-w-md px-4 pt-12 flex flex-col gap-4">
        <div className="text-center">
          <div className="text-6xl">🎱</div>
          <h1 className="text-3xl font-extrabold mt-2">Bingo musical</h1>
        </div>
        <ErrorBox error={error} />
        <input className={`${inputCls} text-center text-2xl tracking-[.3em] uppercase`} placeholder="CÓDIGO" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <input className={`${inputCls} text-center text-lg`} placeholder="Tu nombre o el de tu equipo" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
        <Button variant="primary" big onClick={join} disabled={code.length !== 4 || !name.trim() || busy}>
          Entrar
        </Button>
      </main>
    )
  }

  return (
    <Game
      me={me}
      onLeave={() => {
        localStorage.removeItem(meKey(me.code))
        setMe(null)
      }}
    />
  )
}

function Game({ me, onLeave }: { me: Me; onLeave: () => void }) {
  const { room, players } = useBingoRoom(me.roomId)
  const player = players.find((p) => p.id === me.playerId)
  const { error, busy, run } = useAsync()
  const [sent, setSent] = useState<{ round: number; value: string } | null>(null)
  const round = room?.round ?? null
  const remaining = useCountdown(round?.phase === 'respondiendo' ? round.deadline : undefined)

  if (!room || !player) {
    return (
      <main className="mx-auto max-w-md px-4 pt-12 flex flex-col gap-4 text-center">
        <p className="text-neutral-400">Conectando…</p>
        <Button variant="ghost" onClick={onLeave}>
          Salir
        </Button>
      </main>
    )
  }

  const cat = round ? CATEGORIES[room.side][round.color] : null
  const answered = player.answered_round === room.round_no
  const result = player.last_result?.round === room.round_no ? player.last_result : null
  const marking = round?.phase === 'corregida' && player.can_mark_round === room.round_no
  const freeOfColor = round ? player.board.some((c) => c.c === round.color && !c.m) : false
  const canPick = marking && player.marks_left > 0 && freeOfColor && !busy
  const myLine = findLine(player.board)
  const winners = room.winners ?? []
  const iWon = winners.some((w) => w.id === player.id)
  const myAnswer = sent?.round === room.round_no ? sent.value : null

  const submit = (value: string) =>
    run(async () => {
      await rpc('bingo_submit_answer', { p_player: me.playerId, p_token: me.token, p_value: value })
      setSent({ round: room.round_no, value })
    })
  const mark = (cell: number) => run(() => rpc('bingo_mark', { p_player: me.playerId, p_token: me.token, p_cell: cell }))
  const unmark = (cell: number) => run(() => rpc('bingo_unmark', { p_player: me.playerId, p_token: me.token, p_cell: cell }))

  return (
    <main className="mx-auto max-w-md px-4 pb-10 flex flex-col gap-4 pt-[max(env(safe-area-inset-top),12px)]">
      <div className="flex items-center justify-between">
        <span className="font-bold text-lg truncate">{player.name}</span>
        <span className="text-neutral-400 text-sm">Sala {room.code}</span>
      </div>
      <ErrorBox error={error} />

      <Card className="items-center text-center min-h-40 justify-center">
        {room.status === 'lobby' && <p className="text-neutral-300">¡Estás dentro! Esperando que comience la partida…</p>}

        {room.status === 'terminada' && (
          <>
            <div className="text-5xl">{iWon ? '🏆' : '🎉'}</div>
            <p className="text-2xl font-black">
              {iWon
                ? winners.length > 1
                  ? '¡BINGO compartido!'
                  : '¡Hiciste BINGO!'
                : winners.length
                  ? `¡BINGO de ${winners.map((w) => players.find((p) => p.id === w.id)?.name).join(' y ')}!`
                  : 'Partida terminada'}
            </p>
          </>
        )}

        {room.status === 'jugando' && round && cat && (
          <>
            <div className={`rounded-xl px-4 py-2 ${COLOR_STYLE[round.color].bg} text-black font-black text-xl`}>{cat.label}</div>

            {round.phase === 'respondiendo' &&
              (answered ? (
                <p className="text-emerald-400 font-semibold">
                  Respuesta enviada ✓{myAnswer && ` (${answerLabel(cat, myAnswer)})`}
                </p>
              ) : (
                <>
                  <div className={`text-4xl font-bold tabular-nums ${remaining <= 5 ? 'text-red-400' : ''}`}>{remaining}</div>
                  <AnswerInput key={room.round_no} cat={cat} onSubmit={submit} disabled={busy} remaining={remaining} />
                </>
              ))}

            {round.phase === 'respuestas' && (
              <p className="text-neutral-300">
                ⏱️ ¡Tiempo! {answered ? 'Mira las respuestas en la pantalla.' : 'No alcanzaste a responder.'}
              </p>
            )}

            {(round.phase === 'revelada' || round.phase === 'corregida') && round.song && (
              <div>
                <p className="text-sm text-neutral-400">Respuesta correcta</p>
                <p className="text-2xl font-black">{correctLabel(cat, round.song)}</p>
                <p className="text-sm text-neutral-400">
                  {round.song.title} — {round.song.artists} ({round.song.year})
                </p>
              </div>
            )}

            {round.phase === 'revelada' && <p className="text-neutral-400">Corrigiendo…</p>}
            {round.phase === 'corregida' &&
              (result?.correct ? (
                canPick ? (
                  <p className="text-emerald-400 font-bold text-lg">
                    {result.marks === 2 ? '¡EXACTO! ' : '¡Acertaste! '}
                    Toca {player.marks_left === 1 ? 'una casilla' : `${player.marks_left} casillas`} para tachar 👇
                  </p>
                ) : marking && player.marks_left > 0 ? (
                  <p className="text-amber-400">Acertaste, pero ya no te quedan casillas de ese color.</p>
                ) : (
                  <p className="text-emerald-400 font-bold">Listo ✓ · puedes cambiar tu casilla hasta el próximo giro</p>
                )
              ) : (
                <p className="text-neutral-300">No acertaste esta vez.</p>
              ))}
            {round.phase === 'corregida' && myLine && <p className="text-amber-300 font-black text-xl">🎉 ¡Tienes línea! Esperen a que todos marquen…</p>}
          </>
        )}
      </Card>

      <BingoBoard
        board={player.board}
        selectable={canPick ? round!.color : null}
        onPick={mark}
        removable={marking && !busy ? player.round_marks : []}
        onUnpick={unmark}
        highlight={winners.find((w) => w.id === player.id)?.line ?? null}
      />

      <Button variant="ghost" onClick={() => confirm('¿Salir de la sala?') && onLeave()}>
        Salir
      </Button>
    </main>
  )
}

/** Entrada de respuesta. Si hay algo escrito sin enviar, se envía solo al acabar el tiempo. */
function AnswerInput({
  cat,
  onSubmit,
  disabled,
  remaining,
}: {
  cat: Category
  onSubmit: (v: string) => void
  disabled: boolean
  remaining: number
}) {
  const [text, setText] = useState('')
  const [min, setMin] = useState(3)
  const [sec, setSec] = useState(30)
  const [touched, setTouched] = useState(false)
  const autoSent = useRef(false)
  const big = 'text-2xl font-bold'
  const isYear = cat.kind === 'anio'

  const draft = (): string | null => {
    if (cat.kind === 'duracion') return touched ? String(min * 60 + sec) : null
    if (isYear) return text.length === 4 ? text : null
    if (cat.kind === 'titulo' || cat.kind === 'artista' || cat.kind === 'decada' || cat.kind === 'antes2000') return text.trim() || null
    return null
  }

  useEffect(() => {
    if (remaining <= 1 && !autoSent.current) {
      const d = draft()
      if (d) {
        autoSent.current = true
        onSubmit(d)
      }
    }
  }, [remaining])

  // Década y antes/después: se elige una opción (se puede cambiar) y se envía con
  // el botón; si se acaba el tiempo, se envía la elegida.
  if (cat.kind === 'decada' || cat.kind === 'antes2000') {
    const options =
      cat.kind === 'decada'
        ? DECADES.map((d) => ({ v: String(d), label: decadeLabel(d) }))
        : [
            { v: 'antes', label: 'Antes del 2000' },
            { v: 'despues', label: 'Desde el 2000' },
          ]
    return (
      <div className="flex flex-col gap-3 w-full">
        <div className={`grid ${cat.kind === 'decada' ? 'grid-cols-4' : 'grid-cols-2'} gap-2 w-full`}>
          {options.map((o) => (
            <Button key={o.v} big={cat.kind === 'antes2000'} variant={text === o.v ? 'primary' : 'secondary'} disabled={disabled} onClick={() => setText(o.v)}>
              {o.label}
            </Button>
          ))}
        </div>
        <Button variant="primary" big disabled={disabled || !text} onClick={() => onSubmit(text)}>
          Enviar
        </Button>
      </div>
    )
  }
  if (cat.kind === 'duracion') {
    const sel = 'rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-2xl font-bold'
    return (
      <div className="flex flex-col gap-3 w-full items-center">
        <div className="flex items-center gap-2">
          <select className={sel} value={min} onChange={(e) => (setMin(+e.target.value), setTouched(true))}>
            {Array.from({ length: 10 }, (_, i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
          <span className={big}>:</span>
          <select className={sel} value={sec} onChange={(e) => (setSec(+e.target.value), setTouched(true))}>
            {Array.from({ length: 60 }, (_, i) => (
              <option key={i} value={i}>
                {String(i).padStart(2, '0')}
              </option>
            ))}
          </select>
          <span className="text-neutral-400">min : seg</span>
        </div>
        <p className="text-xs text-neutral-400">Al segundo exacto: ¡tachas 2 casillas!</p>
        <Button variant="primary" big className="w-full" disabled={disabled} onClick={() => onSubmit(String(min * 60 + sec))}>
          Enviar
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2 w-full">
      <input
        className={`${inputCls} text-center ${big}`}
        inputMode={isYear ? 'numeric' : 'text'}
        maxLength={isYear ? 4 : 80}
        placeholder={isYear ? 'Año (ej. 1987)' : cat.kind === 'titulo' ? 'Título' : 'Artista o grupo'}
        value={text}
        onChange={(e) => setText(isYear ? e.target.value.replace(/\D/g, '') : e.target.value)}
      />
      <Button variant="primary" big disabled={disabled || !draft()} onClick={() => onSubmit(draft()!)}>
        Enviar
      </Button>
    </div>
  )
}
