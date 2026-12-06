import type { Song } from '../types'

export default function SongCard({ song }: { song: Pick<Song, 'title' | 'artists' | 'year' | 'cover'> }) {
  return (
    <div className="flex flex-col items-center text-center gap-1">
      {song.cover && <img src={song.cover} alt="" className="w-40 h-40 rounded-xl shadow-lg" />}
      <div className="text-6xl font-black text-amber-400 tabular-nums">{song.year}</div>
      <div className="text-xl font-bold">{song.title}</div>
      <div className="text-neutral-300">{song.artists}</div>
    </div>
  )
}
