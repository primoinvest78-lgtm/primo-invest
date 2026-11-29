# Manual de Uso — Financeiro da Primo Invest

**Software:** Primo Invest
**Módulo:** Financeiro (Painel financeiro, Lançamentos, Resultado e caixa, Comissões, Regras de comissão, Contas e Categorias)
**Onde fica:** menu lateral → grupo **Financeiro**.

---

## 1. Para que serve

Controla **o dinheiro da própria Primo Invest**: o que a empresa tem a pagar e a receber, o que já foi pago e recebido, o saldo de cada conta e o resultado mês a mês.

**Não confunda com o dinheiro dos clientes.** O patrimônio dos clientes fica em **Patrimônio**, e os comprovantes das parcelas deles ficam em **Pagamentos**. O Financeiro nunca mexe nesses dados.

O Financeiro **não substitui a contabilidade**. Ele organiza a operação; o contador continua responsável pelos registros contábeis e fiscais.

### Quem pode usar

Pela matriz de permissões (Administração → Perfis e permissões):

- **Ver o financeiro da Primo Invest** — abrir o painel, os lançamentos, as contas, as categorias e os comprovantes;
- **Lançar e dar baixa no financeiro** — criar e editar lançamentos em aberto, dar baixa, cancelar ou estornar, e cuidar de contas e categorias.

As duas começam com **Administrador**, **Gestor** e **Financeiro**. Quem não tem a permissão vê o aviso *"Seu perfil não tem acesso ao financeiro da Primo Invest."* e o banco de dados não entrega nenhum número.

---

## 2. Painel financeiro (estilo Power BI)

### 2.1 Segmentações (faixa azul-marinho no topo)

- **Período** — *Este mês*, *Últimos 3 meses*, *Últimos 12 meses* ou *Este ano*;
- **Conta** — *Todas* ou uma conta;
- **Tipo** — *Tudo*, *Receitas* ou *Despesas*.

### 2.2 Cartões

- **Saldo em conta hoje** — soma das contas ativas (ou da conta escolhida);
- **Entradas no período**, **Saídas no período** e **Resultado do período** — com a variação em relação ao período anterior de mesmo tamanho (▲ verde quando melhora, ▼ vermelho quando piora);
- **A pagar em 7 dias** — despesas em aberto que vencem na próxima semana, com o total já atrasado;
- **A receber atrasado** — receitas em aberto com vencimento passado.

### 2.3 Gráficos

- **Entradas × Saídas por mês** — colunas verdes (entradas) e vermelhas (saídas) do realizado, e a linha azul-marinho do resultado;
- **Despesas por categoria** — rosca com as despesas pagas no período;
- **Resultado acumulado** — a soma, mês a mês, do resultado;
- **Receitas por categoria** — barras com as receitas recebidas no período;
- **Previsto × Realizado** — por mês, o resultado do que estava em aberto (cinza) e do que foi baixado (verde);
- **Saldo projetado — próximas 13 semanas** — o saldo de hoje mais tudo o que está em aberto. Os lançamentos atrasados entram na primeira semana. A linha vermelha tracejada marca o zero;
- **Saldo por conta** — barra verde quando positivo, vermelha quando negativo.

### 2.4 Filtro cruzado

Como no Power BI: **clique num mês** do gráfico "Entradas × Saídas" ou **numa categoria** (rosca ou barras) e todo o painel passa a mostrar só aquele recorte. Os filtros ativos aparecem como etiquetas acima dos cartões; clique na etiqueta, ou em **Limpar**, para tirar.

### 2.5 Tabelas

- **Próximos vencimentos (30 dias)** — o que está em aberto, do mais próximo ao mais distante;
- **Maiores lançamentos do período** — os baixados, do maior ao menor.

**Como os números são contados:** o **realizado** conta pela data e pelo valor da **baixa**; o **previsto**, pelo **vencimento** e pelo valor previsto. Lançamento **cancelado** não entra em nada.

---

## 3. Lançamentos

