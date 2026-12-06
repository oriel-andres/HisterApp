import type { Track } from './spotify'
import type { Song } from './types'

export function trackToSong(t: Track): Song {
  const year = parseInt(t.album.release_date.slice(0, 4), 10) || 0
  return {
    uri: t.uri,
    title: t.name,
    artists: t.artists.map((a) => a.name).join(', '),
    year,
    spotifyYear: year,
    cover: t.album.images[1]?.url ?? t.album.images[0]?.url,
    playCount: 0,
  }
}
