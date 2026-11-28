-- Consórcios — correções com motivo em "Editar contrato" e "Editar lance".
--
-- Mesma regra dos Dados da operação das Cartas de Crédito:
--  * preencher um campo vazio é cadastro, não exige motivo;
--  * alterar um valor JÁ PREENCHIDO é correção: exige motivo (mín. 10 caracteres),
--    aceita documento de evidência do próprio contrato, e fica registrada (campo,
--    antes, depois, motivo, evidência, responsável, data/hora) numa tabela só de
--    inclusão + evento no histórico;
--  * andamento normal não é correção: situação do contrato, parcelas pagas,
--    resultado do lance e observações não exigem motivo (mas ficam registrados).
-- A gravação e o registro acontecem juntos (tudo ou nada).

-- 1. A tabela de correções passa a guardar também contrato e lance --------------
alter table public.credit_letter_corrections
  add column if not exists entity text not null default 'operation'
    check (entity in ('operation', 'contract', 'bid')),
  add column if not exists record_id uuid;

-- 2. Comparação antes × depois (números comparados como número) ------------------
create or replace function public.correction_changes(
  p_old jsonb, p_new jsonb, p_cols text[], p_free_cols text[]
) returns jsonb
language plpgsql immutable set search_path to 'public'
as $$
declare
  f text;
  o jsonb;
  n jsonb;
  v_distinct boolean;
  v_changes jsonb := '[]'::jsonb;
  v_correction boolean := false;
