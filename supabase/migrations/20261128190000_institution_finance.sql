-- Etapa 4a — Financeiro da Primo Invest: contas, categorias e lançamentos
-- (28/11/2026).
--
-- O dinheiro DA INSTITUIÇÃO, em tabelas próprias, sem nenhuma mistura com
-- o dinheiro dos clientes (Patrimônio e Pagamentos continuam sendo o lado
-- do cliente). Um lançamento pode CITAR um cliente ou uma operação de carta
-- como origem (client_id / contract_id, só referência, sem chave
-- estrangeira — evita ambiguidade nas consultas que juntam tabelas), mas
-- nunca mexe em conta ou parcela de cliente.
--
-- Acesso pela matriz de permissões (decisão do usuário: Administrador,
-- Gestor e Financeiro):
--   finance.read  — Ver o financeiro da Primo Invest
--   finance.write — Lançar e dar baixa no financeiro
--
-- Nada é apagado: não há DELETE. Lançamento baixado ou cancelado não muda
-- mais; o caminho para desfazer uma baixa é CANCELAR com motivo (estorno).
-- Tudo vai para a auditoria.

-- 1. Permissões
insert into public.permissions (code, name, description, enforced, sort_order) values
  ('finance.read', 'Ver o financeiro da Primo Invest', 'Abrir o Financeiro: painel, lançamentos, contas, categorias e comprovantes.', true, 12),
  ('finance.write', 'Lançar e dar baixa no financeiro', 'Criar e editar lançamentos previstos, dar baixa, cancelar com motivo e cuidar de contas e categorias.', true, 13)
on conflict (code) do update set enforced = true, name = excluded.name, description = excluded.description, sort_order = excluded.sort_order;

insert into public.role_permissions (organization_id, role, permission_id)
select o.id, v.role::app_role, p.id
from public.organizations o
cross join (values ('admin'), ('manager'), ('finance')) as v(role)
join public.permissions p on p.code in ('finance.read', 'finance.write')
on conflict do nothing;

-- 2. Contas da instituição
create table if not exists public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind text not null default 'bank' check (kind in ('bank', 'cash', 'investment')),
  bank_name text check (bank_name is null or char_length(bank_name) <= 120),
  opening_balance numeric(16, 2) not null default 0,
  opening_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  is_active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists finance_accounts_name_key on public.finance_accounts (organization_id, lower(name));

-- 3. Categorias
create table if not exists public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  is_active boolean not null default true,
  suggested boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);
create unique index if not exists finance_categories_name_key on public.finance_categories (organization_id, kind, lower(name));

-- Lista inicial SUGERIDA (decisão do usuário) — editável pela tela.
insert into public.finance_categories (organization_id, kind, name, suggested, sort_order)
select o.id, v.kind, v.name, true, v.ord
from public.organizations o
cross join (values
  ('income', 'Venda de cartas e cotas', 1),
  ('income', 'Serviços', 2),
  ('income', 'Rendimentos de aplicações', 3),
  ('income', 'Outras receitas', 9),
  ('expense', 'Pessoal', 1),
  ('expense', 'Comissões', 2),
  ('expense', 'Aluguel', 3),
  ('expense', 'Tecnologia', 4),
  ('expense', 'Marketing', 5),
  ('expense', 'Impostos e taxas', 6),
  ('expense', 'Jurídico e contábil', 7),
  ('expense', 'Tarifas bancárias', 8),
  ('expense', 'Outras despesas', 9)
) as v(kind, name, ord)
on conflict do nothing;

-- 4. Lançamentos (a pagar e a receber)
create table if not exists public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  category_id uuid not null references public.finance_categories(id),
  account_id uuid references public.finance_accounts(id),
  amount numeric(16, 2) not null check (amount > 0),
  due_date date not null,
  status text not null default 'planned' check (status in ('planned', 'settled', 'cancelled')),
  settled_on date,
  settled_amount numeric(16, 2) check (settled_amount is null or settled_amount > 0),
  counterparty text check (counterparty is null or char_length(counterparty) <= 160),
  client_id uuid,
  contract_id uuid,
  document_id uuid,
  recurrence_group_id uuid,
  recurrence_index integer,
  notes text check (notes is null or char_length(notes) <= 2000),
  cancel_reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_entries_settlement_check check (
    (status = 'settled' and settled_on is not null and settled_amount is not null and account_id is not null)
    or (status <> 'settled')
  ),
  constraint finance_entries_cancel_check check (
    status <> 'cancelled' or char_length(btrim(coalesce(cancel_reason, ''))) >= 10
  )
);
create index if not exists finance_entries_due_idx on public.finance_entries (organization_id, due_date);
create index if not exists finance_entries_status_idx on public.finance_entries (organization_id, status);

