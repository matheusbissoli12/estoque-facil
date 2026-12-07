# Estoque Fácil — guia do projeto para o Claude Code

SaaS de controle de estoque para pequenas lojas. O lojista dá entrada nos produtos pelo XML da NF-e do fornecedor (ou à mão), as vendas chegam da plataforma da loja (ou são lançadas à mão) e baixam o estoque na hora, e uma IA no WhatsApp avisa o dono quando um produto chega ao mínimo que ele definiu — além de responder perguntas sobre o estoque.

`docs/prototipo.html` é a referência de telas, fluxo e identidade visual (abra no navegador). O banco está em `supabase/migrations/` (`0001_schema.sql` = schema original; `0002_seguranca.sql` = endurecimento; `0003_produto.sql` = `criar_produto` e `ajustar_contagem`; `0004_lancar_nfe.sql` = `lancar_nfe` + fator no de-para; `0005_vendas.sql` = mensagem de estoque insuficiente + `cancelar_venda`; `0006_integracoes.sql` = credenciais só do servidor + `webhook_logs`; `0007_whatsapp.sql` = fila de envio, template do alerta, consultas da IA; `0008_whatsapp_usuario.sql` = ID de usuário do dono).

## Estado atual

- [x] 1. Migration do schema + auth + onboarding (`criar_loja`)
- [x] 2. Estoque (CRUD, mínimo editável) e Painel
- [x] 3. Parser de NF-e com testes + tela de entrada
- [x] 4. Vendas manuais + histórico
- [x] 5. `webhook-venda` + adaptador Nuvemshop + tela Integrações
- [x] 6. `whatsapp-enviar` + gatilho + template; depois `whatsapp-webhook` com IA; depois resumo diário

Todas as telas do protótipo existem. As telas da área logada são carregadas sob demanda (`lazy` em `App.tsx`, `Suspense` no `AppLayout`) e as bibliotecas saem em arquivos próprios (`codeSplitting` em `vite.config.ts`: react, supabase, formularios, vendor). O cliente Supabase é tipado por `src/lib/database.types.ts` — regenere com `npm run db:types:remoto` depois de cada migration aplicada (parâmetro opcional de função do banco se omite com `undefined`, não `null`).

## Conta e páginas públicas

- **Esqueci minha senha:** no login, `resetPasswordForEmail` com `redirectTo = /nova-senha` (página `NovaSenha`). O cliente usa o fluxo implícito: o link já abre a sessão e dispara `PASSWORD_RECOVERY`; o `AuthProvider` leva para `/nova-senha` se o Supabase tiver devolvido para outra página (ex.: quando `/nova-senha` não está nas Redirect URLs). Senha nova: mínimo `MIN_SENHA` (8, `src/lib/senha.ts`); no login vale a senha que a pessoa já tem.
- **Termos (`/termos`) e Privacidade (`/privacidade`):** públicas, linkadas no login, no cadastro ("ao criar a conta, você concorda…") e no onboarding (`RodapeLegal`). Dados da empresa em `src/lib/empresa.ts`; enquanto houver "[...]", as páginas mostram aviso de rascunho. A Política descreve o tratamento real (fornecedores: Supabase, Railway, Meta, Anthropic, Nuvemshop, e-mail): **se mudar o tratamento de dados, atualize `Privacidade.tsx`.** Textos a revisar com advogado.

## Stack

- Front: React 19 + Vite + TypeScript + Tailwind v4 + componentes no estilo shadcn/ui (`src/components/ui`, `components.json` pronto para `npx shadcn add`), React Router, TanStack Query, react-hook-form + zod.
- Back: Supabase — Postgres, Auth, Storage, Realtime, Edge Functions (Deno), pg_cron + pg_net. A CLI do Supabase está nas devDependencies (`npx supabase ...`); `supabase start` precisa do Docker.
- WhatsApp: WhatsApp Cloud API (Meta). Deixar a camada de envio atrás de uma interface (`WhatsAppProvider`) para poder trocar por Z-API ou Evolution API.
- IA: Claude API (`claude-sonnet-5-5`, ou `claude-haiku-5-5` para custo baixo) com tool use.
- Idioma da interface: pt-BR. Moeda: `brl()` em `src/lib/format.ts`. Fuso: America/Sao_Paulo (`dataHora()`).

