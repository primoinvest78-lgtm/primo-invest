-- Etapa 5a — Simulação e proposta de carta de crédito ligadas à oportunidade (29/11/2026).
--
-- A proposta nasce de uma simulação feita na oportunidade e recebe um
-- número (PRO-AAAA-NNNN). Situações: rascunho → enviada → aceita / recusada,
-- ou cancelada. Só o RASCUNHO pode ser alterado; depois os valores ficam
-- congelados. Nada é apagado. A parcela e o total são calculados AQUI no
-- banco (mesma conta da tela, lib/utils/credit-proposal.ts):
--   parcela = crédito × (1 + taxa de administração% + fundo de reserva%) ÷ prazo + seguro mensal
-- Proposta ACEITA vira operação de carta: create_credit_letter_operation
-- confere e liga a proposta à operação (contract_id), na mesma gravação.

create sequence if not exists public.credit_proposal_number_seq;

create table if not exists public.credit_proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  number text not null unique,
  opportunity_id uuid not null references public.opportunities(id) on delete restrict,
  -- Sem FK para clients e administradoras DE PROPÓSITO: com duas FKs (oportunidade + cliente)
  -- a tabela viraria uma "ponte" entre opportunities e clients e quebraria as consultas
  -- embutidas existentes (incidente da 2ª FK). A trava confere os dois.
  client_id uuid,
  administrator_id uuid,
  consortium_type text,
  credit_amount numeric(16, 2) not null check (credit_amount > 0),
  term_months integer not null check (term_months between 1 and 400),
  admin_fee_pct numeric(7, 4) not null default 0 check (admin_fee_pct between 0 and 100),
  reserve_fund_pct numeric(7, 4) not null default 0 check (reserve_fund_pct between 0 and 100),
  insurance_monthly numeric(16, 2) not null default 0 check (insurance_monthly >= 0),
  adjustment_index text check (adjustment_index is null or char_length(adjustment_index) <= 40),
  installment_amount numeric(16, 2) not null default 0,
  total_amount numeric(16, 2) not null default 0,
  valid_until date,
  notes text check (notes is null or char_length(notes) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'cancelled')),
  sent_at timestamptz,
  decided_at timestamptz,
  decision_reason text,
  contract_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credit_proposals_reason_check check (
    status not in ('rejected', 'cancelled') or char_length(btrim(coalesce(decision_reason, ''))) >= 5
  )
);
create index if not exists credit_proposals_opportunity_idx on public.credit_proposals (opportunity_id);
create index if not exists credit_proposals_org_status_idx on public.credit_proposals (organization_id, status);
comment on column public.credit_proposals.contract_id is
  'Operação de carta criada a partir da proposta aceita (Etapa 5a). Sem FK de propósito — preenchida por create_credit_letter_operation.';

