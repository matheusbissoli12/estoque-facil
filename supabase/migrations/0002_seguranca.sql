-- =====================================================================
-- 0002 — Endurecimento do schema 0001 (permissões, Realtime, Storage)
--
-- Por que existe:
-- 1. No Supabase, toda função criada em `public` vem com EXECUTE para `anon`.
--    Para `anon`, auth.uid() é NULL, e as funções do 0001 só checam
--    is_membro() quando auth.uid() não é NULL — então quem tivesse só a
--    anon key podia chamar movimentar_estoque/registrar_venda de qualquer loja.
--    Agora: só `authenticated` (checado por is_membro) e `service_role`
--    (Edge Functions) executam essas funções.
-- 2. registrar_venda não conferia se os produtos eram da loja informada.
-- 3. A policy `for all` em produtos deixava o front fazer UPDATE em
--    `quantidade` (quebra a regra 1: estoque só muda por função).
--    Agora `quantidade` e `alertado` não são graváveis pelo front.
-- =====================================================================

-- ---------- 1. Quem pode executar as funções ----------
revoke execute on function movimentar_estoque(uuid, numeric, text, text, uuid) from public, anon;
revoke execute on function registrar_venda(uuid, text, jsonb, text, timestamptz) from public, anon;
revoke execute on function criar_loja(text, text) from public, anon;
grant  execute on function movimentar_estoque(uuid, numeric, text, text, uuid) to authenticated, service_role;
grant  execute on function registrar_venda(uuid, text, jsonb, text, timestamptz) to authenticated, service_role;
grant  execute on function criar_loja(text, text) to authenticated;
-- trg_alerta_minimo só roda como gatilho
revoke execute on function trg_alerta_minimo() from public, anon, authenticated;

-- ---------- 2. registrar_venda valida a loja dos produtos ----------
create or replace function registrar_venda(
  p_loja uuid, p_origem text, p_itens jsonb, p_pedido_externo text default null, p_data timestamptz default now()
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_venda uuid; it jsonb; v_total numeric := 0; v_prod_loja uuid;
begin
  if auth.uid() is null and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Sem permissão';
  end if;
  if auth.uid() is not null and not is_membro(p_loja) then raise exception 'Sem permissão'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Venda sem itens';
  end if;

  insert into vendas (loja_id, origem, pedido_externo, vendida_em)
  values (p_loja, p_origem, p_pedido_externo, coalesce(p_data, now()))
  on conflict (loja_id, origem, pedido_externo) do nothing
  returning id into v_venda;
  if v_venda is null then  -- webhook repetido: já processado
    select id into v_venda from vendas where loja_id = p_loja and origem = p_origem and pedido_externo = p_pedido_externo;
    return v_venda;
  end if;

  for it in select * from jsonb_array_elements(p_itens) loop
    select loja_id into v_prod_loja from produtos where id = (it->>'produto_id')::uuid;
    if v_prod_loja is distinct from p_loja then
      raise exception 'Produto % não pertence a esta loja', it->>'produto_id';
    end if;
    insert into venda_itens (venda_id, produto_id, quantidade, preco_unitario)
    values (v_venda, (it->>'produto_id')::uuid, (it->>'quantidade')::numeric, (it->>'preco')::numeric);
    perform movimentar_estoque((it->>'produto_id')::uuid, -(it->>'quantidade')::numeric, 'saida',
            case when p_origem = 'manual' then 'venda_manual' else 'venda_integracao' end, v_venda);
    v_total := v_total + (it->>'quantidade')::numeric * (it->>'preco')::numeric;
  end loop;

  update vendas set total = v_total where id = v_venda;
  return v_venda;
end $$;
revoke execute on function registrar_venda(uuid, text, jsonb, text, timestamptz) from public, anon;
grant  execute on function registrar_venda(uuid, text, jsonb, text, timestamptz) to authenticated, service_role;

-- criar_loja exige usuário logado
create or replace function criar_loja(p_nome text, p_whatsapp text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'Faça login para criar a loja'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe o nome da loja'; end if;
  insert into lojas (nome, whatsapp_dono) values (trim(p_nome), nullif(trim(p_whatsapp), '')) returning id into v;
  insert into loja_membros (loja_id, user_id, papel) values (v, auth.uid(), 'dono');
  return v;
end $$;
revoke execute on function criar_loja(text, text) from public, anon;
grant  execute on function criar_loja(text, text) to authenticated;

-- ---------- 3. Front não grava quantidade/alertado ----------
-- Produto novo nasce com quantidade 0; o saldo inicial entra por
-- movimentar_estoque(..., 'entrada', 'manual'), que gera histórico.
revoke insert, update on produtos from anon, authenticated;
grant insert (loja_id, sku, ean, nome, unidade, minimo, custo, preco, ativo) on produtos to authenticated;
grant update (sku, ean, nome, unidade, minimo, custo, preco, ativo) on produtos to authenticated;

-- vendas/movimentações/mensagens: só leitura pelo front (escrita via funções/service role)
revoke insert, update, delete on movimentacoes, vendas, venda_itens, whatsapp_mensagens from anon, authenticated;

-- ---------- Realtime: painel atualiza sozinho ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table produtos, vendas;
  end if;
end $$;

-- ---------- Storage: bucket privado 'nfe' ({loja_id}/{chave}.xml) ----------
insert into storage.buckets (id, name, public)
values ('nfe', 'nfe', false)
on conflict (id) do nothing;

create policy nfe_membro_le on storage.objects for select to authenticated
  using (bucket_id = 'nfe' and exists (
    select 1 from public.loja_membros m
    where m.loja_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()));

create policy nfe_membro_envia on storage.objects for insert to authenticated
  with check (bucket_id = 'nfe' and exists (
    select 1 from public.loja_membros m
    where m.loja_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()));

-- ---------- 4. Texto do alerta ----------
-- No 0001, to_char(x,'FM999999990.###') imprime "10###" ('#' não é padrão
-- do to_char). fmt_qtd mostra 10, 2.5, 0.75 sem zeros sobrando.
create or replace function fmt_qtd(x numeric) returns text
language sql immutable as $$ select trim_scale(x)::text $$;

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
             new.nome, new.sku, fmt_qtd(new.quantidade), new.unidade,
             fmt_qtd(new.minimo), fmt_qtd(sugestao)));
    new.alertado := true;
  elsif new.quantidade > limite then
    new.alertado := false;  -- rearma o alerta depois de repor
  end if;
  return new;
end $$;
revoke execute on function trg_alerta_minimo() from public, anon, authenticated;
