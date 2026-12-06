/**
 * Leitura do XML da NF-e (modelo 55) do fornecedor, direto no navegador.
 * Aceita o arquivo autorizado (<nfeProc>) e a <NFe> solta.
 * Usa getElementsByTagNameNS('*', ...) para não depender do prefixo do namespace
 * http://www.portalfiscal.inf.br/nfe.
 */

export type ItemNFe = {
  /** nItem da nota (1, 2, 3...) */
  numero: number
  /** cProd — código do produto no fornecedor */
  codigo: string
  /** cEAN; null quando vazio ou "SEM GTIN" */
  ean: string | null
  /** xProd */
  descricao: string
  /** uCom — unidade em que o fornecedor vendeu (UN, CX, KG...) */
  unidade: string
  /** qCom — quantidade na unidade do fornecedor */
  quantidade: number
  /** vUnCom — valor unitário na unidade do fornecedor */
  valorUnitario: number
  /** vProd — valor total do item */
  valorTotal: number
  /**
   * Quantas unidades de venda há em cada unidade comercial (CX com 12 → 12).
   * Sugerido a partir de uTrib/qTrib; o lojista confirma na tela.
   */
  fatorSugerido: number
}

export type NotaNFe = {
  /** 44 dígitos, sem o prefixo "NFe" */
  chave: string
  numero: string
  serie: string
  /** ISO 8601 com fuso, como vem no XML */
  emitidaEm: string | null
  fornecedor: { cnpj: string; nome: string }
  /** CNPJ/CPF do destinatário, para conferir se a nota é da loja */
  destinatarioDoc: string | null
  valorTotal: number
  itens: ItemNFe[]
}

export class ErroNFe extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroNFe'
  }
}

/** Unidades que significam "uma peça avulsa" — destino natural do fator de conversão. */
const UNIDADES_AVULSAS = new Set(['UN', 'UND', 'UNID', 'UNIDADE', 'PC', 'PÇ', 'PECA', 'PEÇA'])

const primeiro = (raiz: Document | Element, tag: string) => raiz.getElementsByTagNameNS('*', tag)[0] ?? null
const texto = (raiz: Document | Element | null, tag: string) =>
  (raiz ? primeiro(raiz, tag)?.textContent?.trim() : '') ?? ''
const numero = (valor: string) => {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}

/** EAN válido para casar produtos: só dígitos, 8 a 14. "SEM GTIN" e vazio viram null. */
export function eanValido(valor: string): string | null {
  const v = valor.trim()
  return /^\d{8,14}$/.test(v) ? v : null
}

/**
 * CX com 12: uCom=CX, qCom=2, uTrib=UN, qTrib=24 → fator 12.
 * Só sugere quando a unidade tributável é avulsa e a conta dá inteiro > 1.
 */
function sugerirFator(uCom: string, qCom: number, uTrib: string, qTrib: number): number {
  if (!uTrib || uTrib === uCom || !UNIDADES_AVULSAS.has(uTrib.toUpperCase())) return 1
  if (qCom <= 0 || qTrib <= 0) return 1
  const f = qTrib / qCom
  return Number.isInteger(f) && f > 1 ? f : 1
}

export function parseNFe(xml: string): NotaNFe {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) {
    throw new ErroNFe('O arquivo não é um XML válido.')
  }
  if (primeiro(doc, 'procEventoNFe') || primeiro(doc, 'evento')) {
    throw new ErroNFe('Este XML é um evento da nota (cancelamento, carta de correção...), não a NF-e. Envie o XML da nota.')
  }

  const inf = primeiro(doc, 'infNFe')
  if (!inf) throw new ErroNFe('Não encontramos a NF-e neste XML. Confira se é o XML da nota do fornecedor.')

  const mod = texto(primeiro(inf, 'ide'), 'mod')
  if (mod && mod !== '55') {
    throw new ErroNFe('Este XML é de uma NFC-e (cupom), não de uma NF-e de compra.')
  }

  const chave = (inf.getAttribute('Id') ?? '').replace(/^NFe/, '')
  if (!/^\d{44}$/.test(chave)) throw new ErroNFe('A chave de acesso da nota está ausente ou incompleta.')

  const ide = primeiro(inf, 'ide')
  const emit = primeiro(inf, 'emit')
  const dest = primeiro(inf, 'dest')

  const dets = Array.from(inf.getElementsByTagNameNS('*', 'det'))
  if (!dets.length) throw new ErroNFe('A nota não tem itens.')

  const itens = dets.map((det, i): ItemNFe => {
    const prod = primeiro(det, 'prod')
    const uCom = texto(prod, 'uCom').toUpperCase()
    const qCom = numero(texto(prod, 'qCom'))
    const vUnCom = numero(texto(prod, 'vUnCom'))
    return {
      numero: Number(det.getAttribute('nItem')) || i + 1,
      codigo: texto(prod, 'cProd'),
      ean: eanValido(texto(prod, 'cEAN')) ?? eanValido(texto(prod, 'cEANTrib')),
      descricao: texto(prod, 'xProd'),
      unidade: uCom || 'UN',
      quantidade: qCom,
      valorUnitario: vUnCom,
      valorTotal: numero(texto(prod, 'vProd')) || Math.round(qCom * vUnCom * 100) / 100,
      fatorSugerido: sugerirFator(uCom, qCom, texto(prod, 'uTrib').toUpperCase(), numero(texto(prod, 'qTrib'))),
    }
  })

  const itensSemCodigo = itens.filter((i) => !i.codigo)
  if (itensSemCodigo.length) throw new ErroNFe(`O item ${itensSemCodigo[0].numero} da nota está sem código do produto (cProd).`)

  return {
    chave,
    numero: texto(ide, 'nNF'),
    serie: texto(ide, 'serie'),
    emitidaEm: texto(ide, 'dhEmi') || texto(ide, 'dEmi') || null,
    fornecedor: { cnpj: texto(emit, 'CNPJ') || texto(emit, 'CPF'), nome: texto(emit, 'xNome') },
    destinatarioDoc: texto(dest, 'CNPJ') || texto(dest, 'CPF') || null,
    valorTotal: numero(texto(primeiro(inf, 'ICMSTot'), 'vNF')) || itens.reduce((a, i) => a + i.valorTotal, 0),
    itens,
  }
}

/** Quantidade que entra no estoque e custo por unidade de venda, dado o fator. */
export function converterItem(item: Pick<ItemNFe, 'quantidade' | 'valorTotal'>, fator: number) {
  const f = fator > 0 ? fator : 1
  const unidades = item.quantidade * f
  return { unidades, custoUnitario: unidades > 0 ? item.valorTotal / unidades : 0 }
}
