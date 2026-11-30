-- Etapa 7b — Área do Cliente ao vivo: o cliente envia documentos (29/11/2026).
--
-- O cliente (que NÃO é membro da equipe) envia um arquivo pela Área do
-- Cliente — respondendo a uma solicitação aberta para ele, ou avulso,
-- ligado a uma carta dele. O arquivo vai para a pasta
-- <instituição>/portal/<cliente>/ do Cofre e entra como ENVIO PENDENTE.
-- A equipe confere: ACEITAR cria o documento no Cofre (oculto ao cliente
-- até alguém liberar) e fecha a solicitação; RECUSAR exige motivo e
-- devolve a solicitação como reprovada. Nada é apagado; tudo auditado.
--
-- O cliente só fala com o banco por funções (SECURITY DEFINER) que
-- conferem o acesso ativo dele — as regras atuais continuam negando a ele
-- qualquer tabela.

create table if not exists public.client_document_submissions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  -- Sem FK para clients/contratos/solicitações de propósito (evita uma 2ª
  -- ligação entre tabelas já embutidas); as funções conferem tudo.
  client_id uuid not null,
  contract_id uuid,
  request_id uuid,
  title text not null check (char_length(btrim(title)) between 2 and 200),
  file_name text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  mime_type text,
  file_size bigint check (file_size is null or file_size between 1 and 20971520),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  review_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  document_id uuid,
  submitted_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_document_submissions_reason check (status <> 'rejected' or char_length(btrim(coalesce(review_note, ''))) >= 5)
);
create index if not exists client_document_submissions_org_status_idx on public.client_document_submissions (organization_id, status);
create index if not exists client_document_submissions_client_idx on public.client_document_submissions (client_id);

alter table public.client_document_submissions enable row level security;
drop policy if exists client_document_submissions_staff_read on public.client_document_submissions;
create policy client_document_submissions_staff_read on public.client_document_submissions for select to authenticated
  using (is_org_member(organization_id));
revoke all on public.client_document_submissions from anon;
revoke insert, update, delete, truncate on public.client_document_submissions from authenticated;
grant select on public.client_document_submissions to authenticated;

drop trigger if exists trg_audit_client_document_submissions on public.client_document_submissions;
create trigger trg_audit_client_document_submissions after insert or update or delete on public.client_document_submissions
  for each row execute function write_audit_log();

-- Pasta de envio do cliente logado: "<instituição>/portal/<cliente>/".
create or replace function public.portal_upload_prefix()
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select a.organization_id::text || '/portal/' || a.client_id::text || '/'
    from public.client_portal_access a
   where a.user_id = auth.uid() and a.status = 'ACTIVE'
   limit 1;
$$;

create or replace function public.portal_can_upload_object(p_name text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(p_name like public.portal_upload_prefix() || '%' and p_name not like '%..%', false);
$$;

-- Storage: o cliente só GRAVA na própria pasta de envio (não lê, não apaga).
drop policy if exists documents_bucket_client_portal_upload on storage.objects;
create policy documents_bucket_client_portal_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and public.portal_can_upload_object(name));

