-- Nomes da equipe visíveis entre colegas (28/11/2026).
--
-- Problema: profiles só tinha profiles_select_own (cada pessoa lê só o
-- próprio perfil). Toda tela que embute o nome de outra pessoa
-- (assessor responsável, "enviado por", "confirmado por", autor…)
-- recebia vazio.
--
-- Solução:
--   1. Quem é membro ATIVO de uma organização lê o perfil de qualquer
--      pessoa vinculada a essa mesma organização (inclusive vínculos
--      inativos/expirados, para registros antigos continuarem mostrando
--      quem fez). Clientes da Área do Cliente não são membros → nada muda
--      para eles. Outras organizações continuam invisíveis.
--   2. O E-MAIL continua protegido: a leitura direta da tabela fica
--      limitada às colunas id, full_name, avatar_url, is_active,
--      created_at, updated_at. E-mail de colegas só pela função
--      list_organization_members (admin/gerente). O próprio e-mail o app
--      lê do sistema de autenticação (auth.getUser).
--
-- Funções SECURITY DEFINER (handle_new_user, list_organization_members,
-- org_member_directory, portal_*) rodam como dono e não são afetadas.

-- 1. Ajudante: "eu (auth.uid) sou membro ativo de alguma organização à
--    qual p_user também está vinculado?" SECURITY DEFINER porque a regra
--    de organization_members não pode depender da regra de profiles.
create or replace function public.shares_org_with(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.user_id = p_user
      and public.is_org_member(m.organization_id)
  );
$$;

revoke execute on function public.shares_org_with(uuid) from public, anon;
grant execute on function public.shares_org_with(uuid) to authenticated, service_role;

drop policy if exists profiles_select_org_peers on public.profiles;
create policy profiles_select_org_peers on public.profiles
  for select to authenticated
  using (public.shares_org_with(id));

-- 2. E-mail protegido: SELECT só nas colunas sem dado de contato.
revoke select on public.profiles from authenticated;
grant select (id, full_name, avatar_url, is_active, created_at, updated_at)
  on public.profiles to authenticated;

notify pgrst, 'reload schema';