-- Número, cálculo e travas de mudança.
create or replace function public.credit_proposals_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_opp record;
begin
  if tg_op = 'INSERT' then
    select organization_id, client_id into v_opp from public.opportunities where id = new.opportunity_id;
    if v_opp.organization_id is distinct from new.organization_id then
      raise exception 'Oportunidade não encontrada.';
    end if;
    new.client_id := coalesce(new.client_id, v_opp.client_id);
    if new.client_id is null then
      raise exception 'A oportunidade precisa ter um cliente para gerar proposta.';
    end if;
    new.number := 'PRO-' || to_char((now() at time zone 'America/Sao_Paulo'), 'YYYY') || '-'
                  || lpad(nextval('public.credit_proposal_number_seq')::text, 4, '0');
    new.status := 'draft';
    new.sent_at := null;
    new.decided_at := null;
    new.contract_id := null;
  else
    if old.number <> new.number or old.opportunity_id <> new.opportunity_id or old.organization_id <> new.organization_id then
      raise exception 'Número e oportunidade da proposta não mudam.';
    end if;
    if old.status in ('rejected', 'cancelled') then
      raise exception 'Proposta recusada ou cancelada não muda mais.';
    end if;
    if old.status = 'accepted' then
      -- aceita: só recebe a operação gerada, uma única vez
      if old.contract_id is not null
         or (to_jsonb(new) - 'contract_id' - 'updated_at') <> (to_jsonb(old) - 'contract_id' - 'updated_at') then
        raise exception 'Proposta aceita não muda mais.';
      end if;
    elsif old.status = 'sent' then
      if new.status not in ('sent', 'accepted', 'rejected', 'cancelled')
         or (to_jsonb(new) - 'status' - 'decided_at' - 'decision_reason' - 'notes' - 'updated_at')
            <> (to_jsonb(old) - 'status' - 'decided_at' - 'decision_reason' - 'notes' - 'updated_at') then
        raise exception 'Proposta enviada não muda de valor. Cancele e faça outra.';
      end if;
      if new.status <> 'sent' then
        new.decided_at := now();
      end if;
    else -- rascunho
      if new.status not in ('draft', 'sent', 'cancelled') then
        raise exception 'Envie a proposta antes de marcar como aceita ou recusada.';
      end if;
      if new.contract_id is not null then
        raise exception 'Só proposta aceita vira operação.';
      end if;
      if new.status = 'sent' then
        new.sent_at := now();
      elsif new.status = 'cancelled' then
        new.decided_at := now();
      end if;
    end if;
  end if;

  if tg_op = 'INSERT' or old.status = 'draft' then
    new.installment_amount := round(new.credit_amount * (1 + new.admin_fee_pct / 100 + new.reserve_fund_pct / 100) / new.term_months
                                    + new.insurance_monthly, 2);
    new.total_amount := round(new.installment_amount * new.term_months, 2);
  end if;
  if new.client_id is not null and not exists (
    select 1 from public.clients where id = new.client_id and organization_id = new.organization_id) then
    raise exception 'Cliente não encontrado.';
  end if;
  if new.administrator_id is not null and not exists (
    select 1 from public.consortium_administrators where id = new.administrator_id and organization_id = new.organization_id) then
    raise exception 'Administradora não encontrada.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_credit_proposals_guard on public.credit_proposals;
create trigger trg_credit_proposals_guard before insert or update on public.credit_proposals
  for each row execute function public.credit_proposals_guard();

alter table public.credit_proposals enable row level security;

drop policy if exists credit_proposals_org_access on public.credit_proposals;
create policy credit_proposals_org_access on public.credit_proposals for all to authenticated
  using (is_org_member(organization_id)) with check (is_org_member(organization_id));
drop policy if exists credit_proposals_viewer_no_insert on public.credit_proposals;
create policy credit_proposals_viewer_no_insert on public.credit_proposals as restrictive for insert to authenticated
  with check (not is_org_viewer(organization_id));
drop policy if exists credit_proposals_viewer_no_update on public.credit_proposals;
create policy credit_proposals_viewer_no_update on public.credit_proposals as restrictive for update to authenticated
  using (not is_org_viewer(organization_id));

revoke all on public.credit_proposals from anon;
revoke delete, truncate on public.credit_proposals from authenticated;
grant select, insert, update on public.credit_proposals to authenticated;
grant usage on sequence public.credit_proposal_number_seq to authenticated;

drop trigger if exists trg_audit_credit_proposals on public.credit_proposals;
create trigger trg_audit_credit_proposals after insert or update or delete on public.credit_proposals
  for each row execute function write_audit_log();

