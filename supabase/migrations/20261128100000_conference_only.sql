-- Motor de apuração → Conferência de apuração (28/11/2026, decisão do usuário).
--
-- A PRIMO INVEST não é administradora de consórcio (Lei 11.795/2008: quem
-- administra o grupo e realiza a assembleia é a administradora autorizada
-- pelo Banco Central). O motor continua existindo para CONFERIR o
-- resultado oficial, mas deixa de fazer atos de administradora:
--
-- 1. Sorteio próprio (roleta) desativado na operação real. O Treinamento
--    continua (não grava nada no banco).
-- 2. Crédito só nasce da contemplação DOCUMENTADA pela administradora
--    (credit_letter_contemplation_id), nunca da apuração do motor.
--
-- Nada é apagado: as tabelas e funções continuam (todas com 0 linhas hoje)
-- e esta migration pode ser desfeita.

-- 1a. Nenhuma regra nova (ou alterada) com fonte "sorteio próprio".
create or replace function public.consortium_draw_rules_block_own_draw()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.source = 'OWN_DRAW' then
    raise exception 'Sorteio próprio desativado: a PRIMO INVEST não é administradora. Use a Loteria Federal ou outra fonte regulada informada pela administradora.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_consortium_draw_rules_block_own_draw on public.consortium_draw_rules;
create trigger trg_consortium_draw_rules_block_own_draw
  before insert or update of source on public.consortium_draw_rules
  for each row execute function public.consortium_draw_rules_block_own_draw();

-- 1b. As funções da roleta real deixam de poder ser chamadas pelo app.
revoke execute on function public.consortium_own_draw_commit(uuid) from public, anon, authenticated;
revoke execute on function public.consortium_own_draw_reveal(uuid, text) from public, anon, authenticated;

-- 2. Operação de crédito só com origem documentada.
alter table public.consortium_credit_operations
  drop constraint if exists consortium_credit_operations_documented_origin;
alter table public.consortium_credit_operations
  add constraint consortium_credit_operations_documented_origin
  check (contemplation_id is null);

comment on constraint consortium_credit_operations_documented_origin on public.consortium_credit_operations is
  'Crédito só a partir da contemplação documentada pela administradora (credit_letter_contemplation_id). A apuração do motor é conferência.';

notify pgrst, 'reload schema';
