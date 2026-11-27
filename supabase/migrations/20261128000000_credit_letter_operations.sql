-- Cartas de Crédito · Fase 3 · Nova Operação (28/11/2026)
--
-- 1. consortium_contracts: dados da administradora/carta que faltavam no cadastro
--    (categoria, regulamento, origem da informação, data de conferência, dia de vencimento).
-- 2. credit_letter_contemplations: contemplação DOCUMENTADA PELA ADMINISTRADORA
--    (cota contemplada adquirida). Fica separada das contemplações apuradas pelo motor
--    do PRIMO (consortium_contemplations) e guarda origem e evidências.
--    Travas: transferência "confirmada" exige o documento de aprovação; contemplação
--    "confirmada pela administradora" exige a declaração; validação "Transferência
--    confirmada" exige transferência confirmada + ata + declaração.
-- 3. create_credit_letter_operation(jsonb): grava a operação inteira de uma vez
--    (contrato + extrato inicial + contemplação documentada + evento). SECURITY INVOKER:
--    as regras de acesso (RLS) de quem está logado continuam valendo.

-- ── 1. campos do contrato ──────────────────────────────────────────────────────
alter table public.consortium_contracts
  add column category text,
  add column regulation_reference text,
  add column information_source text,
  add column information_checked_at date,
  add column installment_due_day smallint check (installment_due_day is null or installment_due_day between 1 and 31);

-- ── 2. contemplação documentada pela administradora ───────────────────────────
create table public.credit_letter_contemplations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contract_id uuid not null references public.consortium_contracts(id) on delete restrict,
  contemplation_date date not null,
  method text not null check (method in ('DRAW', 'BID')),
  assembly_number integer check (assembly_number is null or assembly_number >= 1),
  assembly_date date,
  minutes_number text,
  credit_at_contemplation numeric check (credit_at_contemplation is null or credit_at_contemplation >= 0),
  updated_credit numeric check (updated_credit is null or updated_credit >= 0),
  yields_informed numeric check (yields_informed is null or yields_informed >= 0),
  bid_paid numeric check (bid_paid is null or bid_paid >= 0),
  embedded_bid numeric check (embedded_bid is null or embedded_bid >= 0),
  outstanding_balance numeric check (outstanding_balance is null or outstanding_balance >= 0),
  remaining_installments integer check (remaining_installments is null or remaining_installments >= 0),
  source text not null check (source in (
    'ADMINISTRATOR_DECLARATION', 'ASSEMBLY_MINUTES', 'ADMINISTRATOR_STATEMENT', 'SELLER_INFORMED', 'OTHER')),
  contemplation_status text not null default 'INFORMED' check (contemplation_status in (
    'INFORMED', 'DOCUMENTED', 'CONFIRMED_BY_ADMINISTRATOR', 'DIVERGENT')),
  transfer_status text not null default 'PENDING' check (transfer_status in (
    'NOT_APPLICABLE', 'PENDING', 'REQUESTED', 'AWAITING_ADMINISTRATOR', 'CONFIRMED', 'REJECTED')),
  usage_status text not null default 'NOT_STARTED' check (usage_status in (
    'NOT_STARTED', 'IN_ANALYSIS', 'APPROVED', 'USED')),
  verification_status text not null default 'INCOMPLETE_DOCUMENTATION' check (verification_status in (
    'INCOMPLETE_DOCUMENTATION', 'IN_VALIDATION', 'AWAITING_ADMINISTRATOR', 'TRANSFER_CONFIRMED', 'DIVERGENT')),
  minutes_document_id uuid references public.documents(id) on delete restrict,
  administrator_declaration_document_id uuid references public.documents(id) on delete restrict,
  statement_document_id uuid references public.documents(id) on delete restrict,
  transfer_approval_document_id uuid references public.documents(id) on delete restrict,
  guarantees_notes text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credit_letter_contemplations_contract_key unique (contract_id),
  constraint credit_letter_contemplations_embedded_le_bid check (embedded_bid is null or bid_paid is null or embedded_bid <= bid_paid),
  constraint credit_letter_contemplations_transfer_evidence check (
    transfer_status <> 'CONFIRMED' or transfer_approval_document_id is not null),
  constraint credit_letter_contemplations_confirmation_evidence check (
    contemplation_status <> 'CONFIRMED_BY_ADMINISTRATOR' or administrator_declaration_document_id is not null),
  constraint credit_letter_contemplations_verified_evidence check (
    verification_status <> 'TRANSFER_CONFIRMED' or (
      transfer_status = 'CONFIRMED'
      and minutes_document_id is not null
      and administrator_declaration_document_id is not null))
);
create index idx_credit_letter_contemplations_org on public.credit_letter_contemplations (organization_id);

