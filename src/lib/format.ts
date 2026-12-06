export const FUSO = 'America/Sao_Paulo'

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

/** R$ 18,90 */
export const brl = (valor: number | string | null | undefined) => moeda.format(Number(valor ?? 0))

/** 12 · 2,5 · 0,75 — quantidades vêm do banco como numeric(12,3) */
export const qtd = (valor: number | string | null | undefined) => numero.format(Number(valor ?? 0))

/** 05/12 09:12, sempre no horário de Brasília */
export const dataHora = (iso: string | Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

/**
 * Converte o que o lojista digitou para E.164 (+5527999990000), formato
 * esperado em lojas.whatsapp_dono e pela WhatsApp Cloud API.
 * Aceita com ou sem +55, com espaços, parênteses e traços.
 * Retorna null se não parecer um celular/fixo brasileiro.
 */
export function normalizarWhatsApp(entrada: string): string | null {
  let digitos = entrada.replace(/\D/g, '')
  // Com "+" na frente, o código do país foi digitado: não presumir Brasil.
  const temDdi = entrada.trim().startsWith('+')
  if (!temDdi && (digitos.length === 10 || digitos.length === 11)) digitos = '55' + digitos
  if (!digitos.startsWith('55') || (digitos.length !== 12 && digitos.length !== 13)) return null
  return '+' + digitos
}

/**
 * Início do dia (00:00) no horário de Brasília, em ISO, para filtrar "vendas de hoje".
 * Brasília não tem horário de verão desde 2019, então o offset é fixo em -03:00.
 */
export function inicioDoDia(data: Date = new Date()) {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(data)
  return `${ymd}T00:00:00-03:00`
}
