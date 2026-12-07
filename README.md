# Estoque Fácil

Controle de estoque para pequenas lojas: entrada por XML da NF-e, baixa automática nas vendas e aviso no WhatsApp quando um produto chega ao mínimo.

## Rodar localmente

Precisa de Node 20+ e, para o banco local, Docker.

```bash
npm install
npm run db:start            # sobe o Supabase local e aplica as migrations
cp .env.example .env.local  # preencha com a API URL e a anon key do `npx supabase status`
npm run dev                 # http://localhost:5173
```

Sem Docker, dá para apontar o `.env.local` para um projeto no supabase.com e aplicar as migrations com `npx supabase link` + `npx supabase db push`.

```bash
npm run test       # testes (inclui as regras do banco, sem Docker)
npm run build
```

Colocar em produção (Supabase, WhatsApp, Nuvemshop): [docs/implantacao.md](docs/implantacao.md).

Detalhes de arquitetura e regras de negócio: [CLAUDE.md](CLAUDE.md). Protótipo de telas: [docs/prototipo.html](docs/prototipo.html).
