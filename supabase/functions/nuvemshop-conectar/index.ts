// Chamado pelo front (usuário logado): prepara o OAuth e devolve a URL de autorização da Nuvemshop.
// Secrets: NUVEMSHOP_APP_ID, NUVEMSHOP_CLIENT_SECRET.
import { CORS, json } from '../_shared/http.ts'
import { urlAutorizacao } from '../_shared/nuvemshop.ts'
import { supabaseAdmin, supabaseDoUsuario } from '../_shared/supabase-admin.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { erro: 'Use POST.' }, CORS)
  if (!Deno.env.get('NUVEMSHOP_APP_ID') || !Deno.env.get('NUVEMSHOP_CLIENT_SECRET')) {
    return json(503, { erro: 'A integração com a Nuvemshop ainda não foi configurada neste servidor.' }, CORS)
  }

  const { loja_id } = await req.json().catch(() => ({}))
  if (typeof loja_id !== 'string') return json(400, { erro: 'loja_id é obrigatório.' }, CORS)

  // Confere, como o próprio usuário, que ele é membro da loja.
  const { data: membro, error } = await supabaseDoUsuario(req).rpc('is_membro', { p_loja: loja_id })
  if (error || !membro) return json(403, { erro: 'Sem permissão para esta loja.' }, CORS)

  const db = supabaseAdmin()
  const { data: atual } = await db.from('integracoes').select('id, config').eq('loja_id', loja_id).eq('plataforma', 'nuvemshop').maybeSingle()
  const state = crypto.randomUUID()
  const config = { ...(atual?.config ?? {}), estado: atual ? (atual.config?.estado ?? 'conectando') : 'conectando', oauth_state: state, oauth_inicio: new Date().toISOString() }

  const { error: e2 } = atual
    ? await db.from('integracoes').update({ config }).eq('id', atual.id)
    : await db.from('integracoes').insert({ loja_id, plataforma: 'nuvemshop', config })
  if (e2) return json(500, { erro: e2.message }, CORS)

  return json(200, { url: urlAutorizacao(state) }, CORS)
})
