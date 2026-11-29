-- Etapa 2d — Matriz de permissões como fonte única (28/11/2026).
--
-- Antes: quem pode o quê estava escrito à mão em 10 regras de acesso
-- (políticas) e em 17 funções do banco, cada uma com sua lista de perfis,
-- e a matriz da tela (role_permissions) estava VAZIA — não governava nada.
--
-- Agora:
--   * cada regra vira uma PERMISSÃO com nome (catálogo `permissions`,
--     coluna `enforced` = governa acesso de verdade);
--   * a matriz é preenchida EXATAMENTE com os perfis que têm cada
--     permissão hoje — nenhum acesso muda nesta entrega;
--   * banco e app perguntam has_permission(org, 'código');
--   * trava de governança: a matriz não deixa tirar do Administrador
--     "users.write" (gerir a equipe) nem "organization.write" — assim
--     ninguém se tranca do lado de fora; e só o Administrador muda a matriz;
--   * o "Visualizador é somente leitura" continua regra fixa do perfil
--     (políticas restritivas de 20261127010000), fora da matriz.
--
-- Nada é apagado: as permissões antigas que nunca governaram nada ficam
-- no catálogo com enforced = false (a tela mostra só as que valem).

-- 1. Catálogo
alter table public.permissions add column if not exists enforced boolean not null default false;
alter table public.permissions add column if not exists sort_order integer not null default 100;

insert into public.permissions (code, name, description)
values
  ('payments.write', 'Conciliar e confirmar pagamentos', 'Pagamentos: comprovantes, conciliação, exceções e confirmação de parcelas.'),
  ('client_portal.write', 'Liberar a Área do Cliente', 'Conceder, suspender e reativar o acesso de clientes à Área do Cliente.'),
  ('reports.manage', 'Gerir relatórios', 'Emitir relatórios internos (gerenciais) e excluir relatórios e modelos de outras pessoas.')
on conflict (code) do nothing;

update public.permissions set enforced = false;
update public.permissions p set enforced = true, sort_order = v.ord, name = v.name, description = v.descr
from (values
  ('users.read', 1, 'Ver a Administração', 'Abrir a Administração: equipe, perfis, sessões ativas, verificação em duas etapas.'),
  ('users.write', 2, 'Gerir a equipe', 'Convidar, mudar perfil, ativar/desativar, prazo de acesso, encerrar sessões e zerar a verificação em duas etapas.'),
  ('organization.write', 3, 'Editar dados da instituição', 'Nome, razão social, CNPJ e a exigência da verificação em duas etapas.'),
  ('audit.read', 4, 'Ver auditoria e acessos', 'Auditoria de alterações, histórico de acessos e o antes/depois do histórico das cartas.'),
  ('client_portal.write', 5, 'Liberar a Área do Cliente', 'Conceder, suspender e reativar o acesso de clientes à Área do Cliente.'),
  ('payments.write', 6, 'Conciliar e confirmar pagamentos', 'Pagamentos: comprovantes, conciliação, exceções e confirmação de parcelas.'),
  ('integrations.write', 7, 'Gerir integrações', 'Abrir e configurar as Integrações.'),
  ('reports.manage', 8, 'Gerir relatórios', 'Emitir relatórios internos (gerenciais) e excluir relatórios e modelos de outras pessoas.'),
  ('consortium_engine.operate', 9, 'Operar a conferência de apuração', 'Grupos, regras em rascunho, assembleias e lances na Conferência de apuração.'),
  ('consortium_engine.govern', 10, 'Governar a conferência de apuração', 'Aprovar e publicar regras, verificar resultados, concluir conferências e retificações.')
) as v(code, ord, name, descr)
where p.code = v.code;

-- 2. Matriz = exatamente o acesso de hoje
insert into public.role_permissions (organization_id, role, permission_id)
select o.id, v.role::app_role, p.id
from public.organizations o
cross join (values
  ('users.read', 'admin'), ('users.read', 'manager'),
  ('users.write', 'admin'),
  ('organization.write', 'admin'),
  ('audit.read', 'admin'), ('audit.read', 'manager'), ('audit.read', 'compliance'),
  ('client_portal.write', 'admin'), ('client_portal.write', 'manager'),
  ('payments.write', 'admin'), ('payments.write', 'manager'), ('payments.write', 'finance'), ('payments.write', 'operations'),
  ('integrations.write', 'admin'), ('integrations.write', 'manager'), ('integrations.write', 'operations'),
  ('reports.manage', 'admin'), ('reports.manage', 'manager'),
  ('consortium_engine.operate', 'admin'), ('consortium_engine.operate', 'manager'),
  ('consortium_engine.operate', 'operations'), ('consortium_engine.operate', 'advisor'),
  ('consortium_engine.govern', 'admin'), ('consortium_engine.govern', 'manager'), ('consortium_engine.govern', 'compliance')
) as v(code, role)
join public.permissions p on p.code = v.code
where not exists (
  select 1 from public.role_permissions rp
  where rp.organization_id = o.id and rp.role = v.role::app_role and rp.permission_id = p.id
);

