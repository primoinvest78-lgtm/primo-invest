-- Cartas de Crédito · Fase 4 · Gestão: documentos, transferências e validação (28/11/2026)
--
-- 1. documents: tipo do documento da carta (credit_letter_doc_type) e se está
--    liberado ao cliente (client_visible, padrão NÃO). Documento de contrato, ata,
--    declaração da administradora e aprovação de transferência não podem ser
--    apagados — são arquivados.
-- 2. register_credit_letter_document(jsonb): documento + versão 1 + evento de
--    histórico numa só transação (SECURITY INVOKER).
-- 3. credit_letter_transfers: histórico de titularidade. "Confirmada" só com o
--    documento de aprovação; uma transferência aberta por carta; confirmada não
--    pode ser alterada nem apagada. Titular anterior fica preservado aqui.
-- 4. confirm_credit_letter_transfer: confirma, troca o titular da carta e
--    atualiza a validação da cota contemplada — tudo ou nada.
-- 5. credit_letter_contemplations: situação da validação passa a ser calculada
--    pelos documentos e pela transferência (o operador não escolhe à mão), e as
--    evidências precisam ser documentos da própria carta.

-- ── 1. documentos ──────────────────────────────────────────────────────────────
alter table public.documents
  add column credit_letter_doc_type text check (credit_letter_doc_type in (
    'CONTRACT', 'REGULATION', 'STATEMENT', 'ASSEMBLY_MINUTES', 'ADMINISTRATOR_DECLARATION',
    'PAYMENT_RECEIPT', 'BALANCE_STATEMENT', 'USAGE_CONDITIONS', 'GUARANTEE',
    'TRANSFER_DOCUMENTS', 'TRANSFER_APPROVAL', 'COMMUNICATION', 'OTHER')),
  add column client_visible boolean not null default false;
create index idx_documents_contract_letter_type on public.documents (consortium_contract_id, credit_letter_doc_type);

create or replace function public.credit_letter_documents_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if old.credit_letter_doc_type in ('CONTRACT', 'ASSEMBLY_MINUTES', 'ADMINISTRATOR_DECLARATION', 'TRANSFER_APPROVAL') then
    raise exception 'Este documento é evidência da carta de crédito e não pode ser apagado. Arquive-o.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger trg_credit_letter_documents_guard
  before delete on public.documents
  for each row execute function public.credit_letter_documents_guard();

-- ── 2. registro atômico de documento ───────────────────────────────────────────
create or replace function public.register_credit_letter_document(p jsonb)
returns uuid
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_org uuid := (p->>'organization_id')::uuid;
  v_contract uuid := (p->>'contract_id')::uuid;
  v_client uuid;
  v_doc uuid;
begin
  select client_id into v_client from public.consortium_contracts where id = v_contract and organization_id = v_org;
  if not found then
    raise exception 'Carta não encontrada nesta organização.' using errcode = 'P0001';
  end if;
  if split_part(p->>'storage_path', '/', 1) <> v_org::text then
    raise exception 'Arquivo fora da pasta da organização.' using errcode = 'P0001';
  end if;
  insert into public.documents (
    organization_id, client_id, consortium_contract_id, uploaded_by, name, document_type, storage_path,
    status, category, credit_letter_doc_type, client_visible
  ) values (
    v_org, v_client, v_contract, auth.uid(), btrim(p->>'name'), p->>'mime_type', p->>'storage_path',
    'active', 'consorcio', p->>'doc_type', coalesce((p->>'client_visible')::boolean, false)
  ) returning id into v_doc;
  insert into public.document_versions (document_id, version_number, storage_path, file_size, mime_type, uploaded_by)
  values (v_doc, 1, p->>'storage_path', (p->>'file_size')::bigint, p->>'mime_type', auth.uid());
  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (v_contract, 'document_uploaded', (now() at time zone 'America/Sao_Paulo')::date,
          'Documento "' || btrim(p->>'name') || '" enviado.', jsonb_build_object('doc_type', p->>'doc_type', 'document_id', v_doc));
  return v_doc;
end;
$$;

