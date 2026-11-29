-- Etapa 4a (ajuste, 28/11/2026): o comprovante costuma ser anexado DEPOIS
-- do pagamento. A trava de "lançamento baixado/cancelado não muda" passa a
-- deixar mudar também o comprovante (document_id), além das observações.
-- Valor, datas, conta, categoria e situação continuam travados.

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
      if (to_jsonb(new) - 'notes' - 'document_id' - 'updated_at') <> (to_jsonb(old) - 'notes' - 'document_id' - 'updated_at') then
        raise exception 'Lançamento cancelado não pode ser alterado.';
      end if;
    elsif old.status = 'settled' then
      if new.status = 'cancelled' then
        -- estorno: só muda status e motivo
        if (to_jsonb(new) - 'status' - 'cancel_reason' - 'notes' - 'document_id' - 'updated_at')
           <> (to_jsonb(old) - 'status' - 'cancel_reason' - 'notes' - 'document_id' - 'updated_at') then
          raise exception 'No estorno, só a situação e o motivo mudam.';
        end if;
      elsif (to_jsonb(new) - 'notes' - 'document_id' - 'updated_at') <> (to_jsonb(old) - 'notes' - 'document_id' - 'updated_at') then
        raise exception 'Lançamento já baixado não pode ser alterado. Para desfazer, cancele com motivo (estorno) e lance de novo.';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

notify pgrst, 'reload schema';
