import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const TOM = {
  info: 'border-go/25 bg-mist text-foreground',
  aviso: 'border-warn/30 bg-warn-bg text-foreground',
  erro: 'border-bad/30 bg-bad-bg text-bad',
} as const

/** Caixa de mensagem (confirmação, alerta, erro). */
export function Aviso({ tom = 'info', className, ...props }: ComponentProps<'div'> & { tom?: keyof typeof TOM }) {
  return <div className={cn('rounded-lg border px-3.5 py-3 text-sm', TOM[tom], className)} {...props} />
}
