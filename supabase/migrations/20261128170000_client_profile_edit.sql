-- Etapa 3d — Edição do cadastro do cliente, com motivo (28/11/2026).
--
-- Antes: depois de concluído, o cadastro do cliente não podia ser editado
-- (o próprio manual admitia) e a tabela clients nem tinha auditoria.
--
-- Agora (mesmo mecanismo das correções de Cartas e Consórcios):
--   * update_client_profile(p): nome, nome social, e-mail, telefone,
--     nascimento, situação, assessor e CPF/CNPJ;
--   * preencher campo vazio é livre; mudar valor já preenchido pede motivo
--     (mínimo 10 caracteres) e fica em credit_letter_corrections
--     (entity 'client'); situação e assessor são operacionais (livres);
--   * CPF/CNPJ já preenchido só muda com a permissão nova
--     "Corrigir documento do cliente" (matriz; começa com Administrador e
--     Gestor) e nunca pode repetir o documento de outro cliente;
--   * Visualizador não edita; tudo vai para a auditoria (gatilho novo em
--     clients) e para a linha do tempo do cliente.

-- 1. Correções passam a aceitar o cadastro do cliente (sem contrato).
alter table public.credit_letter_corrections alter column contract_id drop not null;
alter table public.credit_letter_corrections drop constraint if exists credit_letter_corrections_entity_check;
alter table public.credit_letter_corrections add constraint credit_letter_corrections_entity_check
  check (entity = any (array['operation', 'contract', 'bid', 'client']));
alter table public.credit_letter_corrections drop constraint if exists credit_letter_corrections_target_check;
alter table public.credit_letter_corrections add constraint credit_letter_corrections_target_check
  check ((entity = 'client' and contract_id is null and record_id is not null)
      or (entity <> 'client' and contract_id is not null));

-- 2. Permissão nova na matriz.
insert into public.permissions (code, name, description, enforced, sort_order)
values ('clients.correct_document', 'Corrigir documento do cliente',
        'Alterar o CPF/CNPJ já preenchido de um cliente (sempre com motivo e sem repetir o documento de outro cliente).',
        true, 11)
on conflict (code) do update set enforced = true, name = excluded.name, description = excluded.description, sort_order = 11;

insert into public.role_permissions (organization_id, role, permission_id)
select o.id, v.role::app_role, p.id
from public.organizations o
cross join (values ('admin'), ('manager')) as v(role)
join public.permissions p on p.code = 'clients.correct_document'
on conflict do nothing;

-- 3. Auditoria de clientes (não existia).
drop trigger if exists trg_audit_clients on public.clients;
create trigger trg_audit_clients
  after insert or update or delete on public.clients
  for each row execute function write_audit_log();

-- 4. Edição com motivo.
create or replace function public.update_client_profile(p jsonb)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  c public.clients%rowtype;
  r public.clients%rowtype;
  v_cols text[] := array['full_name','preferred_name','email','phone','birth_date','status','assigned_advisor_id','document_number'];
  v_diff jsonb;
  v_changes jsonb;
  v_is_correction boolean;
  v_reason text := nullif(btrim(coalesce(p->>'reason', '')), '');
  v_fields jsonb := coalesce(p->'fields', '{}'::jsonb);
  v_old_doc text;
  v_new_doc text;
