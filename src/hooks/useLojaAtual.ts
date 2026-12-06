import { useLoja, type Loja } from './useLoja'

/** Dentro do AppLayout a loja já foi carregada; devolve sem precisar tratar null. */
export function useLojaAtual(): Loja {
  const { data } = useLoja()
  if (!data) throw new Error('useLojaAtual usado fora da área logada')
  return data
}