-- Solicitações abertas PARA o cliente (responsável = cliente).
create or replace function public.portal_document_requests()
returns table (id uuid, title text, description text, due_date date, status text, category text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select r.id, r.title, r.description, r.due_date, r.status, r.category
    from public.document_requests r
    join public.client_portal_access a on a.client_id = r.client_id and a.organization_id = r.organization_id
   where a.user_id = auth.uid() and a.status = 'ACTIVE'
     and r.responsible_role = 'cliente'
     and r.status in ('solicitado', 'reprovado')
   order by r.due_date nulls last, r.created_at;
$$;

-- Envios do próprio cliente (para ele acompanhar).
create or replace function public.portal_my_submissions()
returns table (id uuid, title text, file_name text, status text, review_note text, created_at timestamptz, request_id uuid, contract_id uuid)
language sql
stable
security definer
set search_path to 'public'
as $$
  select s.id, s.title, s.file_name, s.status, case when s.status = 'rejected' then s.review_note end, s.created_at, s.request_id, s.contract_id
    from public.client_document_submissions s
    join public.client_portal_access a on a.client_id = s.client_id and a.organization_id = s.organization_id
   where a.user_id = auth.uid() and a.status = 'ACTIVE'
   order by s.created_at desc
   limit 50;
$$;

-- Registro do envio, depois que o arquivo subiu para a pasta do cliente.
create or replace function public.portal_submit_document(p jsonb)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  a record;
  v_path text := p->>'storage_path';
  v_request uuid := nullif(p->>'request_id', '')::uuid;
  v_contract uuid := nullif(p->>'contract_id', '')::uuid;
  v_id uuid;
  v_req record;
  v_advisor uuid;
  v_client_name text;
begin
  select organization_id, client_id into a
    from public.client_portal_access where user_id = auth.uid() and status = 'ACTIVE' limit 1;
  if a.client_id is null then
    raise exception 'Acesso da Área do Cliente não encontrado ou suspenso.' using errcode = '42501';
  end if;
  if v_path is null or v_path not like a.organization_id::text || '/portal/' || a.client_id::text || '/%' then
    raise exception 'Arquivo fora da pasta de envio do cliente.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'documents' and name = v_path) then
    raise exception 'O arquivo não chegou. Tente enviar de novo.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.client_document_submissions where client_id = a.client_id and status = 'pending') >= 20 then
    raise exception 'Há muitos envios esperando conferência. Aguarde a equipe responder.' using errcode = 'P0001';
  end if;
  if v_request is not null then
    select id, title, status, responsible_role into v_req from public.document_requests
     where id = v_request and client_id = a.client_id and organization_id = a.organization_id for update;
    if v_req.id is null or v_req.responsible_role <> 'cliente' or v_req.status not in ('solicitado', 'reprovado') then
      raise exception 'Esta solicitação não está aberta para envio.' using errcode = 'P0001';
    end if;
  end if;
  if v_contract is not null and v_contract not in (select public.portal_contract_ids()) then
    raise exception 'Carta não encontrada.' using errcode = 'P0001';
  end if;

  insert into public.client_document_submissions (organization_id, client_id, contract_id, request_id, title, file_name, storage_path, mime_type, file_size)
  values (a.organization_id, a.client_id, v_contract, v_request,
          coalesce(nullif(btrim(p->>'title'), ''), v_req.title, 'Documento enviado pelo cliente'),
          left(coalesce(p->>'file_name', 'arquivo'), 255), v_path, nullif(p->>'mime_type', ''), nullif(p->>'file_size', '')::bigint)
  returning id into v_id;

  if v_request is not null then
    update public.document_requests set status = 'recebido', updated_at = now() where id = v_request;
  end if;

  -- Aviso para a equipe: o assessor do cliente (se ativo); sem assessor ativo,
  -- Administrador e Gestor. Gravado direto: notify_user só aceita quem é da
  -- equipe, e o cliente não é.
  select assigned_advisor_id, full_name into v_advisor, v_client_name from public.clients where id = a.client_id;
  insert into public.notifications (organization_id, user_id, title, message, notification_type, href, severity, source_module, dedupe_key, metadata)
  select a.organization_id, m.user_id, 'Documento enviado pelo cliente',
         coalesce(v_client_name, 'Cliente') || ' enviou um documento pela Área do Cliente. Confira e aceite ou recuse.',
         'portal_envio', '/cartas-de-credito/area-do-cliente', 'aviso', 'Área do Cliente', 'portal_envio:' || v_id, '{}'::jsonb
    from public.organization_members m
   where m.organization_id = a.organization_id and m.status = 'active'
     and (m.user_id = v_advisor
          or (not exists (select 1 from public.organization_members x
                           where x.organization_id = a.organization_id and x.user_id = v_advisor and x.status = 'active')
              and m.role in ('admin', 'manager')))
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  return v_id;
end;
$$;

-- Conferência pela equipe: aceitar (vira documento do Cofre) ou recusar (com motivo).
create or replace function public.review_client_submission(p_id uuid, p_accept boolean, p_note text default null, p_doc_type text default null)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  s record;
  v_doc uuid;
begin
  select * into s from public.client_document_submissions where id = p_id for update;
  if s.id is null then
    raise exception 'Envio não encontrado.' using errcode = 'P0001';
  end if;
  if not is_org_member(s.organization_id) or is_org_viewer(s.organization_id) then
    raise exception 'Seu perfil não pode conferir envios de clientes.' using errcode = '42501';
  end if;
  if s.status <> 'pending' then
    raise exception 'Este envio já foi conferido.' using errcode = 'P0001';
  end if;

  if p_accept then
    if p_doc_type is not null and s.contract_id is null then
      raise exception 'Tipo de documento da carta só vale para envio ligado a uma carta.' using errcode = 'P0001';
    end if;
    insert into public.documents (organization_id, client_id, consortium_contract_id, uploaded_by, name, document_type, storage_path, status, category, credit_letter_doc_type, client_visible)
    values (s.organization_id, s.client_id, s.contract_id, s.submitted_by, s.title, coalesce(s.mime_type, 'outro'), s.storage_path, 'active',
            'enviado_pelo_cliente', p_doc_type, false)
    returning id into v_doc;
    insert into public.document_versions (document_id, version_number, storage_path, file_size, mime_type, uploaded_by)
    values (v_doc, 1, s.storage_path, s.file_size, s.mime_type, s.submitted_by);
    update public.client_document_submissions
       set status = 'accepted', document_id = v_doc, review_note = nullif(btrim(coalesce(p_note, '')), ''), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
     where id = s.id;
    if s.request_id is not null then
      update public.document_requests
         set status = 'aprovado', document_id = v_doc, decision_notes = coalesce(nullif(btrim(coalesce(p_note, '')), ''), decision_notes), updated_at = now()
       where id = s.request_id and organization_id = s.organization_id;
    end if;
    return v_doc;
  end if;

  if char_length(btrim(coalesce(p_note, ''))) < 5 then
    raise exception 'Explique ao cliente o motivo da recusa (mínimo 5 caracteres).' using errcode = 'P0001';
  end if;
  update public.client_document_submissions
     set status = 'rejected', review_note = btrim(p_note), reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = s.id;
  if s.request_id is not null then
    update public.document_requests set status = 'reprovado', decision_notes = btrim(p_note), updated_at = now()
     where id = s.request_id and organization_id = s.organization_id;
  end if;
  return null;
end;
$$;

revoke all on function public.portal_upload_prefix() from public, anon;
revoke all on function public.portal_can_upload_object(text) from public, anon;
revoke all on function public.portal_document_requests() from public, anon;
revoke all on function public.portal_my_submissions() from public, anon;
revoke all on function public.portal_submit_document(jsonb) from public, anon;
revoke all on function public.review_client_submission(uuid, boolean, text, text) from public, anon;
grant execute on function public.portal_upload_prefix() to authenticated;
grant execute on function public.portal_can_upload_object(text) to authenticated;
grant execute on function public.portal_document_requests() to authenticated;
grant execute on function public.portal_my_submissions() to authenticated;
grant execute on function public.portal_submit_document(jsonb) to authenticated;
grant execute on function public.review_client_submission(uuid, boolean, text, text) to authenticated;

notify pgrst, 'reload schema';
