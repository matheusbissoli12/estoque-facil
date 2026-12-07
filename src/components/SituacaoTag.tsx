import { Badge } from '@/components/ui/badge'
import { ROTULO_SITUACAO, situacao } from '@/lib/estoque'

const TOM = { low: 'erro', near: 'aviso', ok: 'ok' } as const

export function SituacaoTag({ quantidade, minimo }: { quantidade: number; minimo: number }) {
  const s = situacao({ quantidade, minimo })
  return <Badge tom={TOM[s]} ponto>{ROTULO_SITUACAO[s]}</Badge>
}
