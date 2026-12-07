import { Suspense, type ReactNode } from 'react'
import { LogOut } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Marca } from '@/components/Marca'
import type { Loja } from '@/hooks/useLoja'
import { useProdutos, useRealtimeLoja } from '@/hooks/useProdutos'
import { situacao } from '@/lib/estoque'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

const ABAS = [
  { to: '/', rotulo: 'Painel', end: true },
  { to: '/estoque', rotulo: 'Estoque' },
  { to: '/entrada', rotulo: 'Entrada por NF-e' },
  { to: '/vendas', rotulo: 'Vendas' },
  { to: '/whatsapp', rotulo: 'IA no WhatsApp' },
  { to: '/integracoes', rotulo: 'Integrações' },
]

/** Barra lateral de abas + área de trabalho larga; no celular as abas viram linha rolável. */
export function AppLayout({ loja }: { loja: Loja }) {
  useRealtimeLoja(loja.id)
  const produtos = useProdutos(loja.id)
  const abaixo = (produtos.data ?? []).filter((p) => p.ativo && situacao(p) === 'low').length

  return (
    <div className="grid min-h-screen grid-cols-1 grid-rows-[auto_1fr] min-[861px]:grid-cols-[230px_minmax(0,1fr)] min-[861px]:grid-rows-1">
      <nav
        aria-label="Seções"
        className="sticky top-0 z-10 flex gap-1 overflow-x-auto bg-side p-2.5 text-side-foreground min-[861px]:static min-[861px]:flex-col min-[861px]:overflow-visible min-[861px]:px-3.5 min-[861px]:py-6"
      >
        <Marca className="shrink-0 px-1 min-[861px]:px-2.5 min-[861px]:pb-4" />
        {ABAS.map((a) => (
          <NavLink
            key={a.to}
            to={a.to}
            end={a.end}
            className={({ isActive }) =>
              cn(
                'flex shrink-0 items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 whitespace-nowrap opacity-75 hover:opacity-100 focus-visible:outline-3 focus-visible:outline-go',
                isActive && 'bg-go text-white opacity-100',
              )
            }
          >
            {a.rotulo}
            {a.to === '/estoque' && abaixo > 0 && (
              <span className="rounded-full bg-bad px-1.75 text-xs font-semibold text-white" aria-label={`${abaixo} abaixo do mínimo`}>
                {abaixo}
              </span>
            )}
          </NavLink>
        ))}
        <div className="ml-auto flex shrink-0 items-center gap-2 min-[861px]:mt-auto min-[861px]:ml-0 min-[861px]:border-t min-[861px]:border-white/15 min-[861px]:px-3 min-[861px]:pt-4">
          <span className="hidden truncate text-sm opacity-75 min-[861px]:block" title={loja.nome}>{loja.nome}</span>
          <button
            onClick={() => supabase.auth.signOut()}
            className="ml-auto grid size-10 shrink-0 cursor-pointer place-items-center rounded-[10px] opacity-75 hover:opacity-100 focus-visible:outline-3 focus-visible:outline-go"
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="size-5" />
          </button>
        </div>
      </nav>
      <main className="w-full max-w-[1240px] px-[max(4vw,16px)] py-[clamp(20px,3vw,40px)]">
        <Suspense fallback={<p className="text-muted-foreground" role="status">Carregando…</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

/** Cabeçalho padrão das páginas (título + linha de apoio + ações). */
export function Cabecalho({ titulo, apoio, children }: { titulo: string; apoio?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[clamp(26px,3.2vw,36px)] font-bold">{titulo}</h1>
        {apoio && <p className="mt-1.5 text-[13px] text-muted-foreground">{apoio}</p>}
      </div>
      {children}
    </div>
  )
}
