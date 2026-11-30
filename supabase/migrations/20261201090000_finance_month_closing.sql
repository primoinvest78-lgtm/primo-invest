-- Gestão Financeira — Etapa A1: fechamento do mês (01/12/2026).
--
-- Fechar um mês guarda um retrato dos números (snapshot) e TRAVA o que já
-- aconteceu nele:
--   - pagamentos/recebimentos e transferências com data no mês fechado não
--     podem ser registrados nem estornados;
--   - lançamentos cuja competência é o mês fechado não podem ser criados,
--     alterados nem cancelados (observações e comprovante continuam livres).
-- Pagar DEPOIS (num mês aberto) uma conta de competência fechada continua
-- permitido: o lançamento muda de situação pela sincronização do banco.
--
-- Quem fecha e reabre: permissão nova "Fechar e reabrir mês"
-- (finance.close — começa só com Administrador). Reabrir exige motivo.
-- Nada é apagado: cada fechamento/reabertura fica na tabela e na auditoria.

insert into public.permissions (code, name, description, enforced, sort_order) values
  ('finance.close', 'Fechar e reabrir mês', 'Fechar o mês da Gestão Financeira (trava lançamentos e pagamentos do mês) e reabrir com motivo.', true, 15)
on conflict (code) do update set enforced = true, name = excluded.name, description = excluded.description, sort_order = excluded.sort_order;

insert into public.role_permissions (organization_id, role, permission_id)
select o.id, 'admin'::app_role, p.id
from public.organizations o
join public.permissions p on p.code = 'finance.close'
on conflict do nothing;

create table if not exists public.finance_period_closures (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  status text not null check (status in ('closed', 'reopened')),
  snapshot jsonb not null default '{}'::jsonb,
  pending_count integer not null default 0,
  closed_by uuid default auth.uid(),
  closed_at timestamptz not null default now(),
  reopened_by uuid,
  reopened_at timestamptz,
  reopen_reason text,
  created_at timestamptz not null default now(),
  unique (organization_id, month),
  constraint finance_period_closures_reopen_check check (
    status <> 'reopened' or char_length(btrim(coalesce(reopen_reason, ''))) >= 10
  )
);

alter table public.finance_period_closures enable row level security;
drop policy if exists finance_period_closures_read on public.finance_period_closures;
create policy finance_period_closures_read on public.finance_period_closures
  for select to authenticated using (has_permission(organization_id, 'finance.read'));
-- Gravação só pelas funções abaixo.
revoke all on public.finance_period_closures from anon;
revoke insert, update, delete, truncate on public.finance_period_closures from authenticated;
grant select on public.finance_period_closures to authenticated;
drop trigger if exists trg_audit_finance_period_closures on public.finance_period_closures;
create trigger trg_audit_finance_period_closures after insert or update or delete on public.finance_period_closures
  for each row execute function write_audit_log();

