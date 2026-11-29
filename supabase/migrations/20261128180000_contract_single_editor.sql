-- Etapa 3e — Editor único do contrato (28/11/2026).
--
-- Antes havia dois formulários para o MESMO contrato: o de Consórcios
-- (crédito, parcelas, datas, taxas, grupo, cota, situação) e o da carta
-- (tipo, origem, papel, responsável, identificador, índice), cada um
-- gravando por uma função própria. Agora a tela é uma só e grava por esta
-- função, que chama as DUAS funções existentes na mesma transação: se uma
-- recusa (motivo faltando, cota duplicada, evidência errada…), nada é
-- gravado. As regras continuam onde estavam — nada é reescrito aqui.
--
-- O titular (client_id) NÃO é enviado por este editor: mudar o titular é
-- uma transferência e passa pelo fluxo de Transferências (anuência da
-- administradora). A função descarta client_id se vier.

create or replace function public.update_credit_letter_contract(p jsonb)
returns text
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_contract_fields jsonb := coalesce(p->'contract_fields', '{}'::jsonb) - 'client_id';
  v_operation_fields jsonb := coalesce(p->'operation_fields', '{}'::jsonb);
  v_common jsonb := jsonb_build_object(
    'contract_id', p->'contract_id',
    'reason', p->'reason',
    'evidence_document_id', p->'evidence_document_id');
  v1 text := 'unchanged';
  v2 text := 'unchanged';
begin
  if v_contract_fields <> '{}'::jsonb then
    v1 := public.update_consortium_contract(v_common || jsonb_build_object('fields', v_contract_fields));
  end if;
  if v_operation_fields <> '{}'::jsonb then
    v2 := public.update_credit_letter_operation(v_common || jsonb_build_object('fields', v_operation_fields));
  end if;
  return case
    when 'corrected' in (v1, v2) then 'corrected'
    when 'updated' in (v1, v2) then 'updated'
    else 'unchanged'
  end;
end;
$$;

revoke execute on function public.update_credit_letter_contract(jsonb) from public, anon;
grant execute on function public.update_credit_letter_contract(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';
