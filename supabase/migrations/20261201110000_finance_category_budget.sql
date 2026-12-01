-- Gestão Financeira — orçamento mensal por categoria (01/12/2026).
--
-- Versão simples do item 9 do pedido: cada categoria de DESPESA pode ter um
-- "orçamento mensal" (valor que a Primo Invest pretende gastar por mês).
-- O painel compara orçado × realizado e o sino avisa em 80% e acima de 100%.
-- Sem tabela nova: é uma coluna da própria categoria, editada na tela de
-- Categorias (mesma permissão finance.write; tudo na auditoria).

alter table public.finance_categories
  add column if not exists monthly_budget numeric(16, 2)
  check (monthly_budget is null or monthly_budget >= 0);

notify pgrst, 'reload schema';
