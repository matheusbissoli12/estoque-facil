-- =====================================================================
-- 0004 — Lançamento da NF-e de entrada numa transação só
--
-- O front lê o XML, o lojista confere/casa os itens, e lancar_nfe grava tudo
-- ou nada: nota, itens, produtos novos, de-para do fornecedor, entradas no
-- estoque e custo. Sem isso, uma falha no meio deixaria a nota gravada (e a
-- chave bloqueada pelo unique) com só parte do estoque lançado.
-- =====================================================================

-- O de-para lembra também o fator (CX com 12 → 12) para a próxima nota.
alter table produto_codigos_fornecedor
  add column fator numeric(12,3) not null default 1 check (fator > 0);

-- p_nota  = { chave, numero, serie, emitida_em, fornecedor_cnpj, fornecedor_nome, valor_total }
-- p_itens = [{ codigo, ean, descricao, quantidade, custo_unitario, fator,
--              produto_id | null, novo: { nome, sku, unidade, preco, minimo } }]
--   quantidade e custo_unitario já em unidades de venda (qCom × fator).
create or replace function lancar_nfe(p_loja uuid, p_nota jsonb, p_itens jsonb, p_xml_path text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_nota uuid; v_prod uuid; v_prod_loja uuid; it jsonb; v_qtd numeric; v_custo numeric;
  v_existente notas_fiscais; v_cnpj text; v_sku text;
begin
  if auth.uid() is null and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Sem permissão'; end if;
  if auth.uid() is not null and not is_membro(p_loja) then raise exception 'Sem permissão'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'A nota não tem itens';
  end if;

  select * into v_existente from notas_fiscais where loja_id = p_loja and chave_acesso = p_nota->>'chave';
  if found then
    raise exception 'Esta NF-e já foi lançada em %', to_char(v_existente.created_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY')
      using errcode = 'unique_violation';
  end if;

  v_cnpj := nullif(trim(p_nota->>'fornecedor_cnpj'), '');
  insert into notas_fiscais (loja_id, chave_acesso, numero, serie, fornecedor_nome, fornecedor_cnpj, emitida_em, valor_total, xml_path)
  values (p_loja, p_nota->>'chave', p_nota->>'numero', p_nota->>'serie', p_nota->>'fornecedor_nome', v_cnpj,
          (p_nota->>'emitida_em')::timestamptz, (p_nota->>'valor_total')::numeric, p_xml_path)
  returning id into v_nota;

  for it in select * from jsonb_array_elements(p_itens) loop
    v_qtd := (it->>'quantidade')::numeric;
    v_custo := coalesce((it->>'custo_unitario')::numeric, 0);
    if v_qtd is null or v_qtd < 0 then raise exception 'Quantidade inválida no item %', it->>'codigo'; end if;

    v_prod := nullif(it->>'produto_id', '')::uuid;
    if v_prod is null then
      v_sku := coalesce(nullif(trim(it->'novo'->>'sku'), ''), it->>'codigo');
      begin
        insert into produtos (loja_id, sku, ean, nome, unidade, minimo, custo, preco)
        values (p_loja, v_sku, nullif(it->>'ean', ''),
                coalesce(nullif(trim(it->'novo'->>'nome'), ''), it->>'descricao'),
                coalesce(nullif(trim(it->'novo'->>'unidade'), ''), 'UN'),
                coalesce((it->'novo'->>'minimo')::numeric, 0), round(v_custo, 2),
                coalesce((it->'novo'->>'preco')::numeric, 0))
        returning id into v_prod;
      exception when unique_violation then
        raise exception 'Já existe um produto com o SKU %. Escolha-o na lista em vez de criar um novo.', v_sku;
      end;
    else
      select loja_id into v_prod_loja from produtos where id = v_prod;
      if v_prod_loja is distinct from p_loja then raise exception 'Produto % não pertence a esta loja', v_prod; end if;
    end if;

    insert into nf_itens (nota_id, produto_id, codigo_fornecedor, ean, descricao, quantidade, custo_unitario)
    values (v_nota, v_prod, it->>'codigo', nullif(it->>'ean', ''), it->>'descricao', v_qtd, v_custo);

    if v_cnpj is not null then
      insert into produto_codigos_fornecedor (loja_id, cnpj_fornecedor, codigo, produto_id, fator)
      values (p_loja, v_cnpj, it->>'codigo', v_prod, coalesce((it->>'fator')::numeric, 1))
      on conflict (loja_id, cnpj_fornecedor, codigo)
      do update set produto_id = excluded.produto_id, fator = excluded.fator;
    end if;

    if v_qtd > 0 then
      perform movimentar_estoque(v_prod, v_qtd, 'entrada', 'nfe', v_nota);
    end if;
    update produtos set custo = round(v_custo, 2), updated_at = now() where id = v_prod;
  end loop;

  return v_nota;
end $$;

revoke execute on function lancar_nfe(uuid, jsonb, jsonb, text) from public, anon;
grant  execute on function lancar_nfe(uuid, jsonb, jsonb, text) to authenticated, service_role;
