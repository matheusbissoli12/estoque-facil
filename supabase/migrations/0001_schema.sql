-- =====================================================================
-- Estoque Fácil — schema Supabase (Postgres)
-- Rode no SQL Editor do Supabase ou como migration (supabase/migrations).
-- Multi-loja: cada cliente (loja) só enxerga os próprios dados via RLS.
-- =====================================================================

create extension if not exists pgcrypto;
-- No Supabase, o pgcrypto fica no schema "extensions" (gen_random_bytes, usado em
-- integracoes.webhook_secret). Ajuste único em relação ao schema.sql original.
set search_path = public, extensions;

-- ---------- Lojas e membros ----------
create table lojas (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null,
  cnpj          text,
  whatsapp_dono text,                       -- E.164, ex: +5527999990000
  alerta_ativo  boolean not null default true,
  alerta_regra  text not null default 'eq' check (alerta_regra in ('eq','near')), -- near = avisa a 20% do mínimo
  resumo_diario boolean not null default false,
  created_at    timestamptz not null default now()
);

create table loja_membros (
  loja_id  uuid references lojas(id) on delete cascade,
  user_id  uuid references auth.users(id) on delete cascade,
  papel    text not null default 'dono' check (papel in ('dono','funcionario')),
  primary key (loja_id, user_id)
);

create or replace function is_membro(p_loja uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from loja_membros where loja_id = p_loja and user_id = auth.uid());
$$;

-- ---------- Produtos ----------
create table produtos (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references lojas(id) on delete cascade,
  sku         text not null,
  ean         text,
  nome        text not null,
  unidade     text not null default 'UN',
  quantidade  numeric(12,3) not null default 0 check (quantidade >= 0),
  minimo      numeric(12,3) not null default 0 check (minimo >= 0),
  custo       numeric(12,2) not null default 0,
  preco       numeric(12,2) not null default 0,
  ativo       boolean not null default true,
  alertado    boolean not null default false,   -- evita mandar o mesmo alerta repetido
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (loja_id, sku)
);
create index on produtos (loja_id, ean);

-- De-para: código do fornecedor (cProd da NF) -> produto da loja
create table produto_codigos_fornecedor (
  loja_id        uuid not null references lojas(id) on delete cascade,
  cnpj_fornecedor text not null,
  codigo         text not null,
  produto_id     uuid not null references produtos(id) on delete cascade,
  primary key (loja_id, cnpj_fornecedor, codigo)
);

-- ---------- Movimentações (fonte da verdade do histórico) ----------
create table movimentacoes (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references lojas(id) on delete cascade,
  produto_id  uuid not null references produtos(id) on delete cascade,
  tipo        text not null check (tipo in ('entrada','saida','ajuste')),
  quantidade  numeric(12,3) not null,        -- positivo entra, negativo sai
  origem      text not null check (origem in ('nfe','manual','venda_manual','venda_integracao','ajuste')),
  referencia_id uuid,                        -- nota_fiscal.id ou venda.id
  user_id     uuid references auth.users(id),
  created_at  timestamptz not null default now()
);
create index on movimentacoes (loja_id, created_at desc);

-- ---------- NF-e de entrada ----------
create table notas_fiscais (
  id              uuid primary key default gen_random_uuid(),
  loja_id         uuid not null references lojas(id) on delete cascade,
  chave_acesso    text,
  numero          text,
  serie           text,
  fornecedor_nome text,
  fornecedor_cnpj text,
  emitida_em      timestamptz,
  valor_total     numeric(12,2),
  xml_path        text,                      -- arquivo no Storage (bucket 'nfe')
  status          text not null default 'lancada' check (status in ('rascunho','lancada','cancelada')),
  created_at      timestamptz not null default now(),
  unique (loja_id, chave_acesso)             -- impede lançar a mesma nota duas vezes
);

create table nf_itens (
  id            uuid primary key default gen_random_uuid(),
  nota_id       uuid not null references notas_fiscais(id) on delete cascade,
  produto_id    uuid references produtos(id),
  codigo_fornecedor text,
  ean           text,
  descricao     text,
  quantidade    numeric(12,3) not null,
  custo_unitario numeric(12,4) not null
);

