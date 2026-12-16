-- Correção: operação de carta SEM oportunidade de origem não gravava (16/12/2026).
--
-- create_credit_letter_operation lia v_opp.status mesmo quando a operação não
-- nasceu de uma oportunidade. O registro v_opp fica sem valor nesse caso e o
-- banco interrompia com "record v_opp is not assigned yet" (55000), desfazendo
-- contrato, extrato e evento. Afetava toda operação nova cadastrada direto.
--
-- Só essa condição mudou; o restante é a definição de 20261129120000.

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
  -- IFs separados de propósito: sem oportunidade, v_opp nunca é preenchido e
  -- ler v_opp.status na mesma condição derruba a função (erro 55000).
  if v_opportunity is not null then
    if v_opp.status = 'open' then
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
  end if;

  return v_contract;
end;
$function$;

notify pgrst, 'reload schema';
