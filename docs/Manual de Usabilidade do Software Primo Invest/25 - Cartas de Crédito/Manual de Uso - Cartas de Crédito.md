# Manual de Uso — Cartas de Crédito

**Onde fica:** menu lateral → grupo **Cartas de Crédito**, logo abaixo de **Consórcios**. São três itens, cada um com uma função própria:

| Item | Para que serve | Endereço |
|---|---|---|
| **Visão geral** | Números do módulo, o que precisa de atenção e gráficos | /cartas-de-credito |
| **Carteira de Cartas** | Lista de todas as cartas, com busca e filtros; cada carta tem sua ficha | /cartas-de-credito/carteira |
| **Extratos e Valores** | Registrar e consultar os valores das cartas (crédito atualizado, saldo devedor…) | /cartas-de-credito/extratos |

**Cartas de Crédito** e **Consórcios** são módulos separados. Os contratos cadastrados em **Consórcios → Contratos** aparecem automaticamente como cartas aqui. Crédito, parcelas, lances, documentos e datas do contrato continuam sendo editados em Consórcios; este módulo cuida da **gestão da carta**: dados da operação, valores conferidos e acompanhamento.

O PRIMO **nunca é apresentado como administradora**. O papel do PRIMO em cada operação começa como *"A confirmar"* e só muda quando alguém define.

---

## 1. Visão geral

Todos os números vêm dos registros do sistema — nada é estimado ou fictício.

### 1.1 Indicadores

Cada cartão é clicável:

- **Cartas vigentes** — cartas que não foram transferidas nem canceladas, e quantos clientes as têm.
- **Crédito contratado** — soma do crédito das cartas vigentes.
- **Valor atualizado** — soma do crédito atualizado **dos extratos registrados**. Embaixo aparece quantas cartas têm extrato (ex.: *"1 de 2 com extrato"*); cartas sem extrato não entram na soma.
- **Contempladas** — e quantas ainda não foram contempladas.
- **Créditos em análise** — operações de crédito pós-contemplação em análise, liberadas e utilizadas (abre o Motor de apuração).

### 1.2 Atenção necessária

O que precisa de ação, do mais urgente para o menos urgente (faixa vermelha, laranja ou azul). Clique num item para ir direto ao lugar certo:

- **Parcelas em atraso** — por carta;
- **Assembleia em breve** — nos próximos 30 dias;
- **Contemplações aguardando homologação**;
- **Análise de crédito parada** — sem movimento há mais de 15 dias;
- **Sem extrato registrado / Valores desatualizados** — sem extrato ou com o último há mais de 60 dias (abre **Extratos e Valores** já na carta);
- **Papel do PRIMO a confirmar**.

### 1.3 Gráficos

**Contempladas × não contempladas**, **Cartas por situação**, **Cartas por categoria** e **Cartas por administradora**. Passe o mouse sobre as barras para ver os números.

---

## 2. Carteira de Cartas

### 2.1 Indicadores

- **Cartas vigentes** — clique para limpar os filtros.
- **Contempladas** — clique para mostrar só as contempladas.
- **Crédito contratado**.
- **Valor atualizado** e **Saldo devedor** — somente de extratos registrados, com a cobertura embaixo (*"x de y com extrato"*).
- **Valores desatualizados** — sem extrato ou com extrato de mais de 60 dias. Clique para filtrá-las.

### 2.2 Filtros

- **Buscar** — nome do cliente, **CPF/CNPJ** (com ou sem pontuação), grupo, cota, contrato, administradora ou bem. Acentos e maiúsculas não importam.
- **Administradora**, **Categoria**, **Cliente**, **Contemplação**, **Situação** e **Valores** (desatualizados ou em dia).
- **Incluir transferidas e canceladas** — por padrão a carteira mostra só as cartas vigentes.
- **Limpar filtros**.

### 2.3 Tabela

Colunas: **Cliente**, **Administradora** (e categoria), **Grupo · Cota**, **Crédito**, **Valor atualizado**, **Saldo devedor**, **Parcelas** (pagas e restantes), **Situação** (e se está contemplada), **Atualização** e **Responsável**.

