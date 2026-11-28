-- Cartas de Crédito — Fase 7: Área do Cliente.
--
-- O cliente entra com o próprio login e vê SÓ as cartas dele.
-- Princípios:
--  * o cliente NÃO é membro da organização: todas as regras (RLS) atuais
--    continuam negando a ele acesso direto a qualquer tabela;
--  * ele lê apenas por funções SECURITY DEFINER que conferem auth.uid() e o
--    acesso ATIVO, e devolvem uma lista fechada de campos (nada interno);
--  * arquivo só abre se o documento estiver "Liberar ao cliente", ativo e for de
--    uma carta dele (regra nova no storage, somente leitura);
--  * acesso suspenso corta tudo na hora;
--  * liberar/suspender/reativar: só administrador e gestor, com registro.
-- Nenhuma mudança na configuração global de autenticação.

-- 1. Acesso do cliente ----------------------------------------------------------
create table public.client_portal_access (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete restrict,
  user_id uuid not null,
  email text not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'SUSPENDED')),
  granted_by uuid,
  granted_at timestamptz not null default now(),
  suspended_by uuid,
  suspended_at timestamptz,
  suspension_reason text,
  last_access_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_portal_access_client_key unique (organization_id, client_id),
  constraint client_portal_access_user_key unique (organization_id, user_id),
  constraint client_portal_access_suspension_reason check (
    status <> 'SUSPENDED' or nullif(btrim(coalesce(suspension_reason, '')), '') is not null)
);

create index idx_client_portal_access_user on public.client_portal_access (user_id) where status = 'ACTIVE';

alter table public.client_portal_access enable row level security;
-- Equipe só LÊ; toda escrita passa pelas funções abaixo (sem políticas de escrita).
create policy client_portal_access_read on public.client_portal_access
  for select using (is_org_member(organization_id));
revoke all on public.client_portal_access from anon;

create trigger trg_client_portal_access_updated_at
  before update on public.client_portal_access
  for each row execute function set_updated_at();
create trigger trg_audit_client_portal_access
  after insert or update or delete on public.client_portal_access
  for each row execute function write_audit_log();

-- 2. Liberar, suspender e reativar (administrador e gestor) ----------------------
create or replace function public.grant_client_portal_access(p_client_id uuid, p_email text)
returns text
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_org uuid;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_user uuid;
  v_existing public.client_portal_access%rowtype;
begin
  select organization_id into v_org from public.clients where id = p_client_id;
  if v_org is null then
    raise exception 'Cliente não encontrado.';
  end if;
  if not has_org_role(v_org, array['admin','manager']::app_role[]) then
    raise exception 'Só administrador ou gestor libera a Área do Cliente.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;
  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is null then
    return 'not_found';
  end if;
  if exists (select 1 from public.organization_members where organization_id = v_org and user_id = v_user) then
    raise exception 'Este e-mail pertence a alguém da equipe. Use outro e-mail para o cliente.';
  end if;

  select * into v_existing from public.client_portal_access where organization_id = v_org and client_id = p_client_id;
  if found then
    if v_existing.user_id <> v_user then
      raise exception 'Este cliente já tem acesso com outro e-mail (%). Suspenda o acesso atual antes de trocar.', v_existing.email;
    end if;
    update public.client_portal_access
       set status = 'ACTIVE', suspended_by = null, suspended_at = null, suspension_reason = null,
           granted_by = auth.uid(), granted_at = now()
     where id = v_existing.id;
    return 'reactivated';
  end if;
  if exists (select 1 from public.client_portal_access where organization_id = v_org and user_id = v_user) then
    raise exception 'Este e-mail já dá acesso a outro cliente.';
  end if;

  insert into public.client_portal_access (organization_id, client_id, user_id, email, granted_by)
  values (v_org, p_client_id, v_user, v_email, auth.uid());
  return 'granted';
end;
$$;

