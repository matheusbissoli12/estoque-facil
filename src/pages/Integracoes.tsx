import { Check, Copy, Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Cabecalho } from '@/components/AppLayout'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  gerarSegredo,
  urlWebhook,
  useAtualizarIntegracao,
  useConectarNuvemshop,
  useCriarIntegracao,
  useIntegracoes,
  useLogsWebhook,
  podeReprocessar,
  useReprocessar,
  type Integracao,
  type LogWebhook,
} from '@/hooks/useIntegracoes'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { dataHora } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { ROTULO_ORIGEM } from '@/lib/vendas'

const RETORNO_NUVEMSHOP: Record<string, { tipo: 'ok' | 'erro'; texto: string }> = {
  conectada: { tipo: 'ok', texto: 'Nuvemshop conectada. As próximas vendas pagas vão baixar o estoque sozinhas.' },
  erro: { tipo: 'erro', texto: 'Não foi possível concluir a conexão com a Nuvemshop. Tente de novo.' },
  expirado: { tipo: 'erro', texto: 'A autorização demorou demais e expirou. Clique em Conectar de novo.' },
  'outra-loja': { tipo: 'erro', texto: 'Esta loja da Nuvemshop já está conectada a outra loja do Estoque Fácil.' },
}

export default function Integracoes() {
  const loja = useLojaAtual()
  const integracoes = useIntegracoes(loja.id)
  const [params, setParams] = useSearchParams()
  const retorno = RETORNO_NUVEMSHOP[params.get('nuvemshop') ?? '']

  const por = (p: Integracao['plataforma']) => integracoes.data?.find((i) => i.plataforma === p) ?? null

  return (
    <>
      <Cabecalho titulo="Integrações" apoio="Conecte a plataforma da loja para as vendas baixarem o estoque sozinhas." />

      {retorno && (
        <p
          role={retorno.tipo === 'erro' ? 'alert' : 'status'}
          className={cn('mb-4 flex items-center justify-between gap-3 rounded-[10px] p-3 text-sm', retorno.tipo === 'ok' ? 'bg-mist' : 'border border-bad text-bad')}
        >
          {retorno.texto}
          <Button size="sm" variant="ghost" onClick={() => setParams({}, { replace: true })}>Fechar</Button>
        </p>
      )}

      {integracoes.isPending ? (
        <p className="text-muted-foreground" role="status">Carregando integrações…</p>
      ) : integracoes.isError && !integracoes.data ? (
        <p className="text-bad" role="alert">{mensagemDeErro(integracoes.error)}</p>
      ) : (
        <div className="grid gap-4 min-[1000px]:grid-cols-2">
          <CartaoNuvemshop lojaId={loja.id} integracao={por('nuvemshop')} />
          <CartaoGenerico lojaId={loja.id} integracao={por('pdv')} />
          <Card className="min-[1000px]:col-span-2">
            <h2 className="text-[17px] font-bold">Shopify, Tray, WooCommerce</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Adaptadores próprios ainda não existem. Enquanto isso, uma automação (ex.: Zapier, Make, n8n) pode mandar os pedidos
              no formato do PDV ao lado.
            </p>
          </Card>
        </div>
      )}

      <Eventos lojaId={loja.id} />
    </>
  )
}

function Situacao({ integracao }: { integracao: Integracao }) {
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', integracao.ativo ? 'bg-mist text-go' : 'bg-border text-muted-foreground')}>
      {integracao.ativo ? 'Ativa' : 'Pausada'}
    </span>
  )
}

function Pausar({ lojaId, integracao }: { lojaId: string; integracao: Integracao }) {
  const atualizar = useAtualizarIntegracao(lojaId)
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        disabled={atualizar.isPending}
        onClick={() => atualizar.mutate({ id: integracao.id, ativo: !integracao.ativo })}
      >
        {integracao.ativo ? 'Pausar' : 'Reativar'}
      </Button>
      {atualizar.isError && <span role="alert" className="text-xs text-bad">{mensagemDeErro(atualizar.error)}</span>}
    </>
  )
}

function UltimoEvento({ integracao }: { integracao: Integracao }) {
  return (
    <p className="text-[13px] text-muted-foreground">
      {integracao.ultimo_evento_em ? `Último pedido recebido em ${dataHora(integracao.ultimo_evento_em)}` : 'Nenhum pedido recebido ainda.'}
    </p>
  )
}

