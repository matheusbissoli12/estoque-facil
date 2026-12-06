import { Link } from 'react-router'
import { Cabecalho } from '@/components/AppLayout'
import { NivelEstoque } from '@/components/NivelEstoque'
import { Card } from '@/components/ui/card'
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
      <Cabecalho titulo={titulo} apoio={loja.nome} />

      <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <Kpi rotulo="Abaixo do mínimo" valor={produtos.isPending ? '—' : String(abaixo)} alerta={abaixo > 0} para="/estoque" />
        <Kpi rotulo="Itens em estoque" valor={produtos.isPending ? '—' : qtd(itens)} />
        <Kpi rotulo="Valor em estoque (custo)" valor={produtos.isPending ? '—' : brl(valor)} />
        <Kpi
          rotulo="Vendas hoje"
          valor={vendasHoje.data ? brl(vendasHoje.data.total) : '—'}
          detalhe={vendasHoje.data ? `${vendasHoje.data.quantidade} venda${vendasHoje.data.quantidade === 1 ? '' : 's'}` : undefined}
        />
      </div>

      {!produtos.isPending && ativos.length === 0 ? (
        <Card className="grid justify-items-start gap-3 border-dashed bg-mist">
          <h2 className="text-xl font-bold">Cadastre seus produtos</h2>
          <p className="text-sm">
            Dê entrada pela nota fiscal do fornecedor ou cadastre à mão. Depois defina o mínimo de cada produto — é ele que
            dispara o aviso no WhatsApp.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/entrada" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-semibold text-primary-foreground">
              Entrada por NF-e
            </Link>
            <Link to="/estoque" className="inline-flex min-h-11 items-center rounded-[10px] border border-border bg-card px-4 font-semibold">
              Cadastrar à mão
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid gap-5 min-[901px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Card>
            <h2 className="text-[17px] font-bold">
              Nível do estoque <span className="font-sans text-sm font-normal text-muted-foreground">— traço = mínimo definido</span>
            </h2>
            <div className="mt-2">
              {niveis.slice(0, LIMITE_NIVEIS).map((p) => (
                <NivelEstoque key={p.id} nome={p.nome} quantidade={p.quantidade} minimo={p.minimo} escala={escala} />
              ))}
            </div>
            {niveis.length > LIMITE_NIVEIS && (
              <Link to="/estoque" className="mt-3 inline-block text-sm font-semibold text-go hover:underline">
                Ver todos os {niveis.length} produtos
              </Link>
            )}
          </Card>

          <Card>
            <h2 className="text-[17px] font-bold">Últimas movimentações</h2>
            <ul className="mt-2">
              {(movs.data ?? []).map((m) => (
                <li key={m.id} className="flex justify-between gap-2.5 border-b border-border py-2 text-sm last:border-b-0">
                  <span>
                    <span aria-hidden className={m.quantidade < 0 ? 'text-bad' : 'text-go'}>{m.quantidade < 0 ? '⬇' : '⬆'} </span>
                    {descreverMovimentacao(m, qtd)}
                  </span>
                  <time dateTime={m.created_at} className="whitespace-nowrap text-muted-foreground">{dataHora(m.created_at)}</time>
                </li>
              ))}
            </ul>
            {movs.data?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">Sem movimentações.</p>}
            {movs.isError && <p className="mt-2 text-sm text-bad">{mensagemDeErro(movs.error)}</p>}
          </Card>
        </div>
      )}
    </>
  )
}

function Kpi({ rotulo, valor, detalhe, alerta = false, para }: { rotulo: string; valor: string; detalhe?: string; alerta?: boolean; para?: string }) {
  const conteudo = (
    <>
      <span className="text-sm text-muted-foreground">{rotulo}</span>
      <b className="block font-display text-[clamp(24px,3vw,32px)] font-bold whitespace-nowrap">{valor}</b>
      {detalhe && <span className="text-[13px] text-muted-foreground">{detalhe}</span>}
    </>
  )
  const classe = cn('block rounded-[14px] border border-border bg-card p-4', alerta && 'border-go bg-mist')
  return para ? (
    <Link to={para} className={cn(classe, 'hover:border-go focus-visible:outline-3 focus-visible:outline-ring')}>
      {conteudo}
    </Link>
  ) : (
    <div className={classe}>{conteudo}</div>
  )
}
