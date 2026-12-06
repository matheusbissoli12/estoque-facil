import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Cabecalho } from '@/components/AppLayout'
import { ProdutoDialog } from '@/components/ProdutoDialog'
import { SituacaoTag } from '@/components/SituacaoTag'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { useAtualizarMinimo, useProdutos, type Produto } from '@/hooks/useProdutos'
import { combinaBusca, situacao } from '@/lib/estoque'
import { brl, qtd } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'

type Filtro = '' | 'low' | 'near' | 'inativos'

export default function Estoque() {
  const loja = useLojaAtual()
  const produtos = useProdutos(loja.id)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('')
  const [dialogo, setDialogo] = useState<{ aberto: boolean; produto: Produto | null }>({ aberto: false, produto: null })

  const lista = useMemo(() => {
    const todos = produtos.data ?? []
    return todos.filter((p) => {
      if (filtro === 'inativos') return !p.ativo && combinaBusca(p, busca)
      if (!p.ativo) return false
      if (filtro && situacao(p) !== filtro) return false
      return combinaBusca(p, busca)
    })
  }, [produtos.data, busca, filtro])

  const abrir = (produto: Produto | null) => setDialogo({ aberto: true, produto })
  const temProdutos = (produtos.data ?? []).some((p) => p.ativo)

  return (
    <>
      <Cabecalho titulo="Estoque" apoio="Edite o mínimo direto na tabela; o alerta do WhatsApp usa esse número.">
        <Button onClick={() => abrir(null)}>
          <Plus className="size-4" aria-hidden /> Produto manual
        </Button>
      </Cabecalho>

      {produtos.isPending ? (
        <p className="text-muted-foreground" role="status">Carregando produtos…</p>
      ) : produtos.isError && !produtos.data ? (
        <p className="text-bad" role="alert">{mensagemDeErro(produtos.error)}</p>
      ) : !temProdutos && filtro !== 'inativos' ? (
        <Card className="grid justify-items-start gap-3 border-dashed bg-mist">
          <h2 className="text-xl font-bold">Nenhum produto ainda</h2>
          <p className="text-sm">
            O jeito mais rápido é dar entrada pela nota fiscal do fornecedor: os itens viram produtos com quantidade e custo.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/entrada" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-semibold text-primary-foreground">
              Entrada por NF-e
            </Link>
            <Button variant="outline" onClick={() => abrir(null)}>Cadastrar à mão</Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="mb-3.5 flex flex-wrap gap-2.5">
            <Input
              className="max-w-80"
              placeholder="Buscar por nome, SKU ou EAN"
              aria-label="Buscar"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
            <select
              aria-label="Filtro"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as Filtro)}
              className="min-h-11 max-w-56 rounded-[10px] border border-input bg-card px-3 focus-visible:outline-3 focus-visible:outline-ring"
            >
              <option value="">Todos</option>
              <option value="low">Abaixo do mínimo</option>
              <option value="near">Perto do mínimo</option>
              <option value="inativos">Desativados</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="stack w-full border-collapse [&_td]:border-b [&_td]:border-border [&_td]:px-2 [&_td]:py-2.5 [&_th]:border-b [&_th]:border-border [&_th]:px-2 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[13px] [&_th]:font-medium [&_th]:text-muted-foreground">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Produto</th>
                  <th className="text-right!">Qtd</th>
                  <th className="text-right!">Mínimo</th>
                  <th className="text-right!">Custo</th>
                  <th className="text-right!">Preço</th>
                  <th>Situação</th>
                  <th><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id} className={p.ativo ? '' : 'opacity-60'}>
                    <td data-l="SKU" className="whitespace-nowrap">{p.sku}</td>
                    <td data-l="Produto">{p.nome}</td>
                    <td data-l="Qtd" className="text-right whitespace-nowrap tabular-nums">
                      {qtd(p.quantidade)} <span className="text-[13px] text-muted-foreground">{p.unidade}</span>
                    </td>
                    <td data-l="Mínimo" className="text-right">
                      <MinimoInput lojaId={loja.id} produto={p} />
                    </td>
                    <td data-l="Custo" className="text-right whitespace-nowrap tabular-nums">{brl(p.custo)}</td>
                    <td data-l="Preço" className="text-right whitespace-nowrap tabular-nums">{brl(p.preco)}</td>
                    <td data-l="Situação">{p.ativo ? <SituacaoTag quantidade={p.quantidade} minimo={p.minimo} /> : <span className="text-[13px]">Desativado</span>}</td>
                    <td data-l="" className="text-right">
                      <Button variant="outline" size="sm" onClick={() => abrir(p)} aria-label={`Editar ${p.nome}`}>
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
                {lista.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-muted-foreground">Nenhum produto encontrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <ProdutoDialog
        lojaId={loja.id}
        produto={dialogo.produto}
        aberto={dialogo.aberto}
        onFechar={() => setDialogo((d) => ({ ...d, aberto: false }))}
      />
    </>
  )
}

/** Mínimo editável na linha: salva ao sair do campo ou com Enter; Esc desfaz. */
function MinimoInput({ lojaId, produto }: { lojaId: string; produto: Produto }) {
  const atualizar = useAtualizarMinimo(lojaId)
  const [valor, setValor] = useState<string | null>(null) // null = mostrando o valor do banco
  const exibido = valor ?? String(produto.minimo)

  const salvar = () => {
    if (valor === null) return
    const n = Number(valor.replace(',', '.'))
    setValor(null)
    if (valor.trim() === '' || !Number.isFinite(n) || n < 0 || n === produto.minimo) return
    atualizar.mutate({ id: produto.id, minimo: n })
  }

  return (
    <span className="inline-grid justify-items-end gap-0.5">
      <Input
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        className="min-h-9.5 w-20 text-right"
        aria-label={`Mínimo de ${produto.nome}`}
        value={exibido}
        onChange={(e) => setValor(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setValor(null)
        }}
        disabled={!produto.ativo}
      />
      {atualizar.isError && <span className="text-xs text-bad" role="alert">Não salvou. Tente de novo.</span>}
    </span>
  )
}