create or replace function public.set_client_portal_status(p_access_id uuid, p_active boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.client_portal_access where id = p_access_id;
  if v_org is null then
    raise exception 'Acesso não encontrado.';
  end if;
  if not has_org_role(v_org, array['admin','manager']::app_role[]) then
    raise exception 'Só administrador ou gestor altera a Área do Cliente.';
  end if;
  if p_active then
    update public.client_portal_access
       set status = 'ACTIVE', suspended_by = null, suspended_at = null, suspension_reason = null
     where id = p_access_id;
  else
    if nullif(btrim(coalesce(p_reason, '')), '') is null then
      raise exception 'Informe o motivo da suspensão.';
    end if;
    update public.client_portal_access
       set status = 'SUSPENDED', suspended_by = auth.uid(), suspended_at = now(), suspension_reason = btrim(p_reason)
     where id = p_access_id;
  end if;
end;
$$;

-- 3. Leitura do cliente (só as cartas dele, só campos liberados) ------------------
-- Contratos visíveis ao cliente logado.
create or replace function public.portal_contract_ids()
returns setof uuid
language sql stable security definer set search_path to 'public'
as $$
  select c.id
    from public.client_portal_access a
    join public.consortium_contracts c on c.client_id = a.client_id and c.organization_id = a.organization_id
   where a.user_id = auth.uid() and a.status = 'ACTIVE'
     and c.status <> 'cancelled';
$$;

create or replace function public.portal_whoami()
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare
  v jsonb;
begin
  select jsonb_build_object(
           'client_name', coalesce(cl.preferred_name, cl.full_name),
           'organization_name', o.name)
    into v
    from public.client_portal_access a
    join public.clients cl on cl.id = a.client_id
    join public.organizations o on o.id = a.organization_id
   where a.user_id = auth.uid() and a.status = 'ACTIVE'
   order by a.granted_at
   limit 1;
  if v is not null then
    update public.client_portal_access set last_access_at = now()
     where user_id = auth.uid() and status = 'ACTIVE'
       and (last_access_at is null or last_access_at < now() - interval '10 minutes');
  end if;
  return v;
end;
$$;

create or replace function public.portal_letters()
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.created_at), '[]'::jsonb) from (
    select
      c.id, c.created_at, c.category, c.status, c.group_number, c.quota_number, c.credit_amount,
      c.total_installments, c.contemplated_at, c.operation_type,
      coalesce(ad.name, c.administrator_name) as administrator_name,
      (select jsonb_build_object('reference_date', s.reference_date, 'updated_credit', s.updated_credit,
                                 'outstanding_balance', s.outstanding_balance, 'source', s.source)
         from public.consortium_statements s where s.contract_id = c.id
        order by s.reference_date desc, s.created_at desc limit 1) as latest_statement,
      (select jsonb_build_object('status', d.contemplation_status, 'source', d.source, 'date', d.contemplation_date,
                                 'method', d.method, 'has_minutes', d.minutes_document_id is not null,
                                 'has_declaration', d.administrator_declaration_document_id is not null,
                                 'usage_status', d.usage_status, 'transfer_status', d.transfer_status)
         from public.credit_letter_contemplations d where d.contract_id = c.id) as documented,
      (select jsonb_build_object('status', ct.status, 'lottery_verification', lr.verification_status)
         from public.consortium_quotas q
         join public.consortium_contemplations ct on ct.quota_id = q.id
         join public.consortium_assemblies asm on asm.id = ct.assembly_id
         left join public.consortium_lottery_results lr on lr.id = asm.lottery_result_id
        where q.contract_id = c.id and ct.status not in ('CANCELLED','RETIRED')
        order by ct.created_at desc limit 1) as engine,
      (select jsonb_build_object('status', op.status, 'net_available_credit', op.net_available_credit,
                                 'used_credit', op.used_credit, 'remaining_credit', op.remaining_credit)
         from public.consortium_credit_operations op
        where op.contract_id = c.id and op.status <> 'CANCELLED'
        order by op.created_at desc limit 1) as credit,
      (select jsonb_build_object('status', t.status)
         from public.credit_letter_transfers t
        where t.contract_id = c.id and t.status in ('REQUESTED','DOCUMENTS_PENDING','AWAITING_ADMINISTRATOR')
        limit 1) as open_transfer
    from public.consortium_contracts c
    left join public.consortium_administrators ad on ad.id = c.administrator_id
    where c.id in (select public.portal_contract_ids())
  ) x;
$$;

create or replace function public.portal_installments(p_contract_id uuid)
returns table (installment_number integer, due_date date, amount numeric, paid_amount numeric, paid_at date, status text)
language sql stable security definer set search_path to 'public'
as $$
  select i.installment_number, i.due_date, i.amount, i.paid_amount, i.paid_at::date, i.status
    from public.consortium_installments i
   where i.consortium_contract_id = p_contract_id
     and p_contract_id in (select public.portal_contract_ids())
   order by i.installment_number;
$$;

create or replace function public.portal_documents(p_contract_id uuid)
returns table (id uuid, name text, doc_type text, created_at timestamptz)
language sql stable security definer set search_path to 'public'
as $$
  select d.id, d.name, d.credit_letter_doc_type, d.created_at
    from public.documents d
   where d.consortium_contract_id = p_contract_id
     and d.client_visible
     and coalesce(d.status, 'active') <> 'archived'
     and p_contract_id in (select public.portal_contract_ids())
   order by d.created_at desc;
$$;

-- Caminho do arquivo só para documento liberado de carta do próprio cliente.
create or replace function public.portal_document_path(p_document_id uuid)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select d.storage_path
    from public.documents d
   where d.id = p_document_id
     and d.client_visible
     and coalesce(d.status, 'active') <> 'archived'
     and d.consortium_contract_id in (select public.portal_contract_ids());
$$;

create or replace function public.portal_can_read_object(p_name text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select exists (
    select 1 from public.documents d
     where d.storage_path = p_name
       and d.client_visible
       and coalesce(d.status, 'active') <> 'archived'
       and d.consortium_contract_id in (select public.portal_contract_ids()));
$$;

-- 4. Storage: leitura (só leitura) do arquivo liberado ao cliente ----------------
drop policy if exists documents_bucket_client_portal_read on storage.objects;
create policy documents_bucket_client_portal_read on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and public.portal_can_read_object(name));

-- 5. Permissões das funções -----------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'grant_client_portal_access(uuid, text)', 'set_client_portal_status(uuid, boolean, text)',
    'portal_contract_ids()', 'portal_whoami()', 'portal_letters()', 'portal_installments(uuid)',
    'portal_documents(uuid)', 'portal_document_path(uuid)', 'portal_can_read_object(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
