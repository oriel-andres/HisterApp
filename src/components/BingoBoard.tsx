import { COLOR_STYLE, type Cell, type Color } from '../bingo'

/** Tablero 5×5. `selectable` = color cuyas casillas libres se pueden tocar. */
export default function BingoBoard({
  board,
  selectable,
  onPick,
  removable,
  onUnpick,
  highlight,
  size = 'lg',
}: {
  board: Cell[]
  selectable?: Color | null
  onPick?: (i: number) => void
  /** Casillas marcadas en esta ronda que se pueden desmarcar. */
  removable?: number[]
  onUnpick?: (i: number) => void
  highlight?: number[] | null
  size?: 'sm' | 'lg'
}) {
  return (
    <div className={`grid grid-cols-5 ${size === 'lg' ? 'gap-1.5' : 'gap-0.5'}`}>
      {board.map((cell, i) => {
        const can = !!selectable && cell.c === selectable && !cell.m
        const undo = !!removable?.includes(i) && !!onUnpick
        const win = highlight?.includes(i)
        return (
          <button
            key={i}
            disabled={!can && !undo}
            onClick={() => (can ? onPick?.(i) : undo && onUnpick?.(i))}
            className={`aspect-square rounded-md ${COLOR_STYLE[cell.c].bg} flex items-center justify-center font-black text-black/80
              ${size === 'lg' ? 'text-2xl' : 'text-xs'}
              ${cell.m ? 'opacity-100' : selectable && !can ? 'opacity-25' : 'opacity-60'}
              ${can ? 'ring-4 ring-white animate-pulse' : ''} ${undo ? 'ring-4 ring-white/70' : ''} ${win ? 'ring-4 ring-amber-300' : ''}`}
          >
            {cell.m ? '✕' : ''}
          </button>
        )
      })}
    </div>
  )
}