## Identidade visual (do protótipo)

Ferramenta de trabalho de lojista, direta e calma, com acabamento de produto SaaS. Etiqueta de prateleira de almoxarifado: cada produto com barra de nível e traço do mínimo. Cores em `src/index.css`: fundo neutro (`background`), cartões brancos com `shadow-card`, `surface` (cabeçalho de tabela, blocos), `go` #00a862 como única cor de marca e `go-ink` para texto verde (contraste AA), `warn`/`bad` com fundos `warn-bg`/`bad-bg`, `side*` para a barra lateral (sempre escura). Space Grotesk nos títulos (`font-display`) e Inter no texto. Claro/escuro: segue o sistema, ou o que a pessoa escolheu no `BotaoTema` (`src/lib/tema.ts` grava `data-tema` no `<html>`, salvo no navegador e aplicado pelo `index.html` antes do React). As cores escuras ficam em dois blocos iguais no `index.css`. Não usar `light-dark()` (o build transforma num polyfill que só obedece ao sistema) nem a variante `dark:` do Tailwind (ignora a escolha). Barra lateral com ícones em grupos (Operação / Automação) e a loja no rodapé; no celular (≤ 860px) vira linha rolável no topo. Alvos de toque com no mínimo 44px.

Peças prontas — usar em vez de repetir classes: `Button`/`LinkBotao` (variantes default, outline, ghost, destructive, link), `Card` + `CardTitulo`, `Input`, `Select` (ou a classe `.campo-select`), `Badge` (tons neutro, ok, aviso, erro, escuro; `ponto` para a bolinha), `Aviso` (info, aviso, erro), tabela com `className="tabela stack"` (`topo` alinha no topo; `stack` vira lista de etiquetas no celular com `data-l` em cada `td`), `Cabecalho` e `Carregando` (em `AppLayout`), `TelaAuth` (login, cadastro, nova senha, onboarding).

## Estrutura de pastas

```
docs/prototipo.html
src/
  pages/        Painel, Estoque, EntradaNFe, Vendas, WhatsApp, Integracoes, Login, Onboarding
  components/   ui/ (shadcn), AppLayout, Marca, NivelEstoque, ProdutoDialog, NFePreview, ChatWhatsApp
  lib/          supabase.ts, nfe-parser.ts, nfe-casamento.ts, vendas.ts (carrinho), format.ts, estoque.ts (situação, escala, busca), utils.ts
    __fixtures__/ XMLs de NF-e de exemplo (importados nos testes com ?raw)
  hooks/        useAuth, useLoja, useLojaAtual, useProdutos (+ useRealtimeLoja), useMovimentacoes, useVendas, useNFe, useIntegracoes, useWhatsApp
supabase/
  config.jsonc
  migrations/   0001_schema.sql … 0008_whatsapp_usuario.sql
  agendamentos.sql  pg_cron (rodar uma vez no SQL Editor; não é migration)
  tests/        regras-db.test.ts (migrations rodando em PGlite), webhook-venda.test.ts, whatsapp.test.ts, assistente.test.ts
  functions/    webhook-venda/ (index.ts, nucleo.ts, tipos.ts, adapters/generico.ts, adapters/nuvemshop.ts),
                webhook-reprocessar/ (tentar de novo um pedido com erro), nuvemshop-conectar/, nuvemshop-callback/,
                whatsapp-enviar/ (index.ts, fila.ts), whatsapp-webhook/ (index.ts, conversa.ts, assistente.ts, ferramentas.ts),
                resumo-diario/ (index.ts, resumo.ts), deno.json
    _shared/    supabase-admin.ts, http.ts, cron.ts, banco.ts, nuvemshop.ts, whatsapp.ts (WhatsAppProvider)
```

## Regras de negócio (não quebrar)