-- O mês desta data está fechado?
create or replace function public.finance_month_closed(p_org uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select p_date is not null and exists (
    select 1 from public.finance_period_closures
     where organization_id = p_org and status = 'closed'
       and month = date_trunc('month', p_date)::date
  );
$$;
revoke all on function public.finance_month_closed(uuid, date) from public, anon;
grant execute on function public.finance_month_closed(uuid, date) to authenticated;

-- Trava nos lançamentos (antes das outras regras; a sincronização do banco passa).
create or replace function public.finance_entries_closed_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if public.finance_sync_active() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if public.finance_month_closed(new.organization_id, coalesce(new.competence_date, new.due_date)) then
      raise exception 'O mês de % está fechado. Lance com outra competência ou peça para reabrir o mês.',
        to_char(coalesce(new.competence_date, new.due_date), 'MM/YYYY') using errcode = 'P0001';
    end if;
    return new;
  end if;
  -- Só observações e comprovante mudam em lançamento de mês fechado.
  if (to_jsonb(new) - 'notes' - 'document_id' - 'updated_at') = (to_jsonb(old) - 'notes' - 'document_id' - 'updated_at') then
    return new;
  end if;
  if public.finance_month_closed(old.organization_id, coalesce(old.competence_date, old.due_date))
     or public.finance_month_closed(new.organization_id, coalesce(new.competence_date, new.due_date)) then
    raise exception 'Este lançamento é de um mês fechado (%). Só observações e comprovante podem mudar; para o resto, peça para reabrir o mês.',
      to_char(coalesce(old.competence_date, old.due_date), 'MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_finance_entries_closed_guard on public.finance_entries;
create trigger trg_finance_entries_closed_guard
  before insert or update on public.finance_entries
  for each row execute function public.finance_entries_closed_guard();

-- Trava nas movimentações (registro e estorno).
create or replace function public.finance_movements_closed_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if tg_op = 'INSERT' and public.finance_month_closed(new.organization_id, new.moved_on) then
    raise exception 'O mês de % está fechado: não dá para registrar pagamento, recebimento ou transferência com essa data.',
      to_char(new.moved_on, 'MM/YYYY') using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and public.finance_month_closed(old.organization_id, old.moved_on) then
    raise exception 'Esta movimentação é de um mês fechado (%) e não pode ser estornada. Peça para reabrir o mês.',
      to_char(old.moved_on, 'MM/YYYY') using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_finance_movements_closed_guard on public.finance_movements;
create trigger trg_finance_movements_closed_guard
  before insert or update on public.finance_movements
  for each row execute function public.finance_movements_closed_guard();

-- Fechar: grava o retrato e trava. p_month = qualquer dia do mês.
create or replace function public.finance_close_month(p_org uuid, p_month date, p_snapshot jsonb, p_pending integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not has_permission(p_org, 'finance.close') then
    raise exception 'Seu perfil não pode fechar o mês.' using errcode = '42501';
  end if;
  if v_month > date_trunc('month', v_today)::date then
    raise exception 'Não dá para fechar um mês que ainda não começou.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.finance_period_closures where organization_id = p_org and month = v_month and status = 'closed') then
    raise exception 'Este mês já está fechado.' using errcode = 'P0001';
  end if;
  insert into public.finance_period_closures (organization_id, month, status, snapshot, pending_count, closed_by, closed_at)
  values (p_org, v_month, 'closed', coalesce(p_snapshot, '{}'::jsonb), greatest(coalesce(p_pending, 0), 0), auth.uid(), now())
  on conflict (organization_id, month) do update
    set status = 'closed', snapshot = excluded.snapshot, pending_count = excluded.pending_count,
        closed_by = excluded.closed_by, closed_at = excluded.closed_at,
        reopened_by = null, reopened_at = null, reopen_reason = null;
end;
$$;

create or replace function public.finance_reopen_month(p_org uuid, p_month date, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if not has_permission(p_org, 'finance.close') then
    raise exception 'Seu perfil não pode reabrir o mês.' using errcode = '42501';
  end if;
  if char_length(v_reason) < 10 then
    raise exception 'Explique o motivo da reabertura (pelo menos 10 caracteres).' using errcode = 'P0001';
  end if;
  update public.finance_period_closures
     set status = 'reopened', reopened_by = auth.uid(), reopened_at = now(), reopen_reason = left(v_reason, 500)
   where organization_id = p_org and month = v_month and status = 'closed';
  if not found then
    raise exception 'Este mês não está fechado.' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.finance_close_month(uuid, date, jsonb, integer) from public, anon;
revoke all on function public.finance_reopen_month(uuid, date, text) from public, anon;
grant execute on function public.finance_close_month(uuid, date, jsonb, integer) to authenticated;
grant execute on function public.finance_reopen_month(uuid, date, text) to authenticated;

-- Exemplos: "Remover exemplos" apaga mesmo em mês fechado (são só exemplos).
-- A remoção usa DELETE, que as travas acima não olham; e a limpeza da conta
-- prevista roda com a chave de sincronização. Nada a mudar.

notify pgrst, 'reload schema';
