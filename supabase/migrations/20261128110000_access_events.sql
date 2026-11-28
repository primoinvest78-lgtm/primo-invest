-- Etapa 2a — Histórico de acessos (28/11/2026).
--
-- O registro interno de logins do Supabase (auth.audit_log_entries) está
-- vazio neste projeto, então a PRIMO INVEST passa a guardar o próprio
-- histórico: entrada, saída, falha de senha, recuperação de senha e
-- entrada por link — de quem, quando, por qual meio, navegador e endereço.
--
-- Regras:
--   * a tabela não tem política de acesso direto: só as duas funções
--     abaixo leem ou gravam (SECURITY DEFINER);
--   * ninguém edita nem apaga (imutável);
--   * evento de sucesso só é gravado para a PRÓPRIA pessoa logada
--     (auth.uid()); o e-mail vem de auth.users, nunca do navegador;
--   * falha de senha é gravada sem usuário (não revela se a conta existe),
--     com o e-mail digitado e limite de 20 por e-mail a cada 10 minutos;
--   * endereço (IP) e navegador são informados pelo servidor do app a
--     partir do cabeçalho da requisição — numa chamada direta à função,
--     podem ser forjados; por isso servem para investigação, não como prova;
--   * leitura: Administrador, Gestor e Compliance.

create table if not exists public.access_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid,
  email text check (email is null or char_length(email) <= 254),
  event text not null check (event in ('login', 'logout', 'login_failed', 'password_recovery', 'link_login')),
  method text not null check (method in ('password', 'google', 'link', 'none')),
  ip_address text check (ip_address is null or char_length(ip_address) <= 64),
  user_agent text check (user_agent is null or char_length(user_agent) <= 400),
  created_at timestamptz not null default now()
);

create index if not exists access_events_created_idx on public.access_events (organization_id, created_at desc);
create index if not exists access_events_user_idx on public.access_events (user_id, created_at desc);
create index if not exists access_events_failed_email_idx on public.access_events (email, created_at desc) where event = 'login_failed';

alter table public.access_events enable row level security;
revoke all on public.access_events from anon, authenticated;

create or replace function public.access_events_block_changes()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  raise exception 'O histórico de acessos não pode ser alterado nem apagado.' using errcode = 'insufficient_privilege';
end;
$$;

drop trigger if exists trg_access_events_immutable on public.access_events;
create trigger trg_access_events_immutable
  before update or delete on public.access_events
  for each row execute function public.access_events_block_changes();

-- Gravação
create or replace function public.record_access_event(
  p_event text,
  p_method text,
  p_email text default null,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_org uuid;
  v_uid uuid := auth.uid();
  v_email text;
begin
  if p_event not in ('login', 'logout', 'login_failed', 'password_recovery', 'link_login') then
    raise exception 'Evento de acesso inválido.';
  end if;
  if p_method not in ('password', 'google', 'link', 'none') then
    raise exception 'Meio de acesso inválido.';
  end if;

  select id into v_org from public.organizations limit 1;
  if v_org is null then
    return;
  end if;

  if p_event = 'login_failed' then
    v_email := nullif(lower(btrim(left(coalesce(p_email, ''), 254))), '');
    if v_email is null then
      return;
    end if;
    -- Limite contra abuso: no máximo 20 falhas por e-mail a cada 10 minutos.
    if (select count(*) from public.access_events
          where event = 'login_failed' and email = v_email
            and created_at > now() - interval '10 minutes') >= 20 then
      return;
    end if;
    v_uid := null;
  else
    if v_uid is null then
      raise exception 'Evento de acesso sem sessão.';
    end if;
    select lower(u.email) into v_email from auth.users u where u.id = v_uid;
  end if;

  insert into public.access_events (organization_id, user_id, email, event, method, ip_address, user_agent)
  values (
    v_org, v_uid, v_email, p_event, p_method,
    nullif(btrim(left(coalesce(p_ip, ''), 64)), ''),
    nullif(btrim(left(coalesce(p_user_agent, ''), 400)), '')
  );
end;
$$;

revoke execute on function public.record_access_event(text, text, text, text, text) from public;
grant execute on function public.record_access_event(text, text, text, text, text) to anon, authenticated, service_role;

-- Leitura (Administrador, Gestor e Compliance)
create or replace function public.list_access_events(
  p_org_id uuid,
  p_user_id uuid default null,
  p_event text default null,
  p_limit integer default 200
)
returns table (
  id uuid,
  created_at timestamptz,
  user_id uuid,
  person_name text,
  person_kind text,
  email text,
  event text,
  method text,
  ip_address text,
  user_agent text
)
language sql
stable
security definer
set search_path to 'public'
as $$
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
    and public.has_org_role(p_org_id, array['admin', 'manager', 'compliance']::app_role[])
    and (p_user_id is null or e.user_id = p_user_id)
    and (p_event is null or e.event = p_event)
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 200), 1), 1000);
$$;

revoke execute on function public.list_access_events(uuid, uuid, text, integer) from public, anon;
grant execute on function public.list_access_events(uuid, uuid, text, integer) to authenticated, service_role;

notify pgrst, 'reload schema';