-- 3. A pergunta única
-- Já existia (20260912…), mas nunca valeu: a matriz estava vazia. Agora
-- confere também acesso provisório vencido, permissão em uso e o código
-- da verificação em duas etapas.
create or replace function public.has_permission(p_org_id uuid, p_permission_code text)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.organization_members om
    join public.role_permissions rp on rp.organization_id = om.organization_id and rp.role = om.role
    join public.permissions p on p.id = rp.permission_id and p.code = p_permission_code and p.enforced
    where om.organization_id = p_org_id
      and om.user_id = auth.uid()
      and om.status = 'active'
      and (om.access_expires_at is null or om.access_expires_at > now())
  ) and public.mfa_satisfied();
$$;

revoke execute on function public.has_permission(uuid, text) from public, anon;
grant execute on function public.has_permission(uuid, text) to authenticated, service_role;

-- O app pergunta uma vez por requisição: "quais permissões eu tenho?"
create or replace function public.my_permissions(p_org_id uuid)
returns setof text
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.code
  from public.organization_members om
  join public.role_permissions rp on rp.organization_id = om.organization_id and rp.role = om.role
  join public.permissions p on p.id = rp.permission_id and p.enforced
  where om.organization_id = p_org_id
    and om.user_id = auth.uid()
    and om.status = 'active'
    and (om.access_expires_at is null or om.access_expires_at > now())
    and public.mfa_satisfied()
  order by p.sort_order;
$$;

revoke execute on function public.my_permissions(uuid) from public, anon;
grant execute on function public.my_permissions(uuid) to authenticated, service_role;

-- 4. Mudar a matriz: só o Administrador, com trava de governança e auditoria.
create or replace function public.set_role_permission(p_org_id uuid, p_role app_role, p_permission_code text, p_granted boolean)
returns text
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_permission_id uuid;
  v_enforced boolean;
begin
  if not has_org_role(p_org_id, array['admin']::app_role[]) then
    raise exception 'Só o Administrador muda a matriz de permissões.' using errcode = 'insufficient_privilege';
  end if;

  select id, enforced into v_permission_id, v_enforced from public.permissions where code = p_permission_code;
  if v_permission_id is null then
    return 'not_found';
  end if;
  if not v_enforced then
    raise exception 'Esta permissão não está em uso no sistema.';
  end if;

  if not p_granted and p_role = 'admin' and p_permission_code in ('users.write', 'organization.write') then
    raise exception 'O Administrador não pode perder esta permissão: a PRIMO INVEST ficaria sem ninguém para gerir a equipe.';
  end if;

  if p_granted then
    insert into public.role_permissions (organization_id, role, permission_id)
    values (p_org_id, p_role, v_permission_id)
    on conflict do nothing;
  else
    delete from public.role_permissions
      where organization_id = p_org_id and role = p_role and permission_id = v_permission_id;
  end if;
  -- A auditoria vem do gatilho trg_audit_role_permissions da tabela.
  return 'ok';
end;
$$;

revoke execute on function public.set_role_permission(uuid, app_role, text, boolean) from public, anon;
grant execute on function public.set_role_permission(uuid, app_role, text, boolean) to authenticated, service_role;

-- ═══ Gerado a partir das definições em produção (28/11/2026) ═══

-- add_organization_member: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.add_organization_member(p_org_id uuid, p_email text, p_role app_role)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid;
  v_existing uuid;
begin
  if not has_permission(p_org_id, 'users.write') then
    raise exception 'not authorized';
  end if;

  select id into v_user_id from public.profiles where lower(email) = lower(p_email) limit 1;
  if v_user_id is null then
    return 'not_found';
  end if;

  select id into v_existing from public.organization_members
    where organization_id = p_org_id and user_id = v_user_id;
  if v_existing is not null then
    return 'already_member';
  end if;

  insert into public.organization_members (organization_id, user_id, role, status)
  values (p_org_id, v_user_id, p_role, 'invited');

  return 'added';