1. **Estoque só muda por função do banco.** Entradas, saídas e ajustes passam por `movimentar_estoque(produto, qtd, tipo, origem, ref)`; vendas por `registrar_venda(loja, origem, itens, pedido_externo, data)`. O front nunca faz `update` em `produtos.quantidade` — e agora nem consegue: o `0002` tira de `authenticated` o direito de gravar `quantidade` e `alertado`. Cadastro manual usa `criar_produto(...)` (produto + saldo inicial como 'entrada'/'manual' na mesma transação); quem cria produto por outro caminho (NF-e) insere com quantidade 0 e lança a entrada. Correção de contagem usa `ajustar_contagem(produto, qtd_contada)`, que calcula a diferença no banco com a linha travada — nunca calcular a diferença no front. Produtos não são apagados (têm histórico): `ativo = false`.
2. **Sem estoque negativo.** Desde o `0005`, `movimentar_estoque` recusa com a mensagem pronta "Só há X un de [produto] em estoque" (o `check (quantidade >= 0)` segue como última barreira). O front valida o carrinho antes com a mesma frase (`validarCarrinho`) e mostra a mensagem do banco quando o estoque mudou no meio do caminho.
3. **Webhook idempotente.** `vendas` tem `unique (loja_id, origem, pedido_externo)`; reenvio do mesmo pedido não baixa de novo.
4. **NF-e não duplica.** `unique (loja_id, chave_acesso)`.
5. **Alerta uma vez por cruzamento.** O gatilho `trg_alerta_minimo` cria a mensagem pendente e marca `produtos.alertado`; só rearma quando a quantidade volta acima do limite. Regra `near` avisa em `minimo × 1,2`. O gatilho só roda em `update` — produto recém-criado com 0 não gera alerta até a primeira movimentação.
6. **Multi-loja com RLS.** Toda tabela tem `loja_id`; acesso via `is_membro(loja_id)`. Edge Functions usam service role e validam a loja manualmente.

### O que o `0002_seguranca.sql` corrige no schema original

- Funções `security definer` em `public` vêm com `EXECUTE` para `anon` no Supabase, e o `0001` só checava `is_membro()` quando `auth.uid()` não era nulo — quem tivesse só a anon key podia mexer no estoque de qualquer loja. Agora só `authenticated` e `service_role` executam `movimentar_estoque` / `registrar_venda`, e `criar_loja` exige login.
- `registrar_venda` confere se cada produto é da loja informada (importante no webhook, que roda como service role) e recusa venda sem itens.
- `movimentacoes`, `vendas`, `venda_itens`, `whatsapp_mensagens`: só leitura para o front.
- Texto do alerta: `to_char(x,'FM999999990.###')` imprimia "10###"; trocado por `fmt_qtd()`.
- Realtime ligado em `produtos` e `vendas`; bucket privado `nfe` com policies por pasta `{loja_id}/`.

Qualquer mudança no banco vira uma migration nova (`0009_...sql` em diante) e ganha teste em `supabase/tests/regras-db.test.ts`.

## Fluxos

### Entrada por NF-e (`src/lib/nfe-parser.ts`)

