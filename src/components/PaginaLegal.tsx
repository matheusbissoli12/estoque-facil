import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Marca } from '@/components/Marca'
import { RodapeLegal } from '@/components/RodapeLegal'
import { EMPRESA, empresaPreenchida } from '@/lib/empresa'

/** Moldura das páginas públicas de Termos e Privacidade (lidas sem login). */
export function PaginaLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="min-h-screen px-4 py-10">
      <article className="texto-legal mx-auto max-w-[760px] rounded-2xl border border-border bg-card p-6 leading-relaxed shadow-card sm:p-12">
        <Link to="/login" aria-label="Estoque Fácil — voltar para o login">
          <Marca />
        </Link>
        <h1 className="mt-10 text-[clamp(28px,3.2vw,38px)] font-bold">{titulo}</h1>
        <p className="text-sm text-muted-foreground">Versão de {EMPRESA.atualizadoEm}</p>
        {!empresaPreenchida && (
          <p role="note" className="rounded-lg border border-warn/30 bg-warn-bg p-3 text-sm">
            <b>Rascunho.</b> Os dados da empresa entre colchetes ainda não foram preenchidos (src/lib/empresa.ts), e o texto
            precisa de revisão jurídica antes do lançamento.
          </p>
        )}
        {children}
      </article>
      <RodapeLegal className="mt-6" />
    </main>
  )
}