end;
$function$;

-- update_member_role: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.update_member_role(p_org_id uuid, p_member_id uuid, p_new_role app_role)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current_role app_role;
  v_status member_status;
  v_admin_count int;
begin
  if not has_permission(p_org_id, 'users.write') then
    raise exception 'not authorized';
  end if;

  select role, status into v_current_role, v_status
    from public.organization_members
    where id = p_member_id and organization_id = p_org_id;

  if v_current_role is null then
    return 'not_found';
  end if;

  if v_current_role = 'admin' and p_new_role <> 'admin' and v_status = 'active' then
    select count(*) into v_admin_count
      from public.organization_members
      where organization_id = p_org_id and role = 'admin' and status = 'active';
    if v_admin_count <= 1 then
      return 'last_admin';
    end if;
  end if;

  update public.organization_members set role = p_new_role where id = p_member_id;
  return 'updated';
end;
$function$;

-- set_member_status: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.set_member_status(p_org_id uuid, p_member_id uuid, p_new_status member_status)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role app_role;
  v_status member_status;
  v_admin_count int;
begin
  if not has_permission(p_org_id, 'users.write') then
    raise exception 'not authorized';
  end if;

  select role, status into v_role, v_status
    from public.organization_members
    where id = p_member_id and organization_id = p_org_id;

  if v_role is null then
    return 'not_found';
  end if;

  if v_role = 'admin' and v_status = 'active' and p_new_status <> 'active' then
    select count(*) into v_admin_count
      from public.organization_members
      where organization_id = p_org_id and role = 'admin' and status = 'active';
    if v_admin_count <= 1 then
      return 'last_admin';
    end if;
  end if;

  update public.organization_members set status = p_new_status where id = p_member_id;
  return 'updated';
end;
$function$;

