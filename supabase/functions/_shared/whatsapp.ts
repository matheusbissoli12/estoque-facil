// Camada de envio do WhatsApp atrás de uma interface, para trocar a Cloud API (Meta)
// por Z-API ou Evolution API sem mexer no resto. Sem dependências de Deno (testável no Vitest).

export interface WhatsAppProvider {
  /** Texto livre — só dentro da janela de 24h desde a última mensagem do cliente. */
  enviarTexto(para: string, texto: string): Promise<{ id: string }>
  /** Template aprovado — funciona fora da janela. Parâmetros = variáveis {{1}}, {{2}}... do corpo. */
  enviarTemplate(para: string, nome: string, parametros: string[], idioma?: string): Promise<{ id: string }>
}

export class ErroWhatsApp extends Error {
  constructor(
    mensagem: string,
    readonly codigo: number | null,
    /** 131047: passou da janela de 24h — precisa de template. */
    readonly foraDaJanela: boolean,
    /** Vale tentar de novo depois (limite de taxa, instabilidade). */
    readonly transitorio: boolean,
  ) {
    super(mensagem)
    this.name = 'ErroWhatsApp'
  }
}

/**
 * Códigos que a documentação da Meta manda tentar de novo (limite de taxa, serviço
 * indisponível, erro desconhecido). 131048 (restrição por spam) e 130403/131050
 * (usuário bloqueou) NÃO entram: repetir não resolve.
 */
const TRANSITORIOS = new Set([2, 4, 80007, 130429, 131000, 131016, 131056, 133004])
const FORA_DA_JANELA = 131047

/** Versão da Graph API (lista da Meta: v26.0 de 29/07/2026 é a mais recente). Troque por WHATSAPP_API_VERSION. */
export const VERSAO_PADRAO = 'v26.0'

/** WhatsApp Cloud API (graph.facebook.com/{versão}/{PHONE_ID}/messages). */
export class CloudApiProvider implements WhatsAppProvider {
  constructor(
    private readonly token: string,
    private readonly phoneId: string,
    private readonly versao = VERSAO_PADRAO,
    private readonly http: typeof fetch = (...a) => fetch(...a),
  ) {}

