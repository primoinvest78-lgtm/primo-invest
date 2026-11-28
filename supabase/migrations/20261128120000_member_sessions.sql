-- Etapa 2b — Sessões ativas (28/11/2026).
--
-- O Supabase guarda cada aparelho conectado em auth.sessions (com o
-- navegador, o IP e a última renovação). Apagar a sessão apaga junto o
-- token de renovação (ON DELETE CASCADE em auth.refresh_tokens): o
-- aparelho não consegue mais renovar o acesso e sai em até ~1 hora,
-- quando vence a autorização que já estava com ele.
--
--   * list_member_sessions   — Administrador e Gestor veem as sessões da
--                              equipe e dos clientes da Área do Cliente;
--   * revoke_member_sessions — só o Administrador encerra: uma sessão ou
--                              todas de uma pessoa. Nunca a própria sessão
--                              em uso (para isso existe o botão Sair).
--                              Cada encerramento entra na auditoria.

create or replace function public.list_member_sessions(p_org_id uuid)
returns table (
  session_id uuid,
  user_id uuid,
  person_name text,
  person_kind text,
  member_status text,
  created_at timestamptz,
  last_activity timestamptz,
  user_agent text,
  ip_address text,
  is_current boolean
)
language sql
stable
security definer
set search_path to 'public'
as $$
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
  where public.has_org_role(p_org_id, array['admin', 'manager']::app_role[])
  order by 4, 3, 7 desc;
$$;

revoke execute on function public.list_member_sessions(uuid) from public, anon;
grant execute on function public.list_member_sessions(uuid) to authenticated, service_role;

create or replace function public.revoke_member_sessions(
  p_org_id uuid,
  p_user_id uuid,
  p_session_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_current uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_removed jsonb;
  v_count integer;
begin
  if not public.has_org_role(p_org_id, array['admin']::app_role[]) then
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
$$;

revoke execute on function public.revoke_member_sessions(uuid, uuid, uuid) from public, anon;
grant execute on function public.revoke_member_sessions(uuid, uuid, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
