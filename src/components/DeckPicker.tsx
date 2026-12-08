import type { Deck } from '../types'

/** Selección de uno o varios mazos. */
export default function DeckPicker({ decks, value, onChange }: { decks: Deck[]; value: string[]; onChange: (ids: string[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {decks.map((d) => (
        <label key={d.id} className="flex items-center gap-3">
          <input
            type="checkbox"
            className="w-5 h-5"
            checked={value.includes(d.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, d.id] : value.filter((x) => x !== d.id))}
          />
          <span className="flex-1">{d.name}</span>
          <span className="text-sm text-neutral-400">{d.songs.length}</span>
        </label>
      ))}
    </div>
  )
}
