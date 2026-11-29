-- Nomes de exemplo sem instituições de terceiros (29/11/2026, pedido do usuário).
--
-- A administradora de exemplo "Porto Consórcios" passa a se chamar
-- "Administradora Exemplo" (nome neutro e fictício: a Primo Invest NÃO é
-- administradora de consórcio, então o nome dela não vai nesse campo).
-- Só dados de demonstração; a auditoria antiga NÃO é reescrita (histórico).

-- 1. Cadastro central da administradora (o id continua o mesmo).
update public.consortium_administrators
   set name = 'Administradora Exemplo'
 where name = 'Porto Consórcios';

-- 2. Texto do nome guardado nas cartas (o gatilho de sincronia confere com o id).
update public.consortium_contracts
   set administrator_name = 'Administradora Exemplo'
 where administrator_name = 'Porto Consórcios';

-- 3. Demais lugares que guardam o nome em texto (hoje vazios, por segurança).
update public.consortium_groups
   set administrator_name = 'Administradora Exemplo'
 where administrator_name = 'Porto Consórcios';
update public.consortium_draw_rules
   set administrator_name = 'Administradora Exemplo'
 where administrator_name = 'Porto Consórcios';

-- 4. Título do alerta já registrado no painel de inteligência.
update public.intelligence_insight_events
   set insight_title = replace(insight_title, 'Porto Consórcios', 'Administradora Exemplo')
 where insight_title like '%Porto Consórcios%';
