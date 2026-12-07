import { cva } from 'class-variance-authority'

export const buttonVariants = cva(
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-semibold whitespace-nowrap transition-[background-color,border-color,box-shadow,color] outline-none focus-visible:ring-3 focus-visible:ring-go/30 disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-[color-mix(in_srgb,var(--go)_88%,#000)]',
        outline: 'border border-input bg-card text-foreground shadow-xs hover:border-border-strong hover:bg-surface',
        ghost: 'text-foreground hover:bg-surface',
        destructive: 'bg-bad text-white shadow-xs hover:bg-[color-mix(in_srgb,var(--bad)_88%,#000)]',
        link: 'min-h-0 px-0 text-go-ink underline-offset-4 hover:underline',
      },
      size: { default: '', sm: 'min-h-9 px-3 text-sm', icon: 'size-10 min-h-10 px-0' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
