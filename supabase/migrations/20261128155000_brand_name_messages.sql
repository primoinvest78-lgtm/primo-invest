-- Nome da instituição nas mensagens do banco: "PRIMO INVEST" -> "Primo Invest"
-- (pedido do usuário, 28/11/2026). Só o texto das mensagens muda; as
-- funções foram geradas a partir das definições em produção.

-- consortium_draw_rules_block_own_draw
CREATE OR REPLACE FUNCTION public.consortium_draw_rules_block_own_draw()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.source = 'OWN_DRAW' then
    raise exception 'Sorteio próprio desativado: a Primo Invest não é administradora. Use a Loteria Federal ou outra fonte regulada informada pela administradora.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$function$;

-- reset_member_mfa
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
    raise exception 'Pessoa não encontrada na equipe da Primo Invest.';
  end if;

  delete from auth.mfa_factors where user_id = p_user_id;
  get diagnostics v_count = row_count;

  insert into public.audit_logs (organization_id, user_id, action, table_name, record_id, old_data, new_data)
  values (p_org_id, auth.uid(), 'DELETE', 'auth_mfa_factors', p_user_id,
          jsonb_build_object('pessoa', p_user_id, 'aplicativos_removidos', v_count), null);
  return v_count;
end;
$function$;

-- revoke_member_sessions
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

  -- Só pessoas ligadas à Primo Invest (equipe ou Área do Cliente).
  if not exists (select 1 from public.organization_members where organization_id = p_org_id and user_id = p_user_id)
     and not exists (select 1 from public.client_portal_access where organization_id = p_org_id and user_id = p_user_id) then
    raise exception 'Pessoa não encontrada na Primo Invest.';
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

-- set_role_permission
CREATE OR REPLACE FUNCTION public.set_role_permission(p_org_id uuid, p_role app_role, p_permission_code text, p_granted boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    raise exception 'O Administrador não pode perder esta permissão: a Primo Invest ficaria sem ninguém para gerir a equipe.';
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
$function$;

notify pgrst, 'reload schema';
