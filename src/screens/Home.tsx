import * as sp from '../spotify'
import { useStore } from '../store'
import { Button, Card } from '../ui'
import type { Screen } from '../App'

export default function Home({ go, onLogout }: { go: (s: Screen) => void; onLogout: () => void }) {
  const { game, decks, setGame } = useStore()
  const ongoing = game && game.status !== 'terminada'

  return (
    <>
      <div className="text-center pt-10 pb-4">
        <div className="text-6xl">🎵</div>
        <h1 className="text-3xl font-extrabold mt-2">HitsterApp</h1>
        <p className="text-neutral-400">Tus canciones, tu línea de tiempo</p>
      </div>

      {ongoing && (
        <Card className="border border-emerald-700">
          <p>
            Hay una partida en curso con {game.players.map((p) => p.name).join(', ')}.
          </p>
          <Button variant="primary" big onClick={() => go({ name: 'game' })}>
            Continuar partida
          </Button>
          <Button variant="ghost" onClick={() => confirm('¿Descartar la partida en curso?') && setGame(null)}>
            Descartar partida
          </Button>
        </Card>
      )}

      <Button variant={ongoing ? 'secondary' : 'primary'} big onClick={() => go({ name: 'setup' })} disabled={!decks.length}>
        Nueva partida
      </Button>
      {!decks.length && <p className="text-sm text-neutral-400 text-center">Primero crea un mazo con tus canciones.</p>}
      <Button big onClick={() => go({ name: 'bingo' })} disabled={!decks.length}>
        🎱 Bingo (TV + celulares)
      </Button>
      <Button big onClick={() => go({ name: 'decks' })}>
        Mis mazos ({decks.length})
      </Button>

      <Button big onClick={() => go({ name: 'ayuda' })}>
        📖 Cómo jugar
      </Button>

      <Button
        variant="ghost"
        className="mt-6"
        onClick={() => {
          sp.logout()
          onLogout()
        }}
      >
        Cerrar sesión de Spotify
      </Button>
    </>
  )
}
