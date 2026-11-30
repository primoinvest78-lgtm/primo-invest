-- Gestão Financeira — Fase 1: estrutura (30/11/2026).
--
-- Evolui o Financeiro da Etapa 4 sem apagar nada:
--   1. Centros de custo (áreas da empresa) e divisão de um lançamento entre
--      áreas (por percentual — a soma é sempre 100%, então o valor dividido
--      bate com o total mesmo que o valor do lançamento mude).
--   2. Lançamento ganha: data de competência, tipo da despesa (fixa,
--      variável, extraordinária, compra de bens) e forma de pagamento.
--      Categorias ganham um "tipo sugerido" que preenche o tipo sozinho.
--   3. MOVIMENTAÇÕES: cada pagamento/recebimento (inteiro ou parcial) e cada
--      transferência entre contas próprias vira uma linha. O saldo e tudo o
--      que é "realizado" passam a vir só daqui. O lançamento vira "pago"
--      sozinho quando os pagamentos cobrem o valor (ou quando um pagamento
--      é marcado como quitação — juros, multa ou desconto).
--      Transferência = saída numa conta + entrada na outra: mexe no saldo
--      das contas, nunca no resultado.
--   4. As baixas que já existem viram movimentações equivalentes (mesma
--      conta, data e valor), e os estornos antigos viram movimentações
--      estornadas — o histórico fica igual.
--
-- Regras mantidas: nada é apagado (sem DELETE em lançamentos e
-- movimentações), desfazer = estornar com motivo, tudo na auditoria,
-- acesso pela matriz (finance.read / finance.write).
--
-- Reversão (se for preciso voltar atrás): as colunas novas aceitam nulo e
-- as colunas antigas (status, settled_on, settled_amount, account_id)
-- continuam sendo preenchidas pelo banco, então o código anterior segue
-- lendo os lançamentos corretamente.

-- ────────────────────────────────────────────────────────────────────
-- 1. Centros de custo
-- ────────────────────────────────────────────────────────────────────
create table if not exists public.finance_cost_centers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  is_active boolean not null default true,
  suggested boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);
create unique index if not exists finance_cost_centers_name_key on public.finance_cost_centers (organization_id, lower(name));

insert into public.finance_cost_centers (organization_id, name, suggested, sort_order)
select o.id, v.name, true, v.ord
from public.organizations o
cross join (values
  ('Administração', 1), ('Comercial', 2), ('Marketing', 3), ('Tecnologia', 4), ('Operações', 5),
  ('Gestão', 6), ('Infraestrutura', 7), ('Financeiro', 8), ('Outros', 9)
) as v(name, ord)
on conflict do nothing;

-- ────────────────────────────────────────────────────────────────────
-- 2. Categorias: tipo sugerido + categorias novas sugeridas (editáveis)
-- ────────────────────────────────────────────────────────────────────
alter table public.finance_categories
  add column if not exists default_nature text
  check (default_nature is null or default_nature in ('fixed', 'variable', 'extraordinary', 'asset'));

insert into public.finance_categories (organization_id, kind, name, suggested, sort_order)
select o.id, v.kind, v.name, true, v.ord
from public.organizations o
cross join (values
  ('income', 'Comissões', 4),
  ('income', 'Receitas comerciais', 5),
  ('income', 'Receitas de operações de consórcio', 6),
  ('income', 'Receitas financeiras', 7),
  ('expense', 'Serviços profissionais', 10),
  ('expense', 'Despesas administrativas', 11),
  ('expense', 'Comercial e vendas', 12),
  ('expense', 'Viagens e deslocamentos', 13),
  ('expense', 'Equipamentos e mobiliário', 14)
) as v(kind, name, ord)
on conflict do nothing;

-- Tipo sugerido só nas categorias sugeridas que ainda não têm tipo
-- (quem já ajustou à mão não é sobrescrito).
update public.finance_categories c
   set default_nature = v.nature
  from (values
    ('Pessoal', 'fixed'), ('Aluguel', 'fixed'), ('Tecnologia', 'fixed'), ('Jurídico e contábil', 'fixed'),
    ('Despesas administrativas', 'fixed'), ('Serviços profissionais', 'fixed'),
    ('Comissões', 'variable'), ('Marketing', 'variable'), ('Impostos e taxas', 'variable'),
    ('Tarifas bancárias', 'variable'), ('Comercial e vendas', 'variable'), ('Viagens e deslocamentos', 'variable'),
    ('Equipamentos e mobiliário', 'asset')
  ) as v(name, nature)
 where c.kind = 'expense' and c.suggested and c.default_nature is null and lower(c.name) = lower(v.name);

