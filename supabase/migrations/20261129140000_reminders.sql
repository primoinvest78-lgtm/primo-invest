-- Etapa 6a — Lembretes automáticos para a equipe (29/11/2026).
--
-- Na primeira vez que cada pessoa abre o sistema no dia, o app monta os
-- lembretes DELA (parcelas e documentos dos clientes/operações de que é
-- responsável, perfis de risco a vencer, clientes sem contato, aniversários,
-- assembleias) e grava avisos no sino — e, para os tipos marcados, tarefas.
--
-- reminder_settings: quais lembretes estão ligados, com quantos dias de
--   antecedência e se criam tarefa. Toda a equipe lê; quem tem
--   "Editar dados da instituição" (organization.write) altera.
-- reminder_runs: marca que os lembretes de uma pessoa já rodaram no dia
--   (cada pessoa só vê e grava a própria marca).

create table if not exists public.reminder_settings (
  -- id existe para a auditoria geral (write_audit_log usa NEW.id).
  id uuid not null default gen_random_uuid() unique,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('installment_due', 'document_expiring', 'assembly_soon', 'risk_profile_expiring', 'client_no_contact', 'client_birthday')),
  enabled boolean not null default true,
  days_before integer not null check (days_before between 0 and 365),
  create_task boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (organization_id, kind)
);

insert into public.reminder_settings (organization_id, kind, enabled, days_before, create_task)
select o.id, v.kind, true, v.days, v.task
from public.organizations o
cross join (values
  ('installment_due', 3, true),
  ('document_expiring', 15, true),
  ('assembly_soon', 5, false),
  ('risk_profile_expiring', 30, false),
  ('client_no_contact', 60, false),
  ('client_birthday', 0, false)
) as v(kind, days, task)
on conflict do nothing;

create table if not exists public.reminder_runs (
  user_id uuid not null default auth.uid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  run_date date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, run_date)
);

alter table public.reminder_settings enable row level security;
alter table public.reminder_runs enable row level security;

drop policy if exists reminder_settings_read on public.reminder_settings;
create policy reminder_settings_read on public.reminder_settings for select to authenticated
  using (is_org_member(organization_id));
drop policy if exists reminder_settings_update on public.reminder_settings;
create policy reminder_settings_update on public.reminder_settings for update to authenticated
  using (has_permission(organization_id, 'organization.write')) with check (has_permission(organization_id, 'organization.write'));

drop policy if exists reminder_runs_own on public.reminder_runs;
create policy reminder_runs_own on public.reminder_runs for all to authenticated
  using (user_id = auth.uid() and is_org_member(organization_id))
  with check (user_id = auth.uid() and is_org_member(organization_id));

revoke all on public.reminder_settings from anon;
revoke all on public.reminder_runs from anon;
revoke insert, delete, truncate on public.reminder_settings from authenticated;
grant select, update on public.reminder_settings to authenticated;
revoke update, delete, truncate on public.reminder_runs from authenticated;
grant select, insert on public.reminder_runs to authenticated;

drop trigger if exists trg_audit_reminder_settings on public.reminder_settings;
create trigger trg_audit_reminder_settings after insert or update or delete on public.reminder_settings
  for each row execute function write_audit_log();

notify pgrst, 'reload schema';
