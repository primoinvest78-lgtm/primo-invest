-- Cartas de Crédito · Fase 2 · fundação estrutural (27/11/2026)
--
-- 1. consortium_administrators: administradora vira entidade (antes: texto livre em
--    consortium_contracts, consortium_groups e consortium_draw_rules). O texto antigo
--    é PRESERVADO; a visão consortium_administrator_links permite conferir cada vínculo.
-- 2. consortium_contracts ganha os dados da operação: tipo, origem, papel do PRIMO
--    (configurável, padrão "a confirmar" — nada é presumido), responsável,
--    identificação da cota e índice de reajuste.
-- 3. Situações do contrato alinhadas com a tela (antes a tela oferecia 8 e o banco
--    aceitava 4) + "transferred" para o titular anterior numa transferência.
-- 4. Duplicidade: a mesma administradora + grupo + cota só pode ter UM titular
--    vigente. Contratos transferidos ou cancelados ficam fora da trava e preservam
--    o histórico de antigos titulares.
-- 5. consortium_statements: histórico de extratos e valores, somente inclusão.
--    Todo valor tem data de referência, fonte e grau de confirmação; correção é um
--    novo registro que aponta o anterior, com motivo.
--
-- Não cria vínculo novo entre contratos e documentos (evita embutimento ambíguo
-- no PostgREST): documento comprobatório fica no próprio extrato.

-- ── utilitário: normalização de códigos de grupo/cota ("0123 " = "123") ─────────
create or replace function public.consortium_normalize_code(p text)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select nullif(regexp_replace(lower(btrim(p)), '^0+([0-9])', '\1'), '');
$$;

create or replace function public.consortium_normalize_name(p text)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select nullif(regexp_replace(lower(btrim(p)), '\s+', ' ', 'g'), '');
$$;

