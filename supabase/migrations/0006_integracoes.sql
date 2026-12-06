-- =====================================================================
-- 0006 — Integrações de venda (webhook-venda, Nuvemshop) e log de eventos
-- =====================================================================

-- Uma integração por plataforma por loja.
alter table integracoes
  add column config jsonb not null default '{}'::jsonb,   -- dados de exibição (estado da conexão, loja na plataforma)
  add column ultimo_evento_em timestamptz,
  add constraint integracoes_plataforma_check
    check (plataforma in ('nuvemshop','shopify','tray','woocommerce','pdv','outra'));
create unique index integracoes_loja_plataforma on integracoes (loja_id, plataforma);

-- O front cria a integração e só pode ligar/desligar e trocar o segredo.
-- config (estado da conexão OAuth etc.) é escrito só pelas Edge Functions.
revoke insert, update on integracoes from anon, authenticated;
grant insert (loja_id, plataforma) on integracoes to authenticated;
grant update (ativo, webhook_secret) on integracoes to authenticated;

-- Credenciais da plataforma (token OAuth, id da loja lá). Sem policy de RLS:
-- nem o lojista lê pelo front — só as Edge Functions (service role).
-- O id da loja na plataforma fica aqui (e não em config) porque é por ele que
-- o webhook decide em qual loja lançar; se o front pudesse editar, um membro
-- poderia desviar pedidos de outra loja para a sua.
create table integracao_credenciais (
  integracao_id   uuid primary key references integracoes(id) on delete cascade,
  loja_externa_id text not null,
  access_token    text not null,
  atualizado_em   timestamptz not null default now()
);
create unique index integracao_credenciais_externa on integracao_credenciais (loja_externa_id);
alter table integracao_credenciais enable row level security;
revoke all on integracao_credenciais from anon, authenticated;

-- Tudo que chega pelo webhook fica registrado — inclusive o que deu erro —
-- para o lojista ver na tela Integrações (ex.: SKU que não existe no estoque).
create table webhook_logs (
  id              uuid primary key default gen_random_uuid(),
  loja_id         uuid not null references lojas(id) on delete cascade,
  integracao_id   uuid references integracoes(id) on delete set null,
  plataforma      text not null,
  pedido_externo  text,
  resultado       text not null check (resultado in ('registrada','cancelada','ignorada','duplicada','erro')),
  mensagem        text,
  detalhes        jsonb,
  created_at      timestamptz not null default now()
);
create index on webhook_logs (loja_id, created_at desc);
alter table webhook_logs enable row level security;
create policy membro_webhook_logs_le on webhook_logs for select using (is_membro(loja_id));
revoke insert, update, delete on webhook_logs from anon, authenticated;
