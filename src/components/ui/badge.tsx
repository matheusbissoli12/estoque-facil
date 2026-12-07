import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const TOM = {
  neutro: 'bg-surface text-muted-foreground ring-border',
  ok: 'bg-mist text-go-ink ring-go/20',
  aviso: 'bg-warn-bg text-warn ring-warn/25',
  erro: 'bg-bad-bg text-bad ring-bad/20',
  escuro: 'bg-foreground text-background ring-transparent',
} as const

export type TomBadge = keyof typeof TOM

/** Etiqueta curta (situação, origem, status). Com `ponto`, mostra a bolinha de cor antes do texto. */
export function Badge({ tom = 'neutro', ponto = false, className, children, ...props }: ComponentProps<'span'> & { tom?: TomBadge; ponto?: boolean }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset', TOM[tom], className)}
      {...props}
    >
      {ponto && <i className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  )
}
