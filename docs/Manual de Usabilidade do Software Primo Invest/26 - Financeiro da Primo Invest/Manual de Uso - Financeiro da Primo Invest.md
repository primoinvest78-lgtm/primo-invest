# Manual de Uso — Gestão Financeira da Primo Invest

**Software:** Primo Invest
**Módulo:** Gestão Financeira (Visão geral, Receitas, Despesas, Contas a pagar, Contas a receber, Fluxo de caixa, Resultado e relatórios, Retrato financeiro, Fechamento do mês, Todos os lançamentos, Comissões, Regras de comissão, Contas e Categorias e centros de custo)
**Onde fica:** menu lateral → grupo **Gestão Financeira**.

---

## 1. Para que serve

Controla **o dinheiro da própria Primo Invest**: de onde vem, para onde vai, o que a empresa tem a pagar e a receber, o que já foi pago e recebido (inteiro ou em parte), o saldo de cada conta, qual área da empresa gasta mais e o resultado mês a mês.

**Não confunda com o dinheiro dos clientes.** O patrimônio dos clientes fica em **Patrimônio**, os comprovantes das parcelas deles ficam em **Pagamentos**, e os valores de cartas de crédito e grupos de consórcio ficam nos módulos próprios. A Gestão Financeira nunca mexe nesses dados nem soma esses valores ao caixa da empresa. Quando uma operação de cliente gera dinheiro para a Primo Invest (uma comissão, por exemplo), lança-se aqui **só a parte que é da empresa**.

A Gestão Financeira **não substitui a contabilidade**. Ela organiza a operação; o contador continua responsável pelos registros contábeis e fiscais.

### Quem pode usar

Pela matriz de permissões (Administração → Perfis e permissões):

- **Ver o financeiro da Primo Invest** — abrir o painel, os lançamentos, as contas, as categorias, os centros de custo e os comprovantes;
- **Lançar e dar baixa no financeiro** — criar e editar lançamentos, registrar pagamentos e recebimentos, estornar, transferir entre contas, cancelar e cuidar de contas, categorias e centros de custo.

As duas começam com **Administrador**, **Gestor** e **Financeiro**. Quem não tem a permissão vê o aviso *"Seu perfil não tem acesso ao financeiro da Primo Invest."* e o banco de dados não entrega nenhum número. As regras valem no banco de dados, não só na tela.

### Três ideias que valem para o módulo inteiro

1. **Previsto não é realizado.** Um lançamento em aberto é só uma previsão: não mexe no saldo. O saldo e o *realizado* mudam **só quando um pagamento ou recebimento é registrado**, na data e no valor desse registro.
2. **Pagamento pode ser parcial.** Um lançamento pode receber vários pagamentos. Ele fica *Parcialmente pago* até que a soma cubra o valor — aí passa sozinho a *Pago*. O valor original nunca se perde.
3. **Nada é apagado.** Para desfazer, **estorna-se com motivo**. Tudo vai para a **Auditoria** (quem fez, quando e o quê).

---

## 2. Visão geral (painel estilo Power BI)

### Dados de exemplo

Para ver o módulo funcionando antes de lançar dados reais, quem pode lançar no financeiro vê no topo da Visão geral o quadro **Dados de exemplo**:

- **Carregar exemplos** — cria duas contas (*Conta movimento (exemplo)* e *Caixa interno (exemplo)*) e um cenário de três meses: aluguel e sistema mensais (o sistema dividido entre Tecnologia e Comercial), comissões recebidas, campanha de anúncios, contabilidade, compra de um notebook (*Compra de bens*), uma conta de energia paga com multa, uma receita recebida em parte e já atrasada, uma conta vencida, uma que vence hoje, outras nos próximos dias e uma transferência do banco para o caixa. As datas acompanham o dia de hoje. Tudo leva *(exemplo)* no nome e a etiqueta **Exemplo** na lista.
- **Exemplos de custos:** junto com os exemplos básicos entram também exemplos nas categorias de custo fixo (Internet, Telefonia, Sistemas e softwares, Hospedagem, Salários, Contabilidade, Serviços contratados recorrentes), de custo variável (Comissões comerciais, Campanhas de publicidade, Taxas por transação, Serviços cobrados por utilização, Custos de aquisição de clientes, Despesas relacionadas a vendas), despesas extraordinárias (Reformas, Gastos não recorrentes) e compra de bens (Compra de equipamentos, Aquisição de mobiliário), em três meses até o mês atual — o que já venceu entra pago, o resto fica a pagar. Se os exemplos básicos já estavam carregados, use **Criar exemplos de custos fixos e variáveis**.
- **Remover exemplos** → **Sim, remover** — apaga **só** os exemplos. É a única exclusão do módulo. Os dados reais não são tocados: se um lançamento real só *previa* uma conta de exemplo, a conta prevista fica em branco; se um pagamento real ativo foi registrado numa conta de exemplo, a remoção é recusada até ele ser estornado e registrado numa conta real. Depois de remover, dá para carregar de novo.

### 2.1 Segmentações (faixa azul-marinho no topo)

- **Período** — **Hoje**, **Esta semana** (desde segunda-feira), **Este mês** (o padrão), **Mês anterior**, **Últimos 3 meses**, **Últimos 6 meses**, **Este ano**, **Ano anterior** ou **Período personalizado** (campos **De** e **Até**). Todos os cartões e gráficos mudam juntos;
- **Conta** — *Todas* ou uma conta;
- **Tipo** — *Tudo*, *Receitas* ou *Despesas*.

### 2.2 Os indicadores principais

Cada cartão mostra o **valor em reais**, a **explicação curta** do que representa (escrita no próprio cartão), a **comparação com o período anterior** de mesmo tamanho (▲ verde quando melhora, ▼ vermelho quando piora) e **Ver lançamentos →**, que abre a lista que forma o número. O nome acompanha o período escolhido (em *Este mês*: "Receitas do mês"; em *Esta semana*: "Receitas da semana"…).

