import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { X } from 'lucide-react'
import { Aviso } from '@/components/ui/aviso'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FieldError, Label } from '@/components/ui/label'
import {
  useAtivarProduto,
  useCriarProduto,
  useEditarProduto,
  type Produto,
  type ProdutoForm,
} from '@/hooks/useProdutos'
import { qtd } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'

const numero = (msg = 'Não pode ser negativo.') =>
  z.number({ error: 'Informe um número.' }).min(0, msg)

const schema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(120, 'Use até 120 caracteres.'),
  sku: z.string().trim().min(1, 'Informe o SKU.').max(40, 'Use até 40 caracteres.'),
  ean: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{8,14}$/.test(v), 'O EAN tem de 8 a 14 dígitos.'),
  quantidade: numero(),
  minimo: numero(),
  custo: numero(),
  preco: numero(),
})

const VAZIO: ProdutoForm = { nome: '', sku: '', ean: '', quantidade: 0, minimo: 5, custo: 0, preco: 0 }

/**
 * Cadastro e edição manual de produto. Na edição, mudar a quantidade vira um
 * ajuste de contagem (movimentação 'ajuste'), nunca um update direto.
 */
export function ProdutoDialog({
  lojaId,
  produto,
  aberto,
  onFechar,
}: {
  lojaId: string
  /** null = novo produto */
  produto: Produto | null
  aberto: boolean
  onFechar: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    if (!aberto && d.open) d.close()
  }, [aberto])

  return (
    <dialog
      ref={ref}
      onClose={onFechar}
      aria-labelledby="produto-titulo"
      className="m-auto w-[min(580px,94vw)] rounded-2xl border border-border bg-card p-0 text-foreground shadow-pop backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      {/* Montado a cada abertura: formulário e mensagens de erro começam limpos. */}
      {aberto && <Formulario key={produto?.id ?? 'novo'} lojaId={lojaId} produto={produto} onFechar={onFechar} />}
    </dialog>
  )
}

function Formulario({ lojaId, produto, onFechar }: { lojaId: string; produto: Produto | null; onFechar: () => void }) {
  const criar = useCriarProduto(lojaId)
  const editar = useEditarProduto(lojaId)
  const ativar = useAtivarProduto(lojaId)
  const mutacao = produto ? editar : criar

  const form = useForm<ProdutoForm>({
    resolver: zodResolver(schema),
    defaultValues: produto
      ? {
          nome: produto.nome,
          sku: produto.sku,
          ean: produto.ean ?? '',
          quantidade: produto.quantidade,
          minimo: produto.minimo,
          custo: produto.custo,
          preco: produto.preco,
        }
      : VAZIO,
  })
  const { errors, isSubmitting } = form.formState
  const novaQtd = useWatch({ control: form.control, name: 'quantidade' })

  const salvar = form.handleSubmit(async (f) => {
    try {
      if (produto) await editar.mutateAsync({ original: produto, f })
      else await criar.mutateAsync(f)
      onFechar()
    } catch {
      /* o erro aparece abaixo do formulário */
    }
  })

  const alternarAtivo = async () => {
    if (!produto) return
    try {
      await ativar.mutateAsync({ id: produto.id, ativo: !produto.ativo })
      onFechar()
    } catch {
      /* idem */
    }
  }

  const diferenca = produto && Number.isFinite(novaQtd) ? novaQtd - produto.quantidade : 0
  const erro = mutacao.error ?? ativar.error

  return (
    <form onSubmit={salvar} noValidate className="grid grid-cols-2 gap-x-3 gap-y-4 p-6 pb-0">
      <div className="col-span-full flex items-start justify-between gap-3">
        <div>
          <h2 id="produto-titulo" className="text-xl font-bold">{produto ? 'Editar produto' : 'Novo produto'}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {produto ? 'Mudar a quantidade registra um ajuste de contagem.' : 'A quantidade inicial entra como entrada manual.'}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" className="-mt-1 -mr-2 text-muted-foreground" onClick={onFechar} aria-label="Fechar">
          <X className="size-5" />
        </Button>
      </div>

      <Label className="col-span-full">
        Nome
        <Input autoFocus aria-invalid={!!errors.nome} {...form.register('nome')} />
        <FieldError>{errors.nome?.message}</FieldError>
      </Label>
      <Label>
        SKU
        <Input aria-invalid={!!errors.sku} {...form.register('sku')} />
        <FieldError>{errors.sku?.message}</FieldError>
      </Label>
      <Label>
        EAN (código de barras)
        <Input inputMode="numeric" aria-invalid={!!errors.ean} {...form.register('ean')} />
        <FieldError>{errors.ean?.message}</FieldError>
      </Label>
      <Label>
        {produto ? 'Quantidade contada' : 'Quantidade inicial'}
        <Input type="number" min={0} step="any" aria-invalid={!!errors.quantidade} {...form.register('quantidade', { valueAsNumber: true })} />
        <FieldError>{errors.quantidade?.message}</FieldError>
      </Label>
      <Label>
        Mínimo desejado
        <Input type="number" min={0} step="any" aria-invalid={!!errors.minimo} {...form.register('minimo', { valueAsNumber: true })} />
        <FieldError>{errors.minimo?.message}</FieldError>
      </Label>
      <Label>
        Custo (R$)
        <Input type="number" min={0} step="0.01" aria-invalid={!!errors.custo} {...form.register('custo', { valueAsNumber: true })} />
        <FieldError>{errors.custo?.message}</FieldError>
      </Label>
      <Label>
        Preço de venda (R$)
        <Input type="number" min={0} step="0.01" aria-invalid={!!errors.preco} {...form.register('preco', { valueAsNumber: true })} />
        <FieldError>{errors.preco?.message}</FieldError>
      </Label>

      {produto && diferenca !== 0 && (
        <Aviso className="col-span-full">
          O estoque vai de {qtd(produto.quantidade)} para {qtd(novaQtd)}: {diferenca > 0 ? '+' : '−'}
          {qtd(Math.abs(diferenca))} {produto.unidade} registrado como <b>ajuste de contagem</b>.
        </Aviso>
      )}

      {erro && (
        <p role="alert" className="col-span-full text-sm text-bad">
          {mensagemDeErro(erro)}
        </p>
      )}

      <div className="col-span-full -mx-6 mt-2 flex flex-wrap items-center justify-end gap-2.5 rounded-b-2xl border-t border-border bg-surface px-6 py-4">
        {produto && (
          <Button type="button" variant="ghost" className="mr-auto text-muted-foreground" onClick={alternarAtivo} disabled={ativar.isPending}>
            {produto.ativo ? 'Desativar produto' : 'Reativar produto'}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Salvando…' : 'Salvar'}
        </Button>
      </div>
    </form>
  )
}
