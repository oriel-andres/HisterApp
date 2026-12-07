import HowTo from './screens/HowTo'
import { useEffect, useState } from 'react'
import * as sp from './spotify'
import { useStore } from './store'
import { Button, ErrorBox } from './ui'
import { useAsync } from './useAsync'
import Home from './screens/Home'
import Decks from './screens/Decks'
import DeckEditor from './screens/DeckEditor'
import Setup from './screens/Setup'
import GameScreen from './screens/GameScreen'
import BingoHost from './screens/BingoHost'

export type Screen =
  | { name: 'home' }
  | { name: 'decks' }
  | { name: 'deck'; id: string }
  | { name: 'setup' }
  | { name: 'game' }
  | { name: 'bingo' }
  | { name: 'ayuda' }

export default function App() {
  const { loaded } = useStore()
  const [loggedIn, setLoggedIn] = useState(sp.isLoggedIn())
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const { error, run } = useAsync()

  useEffect(() => {
    run(async () => {
      await sp.handleRedirect()
      setLoggedIn(sp.isLoggedIn())
    })
  }, [])

  const go = (s: Screen) => {
    setScreen(s)
    window.scrollTo(0, 0)
  }

  let content
  if (!sp.hasClientId()) {
    content = <p className="pt-10">Falta configurar VITE_SPOTIFY_CLIENT_ID en .env.local.</p>
  } else if (!loggedIn && screen.name === 'ayuda') {
    content = <HowTo go={go} />
  } else if (!loggedIn) {
    content = (
      <div className="flex flex-col gap-4 pt-20 text-center">
        <div className="text-6xl">🎵</div>
        <h1 className="text-3xl font-extrabold">HitsterApp</h1>
        <ErrorBox error={error} />
        <Button variant="primary" big onClick={() => run(sp.login)}>
          Iniciar sesión con Spotify
        </Button>
        <Button big onClick={() => go({ name: 'ayuda' })}>
          📖 Cómo jugar
        </Button>
        <p className="text-sm text-neutral-400">Se necesita una cuenta de Spotify Premium para poner la música.</p>
      </div>
    )
  } else if (!loaded) {
    content = <p className="pt-10 text-center text-neutral-400">Cargando…</p>
  } else {
    content = (
      <>
        <ErrorBox error={error} />
        {screen.name === 'home' && <Home go={go} onLogout={() => setLoggedIn(false)} />}
        {screen.name === 'decks' && <Decks go={go} />}
        {screen.name === 'deck' && <DeckEditor id={screen.id} go={go} />}
        {screen.name === 'setup' && <Setup go={go} />}
        {screen.name === 'game' && <GameScreen go={go} />}
        {screen.name === 'bingo' && <BingoHost go={go} />}
        {screen.name === 'ayuda' && <HowTo go={go} />}
      </>
    )
  }

  return <main className={`mx-auto ${screen.name === 'bingo' ? 'max-w-6xl' : 'max-w-md'} px-4 pb-10 flex flex-col gap-4 pt-[env(safe-area-inset-top)]`}>{content}</main>
}
