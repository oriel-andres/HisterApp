// Página de inicio por pasos: 1) Spotify Premium, 2) mazo, 3) elegir modalidad.
// Pensada para quien ya conoce Hitster: solo explica lo propio de esta versión.
import type { ReactNode } from 'react'
import * as sp from '../spotify'
import { useStore } from '../store'
import { Button, Card } from '../ui'
import BingoBoard from '../components/BingoBoard'
import type { Cell, Color } from '../bingo'
import type { Screen } from '../App'

// Cartón de ejemplo (fijo) para la ilustración del bingo.
const SAMPLE: Cell[] = (
  'verde morado azul rosa amarillo azul amarillo verde morado rosa rosa verde amarillo azul morado morado azul rosa amarillo verde amarillo rosa morado verde azul'.split(
    ' ',
  ) as Color[]
).map((c, i) => ({ c, m: [0, 6, 12, 7, 19].includes(i) }))

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: ReactNode }) {
  return (
    <Card className={done ? 'border border-emerald-800' : 'border border-neutral-700'}>
      <div className="flex items-center gap-3">
        <span
          className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center font-black ${done ? 'bg-emerald-500 text-black' : 'bg-neutral-700'}`}
        >
          {done ? '✓' : n}
        </span>
        <h2 className="font-bold text-lg">{title}</h2>
      </div>
      {children}
    </Card>
  )
}

export default function Home({
  go,
  loggedIn,
  onLogin,
  onLogout,
}: {
  go: (s: Screen) => void
  loggedIn: boolean
  onLogin: () => void
  onLogout: () => void
}) {
  const { game, decks, setGame } = useStore()
  const ongoing = loggedIn && game && game.status !== 'terminada'
  const ready = loggedIn && decks.length > 0

  return (
    <>
      <div className="text-center pt-8 pb-2">
        <div className="text-5xl">🎵</div>
        <h1 className="text-3xl font-extrabold mt-1">HitsterApp</h1>
        <p className="text-neutral-400">El Hitster que ya conoces, con tus propias playlists</p>
      </div>

      {ongoing && (
        <Card className="border border-amber-600">
          <p>Partida en curso con {game.players.map((p) => p.name).join(', ')}.</p>
          <Button variant="primary" big onClick={() => go({ name: 'game' })}>
            Continuar partida
          </Button>
          <Button variant="ghost" onClick={() => confirm('¿Descartar la partida en curso?') && setGame(null)}>
            Descartar partida
          </Button>
        </Card>
      )}

      <Step n={1} title="Conecta Spotify Premium" done={loggedIn}>
        {loggedIn ? (
          <p className="text-sm text-neutral-400">
            Conectado.{' '}
            <button
              className="underline"
              onClick={() => {
                sp.logout()
                onLogout()
              }}
            >
              Cerrar sesión
            </button>
          </p>
        ) : (
          <>
            <p className="text-sm text-neutral-300">La música suena en tu parlante o TV con Spotify (Alexa, Chromecast, computador…).</p>
            <Button variant="primary" onClick={onLogin}>
              Iniciar sesión con Spotify
            </Button>
          </>
        )}
      </Step>

      <Step n={2} title="Arma tu mazo" done={decks.length > 0}>
        <p className="text-sm text-neutral-300">
          {decks.length
            ? `Tienes ${decks.length} ${decks.length === 1 ? 'mazo' : 'mazos'}.`
            : 'Importa una playlist tuya o genera canciones por años y estilos.'}
        </p>
        <Button variant={decks.length ? 'secondary' : 'primary'} disabled={!loggedIn} onClick={() => go({ name: 'decks' })}>
          {decks.length ? 'Mis mazos' : 'Crear mazo'}
        </Button>
      </Step>

      <Step n={3} title="Elige cómo jugar">
        <div className="rounded-xl bg-neutral-800/60 p-3 flex flex-col gap-3">
          <div className="flex gap-3 items-center">
            {/* Ilustración: carta revelada, como en la pantalla de juego */}
            <div className="w-24 shrink-0 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-700 text-black text-center py-3">
              <div className="text-3xl font-black">1985</div>
              <div className="text-[10px] font-semibold leading-tight px-1">Take on Me · a-ha</div>
            </div>
            <div>
              <h3 className="font-bold">🎵 Clásico</h3>
              <p className="text-xs text-neutral-400">1 celular en la mesa · líneas de tiempo en papel</p>
            </div>
          </div>
          <ul className="text-sm text-neutral-300 list-disc pl-5 flex flex-col gap-0.5">
            <li>La app pone la canción (2 min, se puede pausar) y revela año, título y portada.</li>
            <li>Marcas quién acertó y quién hizo Hitster; la app lleva las fichas.</li>
            <li>Cierra Spotify en el celular para no ver el título en la pantalla bloqueada.</li>
          </ul>
          <Button variant="primary" disabled={!ready} onClick={() => go({ name: 'setup' })}>
            Nueva partida
          </Button>
        </div>

        <div className="rounded-xl bg-neutral-800/60 p-3 flex flex-col gap-3">
          <div className="flex gap-3 items-center">
            <div className="w-24 shrink-0">
              <BingoBoard board={SAMPLE} size="sm" highlight={[0, 6, 12]} />
            </div>
            <div>
              <h3 className="font-bold">🎱 Bingo</h3>
              <p className="text-xs text-neutral-400">Computador en la TV · cada jugador con su celular</p>
            </div>
          </div>
          <ul className="text-sm text-neutral-300 list-disc pl-5 flex flex-col gap-0.5">
            <li>Los jugadores entran escaneando el QR de la TV (no necesitan Spotify).</li>
            <li>El color de la ruleta define la pregunta; se responde en el celular.</li>
            <li>Si aciertas, tachas una casilla de ese color. Línea completa = ¡BINGO!</li>
          </ul>
          <Button variant="primary" disabled={!ready} onClick={() => go({ name: 'bingo' })}>
            Abrir sala de bingo
          </Button>
        </div>
        {!ready && <p className="text-xs text-neutral-400 text-center">Completa los pasos 1 y 2 para jugar.</p>}
      </Step>

      <Button variant="ghost" onClick={() => go({ name: 'ayuda' })}>
        📖 Reglas completas
      </Button>
    </>
  )
}
