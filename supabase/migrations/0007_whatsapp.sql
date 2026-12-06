-- =====================================================================
-- 0007 — WhatsApp: fila de envio, template do alerta, consultas da IA
-- =====================================================================

-- ---------- Fila de mensagens ----------
alter table whatsapp_mensagens
  add column template    text,          -- nome do template aprovado (fora da janela de 24h)
  add column parametros  jsonb,         -- variáveis do template, em ordem
  add column tentativas  int not null default 0,
  add column enviada_em  timestamptz,
  add column wa_id       text;          -- id da mensagem na API do WhatsApp
alter table whatsapp_mensagens drop constraint whatsapp_mensagens_status_check;
alter table whatsapp_mensagens add constraint whatsapp_mensagens_status_check
  check (status in ('pendente','enviando','enviada','erro','recebida'));
create index on whatsapp_mensagens (loja_id, created_at desc);
-- A Meta reenvia o webhook se não recebe 200 a tempo: o id da mensagem evita responder duas vezes.
create unique index whatsapp_mensagens_wa_id on whatsapp_mensagens (wa_id) where wa_id is not null;

-- Um número de dono por loja: é por ele que a conversa acha a loja.
create unique index lojas_whatsapp_dono_unico on lojas (whatsapp_dono) where whatsapp_dono is not null;

-- Pega até p_limite mensagens pendentes e marca como "enviando" — com
-- skip locked, duas execuções do cron ao mesmo tempo não mandam em dobro.
-- Mensagens presas em "enviando" há mais de 10 min (função caiu) voltam à fila.
create or replace function pegar_mensagens_pendentes(p_limite int default 50)
returns setof whatsapp_mensagens language plpgsql security definer set search_path = public as $$
begin
  update whatsapp_mensagens set status = 'pendente'
  where status = 'enviando' and created_at < now() - interval '10 minutes' and enviada_em is null;

  return query
  update whatsapp_mensagens m set status = 'enviando', tentativas = m.tentativas + 1
  where m.id in (
    select id from whatsapp_mensagens
    where status = 'pendente' and direcao = 'enviada'
    order by created_at
    limit p_limite
    for update skip locked
  )
  returning m.*;
end $$;
revoke execute on function pegar_mensagens_pendentes(int) from public, anon, authenticated;
grant  execute on function pegar_mensagens_pendentes(int) to service_role;

-- ---------- Gatilho do alerta: agora com as variáveis do template ----------
-- Template alerta_estoque_baixo (pt_BR), corpo sugerido:
--   ⚠️ Estoque baixo: *{{1}}* está com {{2}} — seu mínimo é {{3}}. Sugestão: repor {{4}}.
create or replace function trg_alerta_minimo() returns trigger
language plpgsql security definer set search_path = public as $$
declare l lojas; limite numeric; sugestao numeric;
begin
  select * into l from lojas where id = new.loja_id;
  limite := case when l.alerta_regra = 'near' then new.minimo * 1.2 else new.minimo end;

  if new.quantidade <= limite and not new.alertado and l.alerta_ativo and l.whatsapp_dono is not null then
    sugestao := greatest(new.minimo * 2 - new.quantidade, 1);
    insert into whatsapp_mensagens (loja_id, direcao, tipo, produto_id, texto, template, parametros)
    values (new.loja_id, 'enviada', 'alerta', new.id,
      format(E'⚠️ Estoque baixo\n*%s* (%s) está com %s %s — seu mínimo é %s.\nSugestão: repor %s.',
             new.nome, new.sku, fmt_qtd(new.quantidade), lower(new.unidade),
             fmt_qtd(new.minimo), fmt_qtd(sugestao)),
      'alerta_estoque_baixo',
      jsonb_build_array(new.nome, fmt_qtd(new.quantidade) || ' ' || lower(new.unidade), fmt_qtd(new.minimo), fmt_qtd(sugestao)));
    new.alertado := true;
  elsif new.quantidade > limite then
    new.alertado := false;
  end if;
  return new;
end $$;
revoke execute on function trg_alerta_minimo() from public, anon, authenticated;

-- ---------- Ação pendente de confirmação ("sim") na conversa ----------
-- Hoje só ajustar_minimo. Quem executa é o código da função ao receber "sim",
-- não o modelo — a confirmação não depende de a IA seguir instruções.
create table whatsapp_acoes_pendentes (
  loja_id    uuid primary key references lojas(id) on delete cascade,
  tipo       text not null check (tipo in ('ajustar_minimo')),
  dados      jsonb not null,
  criada_em  timestamptz not null default now()
);
alter table whatsapp_acoes_pendentes enable row level security;
revoke all on whatsapp_acoes_pendentes from anon, authenticated;

