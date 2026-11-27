-- Perfil "Visualizador" (viewer) passa a ser SOMENTE LEITURA (decisão do usuário, 27/11/2026).
--
-- Antes: tabelas protegidas só por is_org_member() deixavam o Visualizador
-- criar, editar e excluir clientes, leads, tarefas, patrimônio, documentos…
--
-- Como: políticas RESTRITIVAS (combinadas com E às políticas que já existem)
-- para INSERT / UPDATE / DELETE. Nenhuma política existente é alterada; a
-- leitura continua igual para todos.
--
-- Continuam liberadas para o Visualizador (ações pessoais, não dados do negócio):
--   notifications (ler/limpar as próprias), document_access_log (registro de
--   que ele abriu um documento), calendar_feed_tokens (o próprio link de agenda).
-- Tabelas já restritas por papel (pagamentos, integrações, motor de
-- consórcios, organização) não mudam: o Visualizador já não grava nelas.

create or replace function public.is_org_viewer(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = p_org_id
      and user_id = auth.uid()
      and status = 'active'
      and role = 'viewer'
  );
$$;

-- Para tabelas-filhas sem organization_id: a pessoa só tem vínculo de Visualizador.
create or replace function public.is_viewer_only()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
      select 1 from public.organization_members
      where user_id = auth.uid() and status = 'active' and role = 'viewer'
    )
    and not exists (
      select 1 from public.organization_members
      where user_id = auth.uid() and status = 'active' and role <> 'viewer'
    );
$$;

revoke execute on function public.is_org_viewer(uuid) from public, anon;
revoke execute on function public.is_viewer_only() from public, anon;
grant execute on function public.is_org_viewer(uuid) to authenticated, service_role;
grant execute on function public.is_viewer_only() to authenticated, service_role;

do $$
declare
  t text;
  org_tables text[] := array[
    'ai_insights', 'client_addresses', 'client_contacts', 'client_registration_profiles',
    'client_risk_profiles', 'clients', 'consortium_contracts', 'document_relationships',
    'document_requests', 'document_shares', 'documents', 'financial_accounts', 'holdings',
    'households', 'intelligence_insight_events', 'interactions', 'lead_status_history',
    'leads', 'liabilities', 'notes', 'opportunities', 'opportunity_activities',
    'opportunity_history', 'opportunity_stages', 'report_shares', 'report_templates',
    'reports', 'tags', 'tasks', 'transactions', 'wealth_goals'
  ];
  child_tables text[] := array[
    'client_tags', 'consortium_bids', 'consortium_events', 'consortium_installments',
    'document_versions', 'household_members', 'wealth_goal_accounts',
    'investment_products'  -- organization_id pode ser nulo (catálogo global)
  ];
  cond text;
begin
  foreach t in array org_tables || child_tables loop
    cond := case when t = any (org_tables)
                 then 'not public.is_org_viewer(organization_id)'
                 else 'not public.is_viewer_only()' end;

    execute format('drop policy if exists %I on public.%I', t || '_viewer_no_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_viewer_no_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_viewer_no_delete', t);

    execute format('create policy %I on public.%I as restrictive for insert to authenticated with check (%s)',
                   t || '_viewer_no_insert', t, cond);
    execute format('create policy %I on public.%I as restrictive for update to authenticated using (%s) with check (%s)',
                   t || '_viewer_no_update', t, cond, cond);
    execute format('create policy %I on public.%I as restrictive for delete to authenticated using (%s)',
                   t || '_viewer_no_delete', t, cond);
  end loop;
end $$;

-- Arquivos do Cofre (bucket "documents"): o Visualizador baixa, mas não envia nem apaga.
drop policy if exists documents_bucket_viewer_no_insert on storage.objects;
drop policy if exists documents_bucket_viewer_no_update on storage.objects;
drop policy if exists documents_bucket_viewer_no_delete on storage.objects;

create policy documents_bucket_viewer_no_insert on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'documents' or not public.is_org_viewer(((storage.foldername(name))[1])::uuid));
create policy documents_bucket_viewer_no_update on storage.objects
  as restrictive for update to authenticated
  using (bucket_id <> 'documents' or not public.is_org_viewer(((storage.foldername(name))[1])::uuid));
create policy documents_bucket_viewer_no_delete on storage.objects
  as restrictive for delete to authenticated
  using (bucket_id <> 'documents' or not public.is_org_viewer(((storage.foldername(name))[1])::uuid));

notify pgrst, 'reload schema';
