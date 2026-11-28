-- Cartas de Crédito — Fase 8: Segurança e validação.
--
-- Achado da revisão: o histórico narrativo das cartas (consortium_events) aceitava
-- UPDATE e DELETE de qualquer operador pela API (política ALL), sem trilha. O app
-- nunca altera nem apaga eventos, mas o banco permitia. A especificação (§13) proíbe
-- apagar silenciosamente histórico/evidência.
--
-- Regra nova: evento é só inclusão.
--  * UPDATE: sempre recusado.
--  * DELETE direto: recusado. Continua permitido apenas o apagamento em cascata
--    quando o próprio contrato é excluído (exclusão do contrato já fica na
--    auditoria com todos os dados, e o banco já recusa excluir contrato que tenha
--    extratos, contemplação documentada, transferência ou movimento financeiro).

create or replace function public.consortium_events_append_only()
returns trigger language plpgsql set search_path to 'public'
as $$
begin
  if TG_OP = 'UPDATE' then
    raise exception 'O histórico da carta não pode ser alterado — registre um novo evento.';
  end if;
  -- Na cascata da exclusão do contrato, o contrato já não existe mais.
  if exists (select 1 from public.consortium_contracts where id = OLD.consortium_contract_id) then
    raise exception 'O histórico da carta não pode ser apagado.';
  end if;
  return OLD;
end;
$$;

drop trigger if exists trg_consortium_events_append_only on public.consortium_events;
create trigger trg_consortium_events_append_only
  before update or delete on public.consortium_events
  for each row execute function public.consortium_events_append_only();
