-- Gestão Financeira — orçamento por área e receita das operações (01/12/2026).
--
-- 1. Orçamento mensal também por ÁREA (centro de custo), como pede o item 9
--    ("limites mensais por categoria e centro de custo").
-- 2. Receita das operações de carta (item 14): a Primo Invest define uma vez
--    o percentual que recebe sobre o crédito de cada operação; a função
--    finance_generate_operation_income cria a receita "a receber" de cada
--    operação que ainda não tem, com a origem identificada (contract_id,
--    client_id, administradora) e SEM duplicar (índice único por operação).
--    Só entra o valor que é da Primo Invest — nunca o crédito do cliente.

-- 1. Orçamento por área
alter table public.finance_cost_centers
  add column if not exists monthly_budget numeric(16, 2)
  check (monthly_budget is null or monthly_budget >= 0);

-- 2a. Origem do lançamento (rastreabilidade das integrações)
alter table public.finance_entries
  add column if not exists origin text
  check (origin is null or origin in ('operacao'));

create unique index if not exists finance_entries_operation_income_key
  on public.finance_entries (organization_id, contract_id)
  where origin = 'operacao' and status <> 'cancelled';

-- 2b. Configuração da receita das operações (uma linha por instituição)
create table if not exists public.finance_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  -- id existe para a auditoria geral (write_audit_log usa NEW.id).
  id uuid not null default gen_random_uuid() unique,
  operation_commission_pct numeric(7, 4) not null default 0 check (operation_commission_pct >= 0 and operation_commission_pct <= 100),
  operation_commission_days integer not null default 30 check (operation_commission_days between 0 and 365),
  operation_income_category_id uuid references public.finance_categories(id) on delete set null,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);

alter table public.finance_settings enable row level security;
drop policy if exists finance_settings_read on public.finance_settings;
create policy finance_settings_read on public.finance_settings
  for select to authenticated using (has_permission(organization_id, 'finance.read'));
drop policy if exists finance_settings_insert on public.finance_settings;
create policy finance_settings_insert on public.finance_settings
  for insert to authenticated with check (has_permission(organization_id, 'finance.write'));
drop policy if exists finance_settings_update on public.finance_settings;
create policy finance_settings_update on public.finance_settings
  for update to authenticated using (has_permission(organization_id, 'finance.write')) with check (has_permission(organization_id, 'finance.write'));
revoke all on public.finance_settings from anon;
revoke delete, truncate on public.finance_settings from authenticated;
grant select, insert, update on public.finance_settings to authenticated;
drop trigger if exists trg_audit_finance_settings on public.finance_settings;
create trigger trg_audit_finance_settings after insert or update or delete on public.finance_settings
  for each row execute function write_audit_log();

-- 2c. Gerar as receitas das operações que ainda não têm
create or replace function public.finance_generate_operation_income(p_org uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_set record;
  v_cat uuid;
  v_count integer := 0;
  k record;
  v_ref date;
  v_amount numeric;
begin
  if not has_permission(p_org, 'finance.write') then
    raise exception 'Seu perfil não pode gerar receitas na Gestão Financeira.' using errcode = '42501';
  end if;
  select * into v_set from public.finance_settings where organization_id = p_org;
  if v_set.organization_id is null or v_set.operation_commission_pct <= 0 then
    raise exception 'Defina antes o percentual que a Primo Invest recebe por operação.' using errcode = 'P0001';
  end if;
  v_cat := v_set.operation_income_category_id;
  if v_cat is null or not exists (select 1 from public.finance_categories where id = v_cat and organization_id = p_org and kind = 'income') then
    select id into v_cat from public.finance_categories
     where organization_id = p_org and kind = 'income' and lower(name) = 'comissões' limit 1;
  end if;
  if v_cat is null then
    raise exception 'Crie a categoria de receita "Comissões" (ou escolha outra na configuração).' using errcode = 'P0001';
  end if;

  for k in
    select c.id, c.client_id, c.group_number, c.quota_number, c.credit_amount, c.administrator_name,
           coalesce(c.start_date, (c.created_at at time zone 'America/Sao_Paulo')::date) as ref_date
      from public.consortium_contracts c
     where c.organization_id = p_org
       and c.status not in ('proposal', 'cancelled')
       and coalesce(c.credit_amount, 0) > 0
       and not exists (
         select 1 from public.finance_entries e
          where e.organization_id = p_org and e.contract_id = c.id and e.origin = 'operacao' and e.status <> 'cancelled')
  loop
    v_ref := k.ref_date;
    -- Mês fechado não recebe lançamento novo: a operação fica para quando reabrir.
    continue when public.finance_month_closed(p_org, v_ref);
    v_amount := round(k.credit_amount * v_set.operation_commission_pct / 100, 2);
    continue when v_amount <= 0;
    insert into public.finance_entries
      (organization_id, kind, description, category_id, amount, due_date, competence_date, counterparty,
       client_id, contract_id, origin, notes)
    values (p_org, 'income',
            left(format('Comissão da operação — grupo %s, cota %s', coalesce(k.group_number, '?'), coalesce(k.quota_number, '?')), 200),
            v_cat, v_amount, v_ref + v_set.operation_commission_days, v_ref,
            left(coalesce(nullif(btrim(k.administrator_name), ''), 'Administradora'), 160),
            k.client_id, k.id, 'operacao',
            format('Gerado a partir da operação de carta: %s%% de R$ %s.', replace(v_set.operation_commission_pct::text, '.', ','),
                   replace(to_char(k.credit_amount, 'FM999999999990.00'), '.', ',')));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.finance_generate_operation_income(uuid) from public, anon;
grant execute on function public.finance_generate_operation_income(uuid) to authenticated;

notify pgrst, 'reload schema';