-- ────────────────────────────────────────────────────────────────────
-- 3. Lançamentos: competência, tipo da despesa, forma de pagamento
-- ────────────────────────────────────────────────────────────────────
alter table public.finance_entries add column if not exists competence_date date;
alter table public.finance_entries add column if not exists nature text
  check (nature is null or nature in ('fixed', 'variable', 'extraordinary', 'asset'));
alter table public.finance_entries add column if not exists payment_method text
  check (payment_method is null or payment_method in ('pix', 'boleto', 'transferencia', 'cartao_credito', 'cartao_debito', 'dinheiro', 'debito_automatico', 'outro'));

-- Preenchimento dos lançamentos existentes: competência = vencimento (o
-- que já era usado como aproximação) e tipo = tipo sugerido da categoria.
-- A trava de lançamento baixado é desligada só durante este preenchimento.
alter table public.finance_entries disable trigger trg_finance_entries_guard;
update public.finance_entries set competence_date = due_date where competence_date is null;
update public.finance_entries e
   set nature = c.default_nature
  from public.finance_categories c
 where c.id = e.category_id and e.kind = 'expense' and e.nature is null and c.default_nature is not null;
alter table public.finance_entries enable trigger trg_finance_entries_guard;

create index if not exists finance_entries_competence_idx on public.finance_entries (organization_id, competence_date);

-- ────────────────────────────────────────────────────────────────────
-- 4. Divisão por centro de custo (percentual; soma = 100)
-- ────────────────────────────────────────────────────────────────────
create table if not exists public.finance_entry_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  entry_id uuid not null references public.finance_entries(id) on delete restrict,
  cost_center_id uuid not null references public.finance_cost_centers(id) on delete restrict,
  share numeric(9, 6) not null check (share > 0 and share <= 100),
  created_at timestamptz not null default now(),
  unique (entry_id, cost_center_id)
);
create index if not exists finance_entry_allocations_entry_idx on public.finance_entry_allocations (entry_id);

-- ────────────────────────────────────────────────────────────────────
-- 5. Movimentações (pagamentos, recebimentos e transferências)
-- ────────────────────────────────────────────────────────────────────
create table if not exists public.finance_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null check (kind in ('payment', 'transfer')),
  entry_id uuid references public.finance_entries(id) on delete restrict,
  transfer_group_id uuid,
  account_id uuid not null references public.finance_accounts(id) on delete restrict,
  direction text not null check (direction in ('in', 'out')),
  amount numeric(16, 2) not null check (amount > 0),
  moved_on date not null,
  settles_entry boolean not null default false,
  method text check (method is null or method in ('pix', 'boleto', 'transferencia', 'cartao_credito', 'cartao_debito', 'dinheiro', 'debito_automatico', 'outro')),
  status text not null default 'active' check (status in ('active', 'reversed')),
  reverse_reason text,
  reversed_at timestamptz,
  reversed_by uuid,
  document_id uuid,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint finance_movements_shape_check check (
    (kind = 'payment' and entry_id is not null and transfer_group_id is null)
    or (kind = 'transfer' and entry_id is null and transfer_group_id is not null and not settles_entry)
  ),
  constraint finance_movements_reverse_check check (
    status = 'active' or char_length(btrim(coalesce(reverse_reason, ''))) >= 10
  )
);
create index if not exists finance_movements_entry_idx on public.finance_movements (entry_id);
create index if not exists finance_movements_account_idx on public.finance_movements (organization_id, account_id, moved_on);
create index if not exists finance_movements_transfer_idx on public.finance_movements (transfer_group_id);

-- 5a. Baixas existentes → movimentações (antes de ligar as travas).
insert into public.finance_movements
  (organization_id, kind, entry_id, account_id, direction, amount, moved_on, settles_entry, status, document_id, created_by, created_at)
