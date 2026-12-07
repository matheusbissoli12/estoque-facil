import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'min-h-11 w-full rounded-lg border border-input bg-card px-3 text-[15px] text-foreground shadow-xs transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/80 focus-visible:border-go focus-visible:ring-3 focus-visible:ring-go/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-bad aria-invalid:ring-bad/15',
        className,
      )}
      {...props}
    />
  )
}

/** Select nativo com o mesmo visual do Input (classe .campo-select em index.css). */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn('campo-select', className)} {...props} />
}
