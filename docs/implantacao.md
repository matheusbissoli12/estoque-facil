# Estoque Fácil — passo a passo do que falta para produção

Estado em 06/12/2026: site no Railway (`https://estoque-facil-production-01dc978e.up.railway.app`) ligado ao projeto Supabase **estoque-facil** (`jlofxuruichttzpomcno`, São Paulo), com as 8 migrations aplicadas. Funcionam: cadastro, loja, estoque, NF-e, vendas e painel. **Ainda não:** WhatsApp (avisos, IA, resumo) e integrações de venda (Nuvemshop/PDV).

Legenda: 👤 = você faz (conta, senha, chave, aprovação) · 🤖 = o Claude faz no terminal deste projeto.

---

## Etapa 0 — Arrumar a casa (10 min)

- [ ] 👤 **Trocar a senha do banco**: Supabase → Project Settings → Database → *Reset database password*. Guarde num gerenciador de senhas. (A antiga apareceu num terminal.)
- [ ] 👤 **Criar sua conta e a loja** no site e fazer o teste real: cadastrar um produto com mínimo, lançar uma NF-e (XML de um fornecedor), registrar uma venda e conferir o Painel.
- [ ] 👤 **Gerar o segredo do agendador** (`CRON_SECRET`) no PowerShell e guardar:
  ```powershell
  -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
  ```
- [ ] 👤 **Gerar o token de verificação do webhook** (`WHATSAPP_VERIFY_TOKEN`) com o mesmo comando acima (outro valor).

## Etapa 1 — Supabase pronto para clientes

- [ ] 👤 **Plano Pro** (Organization → Billing): no gratuito o projeto pausa após 7 dias sem uso e o site para.
- [ ] 👤 **SMTP próprio** (Authentication → Emails → SMTP Settings): o e-mail embutido aguenta poucas mensagens por hora. Serve Resend, Brevo, Amazon SES… Use um remetente do seu domínio.
- [ ] 👤 **Textos dos e-mails** (Authentication → Emails → Templates): traduzir "Confirm signup" e "Reset password" para português.
- [ ] 👤 **Authentication → URL Configuration → Redirect URLs**: troque o endereço por `https://estoque-facil-production-01dc978e.up.railway.app/**` (com `/**` no fim), para o link de "esqueci minha senha" voltar em `/nova-senha`. Refaça se trocar de domínio.
- [ ] 👤 **Termos e Privacidade**: preencher razão social, CNPJ, e-mail, encarregado e foro em `src/lib/empresa.ts` (ou me passar os dados) e pedir a um advogado para revisar `/termos` e `/privacidade`. A Meta pede a URL da política (`…/privacidade`) ao publicar o app do WhatsApp.

## Etapa 2 — WhatsApp (avisos, IA e resumo diário)