- Ler o XML com `DOMParser` e `getElementsByTagNameNS('*', tag)` (namespace `http://www.portalfiscal.inf.br/nfe`). Aceitar tanto `nfeProc` quanto `NFe` solto.
- Campos: `infNFe@Id` (chave, tirar "NFe"), `ide/nNF`, `ide/serie`, `ide/dhEmi`, `emit/CNPJ`, `emit/xNome`, `total/ICMSTot/vNF`, e por `det`: `prod/cProd`, `cEAN`, `xProd`, `uCom`, `qCom`, `vUnCom`.
- Casamento (`nfe-casamento.ts`): de-para do fornecedor (CNPJ + cProd) → EAN (ignorar "SEM GTIN") → SKU = cProd → "criar novo". Produto desativado só casa pelo de-para.
- Conversão de unidade: cada item tem um **fator** (unidades de venda por unidade da nota). Sugerido por `uTrib/qTrib` (CX com qTrib 24 para qCom 2 → 12), editável na conferência e guardado em `produto_codigos_fornecedor.fator`. Entra no estoque `qCom × fator`; custo por unidade = `vProd / (qCom × fator)`. Produto novo sem conversão herda a unidade da nota (KG, PCT); convertido, vira UN.
- Produto novo: nome a partir do `xProd`, SKU = cProd, mínimo 5 e preço com margem de 45% sugeridos — tudo editável antes de lançar.
- Confirmar: upload do XML no bucket `nfe` (`{loja_id}/{chave}.xml`; se falhar, lança mesmo assim e avisa) e **uma chamada** a `lancar_nfe(loja, nota, itens, xml_path)`, que numa transação grava `notas_fiscais` e `nf_itens`, cria produtos novos, salva de-para (com fator), `movimentar_estoque(..., 'entrada', 'nfe', nota_id)` por item e atualiza custo. Nota repetida é avisada já na conferência (`useNotaLancada`) e recusada pela função.
- Testes: `nfe-parser.test.ts` (nfeProc, NFe solta, SEM GTIN, CX com 12, KG fracionado, evento, NFC-e, chave inválida), `nfe-casamento.test.ts` e `lancar_nfe` em `regras-db.test.ts`.
- Fase 2: importar pela chave de acesso / manifestação do destinatário via API (Focus NFe ou NFE.io), sem o lojista baixar o XML.

### Vendas

- Manual: carrinho com um ou mais produtos (mesmo produto soma; preço vem do cadastro e é editável) → `supabase.rpc('registrar_venda', { p_loja, p_origem: 'manual', p_itens })`.
- Cancelamento: `cancelar_venda(venda)` devolve cada item com `movimentar_estoque(..., 'ajuste', 'ajuste', venda_id)` e marca `status = 'cancelada'`; chamar de novo não devolve outra vez. Na tela, só vendas manuais têm o botão (as da integração cancelam pela plataforma).
- Histórico: hoje / 7 / 30 dias no horário de Brasília, com total, nº de vendas e ticket médio (só concluídas).
- Integração: Edge Function `webhook-venda` (`verify_jwt = false`). `nucleo.ts`, `tipos.ts` e `adapters/` não importam nada do Deno — são testados no Vitest; `index.ts` e `_shared/` usam Deno (conferir com `npx deno@2 check supabase/functions/*/index.ts`).
  - **Genérico (PDV)** — `POST /functions/v1/webhook-venda` com cabeçalho `x-webhook-secret` = `integracoes.webhook_secret` da loja (comparação em tempo constante). Corpo: `{ loja_id, origem, pedido_id, data?, status?, itens: [{ sku, quantidade, preco }] }`; status pago (padrão) / cancelado / pendente.
  - **Nuvemshop** — `POST /functions/v1/webhook-venda/nuvemshop`. O aviso traz só `{ store_id, event, id }`, assinado com HMAC-SHA256 (hex) do corpo cru usando o client secret do app (`x-linkedstore-hmac-sha256`). A loja é achada pelo `store_id` em `integracao_credenciais` (tabela sem acesso do front); o pedido vem de `GET /orders/{id}` (API `2025-03`, `Authorization: Bearer`, User-Agent obrigatório). Avisos chegam repetidos e fora de ordem: **a decisão usa o estado atual do pedido** (`status`/`payment_status`/`cancelled_at`), não o nome do evento. Eventos assinados: `order/paid`, `order/cancelled`.
  - Regras do núcleo (iguais para todas): pendente → ignora; cancelado → `cancelar_venda` (idempotente); pago → SKU→produto (sem diferenciar maiúscula; linhas repetidas somam) → `registrar_venda`. **SKU desconhecido → 422, nada baixa**; estoque insuficiente → 409 com a mensagem do banco; pedido já lançado → 200 "duplicada". Tudo vai para `webhook_logs` e aparece na tela Integrações; no erro, o log guarda o pedido normalizado (`detalhes.pedido`) e a tela oferece **Tentar de novo** (`webhook-reprocessar`: lê o log como o usuário — RLS —, reaplica com o mesmo núcleo e marca `reprocessado_em` quando dá certo). Como a Nuvemshop reenvia não-2xx por até 48h, um pedido com SKU errado entra sozinho depois que o lojista corrige o SKU.
  - Conexão Nuvemshop (OAuth): o front chama `nuvemshop-conectar` (JWT; confere `is_membro`; grava `oauth_state` em `integracoes.config`) e vai para `https://www.nuvemshop.com.br/apps/{APP_ID}/authorize?state=…`. A Nuvemshop volta em `nuvemshop-callback` (sem JWT), que troca o `code` por token (não expira), salva em `integracao_credenciais`, assina os webhooks e redireciona para `APP_URL/integracoes?nuvemshop=conectada|erro|expirado|outra-loja`.
  - Para ativar: criar o app no Portal de Parceiros da Nuvemshop com escopo `read_orders` e URL de redirecionamento `https://<projeto>.supabase.co/functions/v1/nuvemshop-callback`; configurar os secrets abaixo.
  - Próximos adaptadores (Shopify, Tray, WooCommerce): um arquivo em `adapters/` que produza `PedidoNormalizado` e uma rota em `index.ts`.