### 3.1 Filtros

**Buscar** (descrição, quem paga ou recebe, categoria), **Situação** (*Em aberto*, *Atrasados*, *Baixados*, *Cancelados* ou *Todos*), **Tipo** e **Categoria**. Embaixo aparece quantos lançamentos a lista tem e o saldo deles.

### 3.2 Novo lançamento

Botão verde **Novo lançamento**:

1. Escolha **Despesa (a pagar)** ou **Receita (a receber)**.
2. Preencha **Descrição**, **Categoria**, **Valor**, **Vencimento**, **Conta** (ou *Definir na baixa*), **Quem recebe / Quem paga** e **Observações**.
3. **Repetir todo mês** — cria de 2 a 36 lançamentos, um por mês, a partir do vencimento (por exemplo, aluguel por 12 meses). A descrição ganha "(1/12)", "(2/12)" e assim por diante. Se o dia não existir no mês, vale o último dia (31/01 vira 28/02).
4. **Já pago / Já recebido** — dá baixa na hora (só no primeiro, se repetir). Exige a conta e a data.
5. **Salvar**.

### 3.3 Ações de cada lançamento (sempre à vista)

- **Pagar / Receber** — registra a baixa: data, valor efetivo e conta. **Depois da baixa o lançamento não muda mais.**
- **Editar** — só para lançamento **em aberto**.
- **Comprovante** — envia um PDF ou imagem. O arquivo fica no Cofre, numa pasta do Financeiro que **só quem tem a permissão do Financeiro vê** (nem a lista do Cofre mostra para os demais). Pode ser enviado antes ou depois da baixa; **Trocar comprovante** liga um arquivo novo.
- **Cancelar** (em aberto) ou **Estornar** (baixado) — exige **motivo** (mínimo 10 caracteres). O lançamento fica no histórico, marcado como *Cancelado*, e deixa de contar. Se o pagamento foi feito de outro jeito, lance de novo.

**Nada é apagado.** Toda criação, baixa, edição e cancelamento vai para a **Auditoria**.

Lançamentos atrasados aparecem com a etiqueta vermelha **Atrasado**.

---

## 4. Resultado e caixa

Menu **Financeiro → Resultado e caixa** (ou a aba de mesmo nome no topo do Financeiro).

### 4.1 Segmentações

- **Ano** — o ano mostrado (o atual e os anos que têm lançamentos);
- **Base do resultado**:
  - **Pelo pagamento (caixa)** — conta só o que foi **baixado**, no mês da baixa e pelo valor pago ou recebido;
  - **Pelo vencimento (inclui em aberto)** — conta tudo que **não foi cancelado**, no mês do **vencimento**: o que já foi baixado pelo valor da baixa e o que está em aberto pelo valor previsto. Serve para enxergar o ano "como ele deve fechar". É uma visão **gerencial**; a apuração contábil oficial continua com o contador.

### 4.2 Cartões

**Receitas**, **Despesas** e **Resultado do ano** na base escolhida; **Margem do ano** (resultado ÷ receitas); e **Caixa no fim do mês** — o saldo somado de todas as contas no fim do último mês mostrado.

### 4.3 Gráficos

- **Receitas × Despesas × Resultado** — os 12 meses do ano, na base escolhida;
- **Fluxo de caixa realizado** — entradas e saídas nas contas e a linha do saldo no fim de cada mês.

### 4.4 Resultado gerencial (tabela)

Um demonstrativo simplificado, mês a mês: grupo **Receitas** (uma linha por categoria e o **Total de receitas**), grupo **Despesas** (idem e **Total de despesas**), **Resultado** e **Margem**. Categoria sem valor no ano não aparece. Em telas pequenas, arraste a tabela para o lado — a primeira coluna fica fixa.

### 4.5 Fluxo de caixa (tabela)

Para cada mês já começado: **Saldo inicial**, **Entradas**, **Saídas** e **Saldo final**. Quando uma conta é cadastrada no meio do ano, o saldo inicial dela aparece na coluna **Abertura de contas**, no mês da data do saldo inicial — assim a conta sempre fecha: saldo inicial + entradas − saídas + abertura = saldo final.

