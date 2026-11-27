-- confirm_payment: integridade da baixa de pagamento (auditoria 27/11/2026)
--
-- A função roda como SECURITY DEFINER (ignora RLS), então ela mesma precisa
-- garantir o que a RLS garantiria. Antes:
--   1. a parcela não era conferida contra a organização do comprovante;
--   2. o contrato que ganhava "+1 parcela paga" vinha do chamador e podia
--      não ser o contrato da parcela (vínculo manual escolhe os dois);
--   3. sem trava, duas confirmações simultâneas somavam a mesma parcela duas vezes;
--   4. um comprovante já conciliado podia gerar uma segunda transação;
--   5. paid_at = now()::date usava a data em UTC: pagamento confirmado depois
--      das 21h (Brasília) ficava com a data do dia seguinte.
-- Novos retornos: already_confirmed, installment_contract_mismatch,
-- contract_not_found, client_not_found, match_not_found.

create or replace function public.confirm_payment(
  p_evidence_id uuid,
  p_client_id uuid,
  p_consortium_contract_id uuid,
  p_consortium_installment_id uuid,
  p_amount numeric,
  p_match_id uuid,
  p_auto_confirmed boolean
)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org_id uuid;
  v_evidence_status text;
  v_installment_status text;
  v_installment_contract uuid;
  v_transaction_id uuid;
begin
  select organization_id, status into v_org_id, v_evidence_status
    from public.payment_evidences where id = p_evidence_id
    for update;
  if v_org_id is null then
    return 'evidence_not_found';
  end if;

  if not has_org_role(v_org_id, array['admin', 'manager', 'finance', 'operations']::app_role[]) then
    raise exception 'not authorized';
  end if;

  if v_evidence_status = 'conciliado' then
    return 'already_confirmed';
  end if;

  if p_client_id is not null
     and not exists (select 1 from public.clients where id = p_client_id and organization_id = v_org_id) then
    return 'client_not_found';
  end if;

  if p_consortium_contract_id is not null
     and not exists (select 1 from public.consortium_contracts where id = p_consortium_contract_id and organization_id = v_org_id) then
    return 'contract_not_found';
  end if;

  if p_match_id is not null
     and not exists (select 1 from public.payment_matches where id = p_match_id and evidence_id = p_evidence_id and organization_id = v_org_id) then
    return 'match_not_found';
  end if;

  if p_consortium_installment_id is not null then
    select i.status, i.consortium_contract_id into v_installment_status, v_installment_contract
      from public.consortium_installments i
      join public.consortium_contracts c on c.id = i.consortium_contract_id
      where i.id = p_consortium_installment_id and c.organization_id = v_org_id
      for update of i;

    if v_installment_status is null then
      return 'installment_not_found';
    end if;
    if p_consortium_contract_id is not null and p_consortium_contract_id <> v_installment_contract then
      return 'installment_contract_mismatch';
    end if;
    if v_installment_status = 'paid' then
      return 'already_paid';
    end if;

    update public.consortium_installments
      set status = 'paid', paid_amount = p_amount, paid_at = (now() at time zone 'America/Sao_Paulo')::date
      where id = p_consortium_installment_id;

    update public.consortium_contracts
      set paid_installments = paid_installments + 1
      where id = v_installment_contract;
  end if;

  insert into public.payment_transactions (
    organization_id, evidence_id, match_id, client_id,
    consortium_contract_id, consortium_installment_id,
    amount, status, confirmed_by, auto_confirmed
  ) values (
    v_org_id, p_evidence_id, p_match_id, p_client_id,
    coalesce(v_installment_contract, p_consortium_contract_id), p_consortium_installment_id,
    p_amount, 'conciliado', auth.uid(), p_auto_confirmed
  )
  returning id into v_transaction_id;

  update public.payment_evidences
    set status = 'conciliado', updated_at = now()
    where id = p_evidence_id;

  if p_match_id is not null then
    update public.payment_matches set is_selected = true where id = p_match_id;
  end if;

  return 'confirmed';
end;
$function$;

-- Mesmos privilégios de antes: só usuários autenticados (nunca anon).
revoke execute on function public.confirm_payment(uuid, uuid, uuid, uuid, numeric, uuid, boolean) from public, anon;
grant execute on function public.confirm_payment(uuid, uuid, uuid, uuid, numeric, uuid, boolean) to authenticated, service_role;

notify pgrst, 'reload schema';