- Realtime em `produtos` e `vendas` para o painel atualizar sozinho.

### IA no WhatsApp

Arquivos com lógica pura (`fila.ts`, `conversa.ts`, `assistente.ts`, `ferramentas.ts`, `resumo.ts`, `_shared/whatsapp.ts`) não importam nada do Deno e são testados no Vitest com fakes (inclusive o modelo); os `index.ts` só ligam banco, provider e Claude.

- **Envio (`whatsapp-enviar`)** — pg_cron a cada minuto (`supabase/agendamentos.sql`, autenticação `Authorization: Bearer CRON_SECRET`). `pegar_mensagens_pendentes()` marca como `enviando` com `for update skip locked` (duas execuções não mandam em dobro; presas há 10 min voltam). Dentro da janela de 24h (última mensagem recebida do dono) manda o texto completo; fora, o template com `parametros`; se o texto voltar com 131047 ("More than 24 hours have passed…"), cai no template na hora. Erro transitório (2, 4, 80007, 130429, 131000, 131016, 131056, 133004 — os que a Meta manda tentar de novo) volta para a fila até 3 tentativas; 131048 (spam) e bloqueios não. Destinatário sempre com "+" (sem ele a Meta prefixa o código do país da empresa).
- **Templates a criar no WhatsApp Manager (pt_BR, categoria Utilidade):**
  - `alerta_estoque_baixo` — 4 variáveis: produto, quantidade com unidade, mínimo, sugestão. Ex.: "⚠️ Estoque baixo: *{{1}}* está com {{2}} — seu mínimo é {{3}}. Sugestão: repor {{4}}."
  - `resumo_diario_estoque` — 4 variáveis: dia, total vendido, nº de vendas, itens críticos. Ex.: "Bom dia! Resumo de {{1}}: {{2}} em {{3}} vendas. No mínimo ou perto dele: {{4}}."
  - Variáveis não podem ter quebra de linha (`paraTemplate` limpa).