begin
  select * into c from public.clients where id = (p->>'client_id')::uuid for update;
  if not found then
    raise exception 'Cliente não encontrado.';
  end if;
  if not is_org_member(c.organization_id) or is_org_viewer(c.organization_id) then
    raise exception 'Seu perfil não pode alterar o cadastro do cliente.';
  end if;

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_fields
    from jsonb_each(v_fields) e(k, v) where k = any (v_cols);
  r := jsonb_populate_record(c, v_fields);
  r.full_name := btrim(coalesce(r.full_name, ''));
  r.preferred_name := nullif(btrim(coalesce(r.preferred_name, '')), '');
  r.email := nullif(lower(btrim(coalesce(r.email, ''))), '');
  r.phone := nullif(btrim(coalesce(r.phone, '')), '');
  r.document_number := nullif(btrim(coalesce(r.document_number, '')), '');

  if r.full_name = '' then
    raise exception 'Informe o nome do cliente.';
  end if;
  if r.email is not null and r.email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then
    raise exception 'E-mail inválido.';
  end if;
  if r.birth_date is not null and r.birth_date > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'A data de nascimento não pode ser futura.';
  end if;
  if r.assigned_advisor_id is distinct from c.assigned_advisor_id and r.assigned_advisor_id is not null
     and not exists (select 1 from public.organization_members m
                     where m.organization_id = c.organization_id and m.user_id = r.assigned_advisor_id and m.status = 'active') then
    raise exception 'O assessor escolhido não está ativo na equipe.';
  end if;

  -- CPF/CNPJ (compara só os dígitos)
  v_old_doc := nullif(regexp_replace(coalesce(c.document_number, ''), '[^0-9]', '', 'g'), '');
  v_new_doc := nullif(regexp_replace(coalesce(r.document_number, ''), '[^0-9]', '', 'g'), '');
  if v_new_doc is distinct from v_old_doc then
    if v_new_doc is not null and length(v_new_doc) not in (11, 14) then
      raise exception 'O documento precisa ter 11 dígitos (CPF) ou 14 (CNPJ).';
    end if;
    if v_old_doc is not null and not has_permission(c.organization_id, 'clients.correct_document') then
      raise exception 'Seu perfil não pode corrigir o CPF/CNPJ de um cliente (permissão "Corrigir documento do cliente").';
    end if;
    if v_new_doc is not null and exists (
      select 1 from public.clients o
      where o.organization_id = c.organization_id and o.id <> c.id
        and regexp_replace(coalesce(o.document_number, ''), '[^0-9]', '', 'g') = v_new_doc) then
      raise exception 'Já existe outro cliente com este CPF/CNPJ. Nada foi gravado.';
    end if;
  end if;

  v_diff := correction_changes(to_jsonb(c), to_jsonb(r), v_cols, array['status', 'assigned_advisor_id']);
  v_changes := v_diff->'changes';
  v_is_correction := (v_diff->>'is_correction')::boolean;
  if jsonb_array_length(v_changes) = 0 then
    return 'unchanged';
  end if;
  if v_is_correction and length(coalesce(v_reason, '')) < 10 then
    raise exception 'Informe o motivo da correção (pelo menos 10 caracteres): um dado já preenchido do cadastro está sendo alterado.';
  end if;

  update public.clients set
    full_name = r.full_name, preferred_name = r.preferred_name, email = r.email, phone = r.phone,
    birth_date = r.birth_date, status = r.status, assigned_advisor_id = r.assigned_advisor_id,
    document_number = r.document_number
  where id = c.id;

  insert into public.credit_letter_corrections (organization_id, contract_id, entity, record_id, changes, is_correction, reason, created_by)
  values (c.organization_id, null, 'client', c.id, v_changes, v_is_correction, v_reason, auth.uid());

  return case when v_is_correction then 'corrected' else 'updated' end;
end;
$$;

revoke execute on function public.update_client_profile(jsonb) from public, anon;
grant execute on function public.update_client_profile(jsonb) to authenticated, service_role;