select e.organization_id, 'payment', e.id, e.account_id,
       case when e.kind = 'income' then 'in' else 'out' end,
       e.settled_amount, e.settled_on, true, 'active', e.document_id, e.created_by, e.updated_at
  from public.finance_entries e
 where e.status = 'settled' and e.settled_on is not null and e.settled_amount is not null and e.account_id is not null
   and not exists (select 1 from public.finance_movements m where m.entry_id = e.id);

-- Estornos antigos (baixado → cancelado): a baixa vira movimentação estornada.
insert into public.finance_movements
  (organization_id, kind, entry_id, account_id, direction, amount, moved_on, settles_entry, status,
   reverse_reason, reversed_at, document_id, created_by, created_at)
select e.organization_id, 'payment', e.id, e.account_id,
       case when e.kind = 'income' then 'in' else 'out' end,
       e.settled_amount, e.settled_on, true, 'reversed',
       left('Estorno: ' || coalesce(nullif(btrim(e.cancel_reason), ''), 'lançamento cancelado'), 500), e.updated_at,
       e.document_id, e.created_by, e.created_at
  from public.finance_entries e
 where e.status = 'cancelled' and e.settled_on is not null and e.settled_amount is not null and e.account_id is not null
   and not exists (select 1 from public.finance_movements m where m.entry_id = e.id);

-- ────────────────────────────────────────────────────────────────────
-- 6. Travas
-- ────────────────────────────────────────────────────────────────────

-- "primo.finance_sync" = 'on' só dentro das funções do próprio banco
-- (sincronização do lançamento com os pagamentos e estorno de
-- transferência). A tela nunca liga essa chave.
create or replace function public.finance_sync_active()
returns boolean
language sql
stable
as $$
  select coalesce(current_setting('primo.finance_sync', true), '') = 'on';
$$;

-- 6a. Lançamentos
create or replace function public.finance_entries_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_cat_kind text;
  v_paid numeric;
  v_class_fields text[] := array['description', 'category_id', 'nature', 'competence_date', 'payment_method',
                                 'counterparty', 'notes', 'document_id', 'updated_at'];
begin
  select kind into v_cat_kind from public.finance_categories where id = new.category_id and organization_id = new.organization_id;
  if v_cat_kind is null or v_cat_kind <> new.kind then
    raise exception 'A categoria precisa ser de %.', case when new.kind = 'income' then 'receita' else 'despesa' end;
  end if;
  if new.account_id is not null and not exists (
    select 1 from public.finance_accounts where id = new.account_id and organization_id = new.organization_id) then
    raise exception 'Conta não encontrada.';
  end if;
  if new.nature is not null and new.kind <> 'expense' then
    raise exception 'O tipo (fixa, variável, extraordinária, compra de bens) só vale para despesas.';
  end if;
  if new.competence_date is null then
    new.competence_date := new.due_date;
  end if;

  if public.finance_sync_active() then
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'planned' or new.settled_on is not null or new.settled_amount is not null then
      raise exception 'O lançamento nasce em aberto. Para lançar já pago, registre o pagamento logo depois.';
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE feito pela tela
  if new.kind <> old.kind or new.organization_id <> old.organization_id then
    raise exception 'Não é possível trocar receita por despesa. Cancele e lance de novo.';
  end if;
  if new.settled_on is distinct from old.settled_on or new.settled_amount is distinct from old.settled_amount then
    raise exception 'A baixa é feita pelo botão "Registrar pagamento".';
  end if;

  if old.status = 'cancelled' then
    if (to_jsonb(new) - 'notes' - 'document_id' - 'updated_at') <> (to_jsonb(old) - 'notes' - 'document_id' - 'updated_at') then
      raise exception 'Lançamento cancelado não pode ser alterado.';
    end if;
  elsif old.status = 'settled' then
    if new.status <> 'settled' then
      raise exception 'Lançamento pago: para desfazer, estorne o pagamento (com motivo).';
    end if;
    if (to_jsonb(new) - v_class_fields) <> (to_jsonb(old) - v_class_fields) then
      raise exception 'Lançamento pago: só descrição, classificação, observações e comprovante mudam. Valor, datas e conta: estorne o pagamento e registre de novo.';
    end if;
  else -- em aberto
    if new.status = 'settled' then
      raise exception 'A baixa é feita pelo botão "Registrar pagamento".';
    end if;
    select coalesce(sum(amount), 0) into v_paid
      from public.finance_movements where entry_id = old.id and status = 'active';
    if new.status = 'cancelled' and v_paid > 0 then
      raise exception 'Há pagamentos registrados neste lançamento. Estorne-os antes de cancelar.';
    end if;
    if new.amount < v_paid then
      raise exception 'O valor não pode ficar menor que o já pago (R$ %).', replace(to_char(v_paid, 'FM999999999990.00'), '.', ',');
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