  private async enviar(corpo: Record<string, unknown>) {
    const r = await this.http(`https://graph.facebook.com/${this.versao}/${this.phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', ...corpo }),
    })
    const json = await r.json().catch(() => ({}))
    if (!r.ok) {
      const codigo = typeof json?.error?.code === 'number' ? json.error.code : null
      const msg = json?.error?.error_data?.details ?? json?.error?.message ?? `HTTP ${r.status}`
      throw new ErroWhatsApp(msg, codigo, codigo === FORA_DA_JANELA, r.status >= 500 || r.status === 429 || (codigo !== null && TRANSITORIOS.has(codigo)))
    }
    return { id: String(json?.messages?.[0]?.id ?? '') }
  }

  enviarTexto(para: string, texto: string) {
    return this.enviar({ ...destinatario(para), type: 'text', text: { preview_url: false, body: texto } })
  }

  enviarTemplate(para: string, nome: string, parametros: string[], idioma = 'pt_BR') {
    return this.enviar({
      ...destinatario(para),
      type: 'template',
      template: {
        name: nome,
        language: { code: idioma },
        components: parametros.length
          ? [{ type: 'body', parameters: parametros.map((p) => ({ type: 'text', text: paraTemplate(p) })) }]
          : [],
      },
    })
  }
}

/** Variáveis de template numa linha só (quebras e espaços repetidos viram um espaço) — por segurança: o texto aparece dentro de uma frase do template. */
export function paraTemplate(valor: string) {
  return String(valor).replace(/\s+/g, ' ').trim() || '-'
}

export const digitos = (numero: string) => numero.replace(/\D/g, '')

/**
 * Celulares brasileiros antigos aparecem no WhatsApp sem o 9 extra
 * (5527999990000 ↔ 552799990000). Devolve as duas formas em E.164.
 */
export function variantesNumeroBR(numero: string): string[] {
  const d = digitos(numero)
  const v = new Set([`+${d}`])
  if (d.startsWith('55') && d.length === 13 && d[4] === '9') v.add(`+${d.slice(0, 4)}${d.slice(5)}`)
  if (d.startsWith('55') && d.length === 12 && /[6-9]/.test(d[4])) v.add(`+${d.slice(0, 4)}9${d.slice(4)}`)
  return [...v]
}

/**
 * Destinatário sempre com "+" e código do país: sem o "+", a Cloud API prefixa o código
 * do país do número da empresa (5527… poderia virar 555527…).
 */
export const paraDestino = (numero: string) => `+${digitos(numero)}`

/**
 * ID de usuário do WhatsApp (BSUID): país + "." + até 128 alfanuméricos, ex.
 * "BR.13491208655302741918" (ou "BR.ENT.…"). Vem sempre nas mensagens recebidas,
 * mesmo quando o número não vem (usuário com nome de usuário).
 */
export const ehUsuarioWhatsApp = (v: string) => /^[A-Z]{2}\.(ENT\.)?[A-Za-z0-9]{1,128}$/.test(v)

/** Número → campo "to"; ID de usuário → campo "recipient" (a Meta usa um ou outro). */
export const destinatario = (para: string): { to: string } | { recipient: string } =>
  ehUsuarioWhatsApp(para) ? { recipient: para } : { to: paraDestino(para) }

export const JANELA_MS = 24 * 60 * 60 * 1000
export const dentroDaJanela = (ultimaRecebida: string | null, agora = Date.now()) =>
  Boolean(ultimaRecebida) && agora - Date.parse(ultimaRecebida!) < JANELA_MS

/** Webhook da Meta: X-Hub-Signature-256 = "sha256=" + HMAC-SHA256(hex) do corpo cru com o App Secret. */
export async function assinaturaMetaConfere(corpoCru: string, cabecalho: string | null, appSecret: string): Promise<boolean> {
  if (!cabecalho?.startsWith('sha256=') || !appSecret) return false
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(corpoCru)))
  const esperado = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
  const recebido = cabecalho.slice(7).toLowerCase()
  if (recebido.length !== esperado.length) return false
  let dif = 0
  for (let i = 0; i < esperado.length; i++) dif |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i)
  return dif === 0
}

export type MensagemRecebida = {
  /** Número em E.164; null quando o usuário adotou nome de usuário e a Meta não mandou o número. */
  de: string | null
  /** ID de usuário (BSUID, `from_user_id`); vem sempre nas contas novas. */
  usuario: string | null
  id: string
  texto: string
  quando: string
}

type MensagemMeta = {
  from?: string
  from_user_id?: string
  id?: string
  type?: string
  timestamp?: string
  text?: { body?: string }
  button?: { text?: string }
  interactive?: { button_reply?: { title?: string } }
}
type ValorMeta = { messages?: MensagemMeta[]; contacts?: { wa_id?: string; user_id?: string }[] }

/** Mensagens de texto recebidas num POST do webhook da Meta (ignora status de entrega e mídia). */
export function textosRecebidos(corpo: unknown): MensagemRecebida[] {
  const saida: MensagemRecebida[] = []
  const entradas = (corpo as { entry?: { changes?: { value?: ValorMeta }[] }[] })?.entry ?? []
  for (const e of entradas) {
    for (const c of e.changes ?? []) {
      const contatos = c.value?.contacts ?? []
      for (const m of c.value?.messages ?? []) {
        const texto = m.type === 'text' ? m.text?.body : m.type === 'button' ? m.button?.text : m.interactive?.button_reply?.title
        // ID de usuário: na mensagem; se faltar, no contato (o único, ou o do mesmo wa_id).
        const contato = contatos.length === 1 ? contatos[0] : contatos.find((k) => k.wa_id && k.wa_id === m.from)
        const usuario = m.from_user_id ?? contato?.user_id ?? null
        const de = m.from ? `+${digitos(m.from)}` : null
        if ((!de && !usuario) || !m.id || !texto) continue
        const ts = Number(m.timestamp)
        saida.push({ de, usuario, id: m.id, texto: texto.trim(), quando: new Date(Number.isFinite(ts) ? ts * 1000 : Date.now()).toISOString() })
      }
    }
  }
  return saida
}

/** Escolhe a implementação pelo ambiente. Só a Cloud API existe hoje. */
export function criarProvider(env: (k: string) => string | undefined): WhatsAppProvider {
  const qual = env('WHATSAPP_PROVIDER') ?? 'cloud'
  if (qual !== 'cloud') throw new Error(`WHATSAPP_PROVIDER "${qual}" ainda não implementado (use "cloud").`)
  const token = env('WHATSAPP_TOKEN')
  const phoneId = env('WHATSAPP_PHONE_ID')
  if (!token || !phoneId) throw new Error('Configure WHATSAPP_TOKEN e WHATSAPP_PHONE_ID.')
  return new CloudApiProvider(token, phoneId, env('WHATSAPP_API_VERSION') ?? VERSAO_PADRAO)
}
