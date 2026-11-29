-- Etapa 4c — Comissões da equipe (29/11/2026).
--
-- Regras de comissão (começam VAZIAS — decisão do usuário) e comissões
-- apuradas a partir das operações de carta (consortium_contracts) que têm
-- um RESPONSÁVEL (responsible_id). Fluxo:
--
--   calcular  → comissão "pendente" (valor congelado pela regra da época)
--   aprovar   → vira lançamento de DESPESA "Comissões" no Financeiro (em aberto)
--   pagar     → é a baixa desse lançamento, feita em Financeiro → Lançamentos
--   cancelar  → com motivo (≥ 10 caracteres); nada é apagado
--
-- Quem usa: a mesma matriz do Financeiro (finance.read para ver,
-- finance.write para regras, cálculo, aprovação e cancelamento).
--
-- Sem chave estrangeira para consortium_contracts de propósito (mesmo
-- motivo de finance_entries.contract_id): a validação é feita nas funções.

-- 1. Regras
create table if not exists public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 120),
  -- A quem vale: uma pessoa, um perfil, ou (os dois vazios) toda a equipe.
  member_user_id uuid references public.profiles(id) on delete restrict,
  member_role app_role,
  -- Para qual operação: nova cota, cota contemplada, ou (vazio) qualquer uma.
  operation_type text check (operation_type is null or operation_type in ('NEW_ADHESION', 'CONTEMPLATED_PURCHASE', 'TRANSFER_IN')),
  calc_type text not null check (calc_type in ('percent', 'fixed')),
  percent numeric(7, 4) check (percent is null or (percent > 0 and percent <= 100)),
  fixed_amount numeric(16, 2) check (fixed_amount is null or fixed_amount > 0),
  valid_from date not null,
  valid_until date,
  is_active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_rules_target_check check (member_user_id is null or member_role is null),
  constraint commission_rules_value_check check (
    (calc_type = 'percent' and percent is not null and fixed_amount is null)
    or (calc_type = 'fixed' and fixed_amount is not null and percent is null)
  ),
  constraint commission_rules_period_check check (valid_until is null or valid_until >= valid_from)
);
create index if not exists commission_rules_org_idx on public.commission_rules (organization_id, is_active);

-- 2. Comissões apuradas
create table if not exists public.commissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contract_id uuid not null,
  member_user_id uuid not null references public.profiles(id) on delete restrict,
  rule_id uuid not null references public.commission_rules(id) on delete restrict,
  reference_date date not null,
  base_amount numeric(16, 2) not null check (base_amount >= 0),
  calc_type text not null check (calc_type in ('percent', 'fixed')),
  percent numeric(7, 4),
  amount numeric(16, 2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'cancelled')),
  finance_entry_id uuid references public.finance_entries(id) on delete restrict,
  approved_by uuid,
  approved_at timestamptz,
  cancel_reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commissions_approved_check check (status <> 'approved' or finance_entry_id is not null),
  constraint commissions_cancel_check check (status <> 'cancelled' or char_length(btrim(coalesce(cancel_reason, ''))) >= 10)
);
-- Uma comissão válida por operação e por pessoa.
create unique index if not exists commissions_one_per_contract_member
  on public.commissions (contract_id, member_user_id) where status <> 'cancelled';
create index if not exists commissions_org_idx on public.commissions (organization_id, status);

-- Comissão não muda depois de criada, exceto pelas transições previstas.
create or replace function public.commissions_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'cancelled' then
      raise exception 'Comissão cancelada não pode ser alterada.';
    end if;
    if (to_jsonb(new) - 'status' - 'finance_entry_id' - 'approved_by' - 'approved_at' - 'cancel_reason' - 'updated_at')
       <> (to_jsonb(old) - 'status' - 'finance_entry_id' - 'approved_by' - 'approved_at' - 'cancel_reason' - 'updated_at') then
      raise exception 'O valor e a base da comissão não mudam. Cancele com motivo e calcule de novo.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_commissions_guard on public.commissions;
create trigger trg_commissions_guard before insert or update on public.commissions
  for each row execute function public.commissions_guard();

create or replace function public.commission_rules_touch()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_commission_rules_touch on public.commission_rules;
create trigger trg_commission_rules_touch before update on public.commission_rules
  for each row execute function public.commission_rules_touch();

