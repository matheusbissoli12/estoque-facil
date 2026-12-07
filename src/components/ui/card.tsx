import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-xl border border-border bg-card p-5 text-card-foreground shadow-card', className)} {...props} />
}

/** Cabeçalho de cartão: título, linha de apoio opcional e ações à direita. */
export function CardTitulo({
  titulo,
  apoio,
  children,
  className,
}: {
  titulo: ReactNode
  apoio?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2', className)}>
      <div>
        <h2 className="text-base font-semibold">{titulo}</h2>
        {apoio && <p className="mt-0.5 text-[13px] text-muted-foreground">{apoio}</p>}
      </div>
      {children}
    </div>
  )
}
