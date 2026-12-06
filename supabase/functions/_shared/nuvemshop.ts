/**
 * Cliente mínimo da API da Nuvemshop (docs: tiendanube.github.io/api-documentation).
 * Autenticação: "Authorization: Bearer <token>"; User-Agent é obrigatório (sem ele: 400).
 * Limite: 2 req/s por loja — aqui fazemos 1 chamada por aviso.
 */
export const VERSAO_API = '2025-03'
const BASE = `https://api.nuvemshop.com.br/${VERSAO_API}`
const USER_AGENT = 'Estoque Facil (integracao de estoque)'

async function chamar(storeId: string, token: string, caminho: string, init: RequestInit = {}) {
  const r = await fetch(`${BASE}/${storeId}${caminho}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json; charset=utf-8',
      ...(init.headers ?? {}),
    },
  })
  if (!r.ok) throw new Error(`Nuvemshop ${init.method ?? 'GET'} ${caminho}: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`)
  return r.json()
}

export const buscarPedido = (storeId: string, token: string, pedidoId: string) =>
  chamar(storeId, token, `/orders/${encodeURIComponent(pedidoId)}`)

export const criarWebhook = (storeId: string, token: string, event: string, url: string) =>
  chamar(storeId, token, '/webhooks', { method: 'POST', body: JSON.stringify({ event, url }) })

export const listarWebhooks = (storeId: string, token: string) => chamar(storeId, token, '/webhooks') as Promise<{ id: number; event: string; url: string }[]>

/** Troca o code do OAuth pelo token da loja. Tokens não expiram (só ao reinstalar/desinstalar). */
export async function trocarCodigo(code: string): Promise<{ access_token: string; store_id: string; scope: string }> {
  const r = await fetch('https://www.nuvemshop.com.br/apps/authorize/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify({
      client_id: Deno.env.get('NUVEMSHOP_APP_ID'),
      client_secret: Deno.env.get('NUVEMSHOP_CLIENT_SECRET'),
      grant_type: 'authorization_code',
      code,
    }),
  })
  const corpo = await r.json().catch(() => ({}))
  if (!r.ok || !corpo.access_token) throw new Error(`Troca do código falhou: HTTP ${r.status} ${JSON.stringify(corpo).slice(0, 200)}`)
  return { access_token: corpo.access_token, store_id: String(corpo.user_id ?? corpo.store_id), scope: corpo.scope ?? '' }
}

export const urlAutorizacao = (state: string) =>
  `https://www.nuvemshop.com.br/apps/${Deno.env.get('NUVEMSHOP_APP_ID')}/authorize?state=${encodeURIComponent(state)}`
