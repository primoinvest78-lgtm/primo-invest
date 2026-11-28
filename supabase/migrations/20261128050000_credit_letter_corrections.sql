-- Cartas de Crédito — correções com motivo (especificação §13).
--
-- "Correções deverão ser registradas com: valor anterior, valor novo, motivo,
-- responsável, data e hora, documento ou evidência."
--
-- Dados da operação da carta passam a ser gravados SÓ pela função abaixo, que no
-- mesmo passo (tudo ou nada):
--  * compara antes × depois campo a campo;
--  * exige motivo (mín. 10 caracteres) quando um valor JÁ PREENCHIDO muda —
--    preencher um campo vazio não é correção e não exige motivo;
--  * aceita documento de evidência, que precisa ser da própria carta;
--  * grava a correção numa tabela só de inclusão e um evento no histórico.
-- Sem FK para documents (evita nova relação contrato↔documento no PostgREST);
-- a evidência é conferida na função.

create table public.credit_letter_corrections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contract_id uuid not null references public.consortium_contracts(id) on delete restrict,
  changes jsonb not null check (jsonb_typeof(changes) = 'array' and jsonb_array_length(changes) > 0),
  is_correction boolean not null,
  reason text,
  evidence_document_id uuid,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint credit_letter_corrections_reason check (
    not is_correction or length(btrim(coalesce(reason, ''))) >= 10)
);

create index idx_credit_letter_corrections_contract on public.credit_letter_corrections (contract_id, created_at desc);

alter table public.credit_letter_corrections enable row level security;
create policy credit_letter_corrections_read on public.credit_letter_corrections
  for select using (is_org_member(organization_id));
-- Sem políticas de escrita: só a função grava; ninguém altera nem apaga.
revoke all on public.credit_letter_corrections from anon;

create trigger trg_audit_credit_letter_corrections
  after insert or update or delete on public.credit_letter_corrections
  for each row execute function write_audit_log();

create or replace function public.update_credit_letter_operation(p jsonb)
returns text
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_contract uuid := (p->>'contract_id')::uuid;
  c public.consortium_contracts%rowtype;
  v_fields text[] := array['operation_type','origin_channel','origin_details','primo_role','primo_role_details',
                           'responsible_id','quota_identifier','adjustment_index'];
  f text;
  v_old jsonb;
  v_new jsonb := coalesce(p->'fields', '{}'::jsonb);
  v_before text;
  v_after text;
  v_changes jsonb := '[]'::jsonb;
  v_is_correction boolean := false;
  v_reason text := nullif(btrim(coalesce(p->>'reason', '')), '');
  v_evidence uuid := nullif(p->>'evidence_document_id', '')::uuid;
begin
  select * into c from public.consortium_contracts where id = v_contract for update;
  if not found then
    raise exception 'Carta não encontrada.';
  end if;
  if not is_org_member(c.organization_id) or is_org_viewer(c.organization_id) then
    raise exception 'Seu perfil não pode alterar os dados da operação.';
  end if;

  v_old := to_jsonb(c);
  foreach f in array v_fields loop
    if not (v_new ? f) then continue; end if;
    v_before := nullif(btrim(coalesce(v_old->>f, '')), '');
    v_after := nullif(btrim(coalesce(v_new->>f, '')), '');
    if v_before is distinct from v_after then
      v_changes := v_changes || jsonb_build_object('field', f, 'before', v_before, 'after', v_after);
      if v_before is not null then v_is_correction := true; end if;
    end if;
  end loop;

  if jsonb_array_length(v_changes) = 0 then
    return 'unchanged';
  end if;
  if v_is_correction and length(coalesce(v_reason, '')) < 10 then
    raise exception 'Informe o motivo da correção (pelo menos 10 caracteres): um dado já preenchido está sendo alterado.';
  end if;
  if v_evidence is not null and not exists (
    select 1 from public.documents where id = v_evidence and consortium_contract_id = c.id) then
    raise exception 'O documento de evidência precisa ser desta carta.';
  end if;

  update public.consortium_contracts set
    operation_type     = case when v_new ? 'operation_type'     then nullif(btrim(coalesce(v_new->>'operation_type', '')), '')     else operation_type end,
    origin_channel     = case when v_new ? 'origin_channel'     then nullif(btrim(coalesce(v_new->>'origin_channel', '')), '')     else origin_channel end,
    origin_details     = case when v_new ? 'origin_details'     then nullif(btrim(coalesce(v_new->>'origin_details', '')), '')     else origin_details end,
    primo_role         = case when v_new ? 'primo_role'         then coalesce(nullif(btrim(coalesce(v_new->>'primo_role', '')), ''), 'TO_CONFIRM') else primo_role end,
    primo_role_details = case when v_new ? 'primo_role_details' then nullif(btrim(coalesce(v_new->>'primo_role_details', '')), '') else primo_role_details end,
    responsible_id     = case when v_new ? 'responsible_id'     then nullif(btrim(coalesce(v_new->>'responsible_id', '')), '')::uuid else responsible_id end,
    quota_identifier   = case when v_new ? 'quota_identifier'   then nullif(btrim(coalesce(v_new->>'quota_identifier', '')), '')   else quota_identifier end,
    adjustment_index   = case when v_new ? 'adjustment_index'   then nullif(btrim(coalesce(v_new->>'adjustment_index', '')), '')   else adjustment_index end
  where id = c.id;

  insert into public.credit_letter_corrections (organization_id, contract_id, changes, is_correction, reason, evidence_document_id)
  values (c.organization_id, c.id, v_changes, v_is_correction, v_reason, v_evidence);

  insert into public.consortium_events (consortium_contract_id, event_type, event_date, description, metadata)
  values (c.id, case when v_is_correction then 'correction' else 'update' end,
          (now() at time zone 'America/Sao_Paulo')::date,
          case when v_is_correction then 'Correção dos dados da operação: ' || v_reason else 'Dados da operação preenchidos.' end,
          jsonb_build_object('changes', v_changes, 'evidence_document_id', v_evidence));
  return case when v_is_correction then 'corrected' else 'updated' end;
end;
$$;

revoke all on function public.update_credit_letter_operation(jsonb) from public, anon;
grant execute on function public.update_credit_letter_operation(jsonb) to authenticated;

notify pgrst, 'reload schema';
