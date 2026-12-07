// "Tentar de novo" um pedido que não foi lançado (tela Integrações). Chamado pelo front
// com o usuário logado (verify_jwt). O log é lido COMO O USUÁRIO — o RLS garante que é
// da loja dele — e o pedido é aplicado com service role pelo mesmo núcleo do webhook.
import { bancoSupabase, registrarLog } from '../_shared/banco.ts'
import { CORS, json } from '../_shared/http.ts'
import { supabaseAdmin, supabaseDoUsuario } from '../_shared/supabase-admin.ts'
import { processarPedido } from '../webhook-venda/nucleo.ts'
import { pedidoParaReprocessar, type LogParaReprocessar } from '../webhook-venda/reprocessar.ts'
import type { Origem } from '../webhook-venda/tipos.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { erro: 'Use POST.' }, CORS)

  const { log_id } = await req.json().catch(() => ({}))
  if (typeof log_id !== 'string') return json(400, { erro: 'log_id é obrigatório.' }, CORS)

  const { data: log } = await supabaseDoUsuario(req)
    .from('webhook_logs')
    .select('id, loja_id, integracao_id, plataforma, resultado, detalhes')
    .eq('id', log_id)
    .maybeSingle()
  if (!log) return json(404, { erro: 'Registro não encontrado.' }, CORS)

  const alvo = pedidoParaReprocessar(log as LogParaReprocessar)
  if (!alvo.ok) return json(409, { erro: alvo.erro }, CORS)

  const db = supabaseAdmin()
  const r = await processarPedido(bancoSupabase(db), alvo.pedido)
  await registrarLog(db, log.integracao_id, log.loja_id, log.plataforma as Origem, alvo.pedido, r)
  // Deu certo (ou já estava lançado): o registro antigo não oferece mais o botão.
  if (r.resultado !== 'erro') {
    await db
      .from('webhook_logs')
      .update({ detalhes: { ...(log.detalhes ?? {}), reprocessado_em: new Date().toISOString() } })
      .eq('id', log.id)
  }
  return json(200, { resultado: r.resultado, mensagem: r.mensagem }, CORS)
})
