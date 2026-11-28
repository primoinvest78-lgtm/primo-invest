-- Etapa 2c — Verificação em duas etapas (28/11/2026).
--
-- Código de 6 dígitos por aplicativo autenticador (TOTP, do próprio
-- Supabase Auth). A sessão que passou pelo código fica com nível "aal2".
--
-- Regra única, aplicada NO BANCO (vale também para acesso direto à API):
-- is_org_member() e has_org_role() — base de todas as regras de acesso —
-- passam a exigir public.mfa_satisfied():
--   * sessão aal2 → ok;
--   * quem já cadastrou o aplicativo precisa estar em aal2;
--   * quem tem um perfil marcado como obrigatório (security_settings)
--     precisa estar em aal2, mesmo sem ter cadastrado (vai cadastrar);
--   * os demais seguem como hoje.
--
-- SEGURANÇA DA ENTREGA: a lista de perfis obrigatórios nasce VAZIA. Com
-- ela vazia e ninguém com aplicativo cadastrado (hoje), nada muda para
-- ninguém. O Administrador liga a exigência pela tela depois de cadastrar
-- o próprio aplicativo (set_mfa_requirement exige isso), para ninguém
-- ficar trancado do lado de fora.

-- 1. Configuração da instituição
create table if not exists public.security_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  mfa_required_roles app_role[] not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.security_settings (organization_id)
select id from public.organizations
on conflict (organization_id) do nothing;

alter table public.security_settings enable row level security;
revoke all on public.security_settings from anon, authenticated;

-- 2. A regra
create or replace function public.mfa_satisfied()
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return true; -- sem sessão: as demais regras já negam
  end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2' then
    return true;
  end if;
  if exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then
    return false;
  end if;
  if exists (
    select 1
    from public.organization_members om
    join public.security_settings ss on ss.organization_id = om.organization_id
    where om.user_id = v_uid
      and om.status = 'active'
      and om.role = any(ss.mfa_required_roles)
  ) then
    return false;
  end if;
  return true;
end;
$$;

revoke execute on function public.mfa_satisfied() from public, anon;
grant execute on function public.mfa_satisfied() to authenticated, service_role;

create or replace function public.is_org_member(p_org_id uuid)
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members om
    where om.organization_id = p_org_id
      and om.user_id = auth.uid()
      and om.status = 'active'
      and (om.access_expires_at is null or om.access_expires_at > now())
  ) and public.mfa_satisfied();
$$;

create or replace function public.has_org_role(p_org_id uuid, p_roles app_role[])
returns boolean
language sql
stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members om
    where om.organization_id = p_org_id
      and om.user_id = auth.uid()
      and om.status = 'active'
      and om.role = any(p_roles)
      and (om.access_expires_at is null or om.access_expires_at > now())
  ) and public.mfa_satisfied();
$$;

-- A própria linha de vínculo continua legível sem o código: o app precisa
-- dela para saber para onde mandar a pessoa (tela de verificação).
drop policy if exists organization_members_select_own on public.organization_members;
create policy organization_members_select_own on public.organization_members
  for select to authenticated
  using (user_id = auth.uid());

-- 3. Situação da própria pessoa (o app consulta a cada página)
create or replace function public.my_mfa_status()
returns table (needs_verification boolean, has_verified_factor boolean, required_by_role boolean, aal text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select not public.mfa_satisfied(),
         exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'),
         exists (
           select 1 from public.organization_members om
           join public.security_settings ss on ss.organization_id = om.organization_id
           where om.user_id = auth.uid() and om.status = 'active' and om.role = any(ss.mfa_required_roles)
         ),
         coalesce(auth.jwt() ->> 'aal', 'aal1');
$$;

revoke execute on function public.my_mfa_status() from public, anon;
grant execute on function public.my_mfa_status() to authenticated, service_role;

-- 4. Administração
create or replace function public.get_security_settings(p_org_id uuid)
returns table (mfa_required_roles app_role[], updated_at timestamptz, updated_by_name text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select ss.mfa_required_roles, ss.updated_at, nullif(btrim(p.full_name), '')
  from public.security_settings ss
  left join public.profiles p on p.id = ss.updated_by
  where ss.organization_id = p_org_id
    and public.has_org_role(p_org_id, array['admin', 'manager']::app_role[]);
$$;

revoke execute on function public.get_security_settings(uuid) from public, anon;
grant execute on function public.get_security_settings(uuid) to authenticated, service_role;

create or replace function public.set_mfa_requirement(p_org_id uuid, p_required boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_old app_role[];
  v_new app_role[] := case when p_required then array['admin', 'manager']::app_role[] else '{}'::app_role[] end;
begin
  if not public.has_org_role(p_org_id, array['admin']::app_role[]) then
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
$$;

revoke execute on function public.set_mfa_requirement(uuid, boolean) from public, anon;
grant execute on function public.set_mfa_requirement(uuid, boolean) to authenticated, service_role;

create or replace function public.member_mfa_status(p_org_id uuid)
returns table (user_id uuid, has_verified_factor boolean, verified_since timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $$
  select om.user_id,
         exists (select 1 from auth.mfa_factors f where f.user_id = om.user_id and f.status = 'verified'),
         (select min(f.created_at) from auth.mfa_factors f where f.user_id = om.user_id and f.status = 'verified')
  from public.organization_members om
  where om.organization_id = p_org_id
    and public.has_org_role(p_org_id, array['admin', 'manager']::app_role[]);
$$;

revoke execute on function public.member_mfa_status(uuid) from public, anon;
grant execute on function public.member_mfa_status(uuid) to authenticated, service_role;

-- Quem perdeu o celular: um Administrador zera o aplicativo da pessoa.
-- Nunca o próprio (evita alguém com a senha roubada desligar a proteção).
create or replace function public.reset_member_mfa(p_org_id uuid, p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count integer;
begin
  if not public.has_org_role(p_org_id, array['admin']::app_role[]) then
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
$$;

revoke execute on function public.reset_member_mfa(uuid, uuid) from public, anon;
grant execute on function public.reset_member_mfa(uuid, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