-- 5. Linha do tempo mostra as correções do cadastro.
create or replace function public.client_timeline(p_client_id uuid, p_limit integer default 300)
returns table (
  occurred_at timestamptz,
  kind text,
  subtype text,
  title text,
  detail text,
  amount numeric,
  href text,
  actor_name text
)
language sql
stable
security invoker
set search_path to 'public'
as $$
  with contracts as (
    select id, administrator_name, contract_number
    from public.consortium_contracts
    where client_id = p_client_id
  ),
  ev as (
    -- Cadastro
    select c.created_at as occurred_at, 'cadastro'::text as kind, null::text as subtype,
           c.full_name as title, null::text as detail, null::numeric as amount,
           '/clientes/' || c.id as href, null::uuid as actor
    from public.clients c where c.id = p_client_id

    -- Contatos
    union all
    select i.occurred_at, 'contato', i.interaction_type, i.subject, i.description, null,
           '/clientes/' || p_client_id, i.user_id
    from public.interactions i where i.client_id = p_client_id

    -- Notas internas (equipe)
    union all
    select n.created_at, 'nota', null, coalesce(n.title, 'Nota'), left(n.content, 280), null,
           '/clientes/' || p_client_id, n.user_id
    from public.notes n where n.client_id = p_client_id

    -- Tarefas: criação e conclusão
    union all
    select t.created_at, 'tarefa', 'criada', t.title, t.description, null, '/tarefas', t.assigned_to
    from public.tasks t where t.client_id = p_client_id
    union all
    select t.completed_at, 'tarefa', 'concluida', t.title, null, null, '/tarefas', t.assigned_to
    from public.tasks t where t.client_id = p_client_id and t.completed_at is not null

    -- Oportunidades: abertura e fechamento
    union all
    select o.created_at, 'oportunidade', 'aberta', o.title, o.product, o.estimated_value,
           '/oportunidades/' || o.id, o.assigned_advisor_id
    from public.opportunities o where o.client_id = p_client_id
    union all
    select coalesce(o.closed_at, o.updated_at), 'oportunidade', o.status, o.title, o.loss_reason, o.estimated_value,
           '/oportunidades/' || o.id, o.assigned_advisor_id
    from public.opportunities o where o.client_id = p_client_id and o.status in ('won', 'lost')

    -- Operações de carta e seus eventos
    union all
    select k.created_at, 'carta', 'registrada',
           coalesce(k.administrator_name, 'Consórcio') || coalesce(' · ' || k.contract_number, ''),
           k.operation_type, k.credit_amount,
           '/cartas-de-credito/carteira/' || k.id, k.responsible_id
    from public.consortium_contracts k where k.client_id = p_client_id
    union all
    select coalesce(e.event_date::timestamptz, e.created_at), 'carta_evento', e.event_type,
           coalesce(ct.administrator_name, 'Consórcio') || coalesce(' · ' || ct.contract_number, ''),
           e.description, null,
           '/cartas-de-credito/carteira/' || e.consortium_contract_id, null
    from public.consortium_events e join contracts ct on ct.id = e.consortium_contract_id

    -- Correções com motivo
    union all
    select r.created_at, 'correcao', r.entity,
           coalesce(ct.administrator_name, 'Consórcio') || coalesce(' · ' || ct.contract_number, ''),
           r.reason, null,
           '/cartas-de-credito/carteira/' || r.contract_id, r.created_by
    from public.credit_letter_corrections r join contracts ct on ct.id = r.contract_id

    -- Correções com motivo do próprio cadastro (Etapa 3d)
    union all
    select r.created_at, 'correcao', r.entity, 'Cadastro do cliente', r.reason, null,
           '/clientes/' || p_client_id, r.created_by
    from public.credit_letter_corrections r
    where r.entity = 'client' and r.record_id = p_client_id

    -- Transferências (como titular anterior ou novo)
    union all
    select coalesce(tr.confirmed_at, tr.requested_at, tr.created_at), 'transferencia', tr.status,
           case when tr.to_client_id = p_client_id then 'recebida' else 'cedida' end,
           tr.reason, null,
           '/cartas-de-credito/transferencias', coalesce(tr.confirmed_by, tr.requested_by)
    from public.credit_letter_transfers tr
    where tr.from_client_id = p_client_id or tr.to_client_id = p_client_id

    -- Contemplações documentadas pela administradora
    union all
    select coalesce(cl.contemplation_date::timestamptz, cl.created_at), 'contemplacao', cl.verification_status,
           coalesce(ct.administrator_name, 'Consórcio') || coalesce(' · ' || ct.contract_number, ''),
           cl.method, cl.credit_at_contemplation,
           '/cartas-de-credito/carteira/' || cl.contract_id || '?aba=contemplacao', cl.created_by
    from public.credit_letter_contemplations cl join contracts ct on ct.id = cl.contract_id

    -- Documentos enviados (do cliente ou dos contratos dele) e solicitados
    union all
    select d.created_at, 'documento', 'enviado', d.name, coalesce(d.category, d.document_type), null,
           '/documentos/documentos', d.uploaded_by
    from public.documents d
    where d.client_id = p_client_id or d.consortium_contract_id in (select id from contracts)
    union all
    select q.created_at, 'documento', 'solicitado', q.title, q.status, null,
           '/documentos/documentos', q.requested_by
    from public.document_requests q where q.client_id = p_client_id

    -- Pagamentos conciliados
    union all
    select coalesce(pt.confirmed_at, pt.created_at), 'pagamento', pt.status, null,
           case when pt.auto_confirmed then 'automático' else 'manual' end, pt.amount,
           '/pagamentos', pt.confirmed_by
    from public.payment_transactions pt where pt.client_id = p_client_id

    -- Envios pelo botão Compartilhar
    union all
    select s.created_at, 'compartilhamento', s.channel, s.record_label, s.mode, null,
           '/clientes/' || p_client_id, s.created_by
    from public.share_events s
    where s.recipient_client_id = p_client_id or (s.module = 'clientes' and s.record_id = p_client_id)
  )
  select ev.occurred_at, ev.kind, ev.subtype, ev.title, ev.detail, ev.amount, ev.href,
         nullif(btrim(p.full_name), '') as actor_name
  from ev
  left join public.profiles p on p.id = ev.actor
  where ev.occurred_at is not null
  order by ev.occurred_at desc
  limit least(greatest(coalesce(p_limit, 300), 1), 1000);
$$;

notify pgrst, 'reload schema';