-- create_credit_letter_operation: gerada a partir da definição em produção,
-- com os acréscimos marcados "Etapa 5a".
CREATE OR REPLACE FUNCTION public.create_credit_letter_operation(p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := (p->>'organization_id')::uuid;
  v_type text := p->>'operation_type';
  v_contract uuid;
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_total integer := (p->>'total_installments')::integer;
  v_paid integer := coalesce((p->>'paid_installments')::integer, 0);
  v_contemplated boolean := (p->>'operation_type') = 'CONTEMPLATED_PURCHASE';
  c jsonb := p->'contemplation';
  s jsonb := p->'statement';
  -- Etapa 3c: operação nascida de uma oportunidade (opcional).
  v_opportunity uuid := nullif(p->>'origin_opportunity_id', '')::uuid;
  v_opp record;
  -- Etapa 5a: operação nascida de uma proposta aceita (opcional).
  v_proposal uuid := nullif(p->>'origin_proposal_id', '')::uuid;
  v_prop record;
begin
  if v_type not in ('NEW_ADHESION', 'CONTEMPLATED_PURCHASE') then
    raise exception 'Escolha o tipo da operação.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.clients where id = (p->>'client_id')::uuid and organization_id = v_org) then
    raise exception 'Cliente não encontrado nesta organização.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.consortium_administrators
                 where id = (p->>'administrator_id')::uuid and organization_id = v_org and status = 'ACTIVE') then
    raise exception 'Administradora não encontrada ou inativa.' using errcode = 'P0001';
  end if;
  if nullif(btrim(p->>'group_number'), '') is null or nullif(btrim(p->>'quota_number'), '') is null then
    raise exception 'Informe o grupo e a cota.' using errcode = 'P0001';
  end if;
  if coalesce((p->>'credit_amount')::numeric, 0) <= 0 then
    raise exception 'Informe o valor do crédito.' using errcode = 'P0001';
  end if;
  if v_total is null or v_total <= 0 then
    raise exception 'Informe a quantidade de parcelas.' using errcode = 'P0001';
  end if;
  if v_paid < 0 or v_paid > v_total then
    raise exception 'Parcelas pagas não podem passar do total.' using errcode = 'P0001';
  end if;
  if v_contemplated and (c is null or c->>'contemplation_date' is null or c->>'method' is null or c->>'source' is null) then
    raise exception 'Informe data, forma e fonte da contemplação.' using errcode = 'P0001';
  end if;
  if v_opportunity is not null then
    select id, client_id, status into v_opp
      from public.opportunities where id = v_opportunity and organization_id = v_org;
    if v_opp.id is null then
      raise exception 'Oportunidade de origem não encontrada.' using errcode = 'P0001';
    end if;
    if v_opp.client_id is distinct from (p->>'client_id')::uuid then
      raise exception 'A oportunidade de origem é de outro cliente.' using errcode = 'P0001';
    end if;
    if v_opp.status = 'lost' then
      raise exception 'A oportunidade de origem está perdida. Reabra a oportunidade antes de criar a operação.' using errcode = 'P0001';
    end if;
  end if;

  -- Etapa 5a: a proposta precisa ser desta instituição, aceita, do mesmo
  -- cliente (e da mesma oportunidade, quando houver) e ainda sem operação.
  if v_proposal is not null then
    select id, client_id, opportunity_id, status, contract_id into v_prop
      from public.credit_proposals where id = v_proposal and organization_id = v_org for update;
    if v_prop.id is null then
      raise exception 'Proposta de origem não encontrada.' using errcode = 'P0001';
    end if;
    if v_prop.status <> 'accepted' then
      raise exception 'Só uma proposta ACEITA vira operação.' using errcode = 'P0001';
    end if;
    if v_prop.contract_id is not null then
      raise exception 'Esta proposta já virou uma operação.' using errcode = 'P0001';
    end if;
    if v_prop.client_id is distinct from (p->>'client_id')::uuid then
      raise exception 'A proposta é de outro cliente.' using errcode = 'P0001';
    end if;
    if v_opportunity is not null and v_prop.opportunity_id is distinct from v_opportunity then
      raise exception 'A proposta é de outra oportunidade.' using errcode = 'P0001';
    end if;
  end if;

  insert into public.consortium_contracts (
    organization_id, client_id, administrator_id, contract_number, consortium_type, category,
    asset_description, regulation_reference, information_source, information_checked_at,
    group_number, quota_number, quota_identifier, credit_amount, installment_amount,
    total_installments, paid_installments, start_date, installment_due_day, adjustment_index,
    status, contemplated_at, operation_type, origin_channel, origin_details, primo_role,
    primo_role_details, responsible_id, notes, origin_opportunity_id
  ) values (
    v_org, (p->>'client_id')::uuid, (p->>'administrator_id')::uuid, nullif(btrim(p->>'contract_number'), ''),
    nullif(btrim(p->>'consortium_type'), ''), nullif(btrim(p->>'category'), ''),
    nullif(btrim(p->>'asset_description'), ''), nullif(btrim(p->>'regulation_reference'), ''),
    nullif(btrim(p->>'information_source'), ''), (p->>'information_checked_at')::date,
    btrim(p->>'group_number'), btrim(p->>'quota_number'), nullif(btrim(p->>'quota_identifier'), ''),
    (p->>'credit_amount')::numeric, (p->>'installment_amount')::numeric,
    v_total, v_paid, (p->>'start_date')::date, (p->>'installment_due_day')::smallint,
    nullif(btrim(p->>'adjustment_index'), ''),
    case when v_contemplated then 'contemplated' else 'active' end,
    case when v_contemplated then (c->>'contemplation_date')::date end,
    v_type, nullif(p->>'origin_channel', ''), nullif(btrim(p->>'origin_details'), ''),
    coalesce(nullif(p->>'primo_role', ''), 'TO_CONFIRM'), nullif(btrim(p->>'primo_role_details'), ''),
    (p->>'responsible_id')::uuid, nullif(btrim(p->>'notes'), ''), v_opportunity
  )
  returning id into v_contract;

  -- Etapa 5a: a proposta guarda a operação que gerou.
  if v_proposal is not null then
    update public.credit_proposals set contract_id = v_contract where id = v_proposal;
  end if;

  if s is not null and jsonb_typeof(s) = 'object' then
    insert into public.consortium_statements (
      organization_id, contract_id, reference_date, source, source_details, confidence,
      contracted_credit, updated_credit, total_paid, outstanding_balance, installment_amount,
      total_installments, paid_installments, open_installments, overdue_installments,
      bid_amount, embedded_bid_amount, net_available_estimate, notes
    ) values (
      v_org, v_contract, coalesce((s->>'reference_date')::date, v_today), s->>'source',
      nullif(btrim(s->>'source_details'), ''), s->>'confidence',
      (s->>'contracted_credit')::numeric, (s->>'updated_credit')::numeric, (s->>'total_paid')::numeric,
      (s->>'outstanding_balance')::numeric, (s->>'installment_amount')::numeric,
      (s->>'total_installments')::integer, (s->>'paid_installments')::integer,
      (s->>'open_installments')::integer, (s->>'overdue_installments')::integer,
      (s->>'bid_amount')::numeric, (s->>'embedded_bid_amount')::numeric,
      (s->>'net_available_estimate')::numeric, 'Valores informados no cadastro da operação.'
    );
  end if;

  if v_contemplated then
    insert into public.credit_letter_contemplations (
      organization_id, contract_id, contemplation_date, method, assembly_number, assembly_date,
      minutes_number, credit_at_contemplation, updated_credit, yields_informed, bid_paid, embedded_bid,
      outstanding_balance, remaining_installments, source, guarantees_notes, notes, created_by
    ) values (
      v_org, v_contract, (c->>'contemplation_date')::date, c->>'method', (c->>'assembly_number')::integer,
      (c->>'assembly_date')::date, nullif(btrim(c->>'minutes_number'), ''),
      (c->>'credit_at_contemplation')::numeric, (c->>'updated_credit')::numeric, (c->>'yields_informed')::numeric,
      (c->>'bid_paid')::numeric, (c->>'embedded_bid')::numeric, (c->>'outstanding_balance')::numeric,
      (c->>'remaining_installments')::integer, c->>'source', nullif(btrim(c->>'guarantees_notes'), ''),
      nullif(btrim(c->>'notes'), ''), auth.uid()
    );
  end if;

  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (
    v_contract, 'operation_created', v_today,
    case when v_contemplated then 'Operação cadastrada: cota contemplada adquirida (aguarda validação).'
         else 'Operação cadastrada: nova cota (adesão).' end,
    jsonb_build_object('operation_type', v_type, 'origin_channel', p->>'origin_channel', 'origin_opportunity_id', v_opportunity, 'origin_proposal_id', v_proposal)
  );

  -- Decisão do usuário (28/11/2026): criar a operação a partir de uma
  -- oportunidade ABERTA a marca como GANHA. O gatilho da tabela grava o
  -- histórico da mudança de status.
  -- Mesmo caminho do botão "Ganha" do app: status won + etapa "Ganha".
  -- A mudança de etapa é registrada em opportunity_history pelo gatilho
  -- trg_opportunity_history, e closed_at pelo trg_opportunity_closed_at.
  if v_opportunity is not null and v_opp.status = 'open' then
    update public.opportunities
      set status = 'won',
          stage_id = coalesce(
            (select st.id from public.opportunity_stages st
             where st.organization_id = v_org and (st.stage_key = 'ganha' or st.name = 'Ganha')
             order by (st.stage_key = 'ganha') desc, st.position limit 1),
            stage_id),
          loss_reason = null
      where id = v_opportunity and organization_id = v_org;
  end if;

  return v_contract;
end;
$function$;

notify pgrst, 'reload schema';