-- 3. Acesso. Regras: ler (finance.read), criar/editar (finance.write).
--    Comissões: só leitura direta; criar, aprovar e cancelar só pelas funções.
alter table public.commission_rules enable row level security;
alter table public.commissions enable row level security;

drop policy if exists commission_rules_read on public.commission_rules;
create policy commission_rules_read on public.commission_rules for select to authenticated
  using (has_permission(organization_id, 'finance.read'));
drop policy if exists commission_rules_insert on public.commission_rules;
create policy commission_rules_insert on public.commission_rules for insert to authenticated
  with check (has_permission(organization_id, 'finance.write'));
drop policy if exists commission_rules_update on public.commission_rules;
create policy commission_rules_update on public.commission_rules for update to authenticated
  using (has_permission(organization_id, 'finance.write')) with check (has_permission(organization_id, 'finance.write'));

drop policy if exists commissions_read on public.commissions;
create policy commissions_read on public.commissions for select to authenticated
  using (has_permission(organization_id, 'finance.read'));

revoke all on public.commission_rules from anon;
revoke all on public.commissions from anon;
revoke delete, truncate on public.commission_rules from authenticated;
revoke insert, update, delete, truncate on public.commissions from authenticated;
grant select, insert, update on public.commission_rules to authenticated;
grant select on public.commissions to authenticated;

drop trigger if exists trg_audit_commission_rules on public.commission_rules;
create trigger trg_audit_commission_rules after insert or update or delete on public.commission_rules
  for each row execute function write_audit_log();
drop trigger if exists trg_audit_commissions on public.commissions;
create trigger trg_audit_commissions after insert or update or delete on public.commissions
  for each row execute function write_audit_log();

