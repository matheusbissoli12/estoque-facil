// POST /functions/v1/webhook-venda            → formato genérico (PDV, sistema próprio)
// POST /functions/v1/webhook-venda/nuvemshop  → avisos assinados da Nuvemshop
// Deploy: npx supabase functions deploy webhook-venda --no-verify-jwt
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { bancoSupabase, registrarLog } from '../_shared/banco.ts'
import { json } from '../_shared/http.ts'
import { buscarPedido } from '../_shared/nuvemshop.ts'
import { supabaseAdmin } from '../_shared/supabase-admin.ts'
import { normalizarGenerico, segredoConfere } from './adapters/generico.ts'
import { assinaturaConfere, lerAviso, pedidoDaNuvemshop } from './adapters/nuvemshop.ts'
import { processarPedido } from './nucleo.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { erro: 'Use POST.' })
  const db = supabaseAdmin()
  const caminho = new URL(req.url).pathname.replace(/\/+$/, '')
  try {
    return caminho.endsWith('/nuvemshop') ? await nuvemshop(req, db) : await generico(req, db)
  } catch (e) {
    console.error('webhook-venda', e)
    return json(500, { erro: 'Erro interno ao processar o pedido.' })
  }
})

/** Formato genérico: autenticado pelo cabeçalho x-webhook-secret da integração da loja. */
async function generico(req: Request, db: SupabaseClient) {
  const corpo = await req.json().catch(() => undefined)
  const n = normalizarGenerico(corpo)
  if (!n.ok) return json(400, { erro: n.erro })
  const p = n.pedido

  const { data: integ } = await db
    .from('integracoes')
    .select('id, webhook_secret, ativo')
    .eq('loja_id', p.loja_id)
    .eq('plataforma', p.origem)
    .maybeSingle()
  // Mesma resposta para "não existe" e "segredo errado": não revela quais lojas existem.
  if (!integ || !segredoConfere(req.headers.get('x-webhook-secret'), integ.webhook_secret)) {
    return json(401, { erro: 'Integração não encontrada ou segredo inválido.' })
  }
  if (!integ.ativo) {
    const r = { http: 200, resultado: 'ignorada' as const, mensagem: 'Integração pausada na tela Integrações; pedido não lançado.' }
    await registrarLog(db, integ.id, p.loja_id, p.origem, p, r)
    return json(r.http, { resultado: r.resultado, mensagem: r.mensagem })
  }

  const r = await processarPedido(bancoSupabase(db), p)
  await registrarLog(db, integ.id, p.loja_id, p.origem, p, r)
  return json(r.http, { resultado: r.resultado, mensagem: r.mensagem, ...(r.detalhes ?? {}) })
}

/**
 * Nuvemshop: confere o HMAC, acha a loja pelo store_id (tabela só do servidor),
 * busca o pedido na API e aplica o estado atual dele.
 * Responde 422/409 quando o pedido não pôde ser lançado (SKU desconhecido, falta
 * de estoque): a Nuvemshop reenvia por até 48h, então, assim que o lojista corrige
 * o SKU no Estoque, o próximo reenvio lança sozinho. Reenvio de pedido já lançado
 * cai em "duplicada" (idempotente).
 */
async function nuvemshop(req: Request, db: SupabaseClient) {
  const cru = await req.text()
  const ok = await assinaturaConfere(cru, req.headers.get('x-linkedstore-hmac-sha256'), Deno.env.get('NUVEMSHOP_CLIENT_SECRET') ?? '')
  if (!ok) return json(401, { erro: 'Assinatura inválida.' })

  let corpo: unknown
  try {
    corpo = JSON.parse(cru)
  } catch {
    return json(400, { erro: 'JSON inválido.' })
  }
  const aviso = lerAviso(corpo)
  if (!aviso) return json(400, { erro: 'Aviso sem store_id, event ou id.' })
  if (!aviso.event.startsWith('order/')) return json(200, { ignorado: aviso.event })

  const { data: cred } = await db
    .from('integracao_credenciais')
    .select('access_token, integracoes!inner(id, loja_id, ativo)')
    .eq('loja_externa_id', aviso.store_id)
    .maybeSingle()
  // Loja desconectada: 200 para a Nuvemshop parar de reenviar.
  if (!cred) return json(200, { ignorado: 'loja não conectada' })
  const integ = cred.integracoes as unknown as { id: string; loja_id: string; ativo: boolean }

  if (!integ.ativo) {
    await registrarLog(db, integ.id, integ.loja_id, 'nuvemshop', { pedido_id: aviso.id }, {
      http: 200, resultado: 'ignorada', mensagem: 'Integração pausada na tela Integrações; pedido não lançado.',
    })
    return json(200, { resultado: 'ignorada' })
  }

  let pedidoApi
  try {
    pedidoApi = await buscarPedido(aviso.store_id, cred.access_token, aviso.id)
  } catch (e) {
    const r = { http: 502, resultado: 'erro' as const, mensagem: `Não foi possível buscar o pedido ${aviso.id} na Nuvemshop: ${(e as Error).message}` }
    await registrarLog(db, integ.id, integ.loja_id, 'nuvemshop', { pedido_id: aviso.id }, r)
    return json(r.http, { erro: r.mensagem })
  }

  const pedido = pedidoDaNuvemshop(integ.loja_id, pedidoApi)
  const r = await processarPedido(bancoSupabase(db), pedido)
  // Pendente (ainda não pago) não precisa poluir o log a cada aviso.
  if (r.resultado !== 'ignorada' || pedido.status !== 'pendente') {
    await registrarLog(db, integ.id, integ.loja_id, 'nuvemshop', pedido, r)
  }
  return json(r.http, { resultado: r.resultado, mensagem: r.mensagem })
}
