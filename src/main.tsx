import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import BingoPlayer from './screens/BingoPlayer'
import { StoreProvider } from './store'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Los jugadores de Bingo entran por link y no necesitan Spotify ni mazos. */}
    {window.location.hash.startsWith('#/jugar') ? (
      <BingoPlayer />
    ) : (
      <StoreProvider>
        <App />
      </StoreProvider>
    )}
  </StrictMode>,
)