-- ---------- Consultas usadas pela IA e pelo resumo diário ----------
-- Sem extensão unaccent: tira acentos comuns do português.
create or replace function sem_acento(t text) returns text language sql immutable as $$
  select lower(translate(coalesce(t, ''), 'áàâãäéèêëíìîïóòôõöúùûüçÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇ',
                                          'aaaaaeeeeiiiiooooouuuucAAAAAEEEEIIIIOOOOOUUUUC'))
$$;

-- Busca por nome (cada palavra), SKU ou EAN. Até 5 resultados, ativos.
create or replace function buscar_produtos(p_loja uuid, p_busca text)
returns table (id uuid, nome text, sku text, ean text, unidade text, quantidade numeric, minimo numeric, preco numeric, situacao text)
language sql stable set search_path = public as $$
  with termos as (
    select array_remove(string_to_array(sem_acento(trim(p_busca)), ' '), '') as t
  )
  select p.id, p.nome, p.sku, p.ean, p.unidade, p.quantidade, p.minimo, p.preco,
         case when p.quantidade <= p.minimo then 'abaixo_do_minimo'
              when p.quantidade <= p.minimo * 1.2 then 'perto_do_minimo' else 'ok' end
  from produtos p, termos
  where p.loja_id = p_loja and p.ativo
    and (
      lower(p.sku) = lower(trim(p_busca)) or p.ean = trim(p_busca)
      or (cardinality(termos.t) > 0 and not exists (
            select 1 from unnest(termos.t) w where sem_acento(p.nome) not like '%' || w || '%'))
    )
  order by (lower(p.sku) = lower(trim(p_busca)) or p.ean = trim(p_busca)) desc, p.nome
  limit 5
$$;

-- Abaixo ou perto do mínimo (perto = até 20% acima), com a sugestão de reposição.
create or replace function produtos_criticos(p_loja uuid)
returns table (id uuid, nome text, sku text, unidade text, quantidade numeric, minimo numeric, situacao text, sugestao numeric)
language sql stable set search_path = public as $$
  select p.id, p.nome, p.sku, p.unidade, p.quantidade, p.minimo,
         case when p.quantidade <= p.minimo then 'abaixo_do_minimo' else 'perto_do_minimo' end,
         greatest(p.minimo * 2 - p.quantidade, 1)
  from produtos p
  where p.loja_id = p_loja and p.ativo and p.minimo > 0 and p.quantidade <= p.minimo * 1.2
  order by p.quantidade / nullif(p.minimo, 0), p.nome
$$;

-- Vendas concluídas no intervalo [p_inicio, p_fim): total, nº de vendas e 5 mais vendidos.
create or replace function resumo_vendas(p_loja uuid, p_inicio timestamptz, p_fim timestamptz)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'total', coalesce((select sum(total) from vendas
                       where loja_id = p_loja and status = 'concluida' and vendida_em >= p_inicio and vendida_em < p_fim), 0),
    'vendas', (select count(*) from vendas
               where loja_id = p_loja and status = 'concluida' and vendida_em >= p_inicio and vendida_em < p_fim),
    'mais_vendidos', coalesce((
      select jsonb_agg(x order by x.quantidade desc, x.nome)
      from (
        select pr.nome, sum(vi.quantidade) as quantidade, sum(vi.quantidade * vi.preco_unitario) as valor
        from vendas v join venda_itens vi on vi.venda_id = v.id join produtos pr on pr.id = vi.produto_id
        where v.loja_id = p_loja and v.status = 'concluida' and v.vendida_em >= p_inicio and v.vendida_em < p_fim
        group by pr.nome
        order by sum(vi.quantidade) desc, pr.nome
        limit 5
      ) x), '[]'::jsonb)
  )
$$;

revoke execute on function buscar_produtos(uuid, text) from public, anon;
revoke execute on function produtos_criticos(uuid) from public, anon;
revoke execute on function resumo_vendas(uuid, timestamptz, timestamptz) from public, anon;
grant  execute on function buscar_produtos(uuid, text) to authenticated, service_role;
grant  execute on function produtos_criticos(uuid) to authenticated, service_role;
grant  execute on function resumo_vendas(uuid, timestamptz, timestamptz) to authenticated, service_role;
