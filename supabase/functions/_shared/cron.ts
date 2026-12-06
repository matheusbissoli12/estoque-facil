/** Funções chamadas pelo pg_cron: exigem Authorization: Bearer <CRON_SECRET> (comparação em tempo constante). */
export function cronAutorizado(req: Request): boolean {
  const esperado = Deno.env.get('CRON_SECRET') ?? ''
  const recebido = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!esperado || recebido.length !== esperado.length) return false
  let dif = 0
  for (let i = 0; i < esperado.length; i++) dif |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i)
  return dif === 0
}