function CartaoNuvemshop({ lojaId, integracao }: { lojaId: string; integracao: Integracao | null }) {
  const conectar = useConectarNuvemshop(lojaId)
  const conectada = integracao?.config.estado === 'conectada'

  return (
    <Card className="grid content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">Nuvemshop</h2>
        {conectada && integracao && <Situacao integracao={integracao} />}
      </div>

      {conectada && integracao ? (
        <>
          <p className="text-sm">
            Conectada à loja nº <b>{integracao.config.loja_externa_id}</b>
            {integracao.config.conectada_em && <> desde {dataHora(integracao.config.conectada_em)}</>}. Pedidos pagos baixam o
            estoque; pedidos cancelados devolvem.
          </p>
          <UltimoEvento integracao={integracao} />
          <p className="text-[13px] text-muted-foreground">
            O SKU de cada produto na Nuvemshop precisa ser igual ao SKU aqui no Estoque. Pedido com SKU desconhecido aparece em
            “Últimos pedidos recebidos” e é lançado sozinho quando a Nuvemshop reenviar, depois de você corrigir o SKU.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Pausar lojaId={lojaId} integracao={integracao} />
            <Button size="sm" variant="ghost" onClick={() => conectar.mutate()} disabled={conectar.isPending}>
              Reconectar
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Autorize o Estoque Fácil na sua loja Nuvemshop. Depois disso, cada pedido pago baixa o estoque na hora, e cada
            cancelamento devolve.
          </p>
          {integracao?.config.estado === 'erro' && (
            <p role="alert" className="text-sm text-bad">A última tentativa de conexão falhou. Tente de novo.</p>
          )}
          <div>
            <Button onClick={() => conectar.mutate()} disabled={conectar.isPending}>
              {conectar.isPending ? 'Abrindo a Nuvemshop…' : 'Conectar Nuvemshop'}
            </Button>
          </div>
        </>
      )}
      {conectar.isError && <p role="alert" className="text-sm text-bad">{mensagemDeErro(conectar.error)}</p>}
    </Card>
  )
}