- **Gatilho** — `trg_alerta_minimo` (0007) grava o texto completo e também `template = 'alerta_estoque_baixo'` + `parametros`.
- **Conversa (`whatsapp-webhook`)** — GET de verificação (`hub.verify_token`); POST conferido por `X-Hub-Signature-256` (HMAC com `WHATSAPP_APP_SECRET`), responde 200 na hora e processa com `EdgeRuntime.waitUntil`. A loja é achada por `lojas.whatsapp_dono` com e sem o 9 extra (celulares antigos chegam como 55DD8 dígitos); a resposta vai para o número exato que escreveu (`from`), porque no Brasil a Meta pode mudar o prefixo; número desconhecido é ignorado sem resposta. **Dono com nome de usuário:** a Meta pode deixar de mandar o número (`from`/`wa_id` ausentes), mas o ID de usuário (BSUID, `from_user_id`, ex. `BR.1349…`) vem sempre. O servidor guarda esse ID em `lojas.whatsapp_dono_usuario` na primeira mensagem que traz número e ID juntos (coluna que o front não grava; zera quando o `whatsapp_dono` muda) e depois reconhece o dono só pelo ID; sem número, a resposta vai no campo `recipient` em vez de `to` (`destinatario()`). ID nunca visto sem número é ignorado; `wa_id` único evita responder duas vezes ao reenvio da Meta. `whatsapp_dono` é único entre lojas.
- **IA** — `claude-sonnet-5-5` por padrão (`IA_MODELO` troca, ex.: `claude-haiku-5-5`), `client.beta.messages.create` com `output_config.effort = "low"`, cache automático e, no Sonnet 5.5, fallback do servidor para recusas (`server-side-fallback-2026-07-01` + `fallbacks: "default"`; o Haiku 5.5 não tem). Laço manual de tool use (até 6 rodadas), resultados de todas as ferramentas numa mensagem só, erro de ferramenta volta com `is_error`. Histórico: últimas 12 mensagens das 24h. A data de hoje vai junto da pergunta (não no system, para não quebrar o cache).
- **Ferramentas** (loja fixada pelo código, nunca pelo input do modelo): `consultar_produto` (→ `buscar_produtos`, sem acento, por palavra/SKU/EAN), `produtos_criticos`, `vendas_periodo` (datas AAAA-MM-DD, dia inteiro em Brasília → `resumo_vendas`), `pedido_reposicao` (`max(minimo × 2 − quantidade, 1)`), `ajustar_minimo`.
- **Confirmação** — `ajustar_minimo` só grava a intenção em `whatsapp_acoes_pendentes`. Quem executa é `conversa.ts` quando a próxima mensagem do dono é "sim" (vale 15 min); "não" cancela; qualquer outra mensagem descarta. A confirmação não depende de o modelo seguir instruções.
- **Resumo diário (`resumo-diario`)** — pg_cron às 11:00 UTC; para lojas com `resumo_diario` e número: vendas de ontem (Brasília) + críticos, enfileirado como `tipo = 'resumo'` (não duplica no mesmo dia); o `whatsapp-enviar` manda.
- **Trocar de provedor** — implementar `WhatsAppProvider` (Z-API, Evolution API) em `_shared/whatsapp.ts` e escolher por `WHATSAPP_PROVIDER`; o webhook de entrada de cada provedor tem formato próprio (`textosRecebidos`).

## Secrets (Supabase → Edge Functions)

`ANTHROPIC_API_KEY`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` (assinatura do webhook), `CRON_SECRET` (o mesmo valor guardado no Vault em `agendamentos.sql`), `NUVEMSHOP_APP_ID`, `NUVEMSHOP_CLIENT_SECRET`, `APP_URL` (endereço do front, para o callback voltar). Opcionais: `IA_MODELO`, `WHATSAPP_API_VERSION` (padrão `v26.0`), `WHATSAPP_PROVIDER` (padrão `cloud`). Nunca no front nem no repositório. O front pode exibir `VITE_WHATSAPP_NUMERO` (número público da loja no WhatsApp). O front só usa `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (`.env.local`, ver `.env.example`).

## Comandos

```
npm run dev              # front (http://localhost:5173)
npm run test             # vitest: format + regras do banco (PGlite, não precisa de Docker)
npm run typecheck        # tsc
npm run db:start         # supabase start (Docker)
npm run db:reset         # recria o banco local com as migrations
npm run db:types         # gera src/lib/database.types.ts a partir do banco local
npm run db:types:remoto  # idem, a partir do projeto ligado (jlofxuruichttzpomcno)
npm run functions:serve  # supabase functions serve
npx supabase functions deploy webhook-venda --no-verify-jwt
npx supabase functions deploy nuvemshop-callback --no-verify-jwt
npx supabase functions deploy nuvemshop-conectar
npx supabase functions deploy webhook-reprocessar
npx supabase functions deploy whatsapp-webhook --no-verify-jwt
npx supabase functions deploy whatsapp-enviar --no-verify-jwt
npx supabase functions deploy resumo-diario --no-verify-jwt
npx deno@2 check --config supabase/functions/deno.json supabase/functions/*/index.ts   # tipos das Edge Functions
```