Conta só baixas **ligadas a uma conta**. Se houver baixa sem conta, aparece um aviso amarelo: ela entra no resultado, mas não no caixa. Para corrigir, estorne com motivo e lance de novo escolhendo a conta.

### 4.6 Planilhas para o contador

Três botões verdes na faixa do topo baixam planilhas (CSV) que abrem direto no Excel, com separador ponto e vírgula, vírgula nos centavos e datas DD/MM/AAAA:

- **Resultado** — a tabela do resultado gerencial do ano, na base escolhida;
- **Fluxo de caixa** — a tabela do fluxo de caixa do ano;
- **Lançamentos** — todos os lançamentos do ano (com vencimento ou baixa no ano), inclusive os cancelados, com situação, categoria, conta, valores, datas, observação e motivo do cancelamento.

---

## 5. Comissões da equipe

Menu **Financeiro → Comissões** e a aba **Regras de comissão**. Usa as mesmas permissões do Financeiro: quem **vê** o financeiro vê as comissões; quem **lança** no financeiro cria regras, calcula, aprova e cancela.

### 5.1 Como funciona (do começo ao fim)

1. **Regra** — você diz quanto se paga por operação de carta.
2. **Responsável** — cada operação precisa ter um **responsável** (Cartas de Crédito → Carteira → ficha da carta → **Editar contrato** → *Responsável*). Operação sem responsável não gera comissão; a tela avisa quantas estão assim.
3. **Calcular comissões** — botão verde na faixa do topo. Para cada operação com responsável e ainda sem comissão, o sistema escolhe a regra que vale para ela e cria a comissão **A aprovar**, com o valor congelado.
4. **Aprovar** — informe o vencimento do pagamento (e, se quiser, a conta). Entra no Financeiro uma **despesa "Comissões" em aberto**, com o nome da pessoa e o grupo e a cota da operação. A comissão passa a **Aprovada — a pagar**.
5. **Pagar** — é a **baixa** desse lançamento, em **Financeiro → Lançamentos** (botão **Pagar**). A comissão passa sozinha a **Paga**.

Operações que entram: as de carta que não estão como *proposta* nem *canceladas*. A data que vale para a regra é a data de início da operação (ou a data do cadastro, se não houver início).

### 5.2 Regras de comissão

As regras **começam vazias**. Botão **Nova regra**:

- **Nome** — por exemplo, *Assessores — nova cota*;
- **Vale para** — *Toda a equipe*, *Um perfil* (Assessor, Gestor…) ou *Uma pessoa*;
- **Tipo de operação** — *Qualquer operação*, *Nova cota (adesão)*, *Cota contemplada* ou *Transferência recebida*;
- **Cálculo** — *Percentual do crédito* (ex.: 1,5%) ou *Valor fixo por operação* (ex.: R$ 500,00). A tela mostra quanto daria numa carta de R$ 100.000,00;
- **Vale a partir de** e **Vale até** (opcional);
- **Observações**.

**Qual regra vale quando várias servem?** A mais específica: **pessoa**, depois **perfil**, depois **toda a equipe**; uma regra com **tipo de operação** definido vem antes de "qualquer operação"; empatando, vale a de **início mais recente**.

Cada regra tem os botões **Editar** (lápis) e **Desativar/Reativar**. Regra **não é apagada**. Editar ou desativar uma regra **não muda** comissões já calculadas — elas guardam o valor da época.

### 5.3 Tela de comissões

- **Segmentações:** *Situação* (Em andamento, A aprovar, A pagar, Pagas, Canceladas, Todas) e *Pessoa*;
- **Cartões:** A aprovar, Aprovadas — a pagar, Pagas no ano, Estornadas — revisar e Operações aguardando cálculo;
- **Gráficos:** comissões por mês da operação (pagas, a pagar e a aprovar, empilhadas) e total por pessoa;
- **Tabela:** operação (clique para abrir a ficha da carta), pessoa, regra, base, valor, situação e ações sempre à vista — **Aprovar**, **Pagar no Financeiro** / **Ver lançamento** e **Cancelar**.