-- 6b. Sincroniza a situação do lançamento com os pagamentos ativos.
create or replace function public.finance_sync_entry(p_entry_id uuid)
returns void
language plpgsql
set search_path to 'public'
as $$
declare
  v_entry record;
  v_paid numeric;
  v_settles boolean;
  v_last record;
  v_done boolean;
begin
  select id, amount, status into v_entry from public.finance_entries where id = p_entry_id for update;
  if v_entry.id is null or v_entry.status = 'cancelled' then
    return;
  end if;
  select coalesce(sum(amount), 0), coalesce(bool_or(settles_entry), false)
    into v_paid, v_settles
    from public.finance_movements where entry_id = p_entry_id and status = 'active';
  select moved_on, account_id into v_last
    from public.finance_movements where entry_id = p_entry_id and status = 'active'
   order by moved_on desc, created_at desc limit 1;
  v_done := v_paid > 0 and (v_settles or v_paid >= v_entry.amount - 0.004);

  perform set_config('primo.finance_sync', 'on', true);
  if v_done then
    update public.finance_entries
       set status = 'settled', settled_on = v_last.moved_on, settled_amount = v_paid, account_id = v_last.account_id
     where id = p_entry_id;
  elsif v_entry.status = 'settled' then
    update public.finance_entries
       set status = 'planned', settled_on = null, settled_amount = null
     where id = p_entry_id;
  end if;
  perform set_config('primo.finance_sync', 'off', true);
end;
$$;

-- 6c. Movimentações
create or replace function public.finance_movements_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_acc record;
  v_entry record;
  v_paid numeric;
  v_left numeric;
begin
  if tg_op = 'INSERT' then
    new.status := 'active';
    new.reverse_reason := null;
    new.reversed_at := null;
    new.reversed_by := null;

    select id, organization_id, is_active, opening_date into v_acc from public.finance_accounts where id = new.account_id;
    if v_acc.id is null or v_acc.organization_id <> new.organization_id then
      raise exception 'Conta não encontrada.';
    end if;
    if not v_acc.is_active then
      raise exception 'Esta conta está inativa. Reative-a em Contas ou escolha outra.';
    end if;
    if new.moved_on < v_acc.opening_date then
      raise exception 'A data (%) é anterior ao saldo inicial da conta (%). Use uma data a partir do saldo inicial.',
        to_char(new.moved_on, 'DD/MM/YYYY'), to_char(v_acc.opening_date, 'DD/MM/YYYY');
    end if;

    if new.kind = 'payment' then
      select id, organization_id, kind, amount, status into v_entry
        from public.finance_entries where id = new.entry_id for update;
      if v_entry.id is null or v_entry.organization_id <> new.organization_id then
        raise exception 'Lançamento não encontrado.';
      end if;
      if v_entry.status = 'cancelled' then
        raise exception 'Lançamento cancelado não recebe pagamento.';
      end if;
      if v_entry.status = 'settled' then
        raise exception 'Este lançamento já está quitado.';
      end if;
      new.direction := case when v_entry.kind = 'income' then 'in' else 'out' end;
      select coalesce(sum(amount), 0) into v_paid
        from public.finance_movements where entry_id = new.entry_id and status = 'active';
      v_left := v_entry.amount - v_paid;
      if not new.settles_entry and new.amount > v_left + 0.004 then
        raise exception 'O valor passa do que falta (R$ %). Se houve juros ou multa, marque "Quitar o lançamento".',
          replace(to_char(v_left, 'FM999999999990.00'), '.', ',');
      end if;
    end if;
    return new;
  end if;

  -- UPDATE: só estorno (com motivo), observações e comprovante.
  if (to_jsonb(new) - 'status' - 'reverse_reason' - 'reversed_at' - 'reversed_by' - 'notes' - 'document_id')
     <> (to_jsonb(old) - 'status' - 'reverse_reason' - 'reversed_at' - 'reversed_by' - 'notes' - 'document_id') then
    raise exception 'Movimentação registrada não muda. Para corrigir, estorne (com motivo) e registre de novo.';
  end if;
  if old.status = 'reversed' then
    if new.status <> 'reversed' or new.reverse_reason is distinct from old.reverse_reason then
      raise exception 'Esta movimentação já foi estornada.';
    end if;
    return new;
  end if;
  if new.status = 'reversed' then
    if old.kind = 'transfer' and not public.finance_sync_active() then
      raise exception 'Transferência é estornada pelos dois lados juntos (botão "Estornar transferência").';
    end if;
    if char_length(btrim(coalesce(new.reverse_reason, ''))) < 10 then
      raise exception 'Informe o motivo do estorno (pelo menos 10 caracteres).';
    end if;
    new.reversed_at := now();
    new.reversed_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_finance_movements_guard on public.finance_movements;