function Copiavel({ rotulo, valor, oculto = false, children }: { rotulo: string; valor: string; oculto?: boolean; children?: ReactNode }) {
  const [copiado, setCopiado] = useState(false)
  const [mostrar, setMostrar] = useState(!oculto)
  const copiar = async () => {
    await navigator.clipboard.writeText(valor)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 1500)
  }
  return (
    <div className="grid gap-1">
      <span className="text-[13px] text-muted-foreground">{rotulo}</span>
      <div className="flex items-center gap-1.5">
        <code className="min-w-0 flex-1 truncate rounded-[10px] bg-mist px-3 py-2.5 text-[13px]">
          {mostrar ? valor : '•'.repeat(24)}
        </code>
        {oculto && (
          <Button size="sm" variant="ghost" className="px-2" onClick={() => setMostrar((m) => !m)} aria-label={mostrar ? `Esconder ${rotulo}` : `Mostrar ${rotulo}`}>
            {mostrar ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="px-2" onClick={copiar} aria-label={`Copiar ${rotulo}`}>
          {copiado ? <Check className="size-4 text-go" /> : <Copy className="size-4" />}
        </Button>
        {children}
      </div>
    </div>
  )
}

function CartaoGenerico({ lojaId, integracao }: { lojaId: string; integracao: Integracao | null }) {
  const criar = useCriarIntegracao(lojaId)
  const atualizar = useAtualizarIntegracao(lojaId)
  const [confirmarTroca, setConfirmarTroca] = useState(false)

  const exemplo = JSON.stringify(
    {
      loja_id: lojaId,
      origem: 'pdv',
      pedido_id: '10293',
      status: 'pago',
      itens: [{ sku: 'CAF-500', quantidade: 2, preco: 18.9 }],
    },
    null,
    2,
  )

  return (
    <Card className="grid content-start gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">PDV ou sistema próprio</h2>
        {integracao && <Situacao integracao={integracao} />}
      </div>
      <p className="text-sm text-muted-foreground">
        Qualquer sistema que consiga fazer um POST manda cada venda para cá. Status <code>cancelado</code> devolve o estoque; reenviar o
        mesmo <code>pedido_id</code> não baixa de novo.
      </p>

      {!integracao ? (
        <div>
          <Button onClick={() => criar.mutate('pdv')} disabled={criar.isPending}>Gerar endereço e segredo</Button>
          {criar.isError && <p role="alert" className="mt-2 text-sm text-bad">{mensagemDeErro(criar.error)}</p>}
        </div>
      ) : (
        <>
          <Copiavel rotulo="Endereço (POST)" valor={urlWebhook()} />
          <Copiavel rotulo="Cabeçalho x-webhook-secret" valor={integracao.webhook_secret} oculto>
            <Button size="sm" variant="ghost" className="px-2" onClick={() => setConfirmarTroca(true)} aria-label="Gerar novo segredo">
              <RefreshCw className="size-4" />
            </Button>
          </Copiavel>
          {confirmarTroca && (
            <div role="group" aria-label="Confirmar troca do segredo" className="flex flex-wrap items-center gap-2 rounded-[10px] bg-mist p-2.5 text-sm">
              <span className="mr-auto">O segredo atual para de funcionar na hora. Trocar?</span>
              <span className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setConfirmarTroca(false)}>Não</Button>
                <Button
                  size="sm"
                  disabled={atualizar.isPending}
                  onClick={() =>
                    atualizar.mutate({ id: integracao.id, webhook_secret: gerarSegredo() }, { onSuccess: () => setConfirmarTroca(false) })
                  }
                >
                  Trocar segredo
                </Button>
              </span>
              {atualizar.isError && <p role="alert" className="basis-full text-bad">{mensagemDeErro(atualizar.error)}</p>}
            </div>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Exemplo de corpo (JSON)</summary>
            <pre className="mt-2 overflow-x-auto rounded-[10px] bg-mist p-3 text-[13px]">{exemplo}</pre>
            <p className="mt-2 text-[13px] text-muted-foreground">
              Respostas: 200 lançado (ou repetido/cancelado), 422 SKU sem produto no estoque (nada é baixado), 409 estoque
              insuficiente, 401 segredo errado, 400 corpo inválido.
            </p>
          </details>
          <UltimoEvento integracao={integracao} />
          <div className="flex flex-wrap items-center gap-2">
            <Pausar lojaId={lojaId} integracao={integracao} />
          </div>
        </>
      )}
    </Card>
  )
}

const ESTILO_RESULTADO: Record<LogWebhook['resultado'], { rotulo: string; classe: string }> = {
  registrada: { rotulo: 'Lançado', classe: 'text-go' },
  cancelada: { rotulo: 'Cancelado', classe: 'text-warn' },
  duplicada: { rotulo: 'Repetido', classe: 'text-muted-foreground' },
  ignorada: { rotulo: 'Ignorado', classe: 'text-muted-foreground' },
  erro: { rotulo: 'Não lançado', classe: 'text-bad' },
}

function Eventos({ lojaId }: { lojaId: string }) {
  const logs = useLogsWebhook(lojaId)
  if (!logs.data?.length) return null
  return (
    <Card className="mt-5">
      <h2 className="text-[17px] font-bold">Últimos pedidos recebidos</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="stack w-full border-collapse [&_td]:border-b [&_td]:border-border [&_td]:px-2 [&_td]:py-2.5 [&_td]:align-top [&_th]:border-b [&_th]:border-border [&_th]:px-2 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[13px] [&_th]:font-medium [&_th]:text-muted-foreground">
          <thead>
            <tr>
              <th>Quando</th>
              <th>Origem</th>
              <th>Pedido</th>
              <th>Resultado</th>
              <th>Detalhe</th>
              <th><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {logs.data.map((l) => (
              <tr key={l.id}>
                <td data-l="Quando" className="whitespace-nowrap">{dataHora(l.created_at)}</td>
                <td data-l="Origem">{ROTULO_ORIGEM[l.plataforma] ?? l.plataforma}</td>
                <td data-l="Pedido" className="whitespace-nowrap">{l.pedido_externo ?? '—'}</td>
                <td data-l="Resultado" className={cn('text-[13px] font-semibold whitespace-nowrap', ESTILO_RESULTADO[l.resultado].classe)}>
                  {ESTILO_RESULTADO[l.resultado].rotulo}
                </td>
                <td data-l="Detalhe" className="text-sm">{l.mensagem}</td>
                <td data-l="" className="text-right">{podeReprocessar(l) && <TentarDeNovo lojaId={lojaId} log={l} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/** Depois de corrigir o SKU ou o estoque, o lojista reaplica o pedido sem esperar a plataforma reenviar. */
function TentarDeNovo({ lojaId, log }: { lojaId: string; log: LogWebhook }) {
  const reprocessar = useReprocessar(lojaId)
  return (
    <span className="inline-grid justify-items-end gap-1">
      <Button size="sm" variant="outline" disabled={reprocessar.isPending} onClick={() => reprocessar.mutate(log.id)}>
        {reprocessar.isPending ? 'Tentando…' : 'Tentar de novo'}
      </Button>
      {reprocessar.isError && <span role="alert" className="max-w-56 text-xs text-bad">{mensagemDeErro(reprocessar.error)}</span>}
      {reprocessar.data?.resultado === 'erro' && <span role="status" className="max-w-56 text-xs text-bad">Ainda não deu: {reprocessar.data.mensagem}</span>}
    </span>
  )
}
