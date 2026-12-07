import { qtd } from '@/lib/format'
import { situacao } from '@/lib/estoque'
import { cn } from '@/lib/utils'

const COR = { low: 'bg-bad', near: 'bg-warn', ok: 'bg-go' } as const

/**
 * Etiqueta de prateleira: nome, "14 / mín 10" e a barra de nível com o traço
 * preto marcando o mínimo. `escala` é o maior valor da lista, para as barras
 * serem comparáveis entre si.
 */
export function NivelEstoque({
  nome,
  quantidade,
  minimo,
  escala,
  compacto = false,
}: {
  nome: string
  quantidade: number
  minimo: number
  escala: number
  compacto?: boolean
}) {
  const s = situacao({ quantidade, minimo })
  const pct = (v: number) => `${Math.min(100, (v / Math.max(escala, 1)) * 100)}%`
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b border-border py-2.5 text-sm last:border-b-0">
      <span className="truncate font-medium" title={nome}>{nome}</span>
      <span className="text-right whitespace-nowrap tabular-nums">
        {qtd(quantidade)} <span className="text-xs text-muted-foreground">/ mín {qtd(minimo)}</span>
      </span>
      {!compacto && (
        <div
          className="relative col-span-full h-2 overflow-hidden rounded-full bg-surface ring-1 ring-border ring-inset"
          role="meter"
          aria-label={`Nível de ${nome}`}
          aria-valuenow={quantidade}
          aria-valuemin={0}
          aria-valuemax={escala}
        >
          <i className={cn('absolute inset-y-0 left-0 rounded-full transition-[width] duration-400', COR[s])} style={{ width: pct(quantidade) }} />
          <u className="absolute -inset-y-0.5 w-0.5 bg-foreground" style={{ left: pct(minimo) }} aria-hidden />
        </div>
      )}
    </div>
  )
}