begin
  foreach f in array p_cols loop
    o := p_old -> f;
    n := p_new -> f;
    if o = 'null'::jsonb or o = '""'::jsonb then o := null; end if;
    if n = 'null'::jsonb or n = '""'::jsonb then n := null; end if;
    if o is not null and n is not null and jsonb_typeof(o) = 'number' and jsonb_typeof(n) = 'number' then
      v_distinct := (o #>> '{}')::numeric <> (n #>> '{}')::numeric;
    else
      v_distinct := o is distinct from n;
    end if;
    if v_distinct then
      v_changes := v_changes || jsonb_build_object('field', f, 'before', o #>> '{}', 'after', n #>> '{}');
      if o is not null and not (f = any (p_free_cols)) then
        v_correction := true;
      end if;
    end if;
  end loop;
  return jsonb_build_object('changes', v_changes, 'is_correction', v_correction);
end;
$$;

revoke all on function public.correction_changes(jsonb, jsonb, text[], text[]) from public, anon, authenticated;

-- 3. Editar contrato -------------------------------------------------------------
create or replace function public.update_consortium_contract(p jsonb)
returns text
language plpgsql security definer set search_path to 'public'
as $$
declare
  c public.consortium_contracts%rowtype;
  r public.consortium_contracts%rowtype;
  v_cols text[] := array['administrator_name','contract_number','consortium_type','group_number','quota_number',
    'asset_description','credit_amount','installment_amount','total_installments','paid_installments',
    'admin_fee_percentage','reserve_fund_percentage','insurance_amount','start_date','end_date','contemplated_at',
    'status','client_id','notes'];
  v_diff jsonb;
  v_changes jsonb;
  v_is_correction boolean;
  v_reason text := nullif(btrim(coalesce(p->>'reason', '')), '');
  v_evidence uuid := nullif(p->>'evidence_document_id', '')::uuid;
  v_fields jsonb := coalesce(p->'fields', '{}'::jsonb);
begin
  select * into c from public.consortium_contracts where id = (p->>'contract_id')::uuid for update;
  if not found then
    raise exception 'Contrato não encontrado.';
  end if;
  if not is_org_member(c.organization_id) or is_org_viewer(c.organization_id) then
    raise exception 'Seu perfil não pode alterar o contrato.';
  end if;

  -- Só as colunas permitidas; o resto continua como está.
  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_fields
    from jsonb_each(v_fields) e(k, v) where k = any (v_cols);
  r := jsonb_populate_record(c, v_fields);

  v_diff := correction_changes(to_jsonb(c), to_jsonb(r), v_cols, array['status','paid_installments','notes']);
  v_changes := v_diff->'changes';
  v_is_correction := (v_diff->>'is_correction')::boolean;
  if jsonb_array_length(v_changes) = 0 then
    return 'unchanged';
  end if;
  if v_is_correction and length(coalesce(v_reason, '')) < 10 then
    raise exception 'Informe o motivo da correção (pelo menos 10 caracteres): um dado já preenchido do contrato está sendo alterado.';
  end if;
  if v_evidence is not null and not exists (
    select 1 from public.documents where id = v_evidence and consortium_contract_id = c.id) then
    raise exception 'O documento de evidência precisa ser deste contrato.';
  end if;

  update public.consortium_contracts set
    administrator_name = r.administrator_name, contract_number = r.contract_number, consortium_type = r.consortium_type,
    group_number = r.group_number, quota_number = r.quota_number, asset_description = r.asset_description,
    credit_amount = r.credit_amount, installment_amount = r.installment_amount, total_installments = r.total_installments,
    paid_installments = r.paid_installments, admin_fee_percentage = r.admin_fee_percentage,
    reserve_fund_percentage = r.reserve_fund_percentage, insurance_amount = r.insurance_amount,
    start_date = r.start_date, end_date = r.end_date, contemplated_at = r.contemplated_at,
    status = r.status, client_id = r.client_id, notes = r.notes
  where id = c.id;

  insert into public.credit_letter_corrections (organization_id, contract_id, entity, record_id, changes, is_correction, reason, evidence_document_id)
  values (c.organization_id, c.id, 'contract', c.id, v_changes, v_is_correction, v_reason, v_evidence);

  if r.status is distinct from c.status then
    insert into public.consortium_events (consortium_contract_id, event_type, event_date, description)
    values (c.id, 'status_change', (now() at time zone 'America/Sao_Paulo')::date,
            'Status alterado de "' || c.status || '" para "' || r.status || '".');
  end if;
  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (c.id, case when v_is_correction then 'correction' else 'update' end,
          (now() at time zone 'America/Sao_Paulo')::date,
          case when v_is_correction then 'Correção do contrato: ' || v_reason else 'Dados do contrato atualizados.' end,
          jsonb_build_object('changes', v_changes, 'evidence_document_id', v_evidence));
  return case when v_is_correction then 'corrected' else 'updated' end;
end;
$$;

-- 4. Editar lance ----------------------------------------------------------------
create or replace function public.update_consortium_bid(p jsonb)
returns text
language plpgsql security definer set search_path to 'public'
as $$
declare
  b public.consortium_bids%rowtype;
  r public.consortium_bids%rowtype;
  v_org uuid;
  v_cols text[] := array['bid_type','bid_amount','bid_percentage','bid_date','result','notes'];
  v_diff jsonb;
  v_changes jsonb;
  v_is_correction boolean;
  v_reason text := nullif(btrim(coalesce(p->>'reason', '')), '');
  v_evidence uuid := nullif(p->>'evidence_document_id', '')::uuid;
  v_fields jsonb := coalesce(p->'fields', '{}'::jsonb);
begin
  select * into b from public.consortium_bids where id = (p->>'bid_id')::uuid for update;
  if not found then
    raise exception 'Lance não encontrado.';
  end if;
  select organization_id into v_org from public.consortium_contracts where id = b.consortium_contract_id;
  if v_org is null or not is_org_member(v_org) or is_org_viewer(v_org) then
    raise exception 'Seu perfil não pode alterar o lance.';
  end if;

  select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) into v_fields
    from jsonb_each(v_fields) e(k, v) where k = any (v_cols);
  r := jsonb_populate_record(b, v_fields);

  v_diff := correction_changes(to_jsonb(b), to_jsonb(r), v_cols, array['result','notes']);
  v_changes := v_diff->'changes';
  v_is_correction := (v_diff->>'is_correction')::boolean;
  if jsonb_array_length(v_changes) = 0 then
    return 'unchanged';
  end if;
  if v_is_correction and length(coalesce(v_reason, '')) < 10 then
    raise exception 'Informe o motivo da correção (pelo menos 10 caracteres): um dado já preenchido do lance está sendo alterado.';
  end if;
  if v_evidence is not null and not exists (
    select 1 from public.documents where id = v_evidence and consortium_contract_id = b.consortium_contract_id) then
    raise exception 'O documento de evidência precisa ser deste contrato.';
  end if;

  update public.consortium_bids set
    bid_type = r.bid_type, bid_amount = r.bid_amount, bid_percentage = r.bid_percentage,
    bid_date = r.bid_date, result = r.result, notes = r.notes
  where id = b.id;

  insert into public.credit_letter_corrections (organization_id, contract_id, entity, record_id, changes, is_correction, reason, evidence_document_id)
  values (v_org, b.consortium_contract_id, 'bid', b.id, v_changes, v_is_correction, v_reason, v_evidence);

  if v_is_correction then
    insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
    values (b.consortium_contract_id, 'correction', (now() at time zone 'America/Sao_Paulo')::date,
            'Correção do lance: ' || v_reason, jsonb_build_object('bid_id', b.id, 'changes', v_changes, 'evidence_document_id', v_evidence));
  end if;
  return case when v_is_correction then 'corrected' else 'updated' end;
end;
$$;

revoke all on function public.update_consortium_contract(jsonb) from public, anon;
revoke all on function public.update_consortium_bid(jsonb) from public, anon;
grant execute on function public.update_consortium_contract(jsonb) to authenticated;
grant execute on function public.update_consortium_bid(jsonb) to authenticated;

notify pgrst, 'reload schema';
