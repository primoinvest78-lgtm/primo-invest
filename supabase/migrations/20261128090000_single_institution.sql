-- Etapa 1 da reestruturação (28/11/2026): a PRIMO INVEST é UMA instituição
-- própria, não uma plataforma para várias empresas.
--
-- 1. Instituição única. A coluna organization_id continua em todas as
--    tabelas (é a fronteira de segurança: equipe × clientes × pessoas de
--    fora), mas o banco passa a aceitar UMA só linha em organizations.
--    Nenhuma tela cria organização; isto garante que nem por engano.
create unique index if not exists organizations_single_institution
  on public.organizations ((true));

comment on table public.organizations is
  'A PRIMO INVEST (linha única, travada por organizations_single_institution). Não é cadastro de empresas clientes.';

-- 2. Nomes das permissões: "organização" → "dados da instituição".
--    Só o texto exibido muda; o código (code) continua o mesmo.
update public.permissions set name = 'Administrar dados da instituição'
  where name = 'Administrar organização';
update public.permissions set name = 'Visualizar dados da instituição'
  where name = 'Visualizar organização';

-- 3. Estado verdadeiro das integrações. Nenhum conector externo existe
--    ainda (só o calendário, que é um link próprio). Uma integração
--    marcada "ativa" sem conector mostrava uma conexão que não existe:
--    volta para "inativa". activated_at/activated_by ficam como histórico,
--    e a mudança entra na auditoria pelo gatilho da tabela.
update public.integration_connections
  set status = 'inactive'
  where status = 'active'
    and provider <> 'calendario';

notify pgrst, 'reload schema';