-- ---------- Vendas ----------
create table vendas (
  id            uuid primary key default gen_random_uuid(),
  loja_id       uuid not null references lojas(id) on delete cascade,
  origem        text not null check (origem in ('manual','nuvemshop','shopify','tray','woocommerce','pdv','outra')),
  pedido_externo text,                       -- id do pedido na plataforma da loja
  total         numeric(12,2) not null default 0,
  status        text not null default 'concluida' check (status in ('concluida','cancelada')),
  vendida_em    timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  unique (loja_id, origem, pedido_externo)   -- idempotência do webhook
);

create table venda_itens (
  id          uuid primary key default gen_random_uuid(),
  venda_id    uuid not null references vendas(id) on delete cascade,
  produto_id  uuid not null references produtos(id),
  quantidade  numeric(12,3) not null check (quantidade > 0),
  preco_unitario numeric(12,2) not null
);

-- ---------- Integrações e WhatsApp ----------
create table integracoes (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references lojas(id) on delete cascade,
  plataforma  text not null,
  webhook_secret text not null default encode(gen_random_bytes(24),'hex'),
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

create table whatsapp_mensagens (
  id          uuid primary key default gen_random_uuid(),
  loja_id     uuid not null references lojas(id) on delete cascade,
  direcao     text not null check (direcao in ('enviada','recebida')),
  tipo        text not null default 'chat' check (tipo in ('alerta','resumo','chat')),
  produto_id  uuid references produtos(id),
  texto       text not null,
  status      text not null default 'pendente' check (status in ('pendente','enviada','erro','recebida')),
  erro        text,
  created_at  timestamptz not null default now()
);
create index on whatsapp_mensagens (status) where status = 'pendente';

-- =====================================================================
-- Regras de negócio no banco (atômicas)
-- =====================================================================

-- Movimenta estoque e grava histórico numa transação só.
create or replace function movimentar_estoque(
  p_produto uuid, p_qtd numeric, p_tipo text, p_origem text, p_ref uuid default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_loja uuid;
begin
  select loja_id into v_loja from produtos where id = p_produto for update;
  if v_loja is null then raise exception 'Produto não encontrado'; end if;
  if auth.uid() is not null and not is_membro(v_loja) then raise exception 'Sem permissão'; end if;

  update produtos set quantidade = quantidade + p_qtd, updated_at = now() where id = p_produto;
  -- check (quantidade >= 0) bloqueia venda sem estoque

  insert into movimentacoes (loja_id, produto_id, tipo, quantidade, origem, referencia_id, user_id)
  values (v_loja, p_produto, p_tipo, p_qtd, p_origem, p_ref, auth.uid());
end $$;

-- Registra venda completa e baixa o estoque. p_itens = [{"produto_id":..., "quantidade":..., "preco":...}]
create or replace function registrar_venda(
  p_loja uuid, p_origem text, p_itens jsonb, p_pedido_externo text default null, p_data timestamptz default now()
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_venda uuid; it jsonb; v_total numeric := 0;
begin
  if auth.uid() is not null and not is_membro(p_loja) then raise exception 'Sem permissão'; end if;

  insert into vendas (loja_id, origem, pedido_externo, vendida_em)
  values (p_loja, p_origem, p_pedido_externo, p_data)
  on conflict (loja_id, origem, pedido_externo) do nothing
  returning id into v_venda;
  if v_venda is null then  -- webhook repetido: já processado
    select id into v_venda from vendas where loja_id = p_loja and origem = p_origem and pedido_externo = p_pedido_externo;
    return v_venda;
  end if;

  for it in select * from jsonb_array_elements(p_itens) loop
    insert into venda_itens (venda_id, produto_id, quantidade, preco_unitario)
    values (v_venda, (it->>'produto_id')::uuid, (it->>'quantidade')::numeric, (it->>'preco')::numeric);
    perform movimentar_estoque((it->>'produto_id')::uuid, -(it->>'quantidade')::numeric, 'saida',
            case when p_origem = 'manual' then 'venda_manual' else 'venda_integracao' end, v_venda);
    v_total := v_total + (it->>'quantidade')::numeric * (it->>'preco')::numeric;
  end loop;

  update vendas set total = v_total where id = v_venda;
  return v_venda;
end $$;

-- Gatilho: ao cruzar o mínimo, enfileira mensagem de WhatsApp (uma vez só).
create or replace function trg_alerta_minimo() returns trigger
language plpgsql security definer set search_path = public as $$
declare l lojas; limite numeric; sugestao numeric;
begin
  select * into l from lojas where id = new.loja_id;
  limite := case when l.alerta_regra = 'near' then new.minimo * 1.2 else new.minimo end;

  if new.quantidade <= limite and not new.alertado and l.alerta_ativo and l.whatsapp_dono is not null then
    sugestao := greatest(new.minimo * 2 - new.quantidade, 1);
    insert into whatsapp_mensagens (loja_id, direcao, tipo, produto_id, texto)
    values (new.loja_id, 'enviada', 'alerta', new.id,
      format(E'⚠️ Estoque baixo\n*%s* (%s) está com %s %s — seu mínimo é %s.\nSugestão: repor %s.',
             new.nome, new.sku, trim(to_char(new.quantidade,'FM999999990.###')), new.unidade,
             trim(to_char(new.minimo,'FM999999990.###')), trim(to_char(sugestao,'FM999999990.###'))));
    new.alertado := true;
  elsif new.quantidade > limite then
    new.alertado := false;  -- rearma o alerta depois de repor
  end if;
  return new;
end $$;

create trigger produtos_alerta before update of quantidade, minimo on produtos
for each row execute function trg_alerta_minimo();

-- =====================================================================
-- RLS
-- =====================================================================
alter table lojas enable row level security;
alter table loja_membros enable row level security;
alter table produtos enable row level security;
alter table produto_codigos_fornecedor enable row level security;
alter table movimentacoes enable row level security;
alter table notas_fiscais enable row level security;
alter table nf_itens enable row level security;
alter table vendas enable row level security;
alter table venda_itens enable row level security;
alter table integracoes enable row level security;
alter table whatsapp_mensagens enable row level security;

create policy membro_lojas on lojas for all using (is_membro(id)) with check (is_membro(id));
create policy proprio_vinculo on loja_membros for select using (user_id = auth.uid());
create policy membro_produtos on produtos for all using (is_membro(loja_id)) with check (is_membro(loja_id));
create policy membro_codforn on produto_codigos_fornecedor for all using (is_membro(loja_id)) with check (is_membro(loja_id));
create policy membro_movs_le on movimentacoes for select using (is_membro(loja_id)); -- escrita só via funções
create policy membro_nf on notas_fiscais for all using (is_membro(loja_id)) with check (is_membro(loja_id));
create policy membro_nfitens on nf_itens for all
  using (exists (select 1 from notas_fiscais n where n.id = nota_id and is_membro(n.loja_id)))
  with check (exists (select 1 from notas_fiscais n where n.id = nota_id and is_membro(n.loja_id)));
create policy membro_vendas_le on vendas for select using (is_membro(loja_id));   -- escrita via registrar_venda
create policy membro_vitens_le on venda_itens for select
  using (exists (select 1 from vendas v where v.id = venda_id and is_membro(v.loja_id)));
create policy membro_integ on integracoes for all using (is_membro(loja_id)) with check (is_membro(loja_id));
create policy membro_wa_le on whatsapp_mensagens for select using (is_membro(loja_id));

-- Cria loja + vínculo do usuário logado (chamar no onboarding)
create or replace function criar_loja(p_nome text, p_whatsapp text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  insert into lojas (nome, whatsapp_dono) values (p_nome, p_whatsapp) returning id into v;
  insert into loja_membros (loja_id, user_id, papel) values (v, auth.uid(), 'dono');
  return v;
end $$;
