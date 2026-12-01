-- Nome de exibição editável (01/12/2026).
--
-- Problema: profiles.full_name é copiado do cadastro do Google no
-- primeiro acesso (handle_new_user) e não havia como trocá-lo — a
-- saudação do Dashboard mostrava o nome da conta Gmail ("Axioma").
--
-- Solução (sem tabela nova):
--   1. set_my_name: cada pessoa troca o PRÓPRIO nome.
--   2. admin_set_member_name: o Administrador troca o nome de alguém
--      da equipe da mesma organização.
-- Nome: 2 a 80 caracteres depois de tirar espaços das pontas; espaços
-- repetidos viram um só.

create or replace function public.set_my_name(p_name text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if auth.uid() is null then
    raise exception 'not authorized';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    return 'invalid_name';
  end if;

  update public.profiles
     set full_name = v_name, updated_at = now()
   where id = auth.uid();
  if not found then
    return 'not_found';
  end if;
  return 'updated';
end;
$$;

revoke execute on function public.set_my_name(text) from public, anon;
grant execute on function public.set_my_name(text) to authenticated;

create or replace function public.admin_set_member_name(
  p_org_id uuid,
  p_member_id uuid,
  p_name text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_name text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if not has_org_role(p_org_id, array['admin']::app_role[]) then
    raise exception 'not authorized';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    return 'invalid_name';
  end if;

  select user_id into v_user
    from public.organization_members
   where id = p_member_id and organization_id = p_org_id;
  if v_user is null then
    return 'not_found';
  end if;

  update public.profiles
     set full_name = v_name, updated_at = now()
   where id = v_user;
  return 'updated';
end;
$$;

revoke execute on function public.admin_set_member_name(uuid, uuid, text) from public, anon;
grant execute on function public.admin_set_member_name(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';