-- set_member_access_expiry: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.set_member_access_expiry(p_org_id uuid, p_member_id uuid, p_expires_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role app_role;
begin
  if not has_permission(p_org_id, 'users.write') then
    raise exception 'not authorized';
  end if;

  select role into v_role
    from public.organization_members
    where id = p_member_id and organization_id = p_org_id;

  if v_role is null then
    return 'not_found';
  end if;

  if v_role = 'admin' and p_expires_at is not null then
    return 'admin_not_temporary';
  end if;

  update public.organization_members
    set access_expires_at = p_expires_at
    where id = p_member_id;
  return 'updated';
end;
$function$;

-- revoke_member_sessions: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.revoke_member_sessions(p_org_id uuid, p_user_id uuid, p_session_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_current uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_removed jsonb;
  v_count integer;
begin
  if not public.has_permission(p_org_id, 'users.write') then
    raise exception 'Só o Administrador encerra sessões.' using errcode = 'insufficient_privilege';
  end if;

  -- Só pessoas ligadas à PRIMO INVEST (equipe ou Área do Cliente).
  if not exists (select 1 from public.organization_members where organization_id = p_org_id and user_id = p_user_id)
     and not exists (select 1 from public.client_portal_access where organization_id = p_org_id and user_id = p_user_id) then
    raise exception 'Pessoa não encontrada na PRIMO INVEST.';
  end if;

  if p_session_id is not null and p_session_id = v_current then
    raise exception 'Esta é a sessão que você está usando agora. Para sair dela, use o botão Sair.';
  end if;

  with gone as (
    delete from auth.sessions s
    where s.user_id = p_user_id
      and (p_session_id is null or s.id = p_session_id)
      and (v_current is null or s.id <> v_current)
    returning s.id, s.created_at, s.user_agent, host(s.ip) as ip
  )
  select count(*), coalesce(jsonb_agg(jsonb_build_object(
           'session_id', id, 'created_at', created_at, 'user_agent', user_agent, 'ip', ip)), '[]'::jsonb)
    into v_count, v_removed
  from gone;

  if v_count > 0 then
    insert into public.audit_logs (organization_id, user_id, action, table_name, record_id, old_data, new_data)
    values (p_org_id, auth.uid(), 'DELETE', 'auth_sessions', coalesce(p_session_id, p_user_id),
            jsonb_build_object('pessoa', p_user_id, 'sessoes_encerradas', v_removed),
            null);
  end if;

  return v_count;
end;
$function$;

-- reset_member_mfa: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.reset_member_mfa(p_org_id uuid, p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
begin
  if not public.has_permission(p_org_id, 'users.write') then
    raise exception 'Só o Administrador zera a verificação em duas etapas.' using errcode = 'insufficient_privilege';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Você não pode zerar a sua própria verificação. Peça a outro Administrador.';
  end if;
  if not exists (select 1 from public.organization_members where organization_id = p_org_id and user_id = p_user_id) then
    raise exception 'Pessoa não encontrada na equipe da PRIMO INVEST.';
  end if;

  delete from auth.mfa_factors where user_id = p_user_id;
  get diagnostics v_count = row_count;

  insert into public.audit_logs (organization_id, user_id, action, table_name, record_id, old_data, new_data)
  values (p_org_id, auth.uid(), 'DELETE', 'auth_mfa_factors', p_user_id,
          jsonb_build_object('pessoa', p_user_id, 'aplicativos_removidos', v_count), null);
  return v_count;
end;
$function$;

-- list_organization_members: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.list_organization_members(p_org_id uuid)
 RETURNS TABLE(member_id uuid, user_id uuid, role app_role, status member_status, member_created_at timestamp with time zone, full_name text, email text, is_active boolean, last_sign_in_at timestamp with time zone, invited_at timestamp with time zone, access_expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not has_permission(p_org_id, 'users.read') then
    raise exception 'not authorized';
  end if;

  return query
    select om.id, om.user_id, om.role, om.status, om.created_at,
           p.full_name, p.email, p.is_active,
           u.last_sign_in_at, u.invited_at, om.access_expires_at
    from public.organization_members om
    join public.profiles p on p.id = om.user_id
    left join auth.users u on u.id = om.user_id
    where om.organization_id = p_org_id
    order by om.created_at asc;
end;
$function$;

-- list_member_sessions: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.list_member_sessions(p_org_id uuid)
 RETURNS TABLE(session_id uuid, user_id uuid, person_name text, person_kind text, member_status text, created_at timestamp with time zone, last_activity timestamp with time zone, user_agent text, ip_address text, is_current boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with people as (
    select om.user_id, 'equipe'::text as kind, om.status::text as status
    from public.organization_members om
    where om.organization_id = p_org_id
    union
    select a.user_id, 'cliente', a.status::text
    from public.client_portal_access a
    where a.organization_id = p_org_id and a.user_id is not null
  )
  select s.id, s.user_id,
         coalesce(nullif(btrim(p.full_name), ''), lower(u.email), 'Sem nome'),
         pe.kind, pe.status,
         s.created_at,
         greatest(s.updated_at, (s.refreshed_at at time zone 'UTC')),
         s.user_agent,
         host(s.ip),
         s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
  from auth.sessions s
  join people pe on pe.user_id = s.user_id
  left join public.profiles p on p.id = s.user_id
  left join auth.users u on u.id = s.user_id
  where public.has_permission(p_org_id, 'users.read')
  order by 4, 3, 7 desc;
$function$;

-- member_mfa_status: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.member_mfa_status(p_org_id uuid)
 RETURNS TABLE(user_id uuid, has_verified_factor boolean, verified_since timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select om.user_id,
         exists (select 1 from auth.mfa_factors f where f.user_id = om.user_id and f.status = 'verified'),
         (select min(f.created_at) from auth.mfa_factors f where f.user_id = om.user_id and f.status = 'verified')
  from public.organization_members om
  where om.organization_id = p_org_id
    and public.has_permission(p_org_id, 'users.read');
$function$;

-- get_security_settings: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.get_security_settings(p_org_id uuid)
 RETURNS TABLE(mfa_required_roles app_role[], updated_at timestamp with time zone, updated_by_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select ss.mfa_required_roles, ss.updated_at, nullif(btrim(p.full_name), '')
  from public.security_settings ss
  left join public.profiles p on p.id = ss.updated_by
  where ss.organization_id = p_org_id
    and public.has_permission(p_org_id, 'users.read');
$function$;

-- set_mfa_requirement: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.set_mfa_requirement(p_org_id uuid, p_required boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_old app_role[];
  v_new app_role[] := case when p_required then array['admin', 'manager']::app_role[] else '{}'::app_role[] end;
begin
  if not public.has_permission(p_org_id, 'organization.write') then
    raise exception 'Só o Administrador muda esta configuração.' using errcode = 'insufficient_privilege';
  end if;
  if p_required and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then
    raise exception 'Para exigir a verificação em duas etapas, ative a sua primeiro e entre com o código.';
  end if;

  select mfa_required_roles into v_old from public.security_settings where organization_id = p_org_id for update;
  update public.security_settings
    set mfa_required_roles = v_new, updated_at = now(), updated_by = auth.uid()
    where organization_id = p_org_id;

  insert into public.audit_logs (organization_id, user_id, action, table_name, record_id, old_data, new_data)
  values (p_org_id, auth.uid(), 'UPDATE', 'security_settings', p_org_id,
          jsonb_build_object('perfis_obrigatorios', v_old), jsonb_build_object('perfis_obrigatorios', v_new));
end;
$function$;

-- list_access_events: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.list_access_events(p_org_id uuid, p_user_id uuid DEFAULT NULL::uuid, p_event text DEFAULT NULL::text, p_limit integer DEFAULT 200)
 RETURNS TABLE(id uuid, created_at timestamp with time zone, user_id uuid, person_name text, person_kind text, email text, event text, method text, ip_address text, user_agent text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select e.id, e.created_at, e.user_id,
         coalesce(nullif(btrim(p.full_name), ''), cpa.client_name, e.email, 'Desconhecido') as person_name,
         case
           when m.user_id is not null then 'equipe'
           when cpa.user_id is not null then 'cliente'
           else 'desconhecido'
         end as person_kind,
         e.email, e.event, e.method, e.ip_address, e.user_agent
  from public.access_events e
  left join public.profiles p on p.id = e.user_id
  left join lateral (
    select om.user_id from public.organization_members om
    where om.user_id = e.user_id and om.organization_id = e.organization_id
    limit 1
  ) m on true
  left join lateral (
    select a.user_id, c.full_name as client_name
    from public.client_portal_access a
    join public.clients c on c.id = a.client_id
    where a.user_id = e.user_id
    limit 1
  ) cpa on true
  where e.organization_id = p_org_id
    and public.has_permission(p_org_id, 'audit.read')
    and (p_user_id is null or e.user_id = p_user_id)
    and (p_event is null or e.event = p_event)
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 1000);
$function$;

-- grant_client_portal_access: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.grant_client_portal_access(p_client_id uuid, p_email text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if not has_permission(v_org, 'client_portal.write') then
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
$function$;

-- set_client_portal_status: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.set_client_portal_status(p_access_id uuid, p_active boolean, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.client_portal_access where id = p_access_id;
  if v_org is null then
    raise exception 'Acesso não encontrado.';
  end if;
  if not has_permission(v_org, 'client_portal.write') then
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
$function$;

-- confirm_payment: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.confirm_payment(p_evidence_id uuid, p_client_id uuid, p_consortium_contract_id uuid, p_consortium_installment_id uuid, p_amount numeric, p_match_id uuid, p_auto_confirmed boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org_id uuid;
  v_evidence_status text;
  v_installment_status text;
  v_installment_contract uuid;
  v_transaction_id uuid;
begin
  select organization_id, status into v_org_id, v_evidence_status
    from public.payment_evidences where id = p_evidence_id
    for update;
  if v_org_id is null then
    return 'evidence_not_found';
  end if;

  if not has_permission(v_org_id, 'payments.write') then
    raise exception 'not authorized';
  end if;

  if v_evidence_status = 'conciliado' then
    return 'already_confirmed';
  end if;

  if p_client_id is not null
     and not exists (select 1 from public.clients where id = p_client_id and organization_id = v_org_id) then
    return 'client_not_found';
  end if;

  if p_consortium_contract_id is not null
     and not exists (select 1 from public.consortium_contracts where id = p_consortium_contract_id and organization_id = v_org_id) then
    return 'contract_not_found';
  end if;

  if p_match_id is not null
     and not exists (select 1 from public.payment_matches where id = p_match_id and evidence_id = p_evidence_id and organization_id = v_org_id) then
    return 'match_not_found';
  end if;

  if p_consortium_installment_id is not null then
    select i.status, i.consortium_contract_id into v_installment_status, v_installment_contract
      from public.consortium_installments i
      join public.consortium_contracts c on c.id = i.consortium_contract_id
      where i.id = p_consortium_installment_id and c.organization_id = v_org_id
      for update of i;

    if v_installment_status is null then
      return 'installment_not_found';
    end if;
    if p_consortium_contract_id is not null and p_consortium_contract_id <> v_installment_contract then
      return 'installment_contract_mismatch';
    end if;
    if v_installment_status = 'paid' then
      return 'already_paid';
    end if;

    update public.consortium_installments
      set status = 'paid', paid_amount = p_amount, paid_at = (now() at time zone 'America/Sao_Paulo')::date
      where id = p_consortium_installment_id;

    update public.consortium_contracts
      set paid_installments = paid_installments + 1
      where id = v_installment_contract;
  end if;

  insert into public.payment_transactions (
    organization_id, evidence_id, match_id, client_id,
    consortium_contract_id, consortium_installment_id,
    amount, status, confirmed_by, auto_confirmed
  ) values (
    v_org_id, p_evidence_id, p_match_id, p_client_id,
    coalesce(v_installment_contract, p_consortium_contract_id), p_consortium_installment_id,
    p_amount, 'conciliado', auth.uid(), p_auto_confirmed
  )
  returning id into v_transaction_id;

  update public.payment_evidences
    set status = 'conciliado', updated_at = now()
    where id = p_evidence_id;

  if p_match_id is not null then
    update public.payment_matches set is_selected = true where id = p_match_id;
  end if;

  return 'confirmed';
end;
$function$;

-- consortium_can_govern: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.consortium_can_govern(p_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select has_permission(p_org_id, 'consortium_engine.govern');
$function$;

-- consortium_can_operate: 1 verificação(ões) → matriz
CREATE OR REPLACE FUNCTION public.consortium_can_operate(p_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select has_permission(p_org_id, 'consortium_engine.operate');
$function$;

-- audit_logs: audit_logs_read
drop policy if exists audit_logs_read on public.audit_logs;
create policy audit_logs_read on public.audit_logs
  as permissive for select to authenticated
  using ((is_org_member(organization_id) AND (has_permission(organization_id, 'audit.read') OR has_permission(organization_id, 'audit.read'::text))));

-- integration_connections: integration_connections_access
drop policy if exists integration_connections_access on public.integration_connections;
create policy integration_connections_access on public.integration_connections
  as permissive for all to authenticated
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')));

-- integration_sync_runs: integration_sync_runs_access
drop policy if exists integration_sync_runs_access on public.integration_sync_runs;
create policy integration_sync_runs_access on public.integration_sync_runs
  as permissive for select to authenticated
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')));

-- integration_sync_runs: integration_sync_runs_insert
drop policy if exists integration_sync_runs_insert on public.integration_sync_runs;
create policy integration_sync_runs_insert on public.integration_sync_runs
  as permissive for insert to public
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')));

-- integration_alerts: integration_alerts_access
drop policy if exists integration_alerts_access on public.integration_alerts;
create policy integration_alerts_access on public.integration_alerts
  as permissive for all to public
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')));

-- integration_field_mappings: integration_field_mappings_access
drop policy if exists integration_field_mappings_access on public.integration_field_mappings;
create policy integration_field_mappings_access on public.integration_field_mappings
  as permissive for all to public
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'integrations.write')));

-- organizations: organizations_update
drop policy if exists organizations_update on public.organizations;
create policy organizations_update on public.organizations
  as permissive for update to public
  using (has_permission(id, 'organization.write'))
  with check (has_permission(id, 'organization.write'));

-- payment_evidences: payment_evidences_access
drop policy if exists payment_evidences_access on public.payment_evidences;
create policy payment_evidences_access on public.payment_evidences
  as permissive for all to public
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')));

-- payment_matches: payment_matches_access
drop policy if exists payment_matches_access on public.payment_matches;
create policy payment_matches_access on public.payment_matches
  as permissive for all to public
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')));

-- payment_transactions: payment_transactions_access
drop policy if exists payment_transactions_access on public.payment_transactions;
create policy payment_transactions_access on public.payment_transactions
  as permissive for all to public
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')));

-- payment_exceptions: payment_exceptions_access
drop policy if exists payment_exceptions_access on public.payment_exceptions;
create policy payment_exceptions_access on public.payment_exceptions
  as permissive for all to public
  using ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')))
  with check ((is_org_member(organization_id) AND has_permission(organization_id, 'payments.write')));

notify pgrst, 'reload schema';