| Cartão | O que representa | Abre |
|---|---|---|
| **Saldo disponível** | Dinheiro efetivamente disponível hoje nas contas e caixas cadastrados (comparado com o saldo no início do período) | Contas |
| **Receitas do mês** | Total de entradas efetivamente recebidas no período | Receitas quitadas |
| **Despesas do mês** | Total de saídas efetivamente pagas no período | Despesas quitadas |
| **Resultado operacional** | Receitas menos despesas do dia a dia — **compras de bens ficam de fora**; mostra *superávit* ou *déficit*. **Não é o saldo bancário** | Resultado e relatórios |
| **Contas a pagar** | Total de obrigações ainda não pagas (pelo que falta), com quanto já está vencido e quanto vence em 7 dias | Contas a pagar |
| **Contas a receber** | Total de valores ainda não recebidos (pelo que falta), com quanto está em atraso | Contas a receber |
| **Custo fixo** | Custos fixos pagos no período — existem todo mês, mesmo vendendo menos; mostra também a participação nas despesas pagas | Custos fixos e variáveis → tabela Custos fixos |
| **Custo variável** | Custos variáveis pagos no período — sobem e descem com o movimento; mostra também a participação nas despesas pagas | Custos fixos e variáveis → tabela Custos variáveis |

Previsto e realizado nunca se misturam: receitas, despesas, resultado, fixas e variáveis contam só o que foi **pago ou recebido**; contas a pagar e a receber contam só o que **ainda falta**.

### 2.2.1 Resultado, vencimentos e resumo

Logo abaixo dos cartões, três quadros:

- **Resultado do mês** (acompanha o período) — *Receitas realizadas*, *(−) Despesas realizadas* e *(=) Resultado operacional* (compras de bens aparecem à parte, fora do operacional), com a faixa **Superávit no período** ou **Déficit no período**. Lembra que resultado não é saldo bancário e mostra o saldo disponível de hoje.
- **Painel de vencimentos** — *Contas vencidas*, *Vencem hoje*, *Vencem nos próximos 7 dias*, *Vencem nos próximos 30 dias* e *A receber em atraso*, com valor e quantidade; cada linha abre a lista filtrada.
- **Resumo gerencial** — frases montadas automaticamente a partir dos lançamentos, só quando há dados: se as despesas subiram ou caíram em relação ao período anterior e qual categoria mais aumentou, superávit ou déficit, contas vencidas, orçamentos estourados e, marcado como **Previsão**, quando o caixa previsto fica negativo ou a próxima semana concentra pagamentos. Nada é inventado: sem dados, aparece *"Ainda não há dados suficientes…"*.

### 2.2.2 Orçamento previsto × realizado

Para cada categoria de despesa com **Orçamento/mês** definido (seção 10.1): gráfico de barras (orçado × realizado) e tabela com **Orçado**, **Realizado**, **Diferença** e **Usado (%)**. O orçado acompanha o período (3 meses = 3 × o orçamento mensal). No mês atual aparece também a **projeção do mês** (o ritmo de gasto até hoje levado até o fim do mês). Linha amarela = a partir de 80%; vermelha = **estourou** (acima de 100%). Sem orçamento definido, o quadro mostra o atalho para as Categorias.

### 2.3 Gráficos

- **Receitas × Despesas × Resultado** — colunas verdes (receitas) e vermelhas (despesas) do realizado e a linha azul-marinho do resultado, com os botões **Mês**, **Trimestre** e **Ano** para mudar o agrupamento (no Mês, clicar numa coluna filtra o painel);
- **Evolução do caixa** — linha com o saldo das contas no fim de cada mês (últimos 12 meses): mostra quando o caixa cresceu, caiu e os meses de maior saída ou entrada;
- **Despesas por categoria** — rosca com o que foi efetivamente pago no período;
- **Custos fixos × custos variáveis — mês a mês** (logo abaixo dos cartões) — colunas empilhadas com as despesas pagas em cada mês, separadas em Fixas, Variáveis, Extraordinárias, Compra de bens e Sem tipo. Mostra se o custo que existe todo mês está crescendo;
- **Resultado acumulado** — a soma, mês a mês, do resultado;
- **Receitas por categoria** — barras com o que foi efetivamente recebido no período;
- **Previsto × Realizado** — por mês, o resultado do que ainda está em aberto (cinza) e do que já foi pago e recebido (verde);
- **Saldo projetado — próximas 13 semanas** — o saldo de hoje mais **o que ainda falta** de tudo o que está em aberto. Os atrasados entram na primeira semana. A linha vermelha tracejada marca o zero;
- **Saldo por conta** — barra verde quando positivo, vermelha quando negativo.

### 2.4 Filtro cruzado

Como no Power BI: **clique num mês** do gráfico de receitas × despesas ou **numa categoria** (rosca ou barras) e todo o painel passa a mostrar só aquele recorte. Os filtros ativos aparecem como etiquetas acima dos cartões; clique na etiqueta, ou em **Limpar**, para tirar. Com uma categoria escolhida aparece também o botão **Ver os lançamentos de (categoria) →**, que abre a relação de lançamentos que compõem aquele valor.

Cada gráfico tem, no canto, um atalho para a tela que detalha aquele assunto (*Ver tudo →*, *Fluxo de caixa →*, *Contas →*…).

### 2.5 Tabelas

- **Próximos vencimentos (30 dias)** — o que está em aberto, pelo que falta, do mais próximo ao mais distante;
- **Maiores lançamentos do período** — os maiores pagamentos e recebimentos do período, do maior ao menor.

**Clique no nome de um lançamento** para abri-lo: a lista mostra só ele, destacado e com o histórico aberto. *Ver a lista completa* volta para todos.

**Como os números são contados:** o **realizado** conta pelos pagamentos e recebimentos registrados (data e valor de cada um, inclusive os parciais); o **previsto** conta pelo **vencimento** e pelo valor que **ainda falta**. Lançamento cancelado e pagamento estornado não entram em nada. **Transferência entre contas próprias** mexe no saldo de cada conta, mas não é entrada nem saída.

---

## 3. Receitas, Despesas, Contas a pagar, Contas a receber e Todos os lançamentos

As cinco telas usam a mesma lista, cada uma com um recorte:

| Tela | Mostra | Começa em |
|---|---|---|
| **Receitas** | só receitas (de onde vem o dinheiro) | *Todos* |
| **Despesas** | só despesas (para onde vai o dinheiro) | *Todos* |
| **Contas a pagar** | despesas, pelo valor que falta | *Em aberto* |
| **Contas a receber** | receitas, pelo valor que falta | *Em aberto* |
| **Todos os lançamentos** | receitas e despesas juntas | *Em aberto* |