-- ── 3. transferências ──────────────────────────────────────────────────────────
create table public.credit_letter_transfers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contract_id uuid not null references public.consortium_contracts(id) on delete restrict,
  from_client_id uuid references public.clients(id) on delete restrict,
  from_holder_name text,
  to_client_id uuid not null references public.clients(id) on delete restrict,
  status text not null default 'REQUESTED' check (status in (
    'REQUESTED', 'DOCUMENTS_PENDING', 'AWAITING_ADMINISTRATOR', 'CONFIRMED', 'REJECTED', 'CANCELLED')),
  reason text,
  administrator_protocol text,
  documentation_document_id uuid references public.documents(id) on delete restrict,
  approval_document_id uuid references public.documents(id) on delete restrict,
  decision_notes text,
  requested_by uuid references public.profiles(id) on delete set null,
  requested_at timestamptz not null default now(),
  confirmed_by uuid references public.profiles(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credit_letter_transfers_holder check (from_client_id is not null or nullif(btrim(from_holder_name), '') is not null),
  constraint credit_letter_transfers_distinct check (from_client_id is null or from_client_id <> to_client_id),
  constraint credit_letter_transfers_confirmed_evidence check (
    status <> 'CONFIRMED' or (approval_document_id is not null and confirmed_at is not null)),
  constraint credit_letter_transfers_rejected_reason check (
    status not in ('REJECTED', 'CANCELLED') or length(btrim(coalesce(decision_notes, ''))) >= 5)
);
create unique index credit_letter_transfers_one_open on public.credit_letter_transfers (contract_id)
  where status in ('REQUESTED', 'DOCUMENTS_PENDING', 'AWAITING_ADMINISTRATOR');
create index idx_credit_letter_transfers_org on public.credit_letter_transfers (organization_id, status);

create or replace function public.credit_letter_transfers_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Transferências não são apagadas. Cancele com motivo.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and old.status in ('CONFIRMED', 'REJECTED', 'CANCELLED') then
    raise exception 'Transferência encerrada não pode ser alterada.' using errcode = 'P0001';
  end if;
  if new.approval_document_id is not null and not exists (
    select 1 from public.documents where id = new.approval_document_id and consortium_contract_id = new.contract_id) then
    raise exception 'O documento de aprovação precisa ser um documento desta carta.' using errcode = 'P0001';
  end if;
  if new.documentation_document_id is not null and not exists (
    select 1 from public.documents where id = new.documentation_document_id and consortium_contract_id = new.contract_id) then
    raise exception 'A documentação da transferência precisa ser um documento desta carta.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger trg_credit_letter_transfers_guard
  before insert or update or delete on public.credit_letter_transfers
  for each row execute function public.credit_letter_transfers_guard();
create trigger trg_credit_letter_transfers_updated_at
  before update on public.credit_letter_transfers
  for each row execute function set_updated_at();
create trigger trg_audit_credit_letter_transfers
  after insert or update on public.credit_letter_transfers
  for each row execute function write_audit_log();

alter table public.credit_letter_transfers enable row level security;
create policy credit_letter_transfers_read on public.credit_letter_transfers
  for select using (is_org_member(organization_id));
create policy credit_letter_transfers_insert on public.credit_letter_transfers
  for insert with check (is_org_member(organization_id));
create policy credit_letter_transfers_update on public.credit_letter_transfers
  for update using (is_org_member(organization_id)) with check (is_org_member(organization_id));
create policy credit_letter_transfers_viewer_no_insert on public.credit_letter_transfers
  as restrictive for insert to authenticated with check (not public.is_org_viewer(organization_id));
create policy credit_letter_transfers_viewer_no_update on public.credit_letter_transfers
  as restrictive for update to authenticated using (not public.is_org_viewer(organization_id))
  with check (not public.is_org_viewer(organization_id));
revoke all on public.credit_letter_transfers from anon;

