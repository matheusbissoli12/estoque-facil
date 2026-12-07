// URL de redirecionamento cadastrada no app da Nuvemshop (Portal de Parceiros):
//   https://<projeto>.supabase.co/functions/v1/nuvemshop-callback
// Recebe ?code&state, troca pelo token, guarda as credenciais (tabela só do servidor),
// assina os webhooks de pedido e volta para a tela Integrações.
// Secrets: NUVEMSHOP_APP_ID, NUVEMSHOP_CLIENT_SECRET, APP_URL.
import { EVENTOS_NUVEMSHOP } from '../webhook-venda/adapters/nuvemshop.ts'
import { criarWebhook, listarWebhooks, trocarCodigo } from '../_shared/nuvemshop.ts'
import { supabaseAdmin } from '../_shared/supabase-admin.ts'

/** O state vale por 30 minutos (o code da Nuvemshop vale só 5). */
const VALIDADE_STATE_MS = 30 * 60 * 1000

Deno.serve(async (req) => {
  const url = new URL(req.url)
  // Response.redirect exige endereço completo: sem APP_URL, explica em vez de cair com 500.
  const app = (Deno.env.get('APP_URL') ?? '').replace(/\/+$/, '')
  if (!/^https?:\/\//.test(app)) {
    return new Response('Integração com a Nuvemshop sem configuração: defina o secret APP_URL (endereço do site).', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
  const voltar = (status: string) => Response.redirect(`${app}/integracoes?nuvemshop=${status}`, 302)

  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  if (!code || !state) return voltar('erro')

  const db = supabaseAdmin()
  const { data: integ } = await db
    .from('integracoes')
    .select('id, loja_id, config')
    .eq('plataforma', 'nuvemshop')
    .eq('config->>oauth_state', state)
    .maybeSingle()
  if (!integ || Date.now() - Date.parse(integ.config?.oauth_inicio ?? '') > VALIDADE_STATE_MS) return voltar('expirado')

  const falhar = async (motivo: string, detalhe: string) => {
    console.error('nuvemshop-callback', detalhe)
    await db.from('integracoes').update({ config: { ...integ.config, estado: 'erro', erro: detalhe, oauth_state: null } }).eq('id', integ.id)
    return voltar(motivo)
  }

  let token
  try {
    token = await trocarCodigo(code)
  } catch (e) {
    return falhar('erro', (e as Error).message)
  }

  // A mesma loja da Nuvemshop não pode alimentar duas lojas aqui.
  const { data: outra } = await db.from('integracao_credenciais').select('integracao_id').eq('loja_externa_id', token.store_id).maybeSingle()
  if (outra && outra.integracao_id !== integ.id) return falhar('outra-loja', `store_id ${token.store_id} já conectado a outra loja`)

  const { error: e1 } = await db.from('integracao_credenciais').upsert({
    integracao_id: integ.id,
    loja_externa_id: token.store_id,
    access_token: token.access_token,
    atualizado_em: new Date().toISOString(),
  })
  if (e1) return falhar('erro', e1.message)

  // Assina os avisos de pedido (sem duplicar se a loja reconectar).
  const destino = `${Deno.env.get('SUPABASE_URL')}/functions/v1/webhook-venda/nuvemshop`
  try {
    const existentes = await listarWebhooks(token.store_id, token.access_token)
    for (const evento of EVENTOS_NUVEMSHOP) {
      if (!existentes.some((w) => w.event === evento && w.url === destino)) {
        await criarWebhook(token.store_id, token.access_token, evento, destino)
      }
    }
  } catch (e) {
    return falhar('erro', `Conectou, mas não conseguiu assinar os avisos de pedido: ${(e as Error).message}`)
  }

  await db
    .from('integracoes')
    .update({
      ativo: true,
      config: { estado: 'conectada', loja_externa_id: token.store_id, escopos: token.scope, conectada_em: new Date().toISOString() },
    })
    .eq('id', integ.id)
  return voltar('conectada')
})
