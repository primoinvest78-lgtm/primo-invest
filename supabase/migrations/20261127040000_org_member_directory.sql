-- Diretório de nomes da equipe (27/11/2026).
--
-- profiles só permite ler o PRÓPRIO perfil (profiles_select_own). Por isso
-- qualquer tela que embute o nome de outra pessoa (responsável, assessor…)
-- recebe vazio. Esta função devolve SÓ o nome dos membros ativos da mesma
-- organização de quem pergunta — sem e-mail, sem foto, sem outros dados.

create or replace function public.org_member_directory(p_org_id uuid)
returns table (user_id uuid, full_name text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.id, coalesce(nullif(btrim(p.full_name), ''), 'Sem nome')
  from public.organization_members m
  join public.profiles p on p.id = m.user_id
  where m.organization_id = p_org_id
    and m.status = 'active'
    and (m.access_expires_at is null or m.access_expires_at > now())
    and public.is_org_member(p_org_id)
  order by 2;
$$;

revoke execute on function public.org_member_directory(uuid) from public, anon;
grant execute on function public.org_member_directory(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
