// @vitest-environment node
// Testa as migrations num Postgres em memória (PGlite), simulando o que o
// Supabase fornece (auth.uid(), papéis anon/authenticated/service_role, storage).
// Cobre as regras de negócio 1–6 do CLAUDE.md.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

const MIGRATIONS = path.resolve(import.meta.dirname, '../migrations')
const U1 = '11111111-1111-1111-1111-111111111111'
const U2 = '22222222-2222-2222-2222-222222222222'

const SUPABASE_STUB = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true),'') $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$
  select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
create publication supabase_realtime;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant all on storage.objects to authenticated;
`

let db: PGlite
let L1: string, L2: string, produto: string

async function como<T = Record<string, unknown>>(user: string | null, role: string, sql: string, params: unknown[] = []) {
  await db.exec(`reset role;
    select set_config('request.jwt.claim.sub', '${user ?? ''}', false),
           set_config('request.jwt.claim.role', '${role}', false);
    set role ${role};`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}
const itens = (qtd: number, id = produto) => JSON.stringify([{ produto_id: id, quantidade: qtd, preco: 18.9 }])
const qtdAtual = async () =>
  (await db.query<{ q: number; alertado: boolean }>('select quantidade::float q, alertado from produtos where id = $1', [produto])).rows[0]

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(SUPABASE_STUB)
  for (const f of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'))
  }
  await db.exec(`insert into auth.users values ('${U1}'), ('${U2}')`)
  ;[{ id: L1 }] = await como<{ id: string }>(U1, 'authenticated', `select criar_loja('Mercadinho 1', '+5527999990000') id`)
  ;[{ id: L2 }] = await como<{ id: string }>(U2, 'authenticated', `select criar_loja('Loja 2') id`)
  ;[{ id: produto }] = await como<{ id: string }>(U1, 'authenticated',
    `insert into produtos (loja_id, sku, nome, minimo, preco) values ($1, 'CAF-500', 'Café 500g', 10, 18.9) returning id`, [L1])
  await como(U1, 'authenticated', `select movimentar_estoque($1, 14, 'entrada', 'manual')`, [produto])
}, 60_000)

describe('multi-loja e permissões (regra 6)', () => {
  it('cada usuário vê só a própria loja', async () => {
    expect(await como(U1, 'authenticated', 'select id from lojas')).toEqual([{ id: L1 }])
  })
  it('outro usuário não movimenta produto da loja 1', async () => {
    await expect(como(U2, 'authenticated', `select movimentar_estoque($1, -1, 'ajuste', 'ajuste')`, [produto])).rejects.toThrow('Sem permissão')
  })
  it('anon key não executa as funções de estoque', async () => {
    await expect(como(null, 'anon', `select movimentar_estoque($1, -14, 'ajuste', 'ajuste')`, [produto])).rejects.toThrow('permission denied')
    await expect(como(null, 'anon', `select registrar_venda($1, 'pdv', $2::jsonb, 'x')`, [L1, itens(1)])).rejects.toThrow('permission denied')
    await expect(como(null, 'anon', `select criar_loja('x')`)).rejects.toThrow('permission denied')
  })
  it('webhook (service role) não baixa produto de outra loja', async () => {
    await expect(como(null, 'service_role', `select registrar_venda($1, 'pdv', $2::jsonb, 'p1')`, [L2, itens(1)])).rejects.toThrow('não pertence')
  })
  it('XML da NF-e só entra na pasta da própria loja', async () => {
    await como(U1, 'authenticated', `insert into storage.objects (bucket_id, name) values ('nfe', $1)`, [`${L1}/chave.xml`])
    await expect(como(U1, 'authenticated', `insert into storage.objects (bucket_id, name) values ('nfe', $1)`, [`${L2}/chave.xml`])).rejects.toThrow('row-level security')
  })
})

describe('estoque só muda por função (regra 1)', () => {
  it('front não grava quantidade direto', async () => {
    await expect(como(U1, 'authenticated', `update produtos set quantidade = 99 where id = $1`, [produto])).rejects.toThrow('permission denied')
    await expect(como(U1, 'authenticated', `insert into produtos (loja_id, sku, nome, quantidade) values ($1, 'X', 'X', 5)`, [L1])).rejects.toThrow('permission denied')
  })
  it('front ainda edita mínimo, preço e nome', async () => {
    await como(U1, 'authenticated', `update produtos set minimo = 10, preco = 18.9 where id = $1`, [produto])
  })
})

describe('vendas (regras 2 e 3)', () => {
  it('venda acima do estoque é recusada sem deixar rastro', async () => {
    await expect(como(U1, 'authenticated', `select registrar_venda($1, 'manual', $2::jsonb)`, [L1, itens(15)])).rejects.toThrow('Só há 14 un de Café 500g em estoque')
    expect((await db.query<{ n: number }>('select count(*)::int n from vendas')).rows[0].n).toBe(0)
  })
  it('webhook repetido não baixa de novo', async () => {
    const [a] = await como<{ id: string }>(null, 'service_role', `select registrar_venda($1, 'nuvemshop', $2::jsonb, '10293') id`, [L1, itens(3)])
    const [b] = await como<{ id: string }>(null, 'service_role', `select registrar_venda($1, 'nuvemshop', $2::jsonb, '10293') id`, [L1, itens(3)])
    expect(a.id).toBe(b.id)
    expect((await qtdAtual()).q).toBe(11)
    const total = (await db.query<{ total: string }>('select total from vendas where id = $1', [a.id])).rows[0].total
    expect(Number(total)).toBe(56.7)
  })
})

describe('alerta de mínimo (regra 5)', () => {
  it('avisa uma vez ao cruzar o mínimo e rearma após repor', async () => {
    await como(U1, 'authenticated', `select registrar_venda($1, 'manual', $2::jsonb)`, [L1, itens(1)]) // 11 → 10
    await como(U1, 'authenticated', `select registrar_venda($1, 'manual', $2::jsonb)`, [L1, itens(1)]) // 10 → 9
    const alertas = (await db.query<{ texto: string }>(`select texto from whatsapp_mensagens where tipo = 'alerta'`)).rows
    expect(alertas).toHaveLength(1)
    expect(alertas[0].texto).toContain('está com 10 un — seu mínimo é 10.')
    expect(alertas[0].texto).toContain('repor 10.')

    await como(U1, 'authenticated', `select movimentar_estoque($1, 20, 'entrada', 'nfe')`, [produto])
    expect((await qtdAtual()).alertado).toBe(false)
  })
  it('todas as mudanças ficaram no histórico', async () => {
    expect((await db.query<{ n: number }>('select count(*)::int n from movimentacoes')).rows[0].n).toBe(5)
  })
})

describe('cadastro e contagem (0003)', () => {
  it('criar_produto lança o saldo inicial como entrada manual', async () => {
    const [{ id }] = await como<{ id: string }>(U1, 'authenticated',
      `select criar_produto($1, 'ACU-1K', 'Açúcar 1kg', p_minimo => 15, p_preco => 5.99, p_quantidade => 32) id`, [L1])
    const p = (await db.query<{ q: number; ean: string | null }>('select quantidade::float q, ean from produtos where id = $1', [id])).rows[0]
    expect(p).toEqual({ q: 32, ean: null })
    const movs = (await db.query<{ tipo: string; origem: string }>('select tipo, origem from movimentacoes where produto_id = $1', [id])).rows
    expect(movs).toEqual([{ tipo: 'entrada', origem: 'manual' }])
  })
  it('SKU repetido na mesma loja é recusado e nada fica gravado', async () => {
    await expect(como(U1, 'authenticated', `select criar_produto($1, 'ACU-1K', 'Outro', p_quantidade => 5)`, [L1])).rejects.toThrow('produtos_loja_id_sku_key')
    expect((await db.query<{ n: number }>(`select count(*)::int n from produtos where nome = 'Outro'`)).rows[0].n).toBe(0)
  })
  it('outra loja não cria produto aqui', async () => {
    await expect(como(U2, 'authenticated', `select criar_produto($1, 'X', 'X')`, [L1])).rejects.toThrow('Sem permissão')
  })
  it('ajustar_contagem registra só a diferença', async () => {
    const antes = (await qtdAtual()).q
    const [{ dif }] = await como<{ dif: string }>(U1, 'authenticated', `select ajustar_contagem($1, $2) dif`, [produto, antes - 3])
    expect(Number(dif)).toBe(-3)
    expect((await qtdAtual()).q).toBe(antes - 3)
    const ultima = (await db.query<{ tipo: string; q: number }>(
      `select tipo, quantidade::float q from movimentacoes where produto_id = $1 order by created_at desc limit 1`, [produto])).rows[0]
    expect(ultima).toEqual({ tipo: 'ajuste', q: -3 })
  })
  it('ajuste sem diferença não gera movimentação', async () => {
    const antes = (await db.query<{ n: number }>('select count(*)::int n from movimentacoes')).rows[0].n
    await como(U1, 'authenticated', `select ajustar_contagem($1, $2)`, [produto, (await qtdAtual()).q])
    expect((await db.query<{ n: number }>('select count(*)::int n from movimentacoes')).rows[0].n).toBe(antes)
  })
  it('anon não chama as funções novas', async () => {
    await expect(como(null, 'anon', `select ajustar_contagem($1, 0)`, [produto])).rejects.toThrow('permission denied')
    await expect(como(null, 'anon', `select criar_produto($1, 'Y', 'Y')`, [L1])).rejects.toThrow('permission denied')
  })
})

describe('lançamento de NF-e (regra 4 e 0004)', () => {
  const CHAVE = '32261212345678000190550010000048211000048217'
  const nota = (chave = CHAVE) =>
    JSON.stringify({
      chave, numero: '4821', serie: '1', emitida_em: '2026-12-05T09:12:00-03:00',
      fornecedor_cnpj: '12345678000190', fornecedor_nome: 'Distribuidora Exemplo', valor_total: 381.6,
    })
  const lancar = (user: string, loja: string, itens: unknown[], chave = CHAVE) =>
    como<{ id: string }>(user, 'authenticated', `select lancar_nfe($1, $2::jsonb, $3::jsonb, $4) id`,
      [loja, nota(chave), JSON.stringify(itens), `${loja}/${chave}.xml`])

  it('lança itens existentes e novos, com de-para e custo', async () => {
    const antes = (await qtdAtual()).q
    const [{ id }] = await lancar(U1, L1, [
      { codigo: '88120', ean: '7891000100103', descricao: 'CAFE', quantidade: 24, custo_unitario: 12.4, fator: 1, produto_id: produto },
      { codigo: 'REF-350', ean: '7894900011517', descricao: 'REFRI CX C/12', quantidade: 24, custo_unitario: 3.5, fator: 12,
        produto_id: null, novo: { nome: 'Refrigerante lata 350ml', sku: 'REF-350', unidade: 'UN', preco: 5.08, minimo: 12 } },
      { codigo: 'QJ-MUS', ean: null, descricao: 'QUEIJO MUSSARELA', quantidade: 12.5, custo_unitario: 38.9, fator: 1,
        produto_id: null, novo: { nome: 'Queijo mussarela', sku: 'QJ-MUS', unidade: 'KG', preco: 56.4, minimo: 2 } },
    ])
    expect((await qtdAtual()).q).toBe(antes + 24)

    const novo = (await db.query<{ q: number; custo: string; preco: string; minimo: number }>(
      `select quantidade::float q, custo, preco, minimo::float minimo from produtos where sku = 'REF-350'`)).rows[0]
    expect(novo).toEqual({ q: 24, custo: '3.50', preco: '5.08', minimo: 12 })

    const dp = (await db.query<{ codigo: string; fator: number }>(
      `select codigo, fator::float fator from produto_codigos_fornecedor where loja_id = $1 order by codigo`, [L1])).rows
    expect(dp).toEqual([{ codigo: '88120', fator: 1 }, { codigo: 'QJ-MUS', fator: 1 }, { codigo: 'REF-350', fator: 12 }])
    const queijo = (await db.query<{ unidade: string; q: number }>(`select unidade, quantidade::float q from produtos where sku = 'QJ-MUS'`)).rows[0]
    expect(queijo).toEqual({ unidade: 'KG', q: 12.5 })

    const movs = (await db.query<{ n: number }>(`select count(*)::int n from movimentacoes where referencia_id = $1 and origem = 'nfe'`, [id])).rows[0]
    expect(movs.n).toBe(3)
    const nf = (await db.query<{ xml_path: string }>('select xml_path from notas_fiscais where id = $1', [id])).rows[0]
    expect(nf.xml_path).toBe(`${L1}/${CHAVE}.xml`)
  })

  it('a mesma nota não entra duas vezes', async () => {
    const antes = (await qtdAtual()).q
    await expect(lancar(U1, L1, [{ codigo: '88120', descricao: 'CAFE', quantidade: 24, custo_unitario: 12.4, produto_id: produto }]))
      .rejects.toThrow('já foi lançada em')
    expect((await qtdAtual()).q).toBe(antes)
  })

  it('falha no meio desfaz tudo (SKU de produto novo já existe)', async () => {
    const outra = '32261212345678000190550010000048221000048220'
    const antes = (await qtdAtual()).q
    await expect(lancar(U1, L1, [
      { codigo: '88120', descricao: 'CAFE', quantidade: 5, custo_unitario: 12, produto_id: produto },
      { codigo: 'X', descricao: 'DUPLICADO', quantidade: 1, custo_unitario: 1, produto_id: null, novo: { sku: 'CAF-500' } },
    ], outra)).rejects.toThrow('Já existe um produto com o SKU CAF-500')
    expect((await qtdAtual()).q).toBe(antes)
    expect((await db.query<{ n: number }>('select count(*)::int n from notas_fiscais where chave_acesso = $1', [outra])).rows[0].n).toBe(0)
  })

  it('não lança em produto de outra loja nem na loja de outro usuário', async () => {
    const outra = '32261212345678000190550010000048231000048231'
    await expect(lancar(U2, L2, [{ codigo: '1', descricao: 'X', quantidade: 1, custo_unitario: 1, produto_id: produto }], outra))
      .rejects.toThrow('não pertence')
    await expect(lancar(U2, L1, [{ codigo: '1', descricao: 'X', quantidade: 1, custo_unitario: 1, produto_id: produto }], outra))
      .rejects.toThrow('Sem permissão')
  })

  it('anon não lança nota', async () => {
    await expect(como(null, 'anon', `select lancar_nfe($1, $2::jsonb, '[]'::jsonb)`, [L1, nota()])).rejects.toThrow('permission denied')
  })
})

describe('cancelamento de venda (0005)', () => {
  it('devolve o estoque uma vez só e marca a venda como cancelada', async () => {
    const antes = (await qtdAtual()).q
    const [{ id }] = await como<{ id: string }>(U1, 'authenticated', `select registrar_venda($1, 'manual', $2::jsonb) id`, [L1, itens(2)])
    expect((await qtdAtual()).q).toBe(antes - 2)

    const [{ ok }] = await como<{ ok: boolean }>(U1, 'authenticated', `select cancelar_venda($1) ok`, [id])
    expect(ok).toBe(true)
    expect((await qtdAtual()).q).toBe(antes)
    const v = (await db.query<{ status: string }>('select status from vendas where id = $1', [id])).rows[0]
    expect(v.status).toBe('cancelada')
    const dev = (await db.query<{ tipo: string; q: number }>(
      `select tipo, quantidade::float q from movimentacoes where referencia_id = $1 and tipo = 'ajuste'`, [id])).rows
    expect(dev).toEqual([{ tipo: 'ajuste', q: 2 }])

    const [{ ok: deNovo }] = await como<{ ok: boolean }>(U1, 'authenticated', `select cancelar_venda($1) ok`, [id])
    expect(deNovo).toBe(false)
    expect((await qtdAtual()).q).toBe(antes)
  })

  it('outro usuário e anon não cancelam', async () => {
    const [{ id }] = await como<{ id: string }>(U1, 'authenticated', `select registrar_venda($1, 'manual', $2::jsonb) id`, [L1, itens(1)])
    await expect(como(U2, 'authenticated', `select cancelar_venda($1)`, [id])).rejects.toThrow('Sem permissão')
    await expect(como(null, 'anon', `select cancelar_venda($1)`, [id])).rejects.toThrow('permission denied')
  })

  it('webhook (service role) cancela', async () => {
    const [{ id }] = await como<{ id: string }>(null, 'service_role', `select registrar_venda($1, 'nuvemshop', $2::jsonb, 'ped-cancel') id`, [L1, itens(1)])
    const [{ ok }] = await como<{ ok: boolean }>(null, 'service_role', `select cancelar_venda($1) ok`, [id])
    expect(ok).toBe(true)
  })
})

describe('integrações (0006)', () => {
  let integ: string
  it('lojista cria a integração e troca o segredo, mas não mexe em config', async () => {
    ;[{ id: integ }] = await como<{ id: string }>(U1, 'authenticated',
      `insert into integracoes (loja_id, plataforma) values ($1, 'pdv') returning id`, [L1])
    const [{ webhook_secret }] = await como<{ webhook_secret: string }>(U1, 'authenticated', `select webhook_secret from integracoes where id = $1`, [integ])
    expect(webhook_secret).toMatch(/^[0-9a-f]{48}$/)
    await como(U1, 'authenticated', `update integracoes set webhook_secret = 'novo', ativo = false where id = $1`, [integ])
    await expect(como(U1, 'authenticated', `update integracoes set config = '{"x":1}' where id = $1`, [integ])).rejects.toThrow('permission denied')
  })
  it('uma integração por plataforma por loja; plataforma desconhecida é recusada', async () => {
    await expect(como(U1, 'authenticated', `insert into integracoes (loja_id, plataforma) values ($1, 'pdv')`, [L1])).rejects.toThrow('integracoes_loja_plataforma')
    await expect(como(U1, 'authenticated', `insert into integracoes (loja_id, plataforma) values ($1, 'mercadolivre')`, [L1])).rejects.toThrow('integracoes_plataforma_check')
  })
  it('outra loja não vê a integração', async () => {
    expect(await como(U2, 'authenticated', `select id from integracoes where id = $1`, [integ])).toEqual([])
  })
  it('credenciais: nem o dono lê pelo front; service role lê', async () => {
    await como(null, 'service_role', `insert into integracao_credenciais (integracao_id, loja_externa_id, access_token) values ($1, '123', 'tok')`, [integ])
    await expect(como(U1, 'authenticated', `select * from integracao_credenciais`)).rejects.toThrow('permission denied')
    expect(await como(null, 'service_role', `select access_token from integracao_credenciais`)).toEqual([{ access_token: 'tok' }])
  })
  it('log de webhook: membro lê, só service role escreve', async () => {
    await como(null, 'service_role', `insert into webhook_logs (loja_id, plataforma, pedido_externo, resultado, mensagem) values ($1, 'pdv', 'p1', 'erro', 'SKU X não existe')`, [L1])
    expect(await como(U1, 'authenticated', `select mensagem from webhook_logs`)).toEqual([{ mensagem: 'SKU X não existe' }])
    expect(await como(U2, 'authenticated', `select mensagem from webhook_logs`)).toEqual([])
    await expect(como(U1, 'authenticated', `insert into webhook_logs (loja_id, plataforma, resultado) values ($1, 'pdv', 'erro')`, [L1])).rejects.toThrow('permission denied')
  })
})

describe('WhatsApp (0007)', () => {
  it('alerta guarda template e variáveis para fora da janela de 24h', async () => {
    const [{ id }] = await como<{ id: string }>(U1, 'authenticated',
      `select criar_produto($1, 'OLE-900', 'Óleo de soja 900ml', p_minimo => 10, p_preco => 7.99, p_quantidade => 12) id`, [L1])
    await como(U1, 'authenticated', `select registrar_venda($1, 'manual', $2::jsonb)`, [L1, JSON.stringify([{ produto_id: id, quantidade: 3, preco: 7.99 }])])
    const [m] = (await db.query<{ template: string; parametros: string[]; status: string }>(
      `select template, parametros, status from whatsapp_mensagens where produto_id = $1`, [id])).rows
    expect(m).toEqual({ template: 'alerta_estoque_baixo', parametros: ['Óleo de soja 900ml', '9 un', '10', '11'], status: 'pendente' })
  })

  it('o mesmo WhatsApp não pode ser dono de duas lojas', async () => {
    await expect(como(U2, 'authenticated', `update lojas set whatsapp_dono = '+5527999990000' where id = $1`, [L2])).rejects.toThrow('lojas_whatsapp_dono_unico')
  })

  it('fila: pega pendentes uma vez só e só o servidor chama', async () => {
    const pegou = await como<{ id: string; status: string; tentativas: number }>(null, 'service_role', `select id, status, tentativas from pegar_mensagens_pendentes(50)`)
    expect(pegou.length).toBeGreaterThan(0)
    expect(pegou.every((m) => m.status === 'enviando' && m.tentativas === 1)).toBe(true)
    expect(await como(null, 'service_role', `select id from pegar_mensagens_pendentes(50)`)).toEqual([])
    await expect(como(U1, 'authenticated', `select * from pegar_mensagens_pendentes(1)`)).rejects.toThrow('permission denied')
  })

  it('buscar_produtos: sem acento, por palavra, SKU ou EAN, só da loja', async () => {
    const nomes = async (busca: string, user = U1, loja = L1) =>
      (await como<{ nome: string }>(user, 'authenticated', `select nome from buscar_produtos($1, $2)`, [loja, busca])).map((r) => r.nome)
    expect(await nomes('acucar')).toEqual(['Açúcar 1kg'])
    expect(await nomes('oleo soja')).toEqual(['Óleo de soja 900ml'])
    expect(await nomes('caf-500')).toEqual(['Café 500g'])
    expect(await nomes('7894900011517')).toEqual(['Refrigerante lata 350ml'])
    expect(await nomes('cafe', U2, L1)).toEqual([])
  })

  it('produtos_criticos traz abaixo e perto do mínimo com a sugestão', async () => {
    const r = await como<{ nome: string; situacao: string; sugestao: string }>(null, 'service_role',
      `select nome, situacao, sugestao from produtos_criticos($1)`, [L1])
    expect(r.map((x) => ({ ...x, sugestao: Number(x.sugestao) }))).toContainEqual({ nome: 'Óleo de soja 900ml', situacao: 'abaixo_do_minimo', sugestao: 11 })
  })

  it('resumo_vendas soma só vendas concluídas do intervalo', async () => {
    const [{ r }] = await como<{ r: { total: number; vendas: number; mais_vendidos: { nome: string }[] } }>(null, 'service_role',
      `select resumo_vendas($1, now() - interval '1 day', now() + interval '1 minute') r`, [L1])
    const [{ total, n }] = (await db.query<{ total: string; n: number }>(
      `select sum(total) total, count(*)::int n from vendas where loja_id = $1 and status = 'concluida'`, [L1])).rows
    expect(Number(r.total)).toBe(Number(total))
    expect(r.vendas).toBe(n)
    expect(r.mais_vendidos.length).toBeGreaterThan(0)
  })

  it('ações pendentes da conversa só pelo servidor', async () => {
    await expect(como(U1, 'authenticated', `select * from whatsapp_acoes_pendentes`)).rejects.toThrow('permission denied')
  })
})

describe('ID de usuário do WhatsApp (0008)', () => {
  it('só o servidor grava o ID; trocar o número do dono apaga o ID antigo', async () => {
    await expect(como(U1, 'authenticated', `update lojas set whatsapp_dono_usuario = 'BR.1' where id = $1`, [L1])).rejects.toThrow('permission denied')
    await como(null, 'service_role', `update lojas set whatsapp_dono_usuario = 'BR.123' where id = $1`, [L1])
    await como(U1, 'authenticated', `update lojas set alerta_regra = 'near' where id = $1`, [L1])
    const ler = async () => (await db.query<{ u: string | null }>('select whatsapp_dono_usuario u from lojas where id = $1', [L1])).rows[0].u
    expect(await ler()).toBe('BR.123')
    await como(U1, 'authenticated', `update lojas set whatsapp_dono = '+5527988887777' where id = $1`, [L1])
    expect(await ler()).toBeNull()
  })
  it('o mesmo ID não pode estar em duas lojas', async () => {
    await como(null, 'service_role', `update lojas set whatsapp_dono_usuario = 'BR.999' where id = $1`, [L1])
    await expect(como(null, 'service_role', `update lojas set whatsapp_dono_usuario = 'BR.999' where id = $1`, [L2])).rejects.toThrow('lojas_whatsapp_dono_usuario_unico')
  })
})
