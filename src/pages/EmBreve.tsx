import { Cabecalho } from '@/components/AppLayout'
import { Card } from '@/components/ui/card'

/** Página provisória para as telas que entram nos próximos passos da ordem de implementação. */
export function EmBreve({ titulo, apoio, passo }: { titulo: string; apoio: string; passo: number }) {
  return (
    <>
      <Cabecalho titulo={titulo} apoio={apoio} />
      <Card className="border-dashed bg-mist">
        <p className="text-sm">
          Esta tela entra no <b>passo {passo}</b> da ordem de implementação (veja o CLAUDE.md). O protótipo
          em <code>docs/prototipo.html</code> mostra como ela vai funcionar.
        </p>
      </Card>
    </>
  )
}