- Valor atualizado e saldo devedor mostram a data de referência do extrato (em vermelho se desatualizado). Sem extrato: *"sem extrato"*.
- **Clique no título de uma coluna** para ordenar; de novo para inverter.
- 20 cartas por página — **Anterior** / **Próxima**.
- **Clique no nome do cliente** para abrir a **ficha da carta**.
- No fim de cada linha, sempre visíveis: o botão verde **Extrato** (abre **Extratos e Valores** com o formulário já aberto para essa carta) e o **lápis** (**Dados da operação**).

---

## 3. Ficha da carta

Página de consulta da carta. No topo: **nome do cliente**, administradora, grupo, cota e contrato, e os selos **Crédito**, **Contemplada / Não contemplada** e **Operação** (código curto da operação). Botões:

- **Registrar extrato** (verde) — abre **Extratos e Valores** com o formulário pronto para esta carta;
- **Editar operação** — abre **Dados da operação** (seção 5);
- **Contrato em Consórcios** — abre o contrato no módulo Consórcios (parcelas, lances, documentos, histórico);
- **Voltar à Carteira de Cartas**.

Blocos:

- **Valores conferidos** — crédito atualizado, saldo devedor, total pago e data de referência do último extrato, com a fonte e o grau de confirmação. Link **Histórico de extratos**.
- **Operação** — Tipo de operação, Origem, Responsável, Papel do PRIMO, Índice de reajuste e Identificação da cota.
- **Dados essenciais** — Crédito contratado, Parcelas pagas e restantes, Adesão, Contemplação e Última atualização.

---

## 4. Extratos e Valores

Histórico dos valores das cartas informados pela administradora ou por outra fonte. **Nada é sobrescrito e nada é apagado.**

- **Carta** — escolha a carta no seletor. Em *"Todas as cartas (resumo)"* aparece a lista com o último extrato de cada carta e o botão **Registrar extrato**.
- **Registrar extrato** — informe a **Data de referência** (não pode ser futura), a **Fonte** (*Extrato da administradora*, *Portal da administradora*, *Declaração da administradora*, *Informado pelo cliente*, *Cálculo interno* ou *Outra fonte*, com detalhe) e o **Grau de confirmação** (*Confirmado*, *Estimado* ou *Pendente de confirmação*). Preencha só os valores que constam na fonte. Valores podem ser digitados como **1.234,56**.
- **Documento comprobatório** — escolha um documento já enviado ao contrato (em **Consórcios → Contratos → aba Documentos**). Sem documento, o extrato fica marcado *"Sem documento comprobatório"*.
- **Líquido estimado** é o valor informado pela fonte — o sistema não calcula o líquido por conta própria.
- **Corrigir** — cria um novo extrato que substitui o anterior; é obrigatório explicar o **motivo** (pelo menos 10 caracteres). O anterior continua visível como *"Substituído por correção"*.
- Uma carta com extratos não pode ser excluída em Consórcios, para preservar o histórico financeiro.

---

## 5. Dados da operação

Pelo **lápis** na Carteira ou por **Editar operação** na ficha:

- **Tipo de operação** — *Nova cota (adesão)*, *Cota contemplada adquirida* ou *Cota recebida por transferência*;
- **Origem** — *Venda direta*, *Indicação*, *Parceiro*, *Corretor*, *Transferência* ou *Outra origem*, com detalhe;
- **Papel do PRIMO nesta operação** — *A confirmar*, *Representação comercial*, *Assessoria*, *Intermediação* ou *Outro*, com observação;
- **Responsável pela operação** — alguém da equipe;
- **Identificação da cota** (se diferente do número) e **Índice de reajuste**.

Clique em **Salvar**. Perfil **Visualizador** só consulta: os botões de registrar e editar não aparecem.

---

## 6. Perguntas frequentes

**Por que o valor atualizado da Visão geral é menor que o crédito contratado?**
Ele só soma cartas que têm extrato registrado. Veja a cobertura embaixo do número.

**Errei um valor no extrato. Como apago?**
Extratos não são apagados. Use **Corrigir** e informe o motivo — o histórico mostra o valor antigo e o corrigido.

**Onde registro parcelas e lances?**
Em **Consórcios → Contratos** (ou pelo botão **Contrato em Consórcios** na ficha da carta).
