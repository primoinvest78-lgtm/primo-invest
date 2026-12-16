-- Auditoria de erros silenciosos (16/12/2026).
--
-- 1. portal_submit_document: envio de documento pela Área do Cliente SEM
--    solicitação prévia falhava sempre ("record v_req is not assigned yet"),
--    mesmo defeito de create_credit_letter_operation (20261216090000).
-- 2. tags: o gatilho de updated_at existia, mas a tabela não tem essa coluna —
--    qualquer alteração de etiqueta falhava (42703).

CREATE OR REPLACE FUNCTION public.portal_submit_document(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a record;
  v_path text := p->>'storage_path';
  v_request uuid := nullif(p->>'request_id', '')::uuid;
  v_contract uuid := nullif(p->>'contract_id', '')::uuid;
  v_id uuid;
  v_req record;
  v_req_title text; -- v_req só tem valor quando há solicitação; ler v_req.title sem ela derruba a função (55000)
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
    v_req_title := v_req.title;
  end if;
  if v_contract is not null and v_contract not in (select public.portal_contract_ids()) then
    raise exception 'Carta não encontrada.' using errcode = 'P0001';
  end if;

  insert into public.client_document_submissions (organization_id, client_id, contract_id, request_id, title, file_name, storage_path, mime_type, file_size)
  values (a.organization_id, a.client_id, v_contract, v_request,
          coalesce(nullif(btrim(p->>'title'), ''), v_req_title, 'Documento enviado pelo cliente'),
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
$function$;

drop trigger if exists trg_tags_updated_at on public.tags;

notify pgrst, 'reload schema';
