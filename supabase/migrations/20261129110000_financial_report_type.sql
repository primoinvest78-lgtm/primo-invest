-- Etapa 4d — Relatório Financeiro na Central de Relatórios (29/11/2026).
--
-- 1. Novo tipo "financeiro" em reports e report_templates.
-- 2. Trava restritiva: um relatório financeiro guardado (o snapshot com os
--    números do dinheiro da Primo Invest) só é lido, criado ou alterado por
--    quem tem a permissão "Ver o financeiro da Primo Invest" (finance.read).
--    Os demais tipos continuam exatamente como estão.

alter table public.reports drop constraint if exists reports_type_check;
alter table public.reports add constraint reports_type_check
  check (type = any (array['patrimonial', 'investimentos', 'cliente', 'consorcios', 'operacional', 'executivo', 'financeiro']));

alter table public.report_templates drop constraint if exists report_templates_type_check;
alter table public.report_templates add constraint report_templates_type_check
  check (type = any (array['patrimonial', 'investimentos', 'cliente', 'consorcios', 'operacional', 'executivo', 'financeiro']));

drop policy if exists reports_financial_only_finance on public.reports;
create policy reports_financial_only_finance on public.reports
  as restrictive for all to authenticated
  using (type <> 'financeiro' or has_permission(organization_id, 'finance.read'))
  with check (type <> 'financeiro' or has_permission(organization_id, 'finance.read'));

notify pgrst, 'reload schema';