create trigger trg_finance_movements_guard
  before insert or update on public.finance_movements
  for each row execute function public.finance_movements_guard();

create or replace function public.finance_movements_after()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.kind = 'payment' then
    perform public.finance_sync_entry(new.entry_id);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_finance_movements_after on public.finance_movements;
create trigger trg_finance_movements_after
  after insert or update on public.finance_movements
  for each row execute function public.finance_movements_after();

-- 6d. Divisão por centro de custo: mesma instituição, lançamento não cancelado.
create or replace function public.finance_allocations_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_entry_id uuid := case when tg_op = 'DELETE' then old.entry_id else new.entry_id end;
begin
  if exists (select 1 from public.finance_entries where id = v_entry_id and status = 'cancelled') then
    raise exception 'Lançamento cancelado não pode ter a divisão alterada.';
  end if;
  if tg_op <> 'DELETE' then
    if not exists (select 1 from public.finance_entries where id = new.entry_id and organization_id = new.organization_id) then
      raise exception 'Lançamento não encontrado.';
    end if;
    if not exists (select 1 from public.finance_cost_centers where id = new.cost_center_id and organization_id = new.organization_id) then
      raise exception 'Centro de custo não encontrado.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_finance_allocations_guard on public.finance_entry_allocations;
create trigger trg_finance_allocations_guard
  before insert or update or delete on public.finance_entry_allocations
  for each row execute function public.finance_allocations_guard();

-- ────────────────────────────────────────────────────────────────────
-- 7. Funções chamadas pela tela (rodam com o perfil de quem chama:
--    as regras de acesso valem normalmente).
-- ────────────────────────────────────────────────────────────────────

-- Cancelar lançamento: estorna os pagamentos ativos e cancela, tudo junto.
create or replace function public.finance_cancel_entry(p_entry_id uuid, p_reason text)
returns void
language plpgsql
set search_path to 'public'
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_status text;
begin
  if char_length(v_reason) < 10 then
    raise exception 'Informe o motivo (pelo menos 10 caracteres).' using errcode = 'P0001';
  end if;
  select status into v_status from public.finance_entries where id = p_entry_id for update;
  if v_status is null then
    raise exception 'Lançamento não encontrado.' using errcode = 'P0001';
  end if;
  if v_status = 'cancelled' then
    raise exception 'Este lançamento já está cancelado.' using errcode = 'P0001';
  end if;
  update public.finance_movements
     set status = 'reversed', reverse_reason = left('Estorno do lançamento: ' || v_reason, 500)
   where entry_id = p_entry_id and status = 'active';
  update public.finance_entries set status = 'cancelled', cancel_reason = left(v_reason, 500) where id = p_entry_id;
end;
$$;

-- Transferência entre contas próprias: saída numa, entrada na outra.
create or replace function public.finance_transfer(p_from uuid, p_to uuid, p_date date, p_amount numeric, p_notes text default null)
returns uuid
language plpgsql
set search_path to 'public'
as $$
declare
  v_org uuid;
  v_org_to uuid;
  v_group uuid := gen_random_uuid();
