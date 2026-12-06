import type { Game } from '../types'

export default function Scoreboard({ game }: { game: Game }) {
  return (
    <div className="rounded-2xl bg-neutral-900 divide-y divide-neutral-800">
      {game.players.map((p, i) => {
        const isTurn = i === game.turnIndex && game.status === 'jugando'
        return (
          <div key={p.id} className={`flex items-center gap-3 px-4 py-2.5 ${isTurn ? 'bg-emerald-950/60' : ''}`}>
            <span className="w-4">{isTurn ? '▶' : ''}</span>
            <span className={`flex-1 truncate ${isTurn ? 'font-bold' : ''}`}>{p.name}</span>
            <span className="tabular-nums">
              🃏 {p.cards.length}/{game.target}
            </span>
            {game.tokensMode === 'app' && <span className="tabular-nums w-10 text-right">🪙 {p.tokens}</span>}
          </div>
        )
      })}
    </div>
  )
}
