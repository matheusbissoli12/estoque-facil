import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Boxes, PackagePlus, Receipt, Wallet, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Cabecalho, Carregando } from '@/components/AppLayout'
import { NivelEstoque } from '@/components/NivelEstoque'
import { LinkBotao } from '@/components/ui/button'
import { Card, CardTitulo } from '@/components/ui/card'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { useMovimentacoes } from '@/hooks/useMovimentacoes'
import { useProdutos } from '@/hooks/useProdutos'
import { useVendasHoje } from '@/hooks/useVendas'
import { descreverMovimentacao, escalaNivel, porCriticidade, situacao } from '@/lib/estoque'
import { brl, dataHora, qtd } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'
import { cn } from '@/lib/utils'

/** Quantos produtos mostrar no bloco de níveis antes do link "ver todos". */
const LIMITE_NIVEIS = 12

export default function Painel() {
  const loja = useLojaAtual()
  const produtos = useProdutos(loja.id)
  const movs = useMovimentacoes(loja.id)
  const vendasHoje = useVendasHoje(loja.id)

  const ativos = (produtos.data ?? []).filter((p) => p.ativo)
  const abaixo = ativos.filter((p) => situacao(p) === 'low').length
  const itens = ativos.reduce((a, p) => a + p.quantidade, 0)
  const valor = ativos.reduce((a, p) => a + p.quantidade * p.custo, 0)
  const niveis = porCriticidade(ativos)
  const escala = escalaNivel(ativos)

  const titulo = produtos.isPending
    ? 'Painel'
    : ativos.length === 0
      ? 'Vamos começar'
      : abaixo
        ? `${abaixo} produto${abaixo > 1 ? 's' : ''} abaixo do mínimo`
        : 'Estoque em dia'

  if (produtos.isError && !produtos.data) {
    return (
      <>
        <Cabecalho titulo="Painel" />
        <p className="text-bad" role="alert">{mensagemDeErro(produtos.error)}</p>
      </>
    )
  }

  return (
    <>
      <Cabecalho titulo={titulo} apoio={<>{loja.nome} · {hoje()}</>} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 min-[1100px]:grid-cols-4">
        <Kpi
          icone={AlertTriangle}
          rotulo="Abaixo do mínimo"
          valor={produtos.isPending ? '—' : String(abaixo)}
          detalhe={abaixo > 0 ? 'Ver produtos' : 'Nenhum produto em falta'}
          alerta={abaixo > 0}
          para="/estoque"
        />
        <Kpi icone={Boxes} rotulo="Itens em estoque" valor={produtos.isPending ? '—' : qtd(itens)} detalhe={`${ativos.length} produtos ativos`} />
        <Kpi icone={Wallet} rotulo="Valor em estoque" valor={produtos.isPending ? '—' : brl(valor)} detalhe="pelo custo de compra" />
        <Kpi
          icone={Receipt}
          rotulo="Vendas hoje"
          valor={vendasHoje.data ? brl(vendasHoje.data.total) : '—'}
          detalhe={vendasHoje.data ? `${vendasHoje.data.quantidade} venda${vendasHoje.data.quantidade === 1 ? '' : 's'}` : undefined}
        />
      </div>

      {produtos.isPending ? (
        <Carregando />
      ) : ativos.length === 0 ? (
        <Card className="grid justify-items-center gap-3 border-dashed px-6 py-12 text-center shadow-none">
          <span className="grid size-12 place-items-center rounded-xl bg-mist text-go-ink" aria-hidden>
            <PackagePlus className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">Cadastre seus produtos</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            Dê entrada pela nota fiscal do fornecedor ou cadastre à mão. Depois defina o mínimo de cada produto — é ele que
            dispara o aviso no WhatsApp.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2.5">
            <LinkBotao to="/entrada">Entrada por NF-e</LinkBotao>
            <LinkBotao to="/estoque" variant="outline">Cadastrar à mão</LinkBotao>
          </div>
        </Card>
      ) : (
        <div className="grid items-start gap-5 min-[901px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Card>
            <CardTitulo titulo="Nível do estoque" apoio="Mais críticos primeiro · o traço marca o mínimo definido">
              <Link to="/estoque" className="inline-flex items-center gap-1 text-sm font-medium text-go-ink hover:underline">
                Estoque <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </CardTitulo>
            <div className="mt-3">
              {niveis.slice(0, LIMITE_NIVEIS).map((p) => (
                <NivelEstoque key={p.id} nome={p.nome} quantidade={p.quantidade} minimo={p.minimo} escala={escala} />
              ))}
            </div>
            {niveis.length > LIMITE_NIVEIS && (
              <Link to="/estoque" className="mt-3 inline-block text-sm font-medium text-go-ink hover:underline">
                Ver todos os {niveis.length} produtos
              </Link>
            )}
          </Card>

          <Card>
            <CardTitulo titulo="Últimas movimentações" apoio="Entradas, vendas e ajustes" />
            <ul className="mt-3">
              {(movs.data ?? []).map((m) => {
                const saida = m.quantidade < 0
                const Icone = saida ? ArrowDownRight : ArrowUpRight
                return (
                  <li key={m.id} className="flex items-start gap-3 border-b border-border py-2.5 text-sm last:border-b-0">
                    <span
                      className={cn('mt-0.5 grid size-7 shrink-0 place-items-center rounded-full', saida ? 'bg-bad-bg text-bad' : 'bg-mist text-go-ink')}
                      aria-label={saida ? 'Saída' : 'Entrada'}
                    >
                      <Icone className="size-4" aria-hidden />
                    </span>
                    <span className="flex-1">{descreverMovimentacao(m, qtd)}</span>
                    <time dateTime={m.created_at} className="pt-0.5 text-xs whitespace-nowrap text-muted-foreground">{dataHora(m.created_at)}</time>
                  </li>
                )
              })}
            </ul>
            {movs.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Sem movimentações.</p>}
            {movs.isError && <p className="mt-2 text-sm text-bad">{mensagemDeErro(movs.error)}</p>}
          </Card>
        </div>
      )}
    </>
  )
}

/** "segunda-feira, 7 de dezembro" no horário de Brasília. */
function hoje() {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
}

function Kpi({
  icone: Icone,
  rotulo,
  valor,
  detalhe,
  alerta = false,
  para,
}: {
  icone: LucideIcon
  rotulo: string
  valor: string
  detalhe?: string
  alerta?: boolean
  para?: string
}) {
  const conteudo = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">{rotulo}</span>
        <span className={cn('grid size-8 place-items-center rounded-lg', alerta ? 'bg-bad-bg text-bad' : 'bg-surface text-muted-foreground')} aria-hidden>
          <Icone className="size-4" />
        </span>
      </span>
      <b className={cn('mt-2 block font-display text-[clamp(20px,2.4vw,30px)] font-bold whitespace-nowrap tabular-nums', alerta && 'text-bad')}>{valor}</b>
      {detalhe && <span className="mt-0.5 block text-[13px] text-muted-foreground">{detalhe}</span>}
    </>
  )
  const classe = cn('block rounded-xl border border-border bg-card p-4 shadow-card', alerta && 'border-bad/30')
  return para ? (
    <Link to={para} className={cn(classe, 'transition-[border-color,box-shadow] outline-none hover:border-border-strong hover:shadow-pop focus-visible:ring-3 focus-visible:ring-go/30')}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  )
}