Em **Contas a pagar** e **Contas a receber**, o topo tem cinco faixas clicáveis — **Vencidas** (ou *Em atraso*), **Vencem hoje**, **Próximos 7 dias**, **Próximos 30 dias** e **Total em aberto** — com o valor e a quantidade. Clicar numa faixa filtra a lista.

Nas telas de Receitas e Despesas o botão de cadastro já vem como **Nova receita** ou **Nova despesa**.

**Operação de carta (opcional)** no cadastro: liga a despesa ou receita a uma operação (ex.: uma despesa comercial daquela venda). O cliente da operação fica ligado junto e o lançamento mostra o selo **Ligada à operação de carta →**, que abre a ficha da carta.

**Criar lembrete** (em cada lançamento em aberto): cria uma tarefa em **Tarefas** para você, com a data do vencimento ("Pagar: …" ou "Receber: …", prioridade alta se já venceu). Não cria dois lembretes abertos para o mesmo lançamento.

**Receita das operações de carta** (no topo da tela Receitas): informe o **% sobre o crédito** que a Primo Invest recebe por operação, em quantos **dias** recebe (contados do início da operação) e a **Categoria** (padrão: Comissões), e clique em **Salvar configuração**. **Gerar receitas das operações (N)** cria uma receita *a receber* para cada operação de carta que ainda não tem — descrição *"Comissão da operação — grupo X, cota Y"*, quem paga = administradora, ligada ao cliente e à operação. A receita aparece com o selo **Da operação de carta →** (que abre a ficha da carta). Gerar de novo **não duplica**; operação *proposta* ou *cancelada* não entra; operação de mês fechado espera o mês ser reaberto. Só entra o valor que é da Primo Invest — nunca o crédito do cliente.

No topo da tela **Despesas** fica a faixa **Custos fixos e variáveis**: cinco quadros com as despesas do mês atual (pela competência) por tipo — **Despesas fixas**, **Despesas variáveis**, **Extraordinária**, **Compra de bens** e **Sem tipo** (o que falta classificar) — com valor e quantidade. Clicar num quadro mostra só aquele tipo; clicar de novo tira o filtro.

### 3.1 Filtros

**Baixar planilha desta lista** (ao lado da contagem) baixa a lista **exatamente como está filtrada** na tela, em planilha que abre no Excel: tipo, situação, descrição, categoria, tipo da despesa, área, fornecedor/pagador, competência, vencimento, valor, já pago, falta, conta, forma de pagamento, data de quitação e se é exemplo.


**Buscar** (descrição, fornecedor/pagador, categoria), **Situação** (*Em aberto*, *Vencidos/atrasados*, *Vencem hoje*, *Vencem em 7 dias*, *Vencem em 30 dias*, *Parcialmente pagos*, *Quitados*, *Cancelados* ou *Todos*), **Tipo** (só em Todos os lançamentos), **Categoria**, **Tipo da despesa** (fixa, variável, extraordinária, compra de bens) e **Área** (centro de custo). Embaixo aparece quantos lançamentos a lista tem e o saldo deles — em aberto pelo que falta, quitados pelo que foi pago.

Os filtros também vêm pelos atalhos do painel e do Dashboard: por exemplo, o alerta *contas a pagar atrasadas* abre Contas a pagar já em *Vencidos/atrasados*.

### 3.2 Situação de cada lançamento (calculada sozinha)

Ninguém precisa atualizar a situação à mão. A etiqueta ao lado da descrição mostra:

| Despesa | Receita | Quando |
|---|---|---|
| **Prevista** | **Prevista** | vence daqui a mais de 7 dias |
| **A vencer** | **A receber** | vence nos próximos 7 dias (ou hoje) |
| **Vencida** | **Atrasada** | o vencimento já passou e nada foi pago |
| **Parcialmente paga** | **Parcialmente recebida** | já houve pagamento, mas ainda falta |
| **Paga** | **Recebida** | quitada |
| **Cancelada** | **Cancelada** | cancelada com motivo |

### 3.3 Novo lançamento

Botão verde **Novo lançamento** (ou **Nova receita** / **Nova despesa**). Em Todos os lançamentos, escolha **Despesa (dinheiro que sai)** ou **Receita (dinheiro que entra)**. Os campos ficam em quatro blocos — só os marcados com * são obrigatórios:

1. **Informações principais** — **Descrição***, **Fornecedor** (despesa) ou **Quem paga** (receita), **Valor***, **Vencimento*** e **Categoria***.
   - **Fornecedor conhecido:** ao sair do campo Fornecedor/Quem paga num lançamento novo, se ele já apareceu antes, o sistema preenche **como no último lançamento dele** — categoria, tipo, área, forma de pagamento, conta e, se estiver vazia, a descrição — só nos campos ainda vazios. Aparece o aviso *"Preenchido como no último lançamento deste fornecedor (data). Confira os campos."* com **Desfazer**. O campo também sugere os nomes já usados enquanto você digita.
2. **Classificação**
   - **Tipo da despesa** (só despesas): *Fixa* (existe todo mês, mesmo vendendo menos — aluguel, sistemas, salários fixos), *Variável* (acompanha o movimento — comissões, campanhas, taxas por venda), *Extraordinária* (fora do comum, não se repete) ou *Compra de bens* (um bem que fica na empresa — computador, móveis, equipamentos; não é despesa do dia a dia). **Ao escolher a categoria, o tipo sugerido dela é preenchido sozinho** — dá para trocar.
   - **Competência (mês a que pertence)** — em branco vale o dia do vencimento. Exemplo: o aluguel de novembro pago em 5 de dezembro tem competência em novembro.
   - **Área da empresa (centro de custo)** — uma área, ou **Dividir entre áreas**: informe quanto cabe a cada área em reais. A soma tem que bater com o valor do lançamento (a tela mostra "Divisão: R$ X de R$ Y" em verde quando bate). Exemplo: software de R$ 1.000,00 → Tecnologia R$ 600,00 e Comercial R$ 400,00.
