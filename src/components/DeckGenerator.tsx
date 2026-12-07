import { useState } from 'react'
import { generate, GENRE_SUGGESTIONS, type GeneratorOptions, type Progress } from '../generator'
import type { Song } from '../types'
import { Button, Card, ErrorBox, inputCls } from '../ui'
import { useAsync } from '../useAsync'

const numCls = 'w-20 rounded-lg bg-neutral-800 border border-neutral-700 px-2 py-1.5 text-center'

export default function DeckGenerator({ existing, onAdd }: { existing: Set<string>; onAdd: (songs: Song[]) => void }) {
  const [open, setOpen] = useState(false)
  const [opts, setOpts] = useState<GeneratorOptions>({
    count: 50,
    yearFrom: 1980,
    yearTo: 2010,
    genres: [],
    keywords: '',
    popularOnly: true,
    excludeVersions: true,
    maxPerArtist: 2,
    originalYear: true,
  })
  const [customGenre, setCustomGenre] = useState('')
  const [progress, setProgress] = useState<Progress>({ found: 0, checked: 0 })
  const [preview, setPreview] = useState<Song[] | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const { error, busy, run } = useAsync()

  const set = <K extends keyof GeneratorOptions>(k: K, v: GeneratorOptions[K]) => setOpts((o) => ({ ...o, [k]: v }))
  const toggleGenre = (g: string) =>
    set('genres', opts.genres.includes(g) ? opts.genres.filter((x) => x !== g) : [...opts.genres, g])
  const num = (v: string, fallback: number) => parseInt(v, 10) || fallback

  const start = () =>
    run(async () => {
      setProgress({ found: 0, checked: 0 })
      setPreview(null)
      const tracks = await generate(opts, existing, setProgress)
      if (!tracks.length) throw new Error('No se encontraron canciones con esos filtros. Prueba ampliar años o géneros.')
      setPreview(tracks)
      setSelected(new Set(tracks.map((t) => t.uri)))
    })

  const add = () => {
    if (!preview) return
    onAdd(preview.filter((t) => selected.has(t.uri)))
    setPreview(null)
    setOpen(false)
  }

  if (!open) {
    return (
      <Button variant="primary" onClick={() => setOpen(true)}>
        ✨ Generar canciones con filtros
      </Button>
    )
  }

  return (
    <Card className="border border-emerald-700">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold">✨ Generar canciones</h2>
        <button className="text-neutral-400" onClick={() => setOpen(false)} aria-label="Cerrar">
          ✕
        </button>
      </div>
      <ErrorBox error={error} />

      {!preview && (
        <>
          <label className="flex items-center justify-between">
            Cantidad de canciones
            <input type="number" inputMode="numeric" className={numCls} value={opts.count} onChange={(e) => set('count', Math.min(300, num(e.target.value, 50)))} />
          </label>
          <div className="flex items-center justify-between">
            Años
            <div className="flex items-center gap-2">
              <input type="number" inputMode="numeric" className={numCls} value={opts.yearFrom} onChange={(e) => set('yearFrom', num(e.target.value, 1950))} />
              –
              <input type="number" inputMode="numeric" className={numCls} value={opts.yearTo} onChange={(e) => set('yearTo', num(e.target.value, 2025))} />
            </div>
          </div>

          <div>
            <p className="mb-2">Estilos {opts.genres.length === 0 && <span className="text-sm text-neutral-400">(ninguno = todos)</span>}</p>
            <div className="flex flex-wrap gap-1.5">
              {[...new Set([...GENRE_SUGGESTIONS, ...opts.genres])].map((g) => (
                <button
                  key={g}
                  onClick={() => toggleGenre(g)}
                  className={`rounded-full px-3 py-1 text-sm ${opts.genres.includes(g) ? 'bg-emerald-500 text-black font-semibold' : 'bg-neutral-800 border border-neutral-700'}`}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="flex gap-2 mt-2">
              <input className={inputCls} placeholder="Otro estilo (ej. chilean rock)" value={customGenre} onChange={(e) => setCustomGenre(e.target.value)} />
              <Button
                disabled={!customGenre.trim()}
                onClick={() => {
                  const g = customGenre.trim().toLowerCase()
                  if (!opts.genres.includes(g)) set('genres', [...opts.genres, g])
                  setCustomGenre('')
                }}
              >
                +
              </Button>
            </div>
          </div>

          <input className={inputCls} placeholder="Palabra clave o artista (opcional)" value={opts.keywords} onChange={(e) => set('keywords', e.target.value)} />

          <label className="flex items-center gap-2">
            <input type="checkbox" className="w-5 h-5" checked={opts.popularOnly} onChange={(e) => set('popularOnly', e.target.checked)} />
            Solo canciones populares (las más escuchadas)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="w-5 h-5" checked={opts.originalYear} onChange={(e) => set('originalYear', e.target.checked)} />
            Usar el año original de la canción (MusicBrainz; más lento, pero incluye recopilatorios y corrige remasters)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="w-5 h-5" checked={opts.excludeVersions} onChange={(e) => set('excludeVersions', e.target.checked)} />
            Excluir versiones en vivo, karaoke, acústicas y covers
          </label>
          <label className="flex items-center justify-between">
            Máximo por artista
            <input type="number" inputMode="numeric" className={numCls} value={opts.maxPerArtist} onChange={(e) => set('maxPerArtist', Math.max(1, num(e.target.value, 2)))} />
          </label>

          <Button variant="primary" big onClick={start} disabled={busy || opts.yearFrom > opts.yearTo}>
            {busy
              ? `Buscando… ${progress.found} de ${opts.count}${opts.originalYear ? ` · ${progress.checked} revisadas` : ''}`
              : 'Generar'}
          </Button>
          <p className="text-xs text-neutral-400">
            Spotify entrega 10 resultados por consulta, así que la app hace varias búsquedas; puede tardar unos segundos.
          </p>
        </>
      )}

      {preview && (
        <>
          <p className="text-sm text-neutral-300">
            {preview.length < opts.count
              ? `Spotify solo tenía ${preview.length} canciones que cumplen los filtros (pediste ${opts.count}). Prueba ampliar años, estilos o el máximo por artista.`
              : `${preview.length} canciones encontradas.`}{' '}
            {selected.size} seleccionadas. Desmarca las que no quieras.
          </p>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => setSelected(new Set(preview.map((t) => t.uri)))}>
              Todas
            </Button>
            <Button className="flex-1" onClick={() => setSelected(new Set())}>
              Ninguna
            </Button>
          </div>
          <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto">
            {preview.map((t) => {
              const on = selected.has(t.uri)
              return (
                <label key={t.uri} className={`flex items-center gap-3 ${on ? '' : 'opacity-40'}`}>
                  <input
                    type="checkbox"
                    className="w-5 h-5 shrink-0"
                    checked={on}
                    onChange={() => {
                      const next = new Set(selected)
                      if (on) next.delete(t.uri)
                      else next.add(t.uri)
                      setSelected(next)
                    }}
                  />
                  {t.cover && <img src={t.cover} alt="" className="w-10 h-10 rounded" />}
                  <div className="flex-1 min-w-0">
                    <div className="truncate">{t.title}</div>
                    <div className="text-sm text-neutral-400 truncate">
                      {t.artists} · {t.year}
                      {t.year !== t.spotifyYear && <span className="text-neutral-500"> (álbum {t.spotifyYear})</span>}
                    </div>
                  </div>
                </label>
              )
            })}
          </div>
          <Button variant="primary" big onClick={add} disabled={!selected.size}>
            Agregar {selected.size} al mazo
          </Button>
          <Button onClick={() => setPreview(null)}>Volver a los filtros</Button>
        </>
      )}
    </Card>
  )
}