-- ── 1. administradoras ─────────────────────────────────────────────────────────
create table public.consortium_administrators (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(btrim(name)) >= 2),
  legal_name text,
  cnpj text check (cnpj is null or cnpj ~ '^[0-9]{14}$'),
  website text,
  notes text,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'INACTIVE')),
  origin text not null default 'MANUAL' check (origin in ('MANUAL', 'MIGRATED_FROM_TEXT')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index consortium_administrators_org_name_key
  on public.consortium_administrators (organization_id, public.consortium_normalize_name(name));
create unique index consortium_administrators_org_cnpj_key
  on public.consortium_administrators (organization_id, cnpj) where cnpj is not null;

create trigger trg_consortium_administrators_updated_at
  before update on public.consortium_administrators
  for each row execute function set_updated_at();
create trigger trg_audit_consortium_administrators
  after insert or update or delete on public.consortium_administrators
  for each row execute function write_audit_log();

alter table public.consortium_administrators enable row level security;
create policy consortium_administrators_org_access on public.consortium_administrators
  for all using (is_org_member(organization_id)) with check (is_org_member(organization_id));

-- vínculos (texto antigo preservado)
alter table public.consortium_contracts add column administrator_id uuid
  references public.consortium_administrators(id) on delete restrict;
alter table public.consortium_groups add column administrator_id uuid
  references public.consortium_administrators(id) on delete restrict;
alter table public.consortium_draw_rules add column administrator_id uuid
  references public.consortium_administrators(id) on delete restrict;
create index idx_consortium_contracts_administrator on public.consortium_contracts (administrator_id);
create index idx_consortium_groups_administrator on public.consortium_groups (administrator_id);
create index idx_consortium_draw_rules_administrator on public.consortium_draw_rules (administrator_id);

-- migração dos nomes atuais: uma administradora por nome distinto, por organização
insert into public.consortium_administrators (organization_id, name, origin)
select distinct on (organization_id, public.consortium_normalize_name(administrator_name))
       organization_id, btrim(administrator_name), 'MIGRATED_FROM_TEXT'
from (
  select organization_id, administrator_name from public.consortium_contracts
  union all select organization_id, administrator_name from public.consortium_groups
  union all select organization_id, administrator_name from public.consortium_draw_rules
) src
where public.consortium_normalize_name(administrator_name) is not null
order by organization_id, public.consortium_normalize_name(administrator_name), btrim(administrator_name);

update public.consortium_contracts c set administrator_id = a.id
  from public.consortium_administrators a
  where a.organization_id = c.organization_id
    and public.consortium_normalize_name(a.name) = public.consortium_normalize_name(c.administrator_name);
update public.consortium_groups g set administrator_id = a.id
  from public.consortium_administrators a
  where a.organization_id = g.organization_id
    and public.consortium_normalize_name(a.name) = public.consortium_normalize_name(g.administrator_name);
update public.consortium_draw_rules r set administrator_id = a.id
  from public.consortium_administrators a
  where a.organization_id = r.organization_id
    and public.consortium_normalize_name(a.name) = public.consortium_normalize_name(r.administrator_name);

-- Mantém texto e vínculo coerentes sem mudar o código atual do motor:
-- com vínculo, o nome vem da administradora; sem vínculo, tenta achar pelo nome.
create or replace function public.consortium_sync_administrator()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_name text;
begin
  -- Edição só do nome (telas atuais): refaz o vínculo pelo nome digitado, sem desfazer a edição.
  if tg_op = 'UPDATE'
     and new.administrator_id is not distinct from old.administrator_id
     and new.administrator_name is distinct from old.administrator_name then
    new.administrator_id := null;
    if public.consortium_normalize_name(new.administrator_name) is not null then
      select id into new.administrator_id from public.consortium_administrators
        where organization_id = new.organization_id
          and public.consortium_normalize_name(name) = public.consortium_normalize_name(new.administrator_name);
    end if;
  elsif new.administrator_id is not null then
    select name into v_name from public.consortium_administrators
      where id = new.administrator_id and organization_id = new.organization_id;
    if v_name is null then
      raise exception 'Administradora não encontrada nesta organização.';
    end if;
    new.administrator_name := v_name;
  elsif public.consortium_normalize_name(new.administrator_name) is not null then
    select id into new.administrator_id from public.consortium_administrators
      where organization_id = new.organization_id
        and public.consortium_normalize_name(name) = public.consortium_normalize_name(new.administrator_name);
  end if;
  return new;
end;
$$;
create trigger trg_consortium_contracts_sync_administrator
  before insert or update of administrator_id, administrator_name on public.consortium_contracts
  for each row execute function public.consortium_sync_administrator();
create trigger trg_consortium_groups_sync_administrator
  before insert or update of administrator_id, administrator_name on public.consortium_groups
  for each row execute function public.consortium_sync_administrator();
create trigger trg_consortium_draw_rules_sync_administrator
  before insert or update of administrator_id, administrator_name on public.consortium_draw_rules
  for each row execute function public.consortium_sync_administrator();

-- Conferência da migração: cada registro, o texto original e a administradora vinculada.
create view public.consortium_administrator_links
with (security_invoker = true) as
  select 'contrato'::text as entity, c.id as entity_id, c.organization_id,
         c.administrator_name as original_text, a.id as administrator_id, a.name as administrator,
         case when a.id is null then 'SEM_VINCULO' else 'VINCULADO' end as link_status
    from public.consortium_contracts c left join public.consortium_administrators a on a.id = c.administrator_id
  union all
  select 'grupo', g.id, g.organization_id, g.administrator_name, a.id, a.name,
         case when a.id is null then 'SEM_VINCULO' else 'VINCULADO' end
    from public.consortium_groups g left join public.consortium_administrators a on a.id = g.administrator_id
  union all
  select 'regra', r.id, r.organization_id, r.administrator_name, a.id, a.name,
         case when a.id is null then 'SEM_VINCULO' else 'VINCULADO' end
    from public.consortium_draw_rules r left join public.consortium_administrators a on a.id = r.administrator_id;

-- ── 2. dados da operação ───────────────────────────────────────────────────────
alter table public.consortium_contracts
  add column operation_type text check (operation_type in ('NEW_ADHESION', 'CONTEMPLATED_PURCHASE', 'TRANSFER_IN')),
  add column origin_channel text check (origin_channel in ('DIRECT', 'REFERRAL', 'PARTNER', 'BROKER', 'TRANSFER', 'OTHER')),
  add column origin_details text,
  add column primo_role text not null default 'TO_CONFIRM'
    check (primo_role in ('TO_CONFIRM', 'COMMERCIAL_REPRESENTATION', 'ADVISORY', 'INTERMEDIATION', 'OTHER')),
  add column primo_role_details text,
  add column responsible_id uuid references public.profiles(id) on delete set null,
  add column quota_identifier text,
  add column adjustment_index text;
create index idx_consortium_contracts_responsible on public.consortium_contracts (responsible_id);

-- ── 3. situações alinhadas com a tela ──────────────────────────────────────────
alter table public.consortium_contracts drop constraint consortium_contracts_status_check;
alter table public.consortium_contracts add constraint consortium_contracts_status_check
  check (status in ('proposal', 'active', 'delinquent', 'contemplated', 'in_use', 'settled',
                    'completed', 'cancelled', 'closed', 'transferred'));

-- ── 4. um titular vigente por cota ─────────────────────────────────────────────
create unique index consortium_contracts_current_holder_key
  on public.consortium_contracts (
    organization_id, administrator_id,
    public.consortium_normalize_code(group_number), public.consortium_normalize_code(quota_number)
  )
  where administrator_id is not null
    and public.consortium_normalize_code(group_number) is not null
    and public.consortium_normalize_code(quota_number) is not null
    and status not in ('transferred', 'cancelled');

-- ── 5. histórico de extratos e valores (somente inclusão) ──────────────────────
create table public.consortium_statements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contract_id uuid not null references public.consortium_contracts(id) on delete restrict,
  reference_date date not null,
  source text not null check (source in (
    'ADMINISTRATOR_STATEMENT', 'ADMINISTRATOR_PORTAL', 'ADMINISTRATOR_DECLARATION',
    'CLIENT_INFORMED', 'INTERNAL_CALCULATION', 'OTHER')),
  source_details text,
  confidence text not null check (confidence in ('CONFIRMED', 'ESTIMATED', 'PENDING')),
  contracted_credit numeric check (contracted_credit is null or contracted_credit >= 0),
  updated_credit numeric check (updated_credit is null or updated_credit >= 0),
  total_paid numeric check (total_paid is null or total_paid >= 0),
  outstanding_balance numeric check (outstanding_balance is null or outstanding_balance >= 0),
  future_installments_amount numeric check (future_installments_amount is null or future_installments_amount >= 0),
  installment_amount numeric check (installment_amount is null or installment_amount >= 0),
  total_installments integer check (total_installments is null or total_installments >= 0),
  paid_installments integer check (paid_installments is null or paid_installments >= 0),
  open_installments integer check (open_installments is null or open_installments >= 0),
  overdue_installments integer check (overdue_installments is null or overdue_installments >= 0),
  bid_amount numeric check (bid_amount is null or bid_amount >= 0),
  embedded_bid_amount numeric check (embedded_bid_amount is null or embedded_bid_amount >= 0),
  -- Estimativa informada pela fonte; o sistema não calcula o líquido por conta própria.
  net_available_estimate numeric check (net_available_estimate is null or net_available_estimate >= 0),
  evidence_document_id uuid references public.documents(id) on delete restrict,
  corrects_statement_id uuid references public.consortium_statements(id) on delete restrict,
  correction_reason text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint consortium_statements_has_value check (
    coalesce(contracted_credit, updated_credit, total_paid, outstanding_balance, future_installments_amount,
             installment_amount, bid_amount, embedded_bid_amount, net_available_estimate) is not null
    or coalesce(total_installments, paid_installments, open_installments, overdue_installments) is not null),
  constraint consortium_statements_correction_reason check (
    corrects_statement_id is null or length(btrim(coalesce(correction_reason, ''))) >= 10),
  constraint consortium_statements_embedded_le_bid check (
    embedded_bid_amount is null or bid_amount is null or embedded_bid_amount <= bid_amount)
);
create index idx_consortium_statements_contract on public.consortium_statements (contract_id, reference_date desc, created_at desc);
create index idx_consortium_statements_org on public.consortium_statements (organization_id);