3. **Pagamento** — **Conta prevista** (ou *Definir no pagamento*) e **Forma de pagamento** (Pix, boleto, transferência, cartão, dinheiro, débito automático, outro). Em lançamento novo também aparecem:
   - **Repetir** — *Toda semana*, *Todo mês*, *A cada 3 meses (trimestral)*, *A cada 6 meses (semestral)*, *Todo ano* ou *Personalizada (a cada N meses)* — neste caso, informe **A cada quantos meses** (1 a 24; ex.: 2 = bimestral), e **Quantas vezes, ao todo** (2 a 60). Cria os lançamentos de uma vez, a partir do vencimento (a descrição ganha "(1/12)", "(2/12)"…; se o dia não existir no mês, vale o último dia — 31/01 vira 28/02). Exemplo: aluguel de R$ 2.500 todo dia 10 → *Todo mês*, 12 vezes;
   - **Já pago / Já recebido** — registra o pagamento logo depois de salvar (só no primeiro, se repetir). Exige a conta e a data.
4. **Observações** — texto livre. O comprovante é anexado depois de salvar, pelo botão **Comprovante**.

### 3.4 Ações de cada lançamento (sempre à vista)

- **Pagar / Receber** — abre o registro do pagamento: **Data**, **Valor**, **Conta**, **Forma** e **Observação**. O valor já vem com o que falta.
  - Valor **menor** que o que falta → é um **pagamento parcial**: a tela avisa quanto ainda vai faltar, e o lançamento continua em aberto pelo restante.
  - **Quitar o lançamento** — marque quando houve **juros, multa ou desconto** e não falta mais nada: o lançamento fica pago com o valor informado. Sem essa marcação, o sistema não aceita valor acima do que falta.
  - A data não pode ser anterior ao saldo inicial da conta.
- **Editar** — em aberto: tudo pode mudar (o valor nunca pode ficar menor que o já pago). **Toda troca de vencimento ou de valor fica registrada** nas observações do lançamento, com data e nome de quem alterou (ex.: *"[01/12/2026] Fulano alterou vencimento de 10/12/2026 para 15/12/2026."*). **Pago: só a descrição e a classificação** (categoria, tipo, competência, área, forma, fornecedor e observações) mudam; para mudar valor, datas ou conta, estorne o pagamento.
- **Comprovante** — envia um PDF ou imagem. O arquivo fica no Cofre, numa pasta da Gestão Financeira que **só quem tem a permissão vê**. **Trocar comprovante** liga um arquivo novo.
- **Cancelar** — exige **motivo** (mínimo 10 caracteres). Se já houver pagamentos registrados, **eles são estornados junto** (a tela avisa o valor). O lançamento fica no histórico como *Cancelado* e deixa de contar.
- **Repetição** (só em lançamento em aberto que faz parte de uma repetição) — mostra *parte X de N* e quantos ainda estão em aberto. **Alterar o valor** muda o valor deste e dos próximos em aberto (os anteriores e os que já têm pagamento não mudam). **Encerrar** cancela, com motivo, este e os próximos em aberto (para pausar, encerre e lance de novo quando voltar). O histórico anterior fica como está.
- **Histórico** — mostra **quem lançou** (responsável) e quando, e abre a lista de pagamentos/recebimentos daquele lançamento: data, conta, forma, valor e se quitou. Cada pagamento ativo tem o botão **Estornar** (com motivo): o valor sai do saldo da conta e do realizado, e o lançamento volta a ficar em aberto pelo que faltar. O pagamento estornado continua na lista, riscado, com o motivo.

---

## 3.5 Custos fixos e variáveis

Menu **Gestão Financeira → Custos fixos e variáveis** (logo abaixo de Despesas), ou os cartões **Custo fixo** e **Custo variável** da Visão geral (são separados). É o detalhe desses cartões — os links *"Custo fixo" ↑* e *"Custo variável" ↑* voltam para cada um.

- **Período** — *Este mês*, *Mês anterior*, *Últimos 3 meses*, *Últimos 6 meses* ou *Este ano*.
- **Cartões:** **Custo fixo**, **Custo variável**, **Despesas extraordinárias** e **Compra de bens** (pagos no período, com a comparação e a participação nas despesas pagas). O cartão Custo fixo e a tabela Custos fixos levam ao cartão **Custo fixo** da Visão geral; o cartão Custo variável e a tabela Custos variáveis levam ao cartão **Custo variável**.
- **Custos fixos × custos variáveis — evolução mês a mês** — últimos 12 meses, colunas de cada um e a linha com a soma.
- **Custos fixos**, **Custos variáveis**, **Despesas extraordinárias** e **Compra de bens** — uma tabela para cada, com **cada custo** (categoria), o **pago no período** e o **a pagar (em aberto)**; clique no nome para ver os lançamentos.
- **Evolução das despesas por área — mês a mês** — tabela dos últimos 6 meses, uma linha por área, com uma barrinha para comparar os meses e o total.
- **Despesas operacionais por área** — quanto cada área da empresa gastou (Administração, Comercial, Marketing, Tecnologia, Operações, Gestão, Serviços profissionais, Infraestrutura, Financeiro…).
- **Como cada despesa é classificada** — os exemplos do pedido, já existentes como categorias com o tipo certo: custos fixos (Aluguel, Internet, Telefonia, Sistemas e softwares, Hospedagem e infraestrutura digital, Salários e remunerações fixas, Contabilidade, Serviços contratados recorrentes); custos variáveis (Comissões comerciais, Campanhas de publicidade, Taxas por transação, Serviços cobrados por utilização, Custos de aquisição de clientes, Despesas relacionadas a vendas); extraordinárias (Reformas, Gastos não recorrentes); compra de bens (Compra de equipamentos, Aquisição de mobiliário, Investimentos em estrutura).

## 4. Fluxo de caixa

Menu **Gestão Financeira → Fluxo de caixa**. Uma tabela em ordem de data: **Data**, **Descrição**, **Entrada**, **Saída** e **Saldo** (acumulado linha a linha), começando pelo saldo inicial.

- **Período** — *Este mês*, *Mês anterior*, *Próximos 30 dias*, *Últimos 3 meses* ou *Personalizado* (campos **De** e **Até**);
- **Mostrar** — **Realizado** (só o dinheiro que já entrou ou saiu), **Previsto** (parte do saldo de hoje e soma o que ainda falta pagar e receber; os vencidos entram na data de hoje) ou **Realizado + previsto** (o que já aconteceu até hoje e, depois, o previsto);
- **Conta** — todas ou uma. Transferências entre contas só aparecem quando uma conta é escolhida; no total das contas elas se anulam;
- **Categoria** — com uma categoria escolhida, o saldo passa a ser só o acumulado daquela categoria.

