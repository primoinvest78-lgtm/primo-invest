-- Gestão Financeira — dados de EXEMPLO (30/11/2026).
--
-- Para ver o módulo funcionando antes de lançar dados reais: um botão
-- "Carregar exemplos" cria contas, receitas, despesas, pagamentos (inteiros,
-- parciais e com multa), uma transferência e divisões por área, tudo
-- marcado como exemplo (is_sample) e com "(exemplo)" no nome. "Remover
-- exemplos" apaga SÓ o que é exemplo — é a única exclusão do módulo, e ela
-- recusa se algum dado real estiver ligado às contas de exemplo.
--
-- As datas são relativas a hoje (fuso de Brasília): três meses de
-- histórico, contas vencidas, vencendo hoje, nos próximos dias e no futuro.
-- Os pagamentos passam pelas mesmas travas do uso normal.

alter table public.finance_accounts add column if not exists is_sample boolean not null default false;
alter table public.finance_entries add column if not exists is_sample boolean not null default false;
alter table public.finance_movements add column if not exists is_sample boolean not null default false;

-- Auxiliar: cria um lançamento de exemplo, a divisão por área e (se houver) o pagamento.
create or replace function public.finance_sample_entry(
  p_org uuid,
  p_kind text,
  p_description text,
  p_category text,
  p_nature text,
  p_amount numeric,
  p_due date,
  p_counterparty text,
  p_account uuid,
  p_centers jsonb,
  p_paid numeric default null,
  p_paid_on date default null,
  p_settles boolean default false,
  p_method text default 'pix'
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_cat uuid;
  v_entry uuid;
  v_item jsonb;
  v_center uuid;
begin
  select id into v_cat from public.finance_categories
   where organization_id = p_org and kind = p_kind and lower(name) = lower(p_category) limit 1;
  if v_cat is null then
    select id into v_cat from public.finance_categories
     where organization_id = p_org and kind = p_kind and is_active order by sort_order limit 1;
  end if;
  if v_cat is null then
    raise exception 'Cadastre ao menos uma categoria de % antes de carregar os exemplos.',
      case when p_kind = 'income' then 'receita' else 'despesa' end using errcode = 'P0001';
  end if;

  insert into public.finance_entries
    (organization_id, kind, description, category_id, account_id, amount, due_date, nature, payment_method, counterparty, is_sample, notes)
  values (p_org, p_kind, p_description, v_cat, p_account, p_amount, p_due,
          case when p_kind = 'expense' then p_nature else null end, p_method, p_counterparty, true,
          'Dado de exemplo — use "Remover exemplos" na Visão geral para apagar.')
  returning id into v_entry;

  for v_item in select * from jsonb_array_elements(coalesce(p_centers, '[]'::jsonb)) loop
    select id into v_center from public.finance_cost_centers
     where organization_id = p_org and lower(name) = lower(v_item ->> 'name') limit 1;
    if v_center is not null then
      insert into public.finance_entry_allocations (organization_id, entry_id, cost_center_id, share)
      values (p_org, v_entry, v_center, (v_item ->> 'share')::numeric)
      on conflict (entry_id, cost_center_id) do nothing;
    end if;
  end loop;

  if p_paid is not null and p_paid > 0 then
    insert into public.finance_movements
      (organization_id, kind, entry_id, account_id, direction, amount, moved_on, settles_entry, method, is_sample)
    values (p_org, 'payment', v_entry, p_account, case when p_kind = 'income' then 'in' else 'out' end,
            p_paid, p_paid_on, p_settles, p_method, true);
  end if;
  return v_entry;
end;
$$;

revoke all on function public.finance_sample_entry(uuid, text, text, text, text, numeric, date, text, uuid, jsonb, numeric, date, boolean, text) from public, anon, authenticated;

create or replace function public.finance_load_samples(p_org uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_m0 date := date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date;
  v_bank uuid;
  v_cash uuid;
  v_month date;
  v_due date;
  v_i integer;
  v_count integer := 0;
  v_comm numeric[] := array[12000, 9500, 14000];
begin
  if not has_permission(p_org, 'finance.write') then
    raise exception 'Seu perfil não pode lançar na Gestão Financeira.' using errcode = '42501';
  end if;
  if exists (select 1 from public.finance_entries where organization_id = p_org and is_sample) then
    raise exception 'Os exemplos já estão carregados. Use "Remover exemplos" antes de carregar de novo.' using errcode = 'P0001';
  end if;

  -- Conta de exemplo que ficou inativa numa remoção anterior é reaproveitada.
  update public.finance_accounts set is_active = true, opening_balance = 50000, opening_date = (v_m0 - interval '2 months')::date
   where organization_id = p_org and is_sample and name = 'Conta movimento (exemplo)'
  returning id into v_bank;
  if v_bank is null then
    insert into public.finance_accounts (organization_id, name, kind, bank_name, opening_balance, opening_date, is_sample)
    values (p_org, 'Conta movimento (exemplo)', 'bank', 'Banco de exemplo', 50000, (v_m0 - interval '2 months')::date, true)
    returning id into v_bank;
  end if;
  update public.finance_accounts set is_active = true, opening_balance = 2000, opening_date = (v_m0 - interval '2 months')::date
   where organization_id = p_org and is_sample and name = 'Caixa interno (exemplo)'
  returning id into v_cash;
  if v_cash is null then
    insert into public.finance_accounts (organization_id, name, kind, opening_balance, opening_date, is_sample)
    values (p_org, 'Caixa interno (exemplo)', 'cash', 2000, (v_m0 - interval '2 months')::date, true)
    returning id into v_cash;
  end if;

  -- Três meses: aluguel e sistema (fixos), comissão recebida.
  for v_i in 0..2 loop
    v_month := (v_m0 - make_interval(months => 2 - v_i))::date;

    v_due := v_month + 9;
    perform public.finance_sample_entry(p_org, 'expense', 'Aluguel do escritório (exemplo)', 'Aluguel', 'fixed', 3500, v_due,
      'Imobiliária de exemplo', v_bank, '[{"name":"Administração","share":100}]',
      case when v_due < v_today then 3500 end, case when v_due < v_today then v_due end, true, 'boleto');

    v_due := v_month + 14;
    perform public.finance_sample_entry(p_org, 'expense', 'Sistema de gestão (exemplo)', 'Tecnologia', 'fixed', 1000, v_due,
      'Fornecedor de software de exemplo', v_bank, '[{"name":"Tecnologia","share":60},{"name":"Comercial","share":40}]',
      case when v_due < v_today then 1000 end, case when v_due < v_today then v_due end, true, 'cartao_credito');

    v_due := v_month + 19;
    perform public.finance_sample_entry(p_org, 'income', 'Comissão de venda de cotas (exemplo)', 'Comissões', null, v_comm[v_i + 1], v_due,
      'Cliente de exemplo', v_bank, '[]',
      case when v_due < v_today then v_comm[v_i + 1] end, case when v_due < v_today then v_due end, true, 'transferencia');
    v_count := v_count + 3;
  end loop;

  -- Mês passado: marketing, contabilidade, compra de bem e conta paga com multa.
  v_month := (v_m0 - interval '1 month')::date;
  perform public.finance_sample_entry(p_org, 'expense', 'Campanha de anúncios (exemplo)', 'Marketing', 'variable', 2400, v_month + 11,
    'Agência de exemplo', v_bank, '[{"name":"Marketing","share":100}]', 2400, v_month + 11, true, 'pix');
  perform public.finance_sample_entry(p_org, 'expense', 'Serviços de contabilidade (exemplo)', 'Jurídico e contábil', 'fixed', 1800, v_month + 5,
    'Escritório contábil de exemplo', v_bank, '[{"name":"Financeiro","share":100}]', 1800, v_month + 5, true, 'boleto');
  perform public.finance_sample_entry(p_org, 'expense', 'Notebook para a equipe (exemplo)', 'Equipamentos e mobiliário', 'asset', 6500, v_month + 20,
    'Loja de exemplo', v_bank, '[{"name":"Tecnologia","share":100}]', 6500, v_month + 20, true, 'cartao_credito');
  perform public.finance_sample_entry(p_org, 'expense', 'Conta de energia — paga com multa (exemplo)', 'Despesas administrativas', 'fixed', 620, v_month + 8,
    'Distribuidora de exemplo', v_bank, '[{"name":"Infraestrutura","share":100}]', 640, v_month + 12, true, 'boleto');
  v_count := v_count + 4;

  -- Situações de hoje: vencida, parcial em atraso, vence hoje, próximos 7 e 30 dias.
  perform public.finance_sample_entry(p_org, 'expense', 'Internet e telefonia (exemplo)', 'Tecnologia', 'fixed', 450, v_today - 5,
    'Operadora de exemplo', v_bank, '[{"name":"Infraestrutura","share":100}]');
  perform public.finance_sample_entry(p_org, 'income', 'Assessoria em consórcio — recebida em parte (exemplo)', 'Receitas de operações de consórcio', null, 8000, v_today - 10,
    'Cliente de exemplo', v_bank, '[]', 3000, v_today - 8, false, 'pix');
  perform public.finance_sample_entry(p_org, 'expense', 'Tarifas bancárias (exemplo)', 'Tarifas bancárias', 'variable', 89.90, v_today,
    'Banco de exemplo', v_bank, '[{"name":"Financeiro","share":100}]', null, null, false, 'debito_automatico');
  perform public.finance_sample_entry(p_org, 'expense', 'Impostos do mês (exemplo)', 'Impostos e taxas', 'variable', 2100, v_today + 4,
    'Receita pública (exemplo)', v_bank, '[{"name":"Financeiro","share":100}]', null, null, false, 'boleto');
  perform public.finance_sample_entry(p_org, 'income', 'Comissão a receber (exemplo)', 'Comissões', null, 6000, v_today + 12,
    'Cliente de exemplo', v_bank, '[]', null, null, false, 'transferencia');
  perform public.finance_sample_entry(p_org, 'expense', 'Evento comercial com clientes (exemplo)', 'Comercial e vendas', 'extraordinary', 3800, v_today + 20,
    'Espaço de eventos de exemplo', v_bank, '[{"name":"Comercial","share":70},{"name":"Marketing","share":30}]', null, null, false, 'pix');
  v_count := v_count + 6;

  -- Transferência do banco para o caixa no mês passado.
  insert into public.finance_movements (organization_id, kind, transfer_group_id, account_id, direction, amount, moved_on, notes, is_sample)
  select p_org, 'transfer', g, a, d, 1500, (v_m0 - interval '1 month')::date + 2, 'Reforço do caixa (exemplo)', true
    from (select gen_random_uuid() as g) x,
         (values (v_bank, 'out'), (v_cash, 'in')) as t(a, d);

  return v_count;
end;
$$;

create or replace function public.finance_remove_samples(p_org uuid)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_count integer;
begin
  if not has_permission(p_org, 'finance.write') then
    raise exception 'Seu perfil não pode lançar na Gestão Financeira.' using errcode = '42501';
  end if;

  -- Dinheiro real ATIVO numa conta de exemplo? Não apaga nada e explica.
  if exists (
    select 1
      from public.finance_movements m
      join public.finance_accounts a on a.id = m.account_id and a.is_sample
      left join public.finance_entries e on e.id = m.entry_id
     where m.organization_id = p_org and m.status = 'active'
       and (
         (m.kind = 'payment' and not coalesce(e.is_sample, false))
         or (m.kind = 'transfer' and exists (
               select 1 from public.finance_movements o
                 join public.finance_accounts oa on oa.id = o.account_id
                where o.transfer_group_id = m.transfer_group_id and not oa.is_sample))
       )
  ) then
    raise exception 'Há pagamentos ou transferências reais nas contas de exemplo. Estorne-os e registre de novo numa conta real; depois tente outra vez.' using errcode = 'P0001';
  end if;

  -- Lançamento real que só PREVIA uma conta de exemplo: a conta prevista fica em branco.
  perform set_config('primo.finance_sync', 'on', true);
  update public.finance_entries e
     set account_id = null
   where e.organization_id = p_org and not e.is_sample and e.status <> 'settled'
     and e.account_id in (select id from public.finance_accounts where organization_id = p_org and is_sample);
  perform set_config('primo.finance_sync', 'off', true);

  -- Exemplos: divisões, pagamentos, transferências só entre contas de exemplo e lançamentos.
  delete from public.finance_entry_allocations
   where entry_id in (select id from public.finance_entries where organization_id = p_org and is_sample);
  delete from public.finance_movements
   where organization_id = p_org
     and entry_id in (select id from public.finance_entries where organization_id = p_org and is_sample);
  delete from public.finance_movements m
   where m.organization_id = p_org and m.kind = 'transfer'
     and not exists (
       select 1 from public.finance_movements o
         join public.finance_accounts oa on oa.id = o.account_id
        where o.transfer_group_id = m.transfer_group_id and not oa.is_sample);
  delete from public.finance_entries where organization_id = p_org and is_sample;
  get diagnostics v_count = row_count;

  -- Contas de exemplo: apagadas; se ainda guardam histórico real (estornado), só ficam inativas.
  delete from public.finance_accounts a
   where a.organization_id = p_org and a.is_sample
     and not exists (select 1 from public.finance_movements m where m.account_id = a.id)
     and not exists (select 1 from public.finance_entries e where e.account_id = a.id);
  update public.finance_accounts set is_active = false where organization_id = p_org and is_sample;
  return v_count;
end;
$$;

revoke all on function public.finance_load_samples(uuid) from public, anon;
revoke all on function public.finance_remove_samples(uuid) from public, anon;
grant execute on function public.finance_load_samples(uuid) to authenticated;
grant execute on function public.finance_remove_samples(uuid) to authenticated;

notify pgrst, 'reload schema';
