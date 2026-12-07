import { cn } from '@/lib/utils'

/** Símbolo: etiqueta verde com três barras de nível (o mesmo desenho do favicon). */
export function Simbolo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8 shrink-0', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#00a862" />
      <rect x="8" y="18" width="4" height="7" rx="1" fill="#fff" />
      <rect x="14" y="12" width="4" height="13" rx="1" fill="#fff" />
      <rect x="20" y="7" width="4" height="18" rx="1" fill="#fff" />
    </svg>
  )
}

/** Logo: símbolo + nome. */
export function Marca({ className = '' }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5 font-display text-lg font-bold tracking-tight', className)}>
      <Simbolo />
      Estoque Fácil
    </div>
  )
}