Linhas previstas aparecem em itálico com a etiqueta **Previsto** (ou **Vencido**). **Clique na descrição** para abrir o lançamento. Cartões no topo: **Saldo no início**, **Entradas**, **Saídas** e **Saldo no fim**; o gráfico **Evolução do saldo** mostra o saldo dia a dia. **Baixar planilha** gera o CSV da tabela.

---

## 5. Resultado e relatórios

Menu **Gestão Financeira → Resultado e relatórios** (ou a aba de mesmo nome no topo).

**Relatórios gerenciais** (no topo da tela): os 12 relatórios do pedido, cada um com **Baixar planilha** (abre no Excel), usando os mesmos números das telas. Filtros: **De** e **Até** (padrão: o ano atual), **Conta**, **Categoria** e **Área**.

1. Demonstrativo gerencial de receitas e despesas · 2. Fluxo de caixa mensal · 3. Despesas por categoria · 4. Custos fixos x variáveis · 5. Despesas por centro de custo · 6. Receitas por origem · 7. Contas a pagar · 8. Contas a receber · 9. Orçamento x realizado · 10. Evolução do resultado mensal · 11. Evolução do saldo financeiro · 12. Despesas recorrentes.

Para um documento em PDF, use o **Relatório Financeiro** da Central de Relatórios (link na própria tela).

### 5.1 Segmentações

- **Ano** — o ano mostrado (o atual e os anos que têm lançamentos ou pagamentos);
- **Base do resultado**:
  - **Regime de caixa (quando o dinheiro mexeu)** — conta só o que foi **efetivamente pago ou recebido**, no mês do pagamento/recebimento e pelo valor pago;
  - **Regime de competência (mês a que pertence)** — conta tudo que **não foi cancelado**, no mês da **competência**: o que já foi quitado pelo valor pago e o que está em aberto pelo valor previsto. Serve para enxergar o ano "como ele deve fechar". É uma visão **gerencial**; a apuração contábil oficial continua com o contador.

### 5.2 Cartões

**Receitas**, **Despesas** e **Resultado do ano** na base escolhida; **Margem do ano** (resultado ÷ receitas); e **Caixa no fim do mês** — o saldo somado de todas as contas no fim do último mês mostrado.

**Resultado não é saldo.** O resultado diz se a empresa ganhou ou perdeu no período; o saldo diz quanto dinheiro há nas contas. Uma transferência entre contas, por exemplo, muda o saldo de cada conta mas não o resultado.

### 5.3 Gráficos

- **Receitas × Despesas × Resultado** — os 12 meses do ano, na base escolhida;
- **Fluxo de caixa realizado** — entradas e saídas nas contas e a linha do saldo no fim de cada mês.

### 5.4 Resultado gerencial (tabela)

Um demonstrativo simplificado, mês a mês: grupo **Receitas** (uma linha por categoria e o **Total de receitas**), grupo **Despesas** (idem e **Total de despesas**), **Resultado** e **Margem**. Categoria sem valor no ano não aparece. Em telas pequenas, arraste a tabela para o lado — a primeira coluna fica fixa.

### 5.5 Fluxo de caixa (tabela)

Para cada mês já começado: **Saldo inicial**, **Entradas**, **Saídas** e **Saldo final**. Quando uma conta é cadastrada no meio do ano, o saldo inicial dela aparece na coluna **Abertura de contas**, no mês da data do saldo inicial — assim a conta sempre fecha: saldo inicial + entradas − saídas + abertura = saldo final. Todo pagamento é ligado a uma conta, então tudo o que foi pago ou recebido entra no caixa.

### 5.6 Planilhas para o contador

Três botões verdes na faixa do topo baixam planilhas (CSV) que abrem direto no Excel, com separador ponto e vírgula, vírgula nos centavos e datas DD/MM/AAAA:

- **Resultado** — a tabela do resultado gerencial do ano, na base escolhida;
- **Fluxo de caixa** — a tabela do fluxo de caixa do ano;
- **Lançamentos** — todos os lançamentos do ano (com vencimento, competência ou quitação no ano), inclusive os cancelados, com situação, categoria, tipo da despesa, conta, fornecedor/pagador, forma de pagamento, competência, vencimento, valor, quanto já foi pago, data da quitação, observação e motivo do cancelamento.

---

## 6. Orçamento e planejamento

Menu **Gestão Financeira → Orçamento**. Para cada categoria de despesa:

- **Orçamento mensal** — editável na própria tabela (digite e clique fora; em branco = sem orçamento). É o mesmo valor do campo *Orçamento/mês* da tela de Categorias;
- **Orçado no período**, **Utilizado** (despesas pagas), **Restante**, **Consumido (%)** e **Projeção do mês** (ritmo de gasto até hoje levado até o fim do mês; só no mês atual).

**Orçamento por área (centro de custo):** segunda tabela da tela, com o **Orçamento mensal** de cada área (editável), orçado, utilizado (despesas pagas na área, pela divisão de cada lançamento), restante, % consumido e projeção. Os avisos e o sino também valem para as áreas.

**Período:** *Este mês*, *Mês anterior*, *Últimos 3 meses* ou *Este ano* (o orçado multiplica pelos meses). No topo, os cartões **Orçamento aprovado**, **Valor já utilizado**, **Valor restante** e **Percentual consumido**, os avisos em amarelo (a partir de 80%) e vermelho (estourou) e o gráfico **Orçado × realizado por categoria**. O sino também avisa em 80% e no estouro.

## 7. Retrato financeiro

Menu **Gestão Financeira → Retrato financeiro**. Junta **todos os números** da Gestão Financeira num formato só, e cada número mostra **de onde veio** (*Origem*: a regra de cálculo e o regime — caixa, competência, previsão ou saldo) com o atalho **Conferir na tela →**.

- **Período** — *Este mês*, *Mês anterior*, *Últimos 3 meses*, *Últimos 12 meses* (o padrão), *Este ano* ou *Personalizado* (**De**, **Até** e **Ver período**).
- **Seções:** Saldos (total e por conta), Resultado (caixa e competência), Custos fixos, variáveis e outros, **Para onde vai o dinheiro** (despesas pagas **por área da empresa** — com gráfico e percentual — e por categoria), Mês a mês (com a situação do fechamento), Vencimentos, Projeção de caixa (13 semanas) e as Pendências do mês atual.
- **Avisos** em amarelo no topo: dados de exemplo carregados, nenhuma conta cadastrada ou caixa previsto negativo.
- **Baixar retrato (arquivo para o contador e para a IA)** — baixa um arquivo com todos esses números (formato JSON, com versão). **Ver no formato que a IA lê** abre o mesmo conteúdo numa nova aba. É esse formato que a futura **IA contadora** vai ler.

