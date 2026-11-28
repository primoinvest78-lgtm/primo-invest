-- Cartas de Crédito — Fase 6: Pós-Contemplação.
--
-- O pós-contemplação do motor (requisitos por etapa, garantias, aprovação por
-- governança, liberação, utilização, amortização e quitação — com razão
-- append-only) passa a poder começar também por uma contemplação DOCUMENTADA pela
-- administradora (cota contemplada adquirida), e não só por uma contemplação
-- homologada no motor. Sem segundo motor: é a mesma tabela e as mesmas regras.
--
-- Regras novas:
--  * exatamente UMA origem por operação (motor OU contemplação documentada);
--  * só contemplação CONFIRMADA PELA ADMINISTRADORA (com declaração) abre crédito;
--  * a carta e os valores vêm da contemplação documentada (não são digitados);
--  * cota adquirida só tem crédito APROVADO/DISPONIBILIZADO depois da
--    transferência confirmada pela administradora;
--  * a situação de utilização da contemplação documentada acompanha a operação.
-- Nenhum FK novo entre tabelas já embutidas: credit_letter_contemplations ↔
-- consortium_credit_operations não tinham relação.

-- 1. Origem dupla, exclusiva --------------------------------------------------
alter table public.consortium_credit_operations
  alter column contemplation_id drop not null;

alter table public.consortium_credit_operations
  add column if not exists credit_letter_contemplation_id uuid
    references public.credit_letter_contemplations(id) on delete restrict;

alter table public.consortium_credit_operations
  add constraint consortium_credit_operations_letter_contemplation_key unique (credit_letter_contemplation_id);

alter table public.consortium_credit_operations
  add constraint consortium_credit_operations_single_origin check (
    (contemplation_id is null) <> (credit_letter_contemplation_id is null));

-- 2. Validação na abertura ----------------------------------------------------
create or replace function public.consortium_credit_origin_check()
returns trigger language plpgsql set search_path to 'public'
as $$
declare
  d public.credit_letter_contemplations%rowtype;
begin
  if NEW.credit_letter_contemplation_id is null then
    return NEW;
  end if;
  select * into d from public.credit_letter_contemplations
   where id = NEW.credit_letter_contemplation_id and organization_id = NEW.organization_id;
  if not found then
    raise exception 'Contemplação documentada não encontrada nesta organização.';
  end if;
  if d.contemplation_status <> 'CONFIRMED_BY_ADMINISTRATOR' then
    raise exception 'Só contemplação confirmada pela administradora (com a declaração vinculada) abre o acompanhamento do crédito.';
  end if;
  -- A carta é sempre a da contemplação; nunca escolhida à parte.
  if NEW.contract_id is not null and NEW.contract_id <> d.contract_id then
    raise exception 'A operação de crédito precisa ser da mesma carta da contemplação.';
  end if;
  NEW.contract_id := d.contract_id;
  NEW.quota_id := null;
  return NEW;
end;
$$;

drop trigger if exists trg_consortium_credit_origin_check on public.consortium_credit_operations;
create trigger trg_consortium_credit_origin_check
  before insert on public.consortium_credit_operations
  for each row execute function public.consortium_credit_origin_check();

-- 3. Guarda de alterações (mesma do motor + origem documentada imutável + transferência)
create or replace function public.consortium_credit_guard()
returns trigger language plpgsql set search_path to 'public'
as $$
declare
  v_allowed boolean;
  v_blocking integer;
  v_transfer text;
begin
  if TG_OP = 'DELETE' then
    raise exception 'Operação de crédito não pode ser excluída — use cancelamento.';
  end if;
  if NEW.contracted_credit is distinct from OLD.contracted_credit
     or NEW.contemplation_id is distinct from OLD.contemplation_id
     or NEW.credit_letter_contemplation_id is distinct from OLD.credit_letter_contemplation_id then
    raise exception 'Crédito contratado e contemplação de origem não podem ser alterados.';
  end if;
  if NEW.credit_letter_contemplation_id is not null and NEW.contract_id is distinct from OLD.contract_id then
    raise exception 'A carta da operação de crédito não pode ser trocada.';
  end if;
  if NEW.status is distinct from OLD.status then
    v_allowed := (OLD.status, NEW.status) in (
      ('PENDING_DOCUMENTS','UNDER_ANALYSIS'), ('UNDER_ANALYSIS','PENDING_DOCUMENTS'),
      ('UNDER_ANALYSIS','APPROVED'), ('APPROVED','AVAILABLE'),
      ('AVAILABLE','PARTIALLY_USED'), ('AVAILABLE','USED'), ('PARTIALLY_USED','USED'),
      ('USED','CLOSED'), ('AVAILABLE','CLOSED'), ('PARTIALLY_USED','CLOSED'),
      ('PENDING_DOCUMENTS','CANCELLED'), ('UNDER_ANALYSIS','CANCELLED'), ('APPROVED','CANCELLED')
    );
    if not v_allowed then
      raise exception 'Transição de crédito inválida: % → %.', OLD.status, NEW.status;
    end if;
    if NEW.status in ('APPROVED','AVAILABLE') then
      if not consortium_can_govern(NEW.organization_id) then
        raise exception 'Aprovar ou disponibilizar crédito exige papel de governança.';
      end if;
      -- Cota contemplada adquirida: sem transferência confirmada, o crédito não é do cliente.
      if NEW.credit_letter_contemplation_id is not null then
        select transfer_status into v_transfer from public.credit_letter_contemplations
         where id = NEW.credit_letter_contemplation_id;
        if v_transfer not in ('CONFIRMED','NOT_APPLICABLE') then
          raise exception 'A transferência da cota ainda não foi confirmada pela administradora.';
        end if;
      end if;
      -- Só requisito OBRIGATÓRIO (ou CONDICIONAL ativado) bloqueia.
      select count(*) into v_blocking from public.consortium_credit_requirements r
       where r.credit_operation_id = NEW.id
         and r.classification in ('MANDATORY','CONDITIONAL')
         and r.applies
         and r.status not in ('APPROVED','WAIVED')
         and (NEW.status = 'AVAILABLE' or r.stage <> 'RELEASE');
      if v_blocking > 0 then
        raise exception '% requisito(s) obrigatório(s) pendente(s) para %.', v_blocking, NEW.status;
      end if;
      if NEW.status = 'AVAILABLE' and exists (
        select 1 from public.consortium_guarantees g
         where g.credit_operation_id = NEW.id and g.required and g.status <> 'APPROVED'
      ) then
        raise exception 'Garantia exigida ainda não aprovada.';
      end if;
    end if;
  end if;
  return NEW;
