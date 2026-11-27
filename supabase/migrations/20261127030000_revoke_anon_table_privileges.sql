-- Visitante sem login (role anon) não tem acesso direto a nenhuma tabela (27/11/2026).
--
-- 42 tabelas criadas nas fases recentes receberam do padrão do Supabase todos os
-- privilégios para anon (inclusive TRUNCATE, que o RLS não cobre). O RLS já barrava a
-- leitura, mas essa era a única camada; as tabelas mais antigas já negavam na própria
-- tabela. Nenhuma parte pública do sistema lê tabelas: login usa o Auth, a Central de
-- Ajuda lê arquivos e o link de agenda usa a função consume_calendar_feed (mantida).
-- Também impede que tabelas futuras nasçam com esse acesso.

do $$
declare
  r record;
begin
  for r in
    select c.relname, c.relkind
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
  loop
    execute format('revoke all on public.%I from anon', r.relname);
  end loop;
end $$;

alter default privileges for role postgres in schema public revoke all on tables from anon;

notify pgrst, 'reload schema';
