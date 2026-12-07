import type { ReactNode } from 'react'
import { Bell, FileText, ShoppingCart } from 'lucide-react'
import { BotaoTema } from '@/components/BotaoTema'
import { Marca } from '@/components/Marca'
import { RodapeLegal } from '@/components/RodapeLegal'

const ANO = new Date().getFullYear()

const DESTAQUES = [
  { icone: FileText, titulo: 'Entrada pela nota do fornecedor', texto: 'Solte o XML da NF-e e os produtos entram com quantidade e custo.' },
  { icone: ShoppingCart, titulo: 'Vendas baixam o estoque na hora', texto: 'Da sua loja virtual, do PDV ou lançadas à mão.' },
  { icone: Bell, titulo: 'Aviso no WhatsApp', texto: 'Quando um produto chega ao mínimo, você fica sabendo — e pode perguntar à IA.' },
]

/**
 * Moldura das telas sem login (entrar, criar conta, nova senha, cadastro da loja):
 * painel escuro da marca à esquerda (some no celular) e o formulário à direita.
 */
export function TelaAuth({ titulo, apoio, children, rodape }: { titulo: string; apoio?: ReactNode; children: ReactNode; rodape?: ReactNode }) {
  return (
    <div className="grid min-h-screen min-[961px]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden bg-side p-12 text-side-foreground min-[961px]:flex min-[961px]:flex-col">
        {/* grade sutil de prateleira */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_30%_40%,#000,transparent_70%)]"
        />
        <div aria-hidden className="pointer-events-none absolute -right-32 -bottom-32 size-[420px] rounded-full bg-go/20 blur-3xl" />
        <Marca className="relative text-white" />
        <div className="relative my-auto max-w-md py-12">
          <h2 className="text-[clamp(28px,2.6vw,38px)] font-bold text-white">O estoque da sua loja, sempre em dia.</h2>
          <p className="mt-3 text-side-muted">Controle simples para pequenas lojas, com a IA avisando no WhatsApp antes de faltar.</p>
          <ul className="mt-10 grid gap-6">
            {DESTAQUES.map(({ icone: I, titulo: t, texto }) => (
              <li key={t} className="flex gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/[0.07] text-go ring-1 ring-white/10" aria-hidden>
                  <I className="size-5" />
                </span>
                <span>
                  <b className="block text-[15px] font-semibold text-white">{t}</b>
                  <span className="text-sm text-side-muted">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-side-muted">© {ANO} Estoque Fácil</p>
      </aside>

      <main className="flex flex-col bg-card px-5 py-8 sm:px-10">
        <div className="mb-10 flex items-center justify-between gap-3 min-[961px]:mb-0 min-[961px]:justify-end">
          <Marca className="min-[961px]:hidden" />
          <BotaoTema className="-mr-2 text-muted-foreground hover:bg-surface hover:text-foreground" />
        </div>
        <div className="mx-auto my-auto w-full max-w-[400px] py-6">
          <h1 className="text-[28px] font-bold">{titulo}</h1>
          {apoio && <p className="mt-1.5 text-[15px] text-muted-foreground">{apoio}</p>}
          <div className="mt-8">{children}</div>
          {rodape && <div className="mt-8 text-center text-sm text-muted-foreground">{rodape}</div>}
        </div>
        <RodapeLegal className="mt-8" />
      </main>
    </div>
  )
}
