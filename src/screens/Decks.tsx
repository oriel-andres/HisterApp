import { useState } from 'react'
import * as sp from '../spotify'
import { uid } from '../game'
import { trackToSong } from '../songs'
import { useStore } from '../store'
import { Button, Card, ErrorBox, Header, inputCls } from '../ui'
import { useAsync } from '../useAsync'
import type { Screen } from '../App'

export default function Decks({ go }: { go: (s: Screen) => void }) {
  const { decks, saveDeck } = useStore()
  const [link, setLink] = useState('')
  const { error, busy, run } = useAsync()

  const importPlaylist = () =>
    run(async () => {
      const id = sp.playlistIdFrom(link)
      const [name, tracks] = await Promise.all([sp.getPlaylistName(id), sp.getPlaylistTracks(id)])
      if (!tracks.length) throw new Error('La playlist no tiene canciones (o no se pudo leer).')
      // Evitar duplicados dentro del mazo
      const songs = [...new Map(tracks.map((t) => [t.uri, trackToSong(t)])).values()]
      const deck = { id: uid(), name, sourcePlaylistId: id, createdAt: Date.now(), playedOn: [], songs }
      await saveDeck(deck)
      setLink('')
      go({ name: 'deck', id: deck.id })
    })

  const createEmpty = () =>
    run(async () => {
      const deck = { id: uid(), name: 'Nuevo mazo', createdAt: Date.now(), playedOn: [], songs: [] }
      await saveDeck(deck)
      go({ name: 'deck', id: deck.id })
    })

  return (
    <>
      <Header title="Mis mazos" onBack={() => go({ name: 'home' })} />
      <ErrorBox error={error} />

      <Card>
        <h2 className="font-semibold">Importar playlist de Spotify</h2>
        <input className={inputCls} placeholder="Link de una playlist tuya" value={link} onChange={(e) => setLink(e.target.value)} />
        <Button variant="primary" onClick={importPlaylist} disabled={!link || busy}>
          {busy ? 'Importando…' : 'Importar'}
        </Button>
        <Button onClick={createEmpty} disabled={busy}>
          O crear un mazo vacío y buscar canciones
        </Button>
      </Card>

      {decks.map((d) => {
        const nuevas = d.songs.filter((s) => s.playCount === 0).length
        return (
          <button key={d.id} onClick={() => go({ name: 'deck', id: d.id })} className="text-left rounded-2xl bg-neutral-900 p-4">
            <div className="font-semibold">{d.name}</div>
            <div className="text-sm text-neutral-400">
              {d.songs.length} canciones · {nuevas} sin sonar
              {d.playedOn.length > 0 && ` · jugado ${d.playedOn.length} ${d.playedOn.length === 1 ? 'vez' : 'veces'}, último ${new Date(d.playedOn[d.playedOn.length - 1]).toLocaleDateString('es-CL')}`}
            </div>
          </button>
        )
      })}
    </>
  )
}
