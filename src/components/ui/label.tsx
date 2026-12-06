import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('grid gap-1 text-[13px] text-muted-foreground', className)} {...props} />
}

/** Mensagem de erro abaixo de um campo. */
export function FieldError({ children }: { children?: string }) {
  if (!children) return null
  return <span className="text-[13px] text-bad" role="alert">{children}</span>
}