-- Regras de mudança: categoria do mesmo tipo; baixado/cancelado não muda
-- (exceto observações; e baixado → cancelado = estorno, com motivo).
create or replace function public.finance_entries_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_cat_kind text;
begin
  select kind into v_cat_kind from public.finance_categories where id = new.category_id and organization_id = new.organization_id;
  if v_cat_kind is null or v_cat_kind <> new.kind then
    raise exception 'A categoria precisa ser de %.', case when new.kind = 'income' then 'receita' else 'despesa' end;
  end if;
  if new.account_id is not null and not exists (
    select 1 from public.finance_accounts where id = new.account_id and organization_id = new.organization_id) then
    raise exception 'Conta não encontrada.';
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'cancelled' then
      if (to_jsonb(new) - 'notes' - 'updated_at') <> (to_jsonb(old) - 'notes' - 'updated_at') then
        raise exception 'Lançamento cancelado não pode ser alterado.';
      end if;
    elsif old.status = 'settled' then
      if new.status = 'cancelled' then
        -- estorno: só muda status e motivo
        if (to_jsonb(new) - 'status' - 'cancel_reason' - 'notes' - 'updated_at')
           <> (to_jsonb(old) - 'status' - 'cancel_reason' - 'notes' - 'updated_at') then
          raise exception 'No estorno, só a situação e o motivo mudam.';
        end if;
      elsif (to_jsonb(new) - 'notes' - 'updated_at') <> (to_jsonb(old) - 'notes' - 'updated_at') then
        raise exception 'Lançamento já baixado não pode ser alterado. Para desfazer, cancele com motivo (estorno) e lance de novo.';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_finance_entries_guard on public.finance_entries;
create trigger trg_finance_entries_guard
  before insert or update on public.finance_entries
  for each row execute function public.finance_entries_guard();

-- 5. Acesso (matriz). Sem DELETE em nenhuma das três tabelas.
alter table public.finance_accounts enable row level security;
alter table public.finance_categories enable row level security;
alter table public.finance_entries enable row level security;

do $$
declare t text;
begin
  foreach t in array array['finance_accounts', 'finance_categories', 'finance_entries'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s', t);
    execute format('create policy %1$s_read on public.%1$s for select to authenticated using (has_permission(organization_id, ''finance.read''))', t);
    execute format('drop policy if exists %1$s_insert on public.%1$s', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (has_permission(organization_id, ''finance.write''))', t);
    execute format('drop policy if exists %1$s_update on public.%1$s', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (has_permission(organization_id, ''finance.write'')) with check (has_permission(organization_id, ''finance.write''))', t);
    execute format('revoke all on public.%1$s from anon', t);
    execute format('revoke delete, truncate on public.%1$s from authenticated', t);
    execute format('grant select, insert, update on public.%1$s to authenticated', t);
    execute format('drop trigger if exists trg_audit_%1$s on public.%1$s', t);
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$s for each row execute function write_audit_log()', t);
  end loop;
end $$;

-- 6. Comprovantes: documentos da categoria 'financeiro_instituicao' e os
--    arquivos da pasta <org>/financeiro/ só para quem vê o financeiro.
drop policy if exists documents_institution_finance_only on public.documents;
create policy documents_institution_finance_only on public.documents
  as restrictive for all to authenticated
  using (category is distinct from 'financeiro_instituicao' or has_permission(organization_id, 'finance.read'))
  with check (category is distinct from 'financeiro_instituicao' or has_permission(organization_id, 'finance.write'));

drop policy if exists documents_bucket_institution_finance_only on storage.objects;
create policy documents_bucket_institution_finance_only on storage.objects
  as restrictive for all to authenticated
  using (
    bucket_id <> 'documents'
    or (storage.foldername(name))[2] is distinct from 'financeiro'
    or has_permission(((storage.foldername(name))[1])::uuid, 'finance.read')
  )
  with check (
    bucket_id <> 'documents'
    or (storage.foldername(name))[2] is distinct from 'financeiro'
    or has_permission(((storage.foldername(name))[1])::uuid, 'finance.write')
  );

notify pgrst, 'reload schema';