Só aparece para quem tem **"Ver o financeiro da Primo Invest"**; o arquivo segue a mesma regra. Só entra o dinheiro da Primo Invest.

### 7.1 IA contadora

Menu **Gestão Financeira → IA contadora**. A contadora operacional lê o Retrato financeiro e **só sugere e explica** — nada é gravado sem alguém clicar em **Aplicar**. Não dá recomendação de investimento nem parecer fiscal; imposto e lei continuam com o contador responsável. Cada análise usa a IA e tem um custo pequeno (centavos).

- **Parecer do período:** escolha *Este mês*, *Mês anterior*, *Últimos 3 meses* ou *Últimos 12 meses* e clique em **Gerar parecer** (cerca de 20 segundos). Vem um resumo, os destaques, os alertas e o que fazer.
- **Sugestões de classificação:** **Buscar sugestões** lista as despesas sem tipo (fixa, variável, extraordinária, compra de bens) ou sem área, com a sugestão e o motivo. **Aplicar** grava aquela sugestão (a área recebe 100% do valor). Mês fechado continua bloqueado.
- **Pergunte à contadora:** escreva uma pergunta sobre o caixa dos últimos 12 meses e clique em **Perguntar**.

A IA contadora usa o Claude, da Anthropic, com a conta própria da Primo Invest: o custo é cobrado direto na conta da Anthropic.

**Como ativar (administrador, uma vez só):**
1. Crie a conta em **console.anthropic.com**, cadastre o cartão e defina um **limite de gasto mensal**.
2. Em **API Keys**, crie uma chave.
3. Na Vercel, no projeto Primo Invest → **Settings → Environment Variables**, adicione **ANTHROPIC_API_KEY** com a chave (ambiente *Production*) e publique de novo o site (Deployments → *Redeploy*).

**Avisos que podem aparecer:**
- *"A IA contadora ainda não foi ativada"* — a chave ainda não foi cadastrada na Vercel.
- *"A chave da Anthropic cadastrada na Vercel não foi aceita"* — a chave está errada ou foi apagada; crie outra.
- *"A conta da Anthropic está sem saldo ou atingiu o limite de gasto"* — recarregue ou aumente o limite em console.anthropic.com.

## 8. Fechamento do mês

Menu **Gestão Financeira → Fechamento do mês**. Serve para conferir o mês, guardar os números e **travar** o que já aconteceu — o primeiro passo para o trabalho de contadoria (e, no futuro, para a IA contadora).

### 8.1 Escolher o mês

Na faixa do topo, escolha um dos últimos 12 meses (começa no mês anterior). Os meses fechados aparecem com *· fechado*. O quadro abaixo mostra a situação: **aberto**, **mês fechado** (com data, quem fechou e quantas pendências havia) ou **reaberto** (com o motivo).

### 8.2 Pendências para conferir

Cada linha mostra a quantidade e o valor, e **abre os lançamentos certos** ao clicar (a lista chega com a etiqueta *Filtro do fechamento* e o link *Voltar ao fechamento*). As amarelas contam como pendência; as azuis só informam:

- **Pagamentos e recebimentos sem comprovante** (pagos no mês);
- **Despesas sem tipo** (fixa, variável…) — sem o tipo, a despesa fica fora de custos fixos e variáveis;
- **Despesas sem área** (centro de custo);
- **Lançamentos do mês ainda em aberto** — pendência quando o mês já acabou;
- **Pagos ou recebidos só em parte** (informação);
- **Pagos neste mês, mas de outra competência** (informação — é normal, por exemplo aluguel de outubro pago em novembro);
- **Contas com saldo negativo no fim do mês**;
- **Dados de exemplo no mês** — remova os exemplos antes de fechar um mês real.

### 8.3 Retrato do mês

Os números do mês: receitas recebidas, despesas pagas e resultado de **caixa**; receitas, despesas e resultado de **competência**; custos fixos e variáveis pagos; saldo das contas no fim do mês; e o que ficou a pagar e a receber. Ao fechar, esse retrato fica **guardado** — depois de fechado, a tela mostra os números como estavam no fechamento.

### 8.4 Fechar e reabrir

- **Fechar mês** → **Sim, fechar** (a tela avisa quantas pendências ainda existem). Não dá para fechar um mês que ainda não começou.
- **Com o mês fechado:**
  - não dá para registrar nem estornar pagamento, recebimento ou transferência **com data no mês fechado**;
  - não dá para criar, alterar ou cancelar lançamento cuja **competência** é o mês fechado — só **observações** e **comprovante** continuam livres;
  - pagar **depois** (num mês aberto) uma conta de competência fechada continua permitido.
  Se tentar, aparece a mensagem explicando que o mês está fechado.
- **Reabrir mês** — informe o **motivo** (mínimo 10 caracteres) e clique em **Reabrir**. O mês volta a aceitar alterações e pode ser fechado de novo.
- Quem fecha e reabre: a permissão **"Fechar e reabrir mês"**, que começa só com o **Administrador** (Administração → Perfis e permissões). Os demais veem a tela, mas sem os botões.

O **Histórico de fechamentos** lista cada mês fechado ou reaberto, com datas, pessoas, pendências e motivo. Tudo vai também para a **Auditoria**.

## 9. Comissões da equipe

Menu **Gestão Financeira → Comissões** e a aba **Regras de comissão**. Usa as mesmas permissões da Gestão Financeira: quem **vê** o financeiro vê as comissões; quem **lança** no financeiro cria regras, calcula, aprova e cancela.

### 9.1 Como funciona (do começo ao fim)

1. **Regra** — você diz quanto se paga por operação de carta.
2. **Responsável** — cada operação precisa ter um **responsável** (Cartas de Crédito → Carteira → ficha da carta → **Editar contrato** → *Responsável*). Operação sem responsável não gera comissão; a tela avisa quantas estão assim.
3. **Calcular comissões** — botão verde na faixa do topo. Para cada operação com responsável e ainda sem comissão, o sistema escolhe a regra que vale para ela e cria a comissão **A aprovar**, com o valor congelado.
4. **Aprovar** — informe o vencimento do pagamento (e, se quiser, a conta). Entra na Gestão Financeira uma **despesa "Comissões" em aberto**, com o nome da pessoa e o grupo e a cota da operação. A comissão passa a **Aprovada — a pagar**.
5. **Pagar** — é o **pagamento** desse lançamento, em **Gestão Financeira → Contas a pagar** (botão **Pagar**). Quando o lançamento fica quitado, a comissão passa sozinha a **Paga**.