### 2.1 App na Meta 👤
1. [developers.facebook.com](https://developers.facebook.com) → **Meus apps → Criar app** → tipo **Empresa** (Business), ligado ao seu Business Manager.
2. No app, adicione o produto **WhatsApp**.
3. **WhatsApp → Configuração da API**: adicione e verifique o **número da loja** (um número que **não** esteja em uso no app WhatsApp comum). Anote o **Phone number ID** → `WHATSAPP_PHONE_ID`.
4. **Token permanente**: Business Manager → Configurações → **Usuários do sistema** → criar usuário (Admin) → *Adicionar ativos*: o app e a conta do WhatsApp → **Gerar token** com as permissões `whatsapp_business_messaging` e `whatsapp_business_management`, validade "Nunca" → `WHATSAPP_TOKEN`.
5. **Configurações do app → Básico** → **Chave secreta do app** → `WHATSAPP_APP_SECRET`.
6. Adicione uma **forma de pagamento** na conta do WhatsApp (mensagens de template fora da janela de 24h são cobradas).

### 2.2 Templates 👤 (aprovação leva de minutos a dias)
WhatsApp Manager → **Modelos de mensagem → Criar modelo** → categoria **Utilidade**, idioma **Português (BR)**:

| Nome | Corpo (variáveis na ordem) | Exemplo para a revisão |
|---|---|---|
| `alerta_estoque_baixo` | ⚠️ Estoque baixo: *{{1}}* está com {{2}} — seu mínimo é {{3}}. Sugestão: repor {{4}}. | Café 500g · 9 un · 10 · 11 |
| `resumo_diario_estoque` | Bom dia! Resumo de {{1}}: {{2}} em {{3}} vendas. No mínimo ou perto dele: {{4}}. | sábado, 05/12 · R$ 103,47 · 4 · Feijão (6) |

Os nomes e a ordem das variáveis precisam ser exatamente esses (o código manda nessa ordem).

### 2.3 Chave da IA 👤
[console.anthropic.com](https://console.anthropic.com) → API Keys → criar chave → `ANTHROPIC_API_KEY`. Coloque créditos em Billing. Modelo padrão: `claude-sonnet-5-5`; para gastar menos, `IA_MODELO=claude-haiku-5-5`.

### 2.4 Secrets no Supabase 👤
Supabase → **Edge Functions → Secrets** (ou no terminal, um por vez):
```powershell
npx supabase secrets set ANTHROPIC_API_KEY=... WHATSAPP_TOKEN=... WHATSAPP_PHONE_ID=... WHATSAPP_APP_SECRET=... WHATSAPP_VERIFY_TOKEN=... CRON_SECRET=...
```
(`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` o Supabase já fornece às funções.)

### 2.5 Publicar as funções 🤖
```powershell
npx supabase functions deploy whatsapp-webhook --no-verify-jwt
npx supabase functions deploy whatsapp-enviar --no-verify-jwt
npx supabase functions deploy resumo-diario --no-verify-jwt
```

### 2.6 Webhook na Meta 👤
WhatsApp → **Configuração** → Webhook → **Editar**:
- URL de callback: `https://jlofxuruichttzpomcno.supabase.co/functions/v1/whatsapp-webhook`
- Token de verificação: o `WHATSAPP_VERIFY_TOKEN` da Etapa 0
- Depois de verificar, em **Campos do webhook**, assine **messages**.

### 2.7 Agendamentos 👤
1. Supabase → Database → **Extensions**: habilite `pg_cron` e `pg_net`.
2. Supabase → **SQL Editor**: cole `supabase/agendamentos.sql`, troque `<ref-do-projeto>` por `jlofxuruichttzpomcno` e `<segredo>` pelo `CRON_SECRET`, e rode.
3. Conferir: `select * from cron.job_run_details order by start_time desc limit 5;` — as execuções do `whatsapp-enviar` devem aparecer a cada minuto como `succeeded`.

### 2.8 Teste 👤🤖
1. No site, aba **IA no WhatsApp**: cadastre o WhatsApp do dono e ligue "Avisar automaticamente".
2. Do celular do dono, mande "oi" para o número da loja → a IA responde (isso também abre a janela de 24h).
3. Pergunte "quanto tem de café?" e "o que está acabando?".
4. Venda um produto até passar do mínimo → em até 1 minuto chega o aviso.
5. Opcional: no Railway, variável `VITE_WHATSAPP_NUMERO` com o número da loja (aparece na tela) + Redeploy.

Se algo falhar: Supabase → Edge Functions → *whatsapp-webhook* / *whatsapp-enviar* → **Logs**, e a tela IA no WhatsApp mostra o motivo das mensagens "não enviadas".

## Etapa 3 — Vendas automáticas

### 3.1 PDV ou sistema próprio (rápido)
- [ ] 🤖 Publicar: `npx supabase functions deploy webhook-venda --no-verify-jwt`
- [ ] 👤 No site, **Integrações → PDV ou sistema próprio → Gerar endereço e segredo**, e configurar o PDV/automação (Zapier, Make, n8n) com o endereço, o cabeçalho `x-webhook-secret` e o JSON de exemplo da tela.

### 3.2 Nuvemshop
1. 👤 [partners.nuvemshop.com.br](https://partners.nuvemshop.com.br) → criar conta de parceiro → **Criar aplicativo**:
   - Permissão: **ler pedidos** (`read_orders`).
   - URL de redirecionamento: `https://jlofxuruichttzpomcno.supabase.co/functions/v1/nuvemshop-callback`
   - Anote o **ID do app** e o **Client Secret**.
2. 👤 Secrets: `NUVEMSHOP_APP_ID`, `NUVEMSHOP_CLIENT_SECRET` e `APP_URL=https://estoque-facil-production-01dc978e.up.railway.app`.
3. 🤖 Publicar:
   ```powershell
   npx supabase functions deploy webhook-venda --no-verify-jwt
   npx supabase functions deploy nuvemshop-callback --no-verify-jwt
   npx supabase functions deploy nuvemshop-conectar
   ```
4. 👤 Teste com uma **loja de demonstração** da Nuvemshop: no site, Integrações → **Conectar Nuvemshop** → autorizar → fazer um pedido pago com um produto cujo SKU exista no Estoque → ver o resultado em "Últimos pedidos recebidos".
5. 👤 Para outras lojas instalarem, o app precisa passar pela homologação da Nuvemshop.

## Etapa 4 — Melhorias (sem pressa) 🤖

Feito em 07/12: tipos do banco, telas sob demanda + bibliotecas em arquivos próprios, "Tentar de novo" nos pedidos com erro, limpeza do `EmBreve.tsx`. Falta:

- Trocar de loja quando o usuário tiver mais de uma.
- Domínio próprio no Railway (e atualizar Site URL/Redirect URLs e `APP_URL`).
- NF-e fase 2: importar pela chave de acesso (Focus NFe / NFE.io), sem baixar o XML.
