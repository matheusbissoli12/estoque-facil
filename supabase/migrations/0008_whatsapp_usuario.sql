-- =====================================================================
-- 0008 — Dono reconhecido pelo ID de usuário do WhatsApp (BSUID)
--
-- Quem adota nome de usuário no WhatsApp pode deixar de mandar o número
-- nas mensagens (`from`/`wa_id` ausentes). O ID de usuário (`from_user_id`,
-- ex.: "BR.13491208655302741918") vem sempre. O servidor aprende o ID na
-- primeira mensagem que traz número e ID juntos, e depois reconhece o dono
-- só pelo ID. O ID muda se o dono trocar de número.
-- =====================================================================

alter table lojas add column whatsapp_dono_usuario text;
create unique index lojas_whatsapp_dono_usuario_unico on lojas (whatsapp_dono_usuario) where whatsapp_dono_usuario is not null;

-- O lojista edita os dados da loja, mas não o ID aprendido: se pudesse,
-- um membro poderia apontar a conversa de outro dono para a sua loja.
revoke update on lojas from anon, authenticated;
grant update (nome, cnpj, whatsapp_dono, alerta_ativo, alerta_regra, resumo_diario) on lojas to authenticated;

-- Trocou o número do dono: o ID aprendido era do número antigo.
create or replace function trg_lojas_whatsapp_dono() returns trigger language plpgsql as $$
begin
  if new.whatsapp_dono is distinct from old.whatsapp_dono then
    new.whatsapp_dono_usuario := null;
  end if;
  return new;
end $$;
create trigger lojas_whatsapp_dono_muda before update of whatsapp_dono on lojas
for each row execute function trg_lojas_whatsapp_dono();
