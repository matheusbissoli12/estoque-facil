import { ROTULO_SITUACAO, situacao } from '@/lib/estoque'
import { cn } from '@/lib/utils'

const COR = { low: 'text-bad', near: 'text-warn', ok: 'text-go' } as const

export function SituacaoTag({ quantidade, minimo }: { quantidade: number; minimo: number }) {
  const s = situacao({ quantidade, minimo })
  return <span className={cn('text-[13px] font-semibold whitespace-nowrap', COR[s])}>{ROTULO_SITUACAO[s]}</span>
}
