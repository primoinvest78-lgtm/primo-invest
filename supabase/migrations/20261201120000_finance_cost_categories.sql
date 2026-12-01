-- Gestão Financeira — categorias de custos fixos, variáveis e extraordinários
-- exatamente como no pedido (item 5.1), já com o tipo da despesa (01/12/2026).
--
-- Só ACRESCENTA categorias sugeridas (editáveis, podem ser desativadas);
-- nada existente é apagado ou renomeado. Também cria a área "Serviços
-- profissionais", que faltava nas despesas operacionais.

insert into public.finance_categories (organization_id, kind, name, suggested, sort_order, default_nature)
select o.id, 'expense', v.name, true, v.ord, v.nature
from public.organizations o
cross join (values
  -- Custos fixos
  ('Internet', 20, 'fixed'),
  ('Telefonia', 21, 'fixed'),
  ('Sistemas e softwares', 22, 'fixed'),
  ('Hospedagem e infraestrutura digital', 23, 'fixed'),
  ('Salários e remunerações fixas', 24, 'fixed'),
  ('Contabilidade', 25, 'fixed'),
  ('Serviços contratados recorrentes', 26, 'fixed'),
  -- Custos variáveis
  ('Comissões comerciais', 30, 'variable'),
  ('Campanhas de publicidade', 31, 'variable'),
  ('Taxas por transação', 32, 'variable'),
  ('Serviços cobrados por utilização', 33, 'variable'),
  ('Custos de aquisição de clientes', 34, 'variable'),
  ('Despesas relacionadas a vendas', 35, 'variable'),
  -- Despesas extraordinárias e compra de bens
  ('Compra de equipamentos', 40, 'asset'),
  ('Aquisição de mobiliário', 41, 'asset'),
  ('Reformas', 42, 'extraordinary'),
  ('Investimentos em estrutura', 43, 'asset'),
  ('Gastos não recorrentes', 44, 'extraordinary')
) as v(name, ord, nature)
on conflict do nothing;

-- Se alguma dessas já existia sem tipo, recebe o tipo do pedido.
update public.finance_categories c
   set default_nature = v.nature
  from (values
    ('Aluguel', 'fixed'), ('Internet', 'fixed'), ('Telefonia', 'fixed'), ('Sistemas e softwares', 'fixed'),
    ('Hospedagem e infraestrutura digital', 'fixed'), ('Salários e remunerações fixas', 'fixed'), ('Contabilidade', 'fixed'),
    ('Serviços contratados recorrentes', 'fixed'), ('Comissões comerciais', 'variable'), ('Campanhas de publicidade', 'variable'),
    ('Taxas por transação', 'variable'), ('Serviços cobrados por utilização', 'variable'), ('Custos de aquisição de clientes', 'variable'),
    ('Despesas relacionadas a vendas', 'variable'), ('Compra de equipamentos', 'asset'), ('Aquisição de mobiliário', 'asset'),
    ('Reformas', 'extraordinary'), ('Investimentos em estrutura', 'asset'), ('Gastos não recorrentes', 'extraordinary')
  ) as v(name, nature)
 where c.kind = 'expense' and c.default_nature is null and lower(c.name) = lower(v.name);

insert into public.finance_cost_centers (organization_id, name, suggested, sort_order)
select o.id, 'Serviços profissionais', true, 8
from public.organizations o
on conflict do nothing;

notify pgrst, 'reload schema';
