-- =====================================================================
-- 0005 — Vendas: mensagem clara de estoque insuficiente e cancelamento
-- =====================================================================

-- movimentar_estoque: em vez do erro genérico do check (produtos_quantidade_check),
-- diz quanto há do produto — a mensagem chega igual ao front e ao webhook.
-- O check (quantidade >= 0) continua lá como última barreira.
create or replace function movimentar_estoque(
  p_produto uuid, p_qtd numeric, p_tipo text, p_origem text, p_ref uuid default null
) returns void language plpgsql security definer set search_path = public as $$
declare v_loja uuid; v_atual numeric; v_nome text; v_unidade text;
begin
  select loja_id, quantidade, nome, unidade into v_loja, v_atual, v_nome, v_unidade
  from produtos where id = p_produto for update;
  if v_loja is null then raise exception 'Produto não encontrado'; end if;
  if auth.uid() is not null and not is_membro(v_loja) then raise exception 'Sem permissão'; end if;

  if v_atual + p_qtd < 0 then
    raise exception 'Só há % % de % em estoque', fmt_qtd(v_atual), lower(v_unidade), v_nome
      using errcode = 'check_violation';
  end if;

  update produtos set quantidade = quantidade + p_qtd, updated_at = now() where id = p_produto;

  insert into movimentacoes (loja_id, produto_id, tipo, quantidade, origem, referencia_id, user_id)
  values (v_loja, p_produto, p_tipo, p_qtd, p_origem, p_ref, auth.uid());
end $$;

-- Cancela uma venda concluída: devolve cada item ao estoque como 'ajuste'
-- (referência = a venda) e marca a venda como cancelada. Idempotente:
-- cancelar de novo não devolve outra vez. Usado pela tela de Vendas e pelo
-- webhook quando a plataforma manda status = cancelado.
create or replace function cancelar_venda(p_venda uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v vendas; it venda_itens;
begin
  select * into v from vendas where id = p_venda for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if auth.uid() is null and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Sem permissão'; end if;
  if auth.uid() is not null and not is_membro(v.loja_id) then raise exception 'Sem permissão'; end if;
  if v.status = 'cancelada' then return false; end if;

  for it in select * from venda_itens where venda_id = p_venda loop
    perform movimentar_estoque(it.produto_id, it.quantidade, 'ajuste', 'ajuste', p_venda);
  end loop;
  update vendas set status = 'cancelada' where id = p_venda;
  return true;
end $$;

revoke execute on function cancelar_venda(uuid) from public, anon;
grant  execute on function cancelar_venda(uuid) to authenticated, service_role;