Operações que entram: as de carta que não estão como *proposta* nem *canceladas*. A data que vale para a regra é a data de início da operação (ou a data do cadastro, se não houver início).

### 9.2 Regras de comissão

As regras **começam vazias**. Botão **Nova regra**:

- **Nome** — por exemplo, *Assessores — nova cota*;
- **Vale para** — *Toda a equipe*, *Um perfil* (Assessor, Gestor…) ou *Uma pessoa*;
- **Tipo de operação** — *Qualquer operação*, *Nova cota (adesão)*, *Cota contemplada* ou *Transferência recebida*;
- **Cálculo** — *Percentual do crédito* (ex.: 1,5%) ou *Valor fixo por operação* (ex.: R$ 500,00). A tela mostra quanto daria numa carta de R$ 100.000,00;
- **Vale a partir de** e **Vale até** (opcional);
- **Observações**.

**Qual regra vale quando várias servem?** A mais específica: **pessoa**, depois **perfil**, depois **toda a equipe**; uma regra com **tipo de operação** definido vem antes de "qualquer operação"; empatando, vale a de **início mais recente**.

Cada regra tem os botões **Editar** (lápis) e **Desativar/Reativar**. Regra **não é apagada**. Editar ou desativar uma regra **não muda** comissões já calculadas — elas guardam o valor da época.

### 9.3 Tela de comissões

- **Segmentações:** *Situação* (Em andamento, A aprovar, A pagar, Pagas, Canceladas, Todas) e *Pessoa*;
- **Cartões:** A aprovar, Aprovadas — a pagar, Pagas no ano, Estornadas — revisar e Operações aguardando cálculo;
- **Gráficos:** comissões por mês da operação (pagas, a pagar e a aprovar, empilhadas) e total por pessoa;
- **Tabela:** operação (clique para abrir a ficha da carta), pessoa, regra, base, valor, situação e ações sempre à vista — **Aprovar**, **Pagar no Financeiro** / **Ver lançamento** e **Cancelar**.

### 9.4 Cancelar, estornar e corrigir

- **Cancelar** pede **motivo** (mínimo 10 caracteres). A comissão fica no histórico como *Cancelada*. Se já estava aprovada com o lançamento em aberto e sem pagamento, o lançamento é cancelado junto. Se o lançamento já recebeu pagamento (inteiro ou parcial), estorne o pagamento antes.
- **Comissão paga não se cancela direto:** primeiro abra o **Histórico** do lançamento em Gestão Financeira → Contas a pagar (situação *Quitados*) e **estorne** o pagamento. A comissão aparece como **Pagamento estornado**; aí dá para **Aprovar de novo** (novo lançamento) ou **Cancelar**.
- **Valor errado?** O valor não se edita. Cancele com motivo, ajuste a regra e clique em **Calcular comissões** de novo.

Tudo vai para a **Auditoria**.

---

## 10. Contas

Banco, caixa e aplicações da Primo Invest. No topo aparece o **saldo total das contas ativas hoje**.

**Nova conta**: nome, tipo (*Banco*, *Caixa* ou *Aplicação*), banco, **saldo inicial** e a **data desse saldo** (obrigatória).

- O **saldo de hoje** é o saldo inicial mais os pagamentos, recebimentos e transferências desta conta a partir da data do saldo inicial. **Nenhuma movimentação pode ter data anterior ao saldo inicial** — o sistema recusa, para o saldo nunca ficar diferente entre as telas.
- Cada cartão mostra também as **entradas** e **saídas** da conta **neste mês**.
- **Conta inativa** some das escolhas e não recebe novos pagamentos, mas o histórico continua.

### 10.1 Transferir entre contas

Botão **Transferir entre contas**: escolha **Sai de**, **Entra em**, **Data**, **Valor** e, se quiser, uma observação. O dinheiro sai de uma conta e entra na outra no mesmo dia. **Não é receita nem despesa** — o resultado da empresa não muda.

A lista **Transferências entre contas** mostra as últimas 20. **Estornar** (com motivo) desfaz os dois lados juntos; a transferência continua na lista, riscada, com o motivo.

### 10.2 Conferir com o extrato

Em cada conta, **Conferir com o extrato**: escolha a **Data do extrato** e digite o **Saldo no extrato**. A tela mostra o **Saldo no sistema** naquela data e a **Diferença**:

- diferença zero → *"Conferido: o sistema bate com o extrato."*;
- banco com valor **a mais** → provavelmente falta registrar um recebimento;
- banco com valor **a menos** → provavelmente falta registrar um pagamento ou tarifa.

Embaixo aparecem as **últimas 15 movimentações** da conta até a data, para achar o que falta. Nada é gravado — é só a conferência.

A integração automática com bancos **ainda não existe**: os saldos vêm do que é registrado aqui.

---

## 11. Categorias e centros de custo

### 11.1 Categorias

Duas listas: **Categorias de receita** (de onde vem o dinheiro) e **Categorias de despesa** (para onde vai). A lista inicial é uma **sugestão** (marcada *sugerida*):

- Receitas: Venda de cartas e cotas, Serviços, Rendimentos de aplicações, Comissões, Receitas comerciais, Receitas de operações de consórcio, Receitas financeiras, Outras receitas;
- Despesas: Pessoal, Comissões, Aluguel, Tecnologia, Marketing, Impostos e taxas, Jurídico e contábil, Tarifas bancárias, Serviços profissionais, Despesas administrativas, Comercial e vendas, Viagens e deslocamentos, Equipamentos e mobiliário, Outras despesas.

Cada categoria de despesa tem um **tipo sugerido** (*Fixa*, *Variável*, *Extraordinária*, *Compra de bens* ou *Sem tipo sugerido*), escolhido na própria linha. Ele preenche sozinho o **tipo da despesa** quando a categoria é escolhida num lançamento novo. Os lançamentos que já existiam receberam o tipo sugerido da categoria deles.