create trigger trg_credit_letter_contemplations_updated_at
  before update on public.credit_letter_contemplations
  for each row execute function set_updated_at();
create trigger trg_audit_credit_letter_contemplations
  after insert or update or delete on public.credit_letter_contemplations
  for each row execute function write_audit_log();

alter table public.credit_letter_contemplations enable row level security;
create policy credit_letter_contemplations_org_access on public.credit_letter_contemplations
  for all using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy credit_letter_contemplations_viewer_no_insert on public.credit_letter_contemplations
  as restrictive for insert to authenticated with check (not public.is_org_viewer(organization_id));
create policy credit_letter_contemplations_viewer_no_update on public.credit_letter_contemplations
  as restrictive for update to authenticated using (not public.is_org_viewer(organization_id))
  with check (not public.is_org_viewer(organization_id));
create policy credit_letter_contemplations_viewer_no_delete on public.credit_letter_contemplations
  as restrictive for delete to authenticated using (not public.is_org_viewer(organization_id));
revoke all on public.credit_letter_contemplations from anon;

-- ── 3. gravação atômica da operação ───────────────────────────────────────────
create or replace function public.create_credit_letter_operation(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_org uuid := (p->>'organization_id')::uuid;
  v_type text := p->>'operation_type';
  v_contract uuid;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_total integer := (p->>'total_installments')::integer;
  v_paid integer := coalesce((p->>'paid_installments')::integer, 0);
  v_contemplated boolean := (p->>'operation_type') = 'CONTEMPLATED_PURCHASE';
  c jsonb := p->'contemplation';
  s jsonb := p->'statement';
begin
  if v_type not in ('NEW_ADHESION', 'CONTEMPLATED_PURCHASE') then
    raise exception 'Escolha o tipo da operação.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.clients where id = (p->>'client_id')::uuid and organization_id = v_org) then
    raise exception 'Cliente não encontrado nesta organização.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.consortium_administrators
                 where id = (p->>'administrator_id')::uuid and organization_id = v_org and status = 'ACTIVE') then
    raise exception 'Administradora não encontrada ou inativa.' using errcode = 'P0001';
  end if;
  if nullif(btrim(p->>'group_number'), '') is null or nullif(btrim(p->>'quota_number'), '') is null then
    raise exception 'Informe o grupo e a cota.' using errcode = 'P0001';
  end if;
  if coalesce((p->>'credit_amount')::numeric, 0) <= 0 then
    raise exception 'Informe o valor do crédito.' using errcode = 'P0001';
  end if;
  if v_total is null or v_total <= 0 then
    raise exception 'Informe a quantidade de parcelas.' using errcode = 'P0001';
  end if;
  if v_paid < 0 or v_paid > v_total then
    raise exception 'Parcelas pagas não podem passar do total.' using errcode = 'P0001';
  end if;
  if v_contemplated and (c is null or c->>'contemplation_date' is null or c->>'method' is null or c->>'source' is null) then
    raise exception 'Informe data, forma e fonte da contemplação.' using errcode = 'P0001';
  end if;

  insert into public.consortium_contracts (
    organization_id, client_id, administrator_id, contract_number, consortium_type, category,
    asset_description, regulation_reference, information_source, information_checked_at,
    group_number, quota_number, quota_identifier, credit_amount, installment_amount,
    total_installments, paid_installments, start_date, installment_due_day, adjustment_index,
    status, contemplated_at, operation_type, origin_channel, origin_details, primo_role,
    primo_role_details, responsible_id, notes
  ) values (
    v_org, (p->>'client_id')::uuid, (p->>'administrator_id')::uuid, nullif(btrim(p->>'contract_number'), ''),
    nullif(btrim(p->>'consortium_type'), ''), nullif(btrim(p->>'category'), ''),
    nullif(btrim(p->>'asset_description'), ''), nullif(btrim(p->>'regulation_reference'), ''),
    nullif(btrim(p->>'information_source'), ''), (p->>'information_checked_at')::date,
    btrim(p->>'group_number'), btrim(p->>'quota_number'), nullif(btrim(p->>'quota_identifier'), ''),
    (p->>'credit_amount')::numeric, (p->>'installment_amount')::numeric,
    v_total, v_paid, (p->>'start_date')::date, (p->>'installment_due_day')::smallint,
    nullif(btrim(p->>'adjustment_index'), ''),
    case when v_contemplated then 'contemplated' else 'active' end,
    case when v_contemplated then (c->>'contemplation_date')::date end,
    v_type, nullif(p->>'origin_channel', ''), nullif(btrim(p->>'origin_details'), ''),
    coalesce(nullif(p->>'primo_role', ''), 'TO_CONFIRM'), nullif(btrim(p->>'primo_role_details'), ''),
    (p->>'responsible_id')::uuid, nullif(btrim(p->>'notes'), '')
  )
  returning id into v_contract;

  if s is not null and jsonb_typeof(s) = 'object' then
    insert into public.consortium_statements (
      organization_id, contract_id, reference_date, source, source_details, confidence,
      contracted_credit, updated_credit, total_paid, outstanding_balance, installment_amount,
      total_installments, paid_installments, open_installments, overdue_installments,
      bid_amount, embedded_bid_amount, net_available_estimate, notes
    ) values (
      v_org, v_contract, coalesce((s->>'reference_date')::date, v_today), s->>'source',
      nullif(btrim(s->>'source_details'), ''), s->>'confidence',
      (s->>'contracted_credit')::numeric, (s->>'updated_credit')::numeric, (s->>'total_paid')::numeric,
      (s->>'outstanding_balance')::numeric, (s->>'installment_amount')::numeric,
      (s->>'total_installments')::integer, (s->>'paid_installments')::integer,
      (s->>'open_installments')::integer, (s->>'overdue_installments')::integer,
      (s->>'bid_amount')::numeric, (s->>'embedded_bid_amount')::numeric,
      (s->>'net_available_estimate')::numeric, 'Valores informados no cadastro da operação.'
    );
  end if;

  if v_contemplated then
    insert into public.credit_letter_contemplations (
      organization_id, contract_id, contemplation_date, method, assembly_number, assembly_date,
      minutes_number, credit_at_contemplation, updated_credit, yields_informed, bid_paid, embedded_bid,
      outstanding_balance, remaining_installments, source, guarantees_notes, notes, created_by
    ) values (
      v_org, v_contract, (c->>'contemplation_date')::date, c->>'method', (c->>'assembly_number')::integer,
      (c->>'assembly_date')::date, nullif(btrim(c->>'minutes_number'), ''),
      (c->>'credit_at_contemplation')::numeric, (c->>'updated_credit')::numeric, (c->>'yields_informed')::numeric,
      (c->>'bid_paid')::numeric, (c->>'embedded_bid')::numeric, (c->>'outstanding_balance')::numeric,
      (c->>'remaining_installments')::integer, c->>'source', nullif(btrim(c->>'guarantees_notes'), ''),
      nullif(btrim(c->>'notes'), ''), auth.uid()
    );
  end if;

  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (
    v_contract, 'operation_created', v_today,
    case when v_contemplated then 'Operação cadastrada: cota contemplada adquirida (aguarda validação).'
         else 'Operação cadastrada: nova cota (adesão).' end,
    jsonb_build_object('operation_type', v_type, 'origin_channel', p->>'origin_channel')
  );

  return v_contract;
end;
$$;

revoke execute on function public.create_credit_letter_operation(jsonb) from public, anon;
grant execute on function public.create_credit_letter_operation(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';
