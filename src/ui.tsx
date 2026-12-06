// Componentes visuales básicos reutilizables.
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'reveal' | 'secondary' | 'danger' | 'ghost'
const variants: Record<Variant, string> = {
  primary: 'bg-emerald-500 text-black font-bold',
  reveal: 'bg-amber-400 text-black font-bold',
  secondary: 'bg-neutral-800 border border-neutral-700',
  danger: 'bg-red-900/70 border border-red-800',
  ghost: 'text-neutral-400 underline',
}

export function Button({
  variant = 'secondary',
  big,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; big?: boolean }) {
  return (
    <button
      className={`rounded-xl px-4 ${big ? 'py-4 text-lg' : 'py-2.5'} ${variants[variant]} disabled:opacity-40 active:scale-[.98] transition ${className}`}
      {...props}
    />
  )
}

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`rounded-2xl bg-neutral-900 p-4 flex flex-col gap-3 ${className}`}>{children}</section>
)

export function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <header className="flex items-center gap-3 pt-2">
      {onBack && (
        <button onClick={onBack} className="text-2xl px-2" aria-label="Volver">
          ‹
        </button>
      )}
      <h1 className="text-xl font-bold">{title}</h1>
    </header>
  )
}

export const ErrorBox = ({ error }: { error: string }) =>
  error ? <p className="rounded-xl bg-red-950 border border-red-900 p-3 text-sm break-words">{error}</p> : null

export const inputCls = 'w-full rounded-xl bg-neutral-800 border border-neutral-700 px-3 py-2.5'