### 5.4 Cancelar, estornar e corrigir

- **Cancelar** pede **motivo** (mínimo 10 caracteres). A comissão fica no histórico como *Cancelada*. Se já estava aprovada com o lançamento em aberto, o lançamento é cancelado junto.
- **Comissão paga não se cancela direto:** primeiro **estorne** o lançamento em Financeiro → Lançamentos. A comissão aparece como **Pagamento estornado**; aí dá para **Aprovar de novo** (novo lançamento) ou **Cancelar**.
- **Valor errado?** O valor não se edita. Cancele com motivo, ajuste a regra e clique em **Calcular comissões** de novo.

Tudo vai para a **Auditoria**.

---

## 6. Contas

Banco, caixa e aplicações da Primo Invest. **Nova conta**: nome, tipo (*Banco*, *Caixa* ou *Aplicação*), banco, **saldo inicial** e a data desse saldo.

- O **saldo de hoje** é o saldo inicial mais os pagamentos e recebimentos baixados nesta conta a partir da data do saldo inicial.
- **Conta inativa** some das escolhas, mas o histórico continua.

---

## 7. Categorias

Duas listas: **Receitas** e **Despesas**. A lista inicial é uma **sugestão** (marcada *sugerida*):

- Receitas: Venda de cartas e cotas, Serviços, Rendimentos de aplicações, Outras receitas;
- Despesas: Pessoal, Comissões, Aluguel, Tecnologia, Marketing, Impostos e taxas, Jurídico e contábil, Tarifas bancárias, Outras despesas.

Para **renomear**, edite o nome e clique fora do campo. **Desativar** tira a categoria das escolhas, mas o histórico continua. **Adicionar** cria uma nova. Uma despesa nunca pode usar uma categoria de receita (o sistema recusa).

---

## 8. Perguntas frequentes

**Que planilha mando para o contador?**
Em **Resultado e caixa**, baixe **Lançamentos** (o detalhe de tudo) e, se ele pedir, **Resultado** e **Fluxo de caixa**. Anexe também os comprovantes, que ficam em cada lançamento.

**Paguei um valor diferente do previsto. E agora?**
Na baixa, informe o valor efetivamente pago. O painel usa o valor da baixa no realizado.

**Dei baixa errado. Como corrijo?**
Use **Estornar** com o motivo e lance de novo, já com os dados certos.

**Por que não consigo editar um lançamento?**
Porque ele já foi baixado ou cancelado. Isso protege o histórico financeiro.

**Calculei e não apareceu nenhuma comissão. Por quê?**
Confira três coisas: há regra **ativa**; a operação tem **responsável**; e a data de início da operação está dentro da vigência da regra.

**O cliente pagou a parcela do consórcio. Lanço aqui?**
Não. Parcela de cliente é em **Pagamentos**. Aqui entra só o dinheiro da Primo Invest.

---

## 9. Situação atual desta versão

- Pronto: painel, lançamentos (com repetição, baixa, estorno e comprovante), resultado gerencial, fluxo de caixa, planilhas para o contador, comissões da equipe (regras, cálculo, aprovação e pagamento pelo Financeiro), contas e categorias.
- Pronto (Etapa 4d): **Centro de comando** do Dashboard com os cartões *Saldo em conta*, *A pagar em 7 dias*, *A receber atrasado* e *Comissões a aprovar*, e os alertas do Financeiro na lista *Atenção agora* (manual 01, seção 4.4.1); **Relatório Financeiro** na Central de Relatórios (manual 19), visível só para quem vê o Financeiro.
- Comissões: ainda não há pagamento parcelado da mesma comissão, nem tela para a própria pessoa da equipe ver só as suas comissões.
- Ainda não há importação de extrato bancário.