begin
  if p_from = p_to then
    raise exception 'Escolha duas contas diferentes.' using errcode = 'P0001';
  end if;
  if coalesce(p_amount, 0) <= 0 then
    raise exception 'Informe um valor maior que zero.' using errcode = 'P0001';
  end if;
  select organization_id into v_org from public.finance_accounts where id = p_from;
  select organization_id into v_org_to from public.finance_accounts where id = p_to;
  if v_org is null or v_org_to is null or v_org <> v_org_to then
    raise exception 'Conta não encontrada.' using errcode = 'P0001';
  end if;
  insert into public.finance_movements (organization_id, kind, transfer_group_id, account_id, direction, amount, moved_on, notes)
  values (v_org, 'transfer', v_group, p_from, 'out', round(p_amount, 2), p_date, nullif(btrim(coalesce(p_notes, '')), '')),
         (v_org, 'transfer', v_group, p_to, 'in', round(p_amount, 2), p_date, nullif(btrim(coalesce(p_notes, '')), ''));
  return v_group;
end;
$$;

create or replace function public.finance_reverse_transfer(p_group uuid, p_reason text)
returns void
language plpgsql
set search_path to 'public'
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_count integer;
begin
  if char_length(v_reason) < 10 then
    raise exception 'Informe o motivo (pelo menos 10 caracteres).' using errcode = 'P0001';
  end if;
  perform set_config('primo.finance_sync', 'on', true);
  update public.finance_movements
     set status = 'reversed', reverse_reason = left(v_reason, 500)
   where transfer_group_id = p_group and kind = 'transfer' and status = 'active';
  get diagnostics v_count = row_count;
  perform set_config('primo.finance_sync', 'off', true);
  if v_count = 0 then
    raise exception 'Transferência não encontrada ou já estornada.' using errcode = 'P0001';
  end if;
end;
$$;

-- Divisão por centro de custo: substitui a divisão inteira de uma vez.
-- p_items = [{"cost_center_id": "...", "share": 60}, ...]; soma = 100.
-- Lista vazia = sem divisão.
create or replace function public.finance_set_allocations(p_entry_id uuid, p_items jsonb)
returns void
language plpgsql
set search_path to 'public'
as $$
declare
  v_org uuid;
  v_sum numeric;
begin
  select organization_id into v_org from public.finance_entries where id = p_entry_id;
  if v_org is null then
    raise exception 'Lançamento não encontrado.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then
    raise exception 'Divisão inválida.' using errcode = 'P0001';
  end if;
  select coalesce(sum((x ->> 'share')::numeric), 0) into v_sum from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 0 and abs(v_sum - 100) > 0.0001 then
    raise exception 'A divisão entre as áreas precisa somar 100%% do valor.' using errcode = 'P0001';
  end if;
  delete from public.finance_entry_allocations where entry_id = p_entry_id;
  insert into public.finance_entry_allocations (organization_id, entry_id, cost_center_id, share)
  select v_org, p_entry_id, (x ->> 'cost_center_id')::uuid, round((x ->> 'share')::numeric, 6)
    from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x;
end;
$$;

revoke all on function public.finance_sync_entry(uuid) from public, anon;
grant execute on function public.finance_sync_entry(uuid) to authenticated;
revoke all on function public.finance_cancel_entry(uuid, text) from public, anon;
revoke all on function public.finance_transfer(uuid, uuid, date, numeric, text) from public, anon;
revoke all on function public.finance_reverse_transfer(uuid, text) from public, anon;
revoke all on function public.finance_set_allocations(uuid, jsonb) from public, anon;
grant execute on function public.finance_cancel_entry(uuid, text) to authenticated;
grant execute on function public.finance_transfer(uuid, uuid, date, numeric, text) to authenticated;
grant execute on function public.finance_reverse_transfer(uuid, text) to authenticated;
grant execute on function public.finance_set_allocations(uuid, jsonb) to authenticated;

-- ────────────────────────────────────────────────────────────────────
-- 8. Acesso (matriz) e auditoria nas tabelas novas
-- ────────────────────────────────────────────────────────────────────
alter table public.finance_cost_centers enable row level security;
alter table public.finance_entry_allocations enable row level security;
alter table public.finance_movements enable row level security;

do $$
declare t text;
begin
  foreach t in array array['finance_cost_centers', 'finance_entry_allocations', 'finance_movements'] loop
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

-- A divisão por área é substituída inteira (função acima): só ela apaga.
drop policy if exists finance_entry_allocations_delete on public.finance_entry_allocations;
create policy finance_entry_allocations_delete on public.finance_entry_allocations
  for delete to authenticated using (has_permission(organization_id, 'finance.write'));
grant delete on public.finance_entry_allocations to authenticated;

notify pgrst, 'reload schema';
