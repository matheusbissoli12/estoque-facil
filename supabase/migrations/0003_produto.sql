-- =====================================================================
-- 0003 — Cadastro de produto e ajuste de contagem atômicos
--
-- criar_produto: insere o produto e lança o saldo inicial como
--   'entrada'/'manual' na mesma transação (produto nunca fica pela metade).
-- ajustar_contagem: o lojista informa a quantidade que contou na prateleira;
--   a diferença é calculada com a linha travada, então uma venda que chegue
--   pelo webhook enquanto ele edita não é sobrescrita.
-- =====================================================================

create or replace function criar_produto(
  p_loja uuid, p_sku text, p_nome text, p_ean text default null, p_unidade text default 'UN',
  p_minimo numeric default 0, p_custo numeric default 0, p_preco numeric default 0, p_quantidade numeric default 0
) returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null or not is_membro(p_loja) then raise exception 'Sem permissão'; end if;
  if coalesce(trim(p_sku), '') = '' or coalesce(trim(p_nome), '') = '' then
    raise exception 'Informe nome e SKU';
  end if;
  if p_quantidade < 0 then raise exception 'Quantidade não pode ser negativa'; end if;

  insert into produtos (loja_id, sku, ean, nome, unidade, minimo, custo, preco)
  values (p_loja, trim(p_sku), nullif(trim(p_ean), ''), trim(p_nome), coalesce(nullif(trim(p_unidade), ''), 'UN'),
          coalesce(p_minimo, 0), coalesce(p_custo, 0), coalesce(p_preco, 0))
  returning id into v;

  if p_quantidade > 0 then
    perform movimentar_estoque(v, p_quantidade, 'entrada', 'manual');
  end if;
  return v;
end $$;

create or replace function ajustar_contagem(p_produto uuid, p_quantidade numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_atual numeric; v_loja uuid; v_dif numeric;
begin
  select quantidade, loja_id into v_atual, v_loja from produtos where id = p_produto for update;
  if v_loja is null then raise exception 'Produto não encontrado'; end if;
  if auth.uid() is null or not is_membro(v_loja) then raise exception 'Sem permissão'; end if;
  if p_quantidade < 0 then raise exception 'Quantidade não pode ser negativa'; end if;

  v_dif := p_quantidade - v_atual;
  if v_dif <> 0 then
    perform movimentar_estoque(p_produto, v_dif, 'ajuste', 'ajuste');
  end if;
  return v_dif;
end $$;

revoke execute on function criar_produto(uuid, text, text, text, text, numeric, numeric, numeric, numeric) from public, anon;
revoke execute on function ajustar_contagem(uuid, numeric) from public, anon;
grant  execute on function criar_produto(uuid, text, text, text, text, numeric, numeric, numeric, numeric) to authenticated;
grant  execute on function ajustar_contagem(uuid, numeric) to authenticated;
