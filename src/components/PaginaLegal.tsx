import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Marca } from '@/components/Marca'
import { RodapeLegal } from '@/components/RodapeLegal'
import { EMPRESA, empresaPreenchida } from '@/lib/empresa'

/** Moldura das páginas públicas de Termos e Privacidade (lidas sem login). */
export function PaginaLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-mist px-4 py-10">
      <article className="mx-auto max-w-[760px] rounded-[14px] border border-border bg-card p-6 leading-relaxed sm:p-10 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-6">
        <Link to="/login" aria-label="Estoque Fácil — voltar para o login">
          <Marca />
        </Link>
        <h1 className="mt-6 text-[clamp(26px,3.2vw,36px)] font-bold">{titulo}</h1>
        <p className="text-sm text-muted-foreground">Versão de {EMPRESA.atualizadoEm}</p>
        {!empresaPreenchida && (
          <p role="note" className="rounded-[10px] border border-warn p-3 text-sm">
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