end;
$$;

-- 4. Situação de utilização acompanha a operação -------------------------------
create or replace function public.consortium_credit_sync_letter_usage()
returns trigger language plpgsql set search_path to 'public'
as $$
declare
  v_usage text;
begin
  if NEW.credit_letter_contemplation_id is null then
    return NEW;
  end if;
  if TG_OP = 'UPDATE' and NEW.status is not distinct from OLD.status then
    return NEW;
  end if;
  v_usage := case
    when NEW.status in ('PENDING_DOCUMENTS','UNDER_ANALYSIS') then 'IN_ANALYSIS'
    when NEW.status in ('APPROVED','AVAILABLE') then 'APPROVED'
    when NEW.status in ('PARTIALLY_USED','USED','CLOSED') then 'USED'
    else 'NOT_STARTED'
  end;
  update public.credit_letter_contemplations
     set usage_status = v_usage
   where id = NEW.credit_letter_contemplation_id
     and usage_status is distinct from v_usage;
  return NEW;
end;
$$;

drop trigger if exists trg_consortium_credit_sync_letter_usage on public.consortium_credit_operations;
create trigger trg_consortium_credit_sync_letter_usage
  after insert or update of status on public.consortium_credit_operations
  for each row execute function public.consortium_credit_sync_letter_usage();

-- 5. Abertura atômica a partir da contemplação documentada --------------------
create or replace function public.open_credit_letter_credit(
  p_contemplation_id uuid,
  p_updated_credit numeric default null,
  p_notes text default null
) returns uuid
language plpgsql security invoker set search_path to 'public'
as $$
declare
  d public.credit_letter_contemplations%rowtype;
  v_contract_credit numeric;
  v_contracted numeric;
  v_updated numeric;
  v_bid numeric;
  v_embedded numeric;
  v_id uuid;
begin
  select * into d from public.credit_letter_contemplations where id = p_contemplation_id;
  if not found then
    raise exception 'Contemplação documentada não encontrada.';
  end if;
  if not (consortium_can_operate(d.organization_id) or consortium_can_govern(d.organization_id)) then
    raise exception 'Seu papel não permite operar crédito de consórcio.';
  end if;
  if p_updated_credit is not null and p_updated_credit < 0 then
    raise exception 'Crédito atualizado não pode ser negativo.';
  end if;
  select credit_amount into v_contract_credit from public.consortium_contracts where id = d.contract_id;
  v_contracted := coalesce(d.credit_at_contemplation, v_contract_credit);
  if v_contracted is null then
    raise exception 'Informe o crédito na contemplação ou no contrato antes de abrir o acompanhamento.';
  end if;
  v_updated := coalesce(p_updated_credit, d.updated_credit, v_contracted);
  v_bid := coalesce(d.bid_paid, 0);
  v_embedded := coalesce(d.embedded_bid, 0);

  insert into public.consortium_credit_operations (
    organization_id, credit_letter_contemplation_id, contract_id,
    contracted_credit, updated_credit, bid_amount, embedded_bid_amount, notes, created_by
  ) values (
    d.organization_id, d.id, d.contract_id,
    v_contracted, v_updated, greatest(v_bid, v_embedded), v_embedded, nullif(btrim(coalesce(p_notes, '')), ''), auth.uid()
  ) returning id into v_id;

  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (d.contract_id, 'credit_tracking_opened', (now() at time zone 'America/Sao_Paulo')::date,
          'Acompanhamento do crédito aberto a partir da contemplação confirmada pela administradora.',
          jsonb_build_object('credit_operation_id', v_id, 'contemplation_id', d.id,
                             'contracted_credit', v_contracted, 'updated_credit', v_updated, 'embedded_bid', v_embedded));
  return v_id;
exception
  when unique_violation then
    raise exception 'Esta contemplação já tem acompanhamento de crédito.';
end;
$$;

revoke all on function public.open_credit_letter_credit(uuid, numeric, text) from public, anon;
grant execute on function public.open_credit_letter_credit(uuid, numeric, text) to authenticated;

notify pgrst, 'reload schema';