-- A situação da transferência acompanha a validação da cota contemplada (quando houver).
create or replace function public.credit_letter_transfers_sync()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.status = 'CONFIRMED' then
    return new; -- tratado por confirm_credit_letter_transfer, junto com o documento de aprovação
  end if;
  update public.credit_letter_contemplations
    set transfer_status = case new.status
      when 'AWAITING_ADMINISTRATOR' then 'AWAITING_ADMINISTRATOR'
      when 'REJECTED' then 'REJECTED'
      when 'CANCELLED' then 'PENDING'
      else 'REQUESTED' end
    where contract_id = new.contract_id and transfer_status <> 'CONFIRMED';
  return new;
end;
$$;
create trigger trg_credit_letter_transfers_sync
  after insert or update of status on public.credit_letter_transfers
  for each row execute function public.credit_letter_transfers_sync();

-- ── 4. confirmação atômica ─────────────────────────────────────────────────────
create or replace function public.confirm_credit_letter_transfer(p_transfer_id uuid, p_approval_document_id uuid, p_notes text)
returns text
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  t public.credit_letter_transfers%rowtype;
begin
  select * into t from public.credit_letter_transfers where id = p_transfer_id for update;
  if not found then
    raise exception 'Transferência não encontrada.' using errcode = 'P0001';
  end if;
  if t.status not in ('REQUESTED', 'DOCUMENTS_PENDING', 'AWAITING_ADMINISTRATOR') then
    raise exception 'Esta transferência já foi encerrada.' using errcode = 'P0001';
  end if;
  if p_approval_document_id is null then
    raise exception 'Anexe o comprovante da aprovação da transferência pela administradora.' using errcode = 'P0001';
  end if;

  update public.credit_letter_transfers
    set status = 'CONFIRMED', approval_document_id = p_approval_document_id, confirmed_at = now(),
        confirmed_by = auth.uid(), decision_notes = nullif(btrim(p_notes), '')
    where id = p_transfer_id;

  update public.consortium_contracts set client_id = t.to_client_id
    where id = t.contract_id and client_id is distinct from t.to_client_id;

  update public.credit_letter_contemplations
    set transfer_status = 'CONFIRMED', transfer_approval_document_id = p_approval_document_id
    where contract_id = t.contract_id;

  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (t.contract_id, 'transfer_confirmed', (now() at time zone 'America/Sao_Paulo')::date,
          'Transferência de titularidade confirmada pela administradora.',
          jsonb_build_object('transfer_id', t.id, 'from_client_id', t.from_client_id, 'from_holder_name', t.from_holder_name,
                             'to_client_id', t.to_client_id, 'approval_document_id', p_approval_document_id));
  return 'confirmed';
end;
$$;

-- ── 5. validação calculada da cota contemplada ────────────────────────────────
create or replace function public.credit_letter_contemplations_derive()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  d uuid;
begin
  foreach d in array array[new.minutes_document_id, new.administrator_declaration_document_id,
                           new.statement_document_id, new.transfer_approval_document_id] loop
    if d is not null and not exists (select 1 from public.documents where id = d and consortium_contract_id = new.contract_id) then
      raise exception 'A evidência precisa ser um documento desta carta.' using errcode = 'P0001';
    end if;
  end loop;

  new.verification_status := case
    when new.contemplation_status = 'DIVERGENT' then 'DIVERGENT'
    when new.transfer_status = 'CONFIRMED' and new.minutes_document_id is not null
         and new.administrator_declaration_document_id is not null then 'TRANSFER_CONFIRMED'
    when new.transfer_status = 'AWAITING_ADMINISTRATOR' then 'AWAITING_ADMINISTRATOR'
    when new.minutes_document_id is not null and new.administrator_declaration_document_id is not null then 'IN_VALIDATION'
    else 'INCOMPLETE_DOCUMENTATION'
  end;
  return new;
end;
$$;
create trigger trg_credit_letter_contemplations_derive
  before insert or update on public.credit_letter_contemplations
  for each row execute function public.credit_letter_contemplations_derive();

revoke execute on function public.register_credit_letter_document(jsonb) from public, anon;
revoke execute on function public.confirm_credit_letter_transfer(uuid, uuid, text) from public, anon;
grant execute on function public.register_credit_letter_document(jsonb) to authenticated, service_role;
grant execute on function public.confirm_credit_letter_transfer(uuid, uuid, text) to authenticated, service_role;

notify pgrst, 'reload schema';