-- 4. Calcular: cria comissões PENDENTES para as operações com responsável
--    que ainda não têm comissão válida, usando a regra mais específica
--    vigente na data da operação (pessoa > perfil > equipe; tipo de
--    operação definido > qualquer; a de início mais recente).
create or replace function public.calculate_commissions(p_org_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count integer := 0;
  k record;
  r record;
  v_amount numeric;
begin
  if not has_permission(p_org_id, 'finance.write') then
    raise exception 'Seu perfil não pode calcular comissões.' using errcode = '42501';
  end if;

  for k in
    select c.id, c.responsible_id, c.operation_type, c.credit_amount,
           coalesce(c.start_date, (c.created_at at time zone 'America/Sao_Paulo')::date) as ref_date,
           m.role as member_role
    from public.consortium_contracts c
    left join public.organization_members m on m.organization_id = c.organization_id and m.user_id = c.responsible_id
    where c.organization_id = p_org_id
      and c.responsible_id is not null
      and c.status not in ('proposal', 'cancelled')
      and not exists (select 1 from public.commissions x
                      where x.contract_id = c.id and x.member_user_id = c.responsible_id and x.status <> 'cancelled')
  loop
    select * into r
    from public.commission_rules q
    where q.organization_id = p_org_id
      and q.is_active
      and q.valid_from <= k.ref_date
      and (q.valid_until is null or q.valid_until >= k.ref_date)
      and (q.member_user_id is null or q.member_user_id = k.responsible_id)
      and (q.member_role is null or q.member_role = k.member_role)
      and (q.operation_type is null or q.operation_type = k.operation_type)
    order by (q.member_user_id is not null) desc, (q.member_role is not null) desc,
             (q.operation_type is not null) desc, q.valid_from desc, q.created_at desc
    limit 1;

    continue when r.id is null;

    v_amount := case when r.calc_type = 'percent' then round(coalesce(k.credit_amount, 0) * r.percent / 100, 2) else r.fixed_amount end;
    continue when v_amount is null or v_amount <= 0;

    insert into public.commissions (organization_id, contract_id, member_user_id, rule_id, reference_date,
                                    base_amount, calc_type, percent, amount)
    values (p_org_id, k.id, k.responsible_id, r.id, k.ref_date,
            coalesce(k.credit_amount, 0), r.calc_type, r.percent, v_amount);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- 5. Aprovar: cria o lançamento de despesa "Comissões" (em aberto) no
--    Financeiro. Também serve para aprovar DE NOVO uma comissão cujo
--    lançamento foi estornado.
create or replace function public.approve_commission(p_commission_id uuid, p_due_date date, p_account_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v record;
  v_entry_status text;
  v_category uuid;
  v_name text;
  v_contract record;
  v_entry uuid;
begin
  select * into v from public.commissions where id = p_commission_id for update;
  if v.id is null then
    raise exception 'Comissão não encontrada.' using errcode = 'P0001';
  end if;
  if not has_permission(v.organization_id, 'finance.write') then
    raise exception 'Seu perfil não pode aprovar comissões.' using errcode = '42501';
  end if;
  if v.status = 'cancelled' then
    raise exception 'Comissão cancelada não pode ser aprovada.' using errcode = 'P0001';
  end if;
  if v.status = 'approved' then
    select status into v_entry_status from public.finance_entries where id = v.finance_entry_id;
    if v_entry_status is distinct from 'cancelled' then
      raise exception 'Esta comissão já foi aprovada.' using errcode = 'P0001';
    end if;
  end if;
  if p_due_date is null then
    raise exception 'Informe o vencimento do pagamento.' using errcode = 'P0001';
  end if;

  select id into v_category from public.finance_categories
  where organization_id = v.organization_id and kind = 'expense' and is_active and lower(name) = 'comissões'
  limit 1;
  if v_category is null then
    raise exception 'Crie (ou reative) a categoria de despesa "Comissões" em Financeiro → Categorias.' using errcode = 'P0001';
  end if;

  select coalesce(nullif(btrim(full_name), ''), 'Membro da equipe') into v_name from public.profiles where id = v.member_user_id;
  select group_number, quota_number, client_id into v_contract from public.consortium_contracts where id = v.contract_id;

  insert into public.finance_entries (organization_id, kind, description, category_id, account_id, amount, due_date,
                                      counterparty, client_id, contract_id, notes)
  values (v.organization_id, 'expense',
          left(format('Comissão — %s — grupo %s, cota %s', v_name, coalesce(v_contract.group_number, '?'), coalesce(v_contract.quota_number, '?')), 200),
          v_category, p_account_id, v.amount, p_due_date, left(v_name, 160), v_contract.client_id, v.contract_id,
          'Gerado pela aprovação da comissão.')
  returning id into v_entry;

  update public.commissions
     set status = 'approved', finance_entry_id = v_entry, approved_by = auth.uid(), approved_at = now()
   where id = v.id;

  return v_entry;
end;
$$;

-- 6. Cancelar: com motivo. Se o lançamento está em aberto, é cancelado
--    junto; se já foi pago, é preciso estornar o lançamento antes.
create or replace function public.cancel_commission(p_commission_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v record;
  v_entry_status text;
begin
  select * into v from public.commissions where id = p_commission_id for update;
  if v.id is null then
    raise exception 'Comissão não encontrada.' using errcode = 'P0001';
  end if;
  if not has_permission(v.organization_id, 'finance.write') then
    raise exception 'Seu perfil não pode cancelar comissões.' using errcode = '42501';
  end if;
  if v.status = 'cancelled' then
    raise exception 'Esta comissão já está cancelada.' using errcode = 'P0001';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'Explique o motivo (mínimo 10 caracteres).' using errcode = 'P0001';
  end if;

  if v.finance_entry_id is not null then
    select status into v_entry_status from public.finance_entries where id = v.finance_entry_id;
    if v_entry_status = 'settled' then
      raise exception 'A comissão já foi paga. Estorne o lançamento em Financeiro → Lançamentos antes de cancelar.' using errcode = 'P0001';
    end if;
    if v_entry_status = 'planned' then
      update public.finance_entries
         set status = 'cancelled', cancel_reason = left('Comissão cancelada: ' || btrim(p_reason), 500)
       where id = v.finance_entry_id;
    end if;
  end if;

  update public.commissions set status = 'cancelled', cancel_reason = btrim(p_reason) where id = v.id;
end;
$$;

revoke all on function public.calculate_commissions(uuid) from public, anon;
revoke all on function public.approve_commission(uuid, date, uuid) from public, anon;
revoke all on function public.cancel_commission(uuid, text) from public, anon;
grant execute on function public.calculate_commissions(uuid) to authenticated;
grant execute on function public.approve_commission(uuid, date, uuid) to authenticated;
grant execute on function public.cancel_commission(uuid, text) to authenticated;

notify pgrst, 'reload schema';