-- O extrato corrigido precisa ser do mesmo contrato.
create or replace function public.consortium_statements_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if tg_op <> 'INSERT' then
    raise exception 'Extratos não podem ser alterados nem apagados. Registre um novo extrato de correção.';
  end if;
  if new.reference_date > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data de referência do extrato não pode ser futura.';
  end if;
  if not exists (select 1 from public.consortium_contracts where id = new.contract_id and organization_id = new.organization_id) then
    raise exception 'Contrato não encontrado nesta organização.';
  end if;
  if new.corrects_statement_id is not null and not exists (
    select 1 from public.consortium_statements where id = new.corrects_statement_id and contract_id = new.contract_id) then
    raise exception 'O extrato corrigido precisa ser do mesmo contrato.';
  end if;
  new.created_by := coalesce(new.created_by, auth.uid());
  return new;
end;
$$;
create trigger trg_consortium_statements_guard
  before insert or update or delete on public.consortium_statements
  for each row execute function public.consortium_statements_guard();
create trigger trg_audit_consortium_statements
  after insert on public.consortium_statements
  for each row execute function write_audit_log();

alter table public.consortium_statements enable row level security;
create policy consortium_statements_read on public.consortium_statements
  for select using (is_org_member(organization_id));
create policy consortium_statements_insert on public.consortium_statements
  for insert with check (is_org_member(organization_id));
-- (sem política de UPDATE/DELETE: o histórico não muda)

-- ── Visualizador continua somente leitura nas tabelas novas ────────────────────
create policy consortium_administrators_viewer_no_insert on public.consortium_administrators
  as restrictive for insert to authenticated with check (not public.is_org_viewer(organization_id));
create policy consortium_administrators_viewer_no_update on public.consortium_administrators
  as restrictive for update to authenticated using (not public.is_org_viewer(organization_id))
  with check (not public.is_org_viewer(organization_id));
create policy consortium_administrators_viewer_no_delete on public.consortium_administrators
  as restrictive for delete to authenticated using (not public.is_org_viewer(organization_id));
create policy consortium_statements_viewer_no_insert on public.consortium_statements
  as restrictive for insert to authenticated with check (not public.is_org_viewer(organization_id));

revoke execute on function public.consortium_sync_administrator() from public, anon;
revoke execute on function public.consortium_statements_guard() from public, anon;

notify pgrst, 'reload schema';
