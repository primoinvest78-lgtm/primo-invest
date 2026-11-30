-- Etapa 5b — Metas comerciais mensais por pessoa (29/11/2026).
--
-- Uma meta por pessoa da equipe e por mês: crédito a vender (R$) e número
-- de operações. Toda a equipe LÊ (o painel de desempenho mostra o ranking);
-- só quem tem a permissão nova "Definir metas comerciais"
-- (commercial.targets — Administrador e Gestor, pela matriz) cria e altera.
-- Nada é apagado: meta errada se corrige (com o histórico na auditoria).

insert into public.permissions (code, name, description, enforced, sort_order) values
  ('commercial.targets', 'Definir metas comerciais', 'Criar e alterar as metas mensais de venda da equipe (crédito e operações).', true, 14)
on conflict (code) do update set enforced = true, name = excluded.name, description = excluded.description, sort_order = excluded.sort_order;

insert into public.role_permissions (organization_id, role, permission_id)
select o.id, v.role::app_role, p.id
from public.organizations o
cross join (values ('admin'), ('manager')) as v(role)
join public.permissions p on p.code = 'commercial.targets'
on conflict do nothing;

create table if not exists public.sales_targets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  member_user_id uuid not null references public.profiles(id) on delete restrict,
  month date not null check (extract(day from month) = 1),
  credit_target numeric(16, 2) not null default 0 check (credit_target >= 0),
  operations_target integer not null default 0 check (operations_target >= 0),
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sales_targets_one_per_month unique (organization_id, member_user_id, month),
  constraint sales_targets_not_empty check (credit_target > 0 or operations_target > 0)
);

create or replace function public.sales_targets_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if not exists (
    select 1 from public.organization_members
    where organization_id = new.organization_id and user_id = new.member_user_id) then
    raise exception 'A pessoa não é da equipe.';
  end if;
  if tg_op = 'UPDATE' and (new.member_user_id <> old.member_user_id or new.month <> old.month or new.organization_id <> old.organization_id) then
    raise exception 'Pessoa e mês da meta não mudam. Crie outra meta.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_sales_targets_guard on public.sales_targets;
create trigger trg_sales_targets_guard before insert or update on public.sales_targets
  for each row execute function public.sales_targets_guard();

alter table public.sales_targets enable row level security;
drop policy if exists sales_targets_read on public.sales_targets;
create policy sales_targets_read on public.sales_targets for select to authenticated
  using (is_org_member(organization_id));
drop policy if exists sales_targets_insert on public.sales_targets;
create policy sales_targets_insert on public.sales_targets for insert to authenticated
  with check (has_permission(organization_id, 'commercial.targets'));
drop policy if exists sales_targets_update on public.sales_targets;
create policy sales_targets_update on public.sales_targets for update to authenticated
  using (has_permission(organization_id, 'commercial.targets')) with check (has_permission(organization_id, 'commercial.targets'));

revoke all on public.sales_targets from anon;
revoke delete, truncate on public.sales_targets from authenticated;
grant select, insert, update on public.sales_targets to authenticated;

drop trigger if exists trg_audit_sales_targets on public.sales_targets;
create trigger trg_audit_sales_targets after insert or update or delete on public.sales_targets
  for each row execute function write_audit_log();

notify pgrst, 'reload schema';
