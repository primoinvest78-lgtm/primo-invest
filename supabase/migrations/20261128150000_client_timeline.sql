-- Etapa 3b — Linha do tempo única do cliente (28/11/2026).
--
-- Junta, em ordem, tudo o que aconteceu com um cliente na PRIMO INVEST,
-- lendo as FONTES OFICIAIS de cada módulo (nada é copiado para uma tabela
-- nova):
--   cadastro · contatos · notas internas · tarefas · oportunidades ·
--   operações de carta e seus eventos · correções com motivo ·
--   transferências · contemplações documentadas · documentos enviados e
--   solicitados · pagamentos conciliados · envios pelo botão Compartilhar.
--
-- SECURITY INVOKER: a função roda com as permissões de QUEM VÊ. Cada fonte
-- passa pela regra de acesso da própria tabela — quem não tem a permissão
-- de Pagamentos, por exemplo, simplesmente não vê os pagamentos. Nenhuma
-- regra de acesso nova é criada aqui.
--
-- Só leitura. O texto exibido (rótulos em português) é montado pelo app.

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

revoke execute on function public.client_timeline(uuid, integer) from public, anon;
grant execute on function public.client_timeline(uuid, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