**Orçamento/mês R$** (só nas categorias de despesa): quanto a Primo Invest pretende gastar por mês naquela categoria. Digite o valor e clique fora do campo; deixe em branco para ficar *sem* orçamento. A Visão geral compara orçado × realizado (seção 2.2.2 e a tela Orçamento) e o sino avisa quando a categoria chega a **80%** do orçamento do mês e quando **estoura**.

Para **renomear**, edite o nome e clique fora do campo. **Desativar** tira a categoria das escolhas, mas o histórico continua. **Adicionar** cria uma nova. Uma despesa nunca pode usar uma categoria de receita (o sistema recusa).

### 11.2 Centros de custo (áreas da empresa)

Mostram **qual área consome cada despesa**. Lista inicial sugerida: Administração, Comercial, Marketing, Tecnologia, Operações, Gestão, Infraestrutura, Financeiro e Outros. Renomeie, desative ou adicione como nas categorias.

Num lançamento, escolha uma área ou **divida entre áreas** (seção 3.3). A divisão é guardada em percentual, então **a soma sempre bate com o valor total**, mesmo que o valor do lançamento mude depois.

---

## 12. Perguntas frequentes

**Que planilha mando para o contador?**
Em **Resultado e relatórios**, baixe **Lançamentos** (o detalhe de tudo) e, se ele pedir, **Resultado** e **Fluxo de caixa**. Anexe também os comprovantes, que ficam em cada lançamento.

**Paguei só uma parte. Como registro?**
Clique em **Pagar**, informe o valor pago e confirme. O lançamento fica *Parcialmente pago* e continua mostrando quanto falta. Quando pagar o resto, registre outro pagamento.

**Paguei com juros (ou com desconto). E agora?**
No **Pagar**, informe o valor efetivamente pago e marque **Quitar o lançamento**. O realizado usa o valor pago.

**Registrei um pagamento errado. Como corrijo?**
Abra o **Histórico** do lançamento, clique em **Estornar** no pagamento errado (com motivo) e registre de novo com os dados certos.

**Por que não consigo mudar o valor de um lançamento?**
Porque ele já foi pago — o valor, as datas e a conta ficam travados para proteger o histórico. A descrição e a classificação continuam editáveis. Para mudar o valor, estorne o pagamento.

**Passei dinheiro do banco para o caixa. Lanço como despesa?**
Não. Use **Contas → Transferir entre contas**. Transferência não é receita nem despesa.

**Calculei e não apareceu nenhuma comissão. Por quê?**
Confira três coisas: há regra **ativa**; a operação tem **responsável**; e a data de início da operação está dentro da vigência da regra.

**O cliente pagou a parcela do consórcio. Lanço aqui?**
Não. Parcela de cliente é em **Pagamentos**. Aqui entra só o dinheiro da Primo Invest.

---

## 13. Situação atual desta versão

- Pronto: painel, lançamentos (com repetição mensal, pagamento e recebimento inteiro ou parcial, quitação com juros ou desconto, histórico de pagamentos, estorno de cada pagamento, cancelamento com estorno automático e comprovante), situação calculada (prevista, a vencer, vencida, parcial, paga, cancelada), tipo da despesa, data de competência, forma de pagamento, centros de custo com divisão entre áreas, transferências entre contas próprias, resultado gerencial nos regimes de caixa e de competência, fluxo de caixa, planilhas para o contador, comissões da equipe, contas e categorias.
- Pronto (Etapa 4d): **Centro de comando** do Dashboard com os cartões *Saldo em conta*, *A pagar em 7 dias*, *A receber atrasado* e *Comissões a aprovar* (valores em aberto contam só o que falta), e os alertas da Gestão Financeira na lista *Atenção agora* (manual 01, seção 4.4.1); **Relatório Financeiro** na Central de Relatórios (manual 19), visível só para quem vê o financeiro.
- Pronto (01/12/2026, quinta parte): **IA contadora** (parecer do período, sugestões de classificação com Aplicar, perguntas) e ajustes de celular em Clientes, Assembleias e Contas do Patrimônio.
- Pronto (01/12/2026, quarta parte): lançamento **ligado a uma operação de carta** e **Criar lembrete** em Tarefas. Fornecedor como cadastro próprio não foi feito de propósito (seria coisa de ERP); o campo Fornecedor já sugere e preenche pelo histórico.
- Pronto (01/12/2026, terceira parte): **orçamento por área**, **evolução mês a mês por área** e **receita das operações de carta** (percentual sobre o crédito, sem duplicar, com origem identificada).
- Pronto (01/12/2026, segunda parte): **12 relatórios gerenciais** com filtros e planilha; tela **Orçamento**; gráfico de receitas × despesas por **mês, trimestre ou ano**; **Evolução do caixa**; atalho para os lançamentos da categoria clicada; repetição **personalizada**; **histórico de vencimento e valor** nas observações; **Lançado por** no histórico.
- Pronto (auditoria de 01/12/2026): **orçamento mensal por categoria** com orçado × realizado e alertas de 80%/estouro; **Resultado do mês**, **Painel de vencimentos** e **Resumo gerencial** na Visão geral; **repetição** semanal, mensal, trimestral, semestral e anual com **Alterar o valor** e **Encerrar**; **Conferir com o extrato** em cada conta; **Baixar planilha** em todas as listas; **fornecedor conhecido** preenchendo como da última vez; aviso no sino de **despesa extraordinária** registrada.
- Pronto: **Retrato financeiro** (todos os números com a origem, gasto por área, arquivo para baixar) e os **8 indicadores** do painel com os filtros Hoje, Esta semana, Este mês, Mês anterior, 3 e 6 meses, Este ano, Ano anterior e Período personalizado.
- Pronto: **Fechamento do mês** (pendências contábeis com atalhos, retrato guardado, trava do mês e reabertura com motivo).
- Pronto: **Dados de exemplo** (carregar e remover com um clique na Visão geral).
- Pronto: telas de Receitas, Despesas, Contas a pagar e Contas a receber (com faixas de vencimento clicáveis), Fluxo de caixa dia a dia (realizado, previsto ou os dois), atalhos clicáveis em todos os cartões e gráficos do painel e do Dashboard.
- Comissões: ainda não há pagamento parcelado da mesma comissão, nem tela para a própria pessoa da equipe ver só as suas comissões.
- Ainda não há importação de arquivo de extrato bancário nem integração automática com bancos (a conferência é manual, pela seção 9.2).
