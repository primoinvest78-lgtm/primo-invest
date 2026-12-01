# Manual de Uso — Administração

**Software:** Primo Invest
**Módulo:** Administração (Centro de Administração e Governança)
**Onde fica:** menu lateral → **Administração**. Para abrir direto na lista de usuários: **https://www.primoinvest.com.br/administracao?aba=usuarios**.

---

## 1. Para que serve

Controla **quem usa o sistema e com qual perfil**, as **permissões**, a **auditoria** de tudo o que foi feito e os **dados da empresa**.

### Quem pode usar

Só **Administrador** ou **Gestor**. Os demais veem *"Acesso restrito"*. Algumas ações (dados da empresa, perfis) são exclusivas do Administrador.

### Perfis de usuário

| Perfil | Para quem é |
|---|---|
| **Administrador** | Acesso total ao sistema da Primo Invest, incluindo usuários, permissões e configurações. |
| **Gestor** | Gestão sobre clientes, pipeline, relatórios e usuários. |
| **Assessor** | Atendimento e carteira de clientes no dia a dia. |
| **Operacional** | Integrações, sincronizações e rotinas operacionais. |
| **Financeiro** | Acompanhamento financeiro e patrimonial. |
| **Compliance** | Conformidade, auditoria e aprovações de governança. |
| **Visualizador** | **Somente leitura.** Consulta clientes, leads, tarefas, patrimônio, consórcios, documentos e relatórios, mas não cria, edita nem exclui nada. Pode abrir e baixar arquivos e cuidar das próprias notificações. |

Quem precisa editar no dia a dia deve ter outro perfil — por exemplo **Gestor**, que edita normalmente. Quem entra como Visualizador vê no alto de cada tela o aviso **"Modo somente leitura"**; se tentar alterar algo, aparece o aviso de que o perfil não tem permissão e nada é gravado.

### Situações de um usuário

*Ativo*, *Inativo* e *Convite pendente*.

Além disso, o acesso de cada pessoa é **Permanente** ou **Provisório** (com data para acabar). Veja a seção 4.

### Nome e e-mail da equipe nas telas

- Todo membro ativo vê o **nome** dos colegas da Primo Invest nas telas do sistema: **Assessor responsável**, **Responsável**, **Enviado por**, **Confirmado por**, autor de relatórios, histórico do Motor e assim por diante. Isso vale também para pessoas que já saíram (vínculo inativo), para os registros antigos continuarem mostrando quem fez cada coisa.
- O **e-mail** dos colegas fica protegido: ele só aparece aqui, na aba **Usuários**, para quem tem perfil **Administrador** ou **Gestor**.
- Clientes da **Área do Cliente** e pessoas de fora da Primo Invest não veem nenhum dado da equipe.
- Pessoa sem nome cadastrado aparece como **"Sem nome"**.
- No primeiro acesso, o nome vem do cadastro da conta Google. Para corrigir, a própria pessoa usa **Meu nome** no menu da conta, ou o **Administrador** clica no **lápis** ao lado do nome, na aba **Usuários** (veja a seção 2.2).

---

## 2. Abas

Logo no alto da tela, acima das abas, fica uma **faixa laranja** com o botão laranja **Convidar pessoa** (com um ponto piscando). Ela aparece em **todas as abas**, para você não precisar procurar. Só quem pode convidar vê essa faixa.

A tela tem seis abas: **Dashboard**, **Usuários**, **Perfis e permissões**, **Auditoria**, **Acessos** e **Configurações**. Para abrir direto numa aba, use o endereço com *?aba=*, por exemplo **/administracao?aba=acessos**.

### 2.1 Dashboard

- **Indicadores:** **Usuários ativos** e **Usuários inativos** (clique para abrir *Usuários*), **Convites pendentes**, **Alertas administrativos** (clique para rolar até os alertas) e **Eventos nos últimos 7 dias** (clique para abrir *Auditoria*).
- **Alertas administrativos** — por exemplo, convites parados há mais de 7 dias.
- **Gráficos:** **Usuários por perfil** (**Ver usuários →**), **Atividade por dia — 14 dias** e **Eventos administrativos por módulo** (**Ver auditoria →**).
- **Atividades recentes**.

### 2.2 Usuários

Tabela **Equipe da Primo Invest** com **Nome**, **E-mail**, **Perfil**, **Status**, **Acesso**, **Último acesso**, **Criado em**, **Responsável** (quem adicionou) e **Atividades**.

- **Nome** — o **lápis** ao lado do nome (só para Administrador) abre a janela para corrigir como a pessoa é chamada no sistema (de 2 a 80 letras). Clique em **Salvar**.
- **Perfil** — escolha na lista para mudar o perfil da pessoa. O sistema **não deixa a Primo Invest sem nenhum Administrador ativo**.
- **Status** — o botão ao lado liga/desliga (**Ativar** / **Desativar**) o acesso.
- **Convite pendente** — mostra o botão verde **Ativar acesso** (veja a seção 3).
- **Acesso** — mostra **Permanente** ou um selo com o prazo, e os botões para estender ou encerrar (veja a seção 4).
- **Ver atividades** — abre a *Auditoria* já filtrada por aquela pessoa.

### 2.3 Perfis e permissões

- **Perfis do sistema** — quantas pessoas há em cada perfil.
- **Acesso por módulo** — os módulos marcados **Conforme a matriz abaixo** seguem a Matriz de permissões; os marcados **Qualquer membro ativo** ficam abertos para toda a equipe (o **Visualizador** apenas consulta).
- **Matriz de permissões** — **vale de verdade** desde 28/11/2026. O banco de dados e as telas seguem exatamente o que está marcado. Cada linha é uma permissão, com o nome e a explicação, e cada coluna é um perfil:
  - **Ver a Administração** — abrir esta tela: equipe, perfis, sessões ativas e verificação em duas etapas;
  - **Gerir a equipe** — convidar, mudar perfil, ativar ou desativar, prazo de acesso, encerrar sessões e zerar a verificação em duas etapas;
  - **Editar dados da instituição** — nome, razão social, CNPJ e a exigência da verificação em duas etapas;
  - **Ver auditoria e acessos** — Auditoria, histórico de acessos e o antes/depois no histórico das cartas;
  - **Liberar a Área do Cliente** — conceder, suspender e reativar o acesso de clientes;
  - **Conciliar e confirmar pagamentos** — o módulo Pagamentos;
  - **Gerir integrações** — o módulo Integrações;
  - **Gerir relatórios** — emitir os relatórios Operacional e Executivo e excluir relatórios e modelos de outras pessoas;
  - **Operar a conferência de apuração** — grupos, regras em rascunho, assembleias e lances;
  - **Governar a conferência de apuração** — aprovar e publicar regras, verificar resultados, concluir conferências e retificações;
  - **Corrigir documento do cliente** — alterar o CPF/CNPJ já preenchido de um cliente, sempre com motivo e sem repetir o documento de outro cliente. Começa com Administrador e Gestor;
  - **Ver o financeiro da Primo Invest** e **Lançar e dar baixa no financeiro** — o módulo Financeiro (manual 26). Começam com Administrador, Gestor e Financeiro.
  - **Definir metas comerciais** — criar e alterar as metas mensais da equipe em Desempenho comercial → Metas da equipe (manual 27). Começa com Administrador e Gestor.

  **Como usar:** clique no quadrado para conceder (✓) ou retirar (✗). Só o **Administrador** altera a matriz; os demais veem sem poder clicar. A mudança vale na próxima página que a pessoa abrir e fica registrada na **Auditoria**.

  **Travas:**
  - o **cadeado** marca o que o Administrador nunca perde, **Gerir a equipe** e **Editar dados da instituição**, para a Primo Invest nunca ficar sem ninguém para administrar. Se alguém tentar retirar, aparece *"O Administrador não pode perder esta permissão…"*;
  - o **Visualizador** continua somente leitura em todo o sistema, mesmo que uma permissão seja marcada para ele;
  - mudar a matriz é sempre do Administrador. Essa regra é fixa e não está na matriz.

  **Ponto de partida:** a matriz foi preenchida exatamente com o acesso que cada perfil já tinha antes, então nada mudou para ninguém.

### 2.4 Auditoria

**Central de auditoria** com filtros por **usuário**, **módulo**, **ação** e busca. Colunas: **Usuário**, **Ação**, **Módulo**, **Data/hora** e **Resultado**. Use **Anterior** / **Próxima** para navegar.

**Ver detalhes** abre o **Detalhe do evento**, com **O que mudou** em linguagem comum (antes e depois), os **Dados registrados** ou os **Dados removidos**.

### 2.5 Acessos

A aba tem duas partes: **Sessões ativas** e **Histórico de acessos**.

**Sessões ativas**

Cada linha é um **aparelho conectado** (computador ou celular) da equipe ou de um cliente da **Área do Cliente**. As pessoas aparecem agrupadas, com o total de aparelhos, e cada aparelho mostra o navegador, o IP, desde quando está conectado e a última atividade. O aparelho que você está usando aparece com o selo **Esta sessão**.

- **Encerrar** — desconecta aquele aparelho. Só o **Administrador** vê o botão;
- **Encerrar todas** — desconecta todos os aparelhos da pessoa. A sua própria sessão em uso nunca é encerrada por aqui; para sair dela, use **Sair**;
- a confirmação aparece na própria tela: **Confirmar** ou **Cancelar**;
- depois de encerrar, o aparelho não consegue mais renovar o acesso e **sai em até 1 hora**, quando vence a autorização que já estava com ele;
- quem tem vínculo **Inativo** e ainda está com aparelho conectado aparece primeiro, com o aviso **Atenção**. Essa pessoa não vê dados, porque o banco bloqueia, mas vale encerrar;
- cada encerramento fica registrado na **Auditoria**, no módulo *Acessos*;
- **Gestor** vê as sessões, mas não encerra.

**Histórico de acessos**

O **Histórico de acessos** mostra quem entrou, saiu ou errou a senha no sistema, tanto da equipe quanto dos clientes da **Área do Cliente**. Ele começou a ser gravado em **28/11/2026**; antes disso não há registro.

**Indicadores no topo:** **Entradas nas últimas 24 horas**, **Falhas de senha nas últimas 24 horas** (fica em vermelho quando há alguma) e **Pessoas que entraram em 7 dias**.

**Filtros:** **Todas as pessoas** (ou uma pessoa da equipe) e **Todos os eventos** (ou um evento). A lista mostra os 300 eventos mais recentes do filtro.

**Colunas:**

- **Quando** — data e hora;
- **Pessoa** — o nome e se é da **Equipe**, **Cliente** ou **Não identificado**;
- **Evento:**
  - **Entrada** — com e-mail e senha ou pelo Google;
  - **Saída** — pelo botão Sair;
  - **Falha de senha** — e-mail ou senha errados. A falha mostra o e-mail digitado e não diz se a conta existe;
  - **Recuperação de senha** — entrou pelo link de "esqueci a senha";
  - **Entrada por link** — entrou pelo link do convite;
- **Meio** — *E-mail e senha*, *Google* ou *Link por e-mail*;
- **Navegador** — por exemplo *Chrome no Windows* ou *Safari no iPhone*;
- **Endereço (IP)** — o endereço de internet de onde veio o acesso.

**Regras**

- O histórico **não pode ser editado nem apagado**, nem pelo Administrador.
- Só **Administrador** e **Gestor** veem esta aba.
- Muitas falhas seguidas no mesmo e-mail podem indicar alguém tentando adivinhar a senha. O sistema guarda no máximo 20 falhas por e-mail a cada 10 minutos.
- O navegador e o endereço servem para investigar, mas não são prova: podem ser disfarçados.
- Quem fecha o navegador sem clicar em **Sair** não gera o evento *Saída*.

### 2.6 Configurações

- **Empresa** — **Nome**, **Razão social**, **Documento (CNPJ)** e **Cadastrada desde**. Só o Administrador altera. Clique em salvar; aparece *"Salvo."*
- **Notificações** — explica quando cada pessoa recebe aviso (tarefas atribuídas, documentos, pagamentos, consórcios e o resumo do dia) e tem o botão **Abrir minhas notificações**.
- **Segurança** — o que **já está ativo** (segurança por linha em todas as tabelas, funções com checagem de perfil, sempre ao menos um Administrador, auditoria de todas as alterações, nenhuma chave com acesso total na aplicação) e o que **ainda não foi implementado** (lista de IPs permitidos, aprovação em duas pessoas para ações críticas e a matriz de permissões como fonte única das regras).
- **Verificação em duas etapas** — além da senha, um código de 6 dígitos do aplicativo autenticador do celular (por exemplo Google Authenticator ou Microsoft Authenticator):
  - a faixa no topo diz se ela é **obrigatória para Administrador e Gestor** ou **opcional para todos**, e quantas pessoas ativas já ativaram;
  - **Exigir de Administrador e Gestor** — só o Administrador liga, e só depois de ativar a própria verificação e entrar com o código (o botão fica desligado até lá). Assim ninguém fica trancado do lado de fora. Depois de ligada, quem ainda não ativou é levado a ativar na próxima página que abrir;
  - **Desligar exigência** — quem já ativou continua usando o código;
  - a lista mostra cada pessoa da equipe com **Ativa desde…** ou **Não ativada**;
  - **Zerar** — para quem perdeu ou trocou de celular. Só o Administrador vê o botão, e ninguém zera a própria verificação: peça a outro Administrador;
  - a exigência vale **no próprio banco de dados**: sem o código, a pessoa não vê nenhum dado, mesmo tentando acessar por fora das telas;
  - ligar, desligar e zerar ficam registrados na **Auditoria**.

---

## 3. Convidar uma pessoa

### 3.1 Enviar convite por e-mail (o jeito recomendado)

A pessoa **não precisa ter conta** no Primo Invest. O convite cria a conta, já libera o acesso e ela mesma cria a senha.

1. Abra **Administração** e clique no botão laranja **Convidar pessoa** (na faixa laranja do alto da tela, ou no alto da aba **Usuários**).
2. Na janela **"Convidar pessoa para o Primo Invest"**, informe o **E-mail** e escolha o **Perfil**.
3. No quadro laranja **Duração do acesso**, escolha:
   - **Permanente** — o acesso não tem data para acabar;
   - **Provisório: 24 horas**, **Provisório: 3 dias**, **Provisório: 7 dias** ou **Provisório: 30 dias** — o acesso acaba sozinho no fim do prazo.
4. Clique em **Enviar convite**.
5. A pessoa recebe um e-mail com um link (peça para ela **conferir também o spam**). O link abre a tela **"Bem-vindo! Crie sua senha"**, onde ela cria a senha (mínimo de **8 caracteres**) e clica em **Salvar senha e entrar**. Também pode clicar em **Agora não, ir direto para o painel** e entrar sem criar a senha naquele momento.
6. Nas próximas vezes, ela entra com o e-mail e a senha que criou, ou com **Entrar com Google**, se o e-mail for do Google.

Mensagens possíveis ao enviar:

- *"Convite enviado! A pessoa recebe um link por e-mail para entrar e criar a senha."* Se o acesso for provisório, a mensagem também diz até quando ele vale;
- *"Essa pessoa já fazia parte da equipe. Um novo link de acesso foi enviado."*;
- *"O limite de e-mails por hora foi atingido. Aguarde alguns minutos e tente de novo."*;
- *"Atenção: Administrador não pode ser provisório, então o acesso ficou permanente."*

Se o link já foi usado ou venceu, a pessoa vê **"Link inválido ou vencido"**. Basta enviar um novo convite.

### 3.2 Só vincular uma conta que já existe

Use quando a pessoa **já entrou no Primo Invest pelo menos uma vez** (por exemplo, com **Entrar com Google**) e você não quer mandar e-mail.

1. Clique em **Convidar pessoa** e informe o **E-mail** e o **Perfil**.
2. Clique em **Só vincular conta existente**.
3. A pessoa aparece como **Convite pendente**. Na aba **Usuários**, clique em **Ativar acesso** na linha dela.
4. Pronto: o status fica **Ativo**. Peça à pessoa para atualizar a página.

Mensagens possíveis:

- *"Usuário adicionado como convite pendente."*;
- *"Essa pessoa já faz parte da equipe da Primo Invest."*;
- *"Nenhuma conta encontrada com esse e-mail. A pessoa precisa criar uma conta na Primo Invest antes de ser adicionada."* Nesse caso, use **Enviar convite**.

Enquanto não for liberada, a pessoa vê a tela **"Esta conta não tem acesso"** (ou **"Acesso aguardando liberação"**, se o convite já existir), com o botão **Sair e entrar com outra conta**.

---

## 4. Acesso provisório (com prazo)

Serve para quem precisa usar o sistema **só por um tempo**, como um investidor ou parceiro que vai avaliar o projeto. A pessoa entra livremente durante o prazo. Quando ele acaba, o acesso **deixa de valer**.

### 4.1 Como acompanhar

Na aba **Usuários**, coluna **Acesso**:

- **Permanente** — sem data para acabar;
- selo **amarelo** *"Provisório — vence em [data e hora]"* — o acesso está valendo;
- selo **vermelho** *"Vencido em [data e hora]"* — o prazo acabou e a pessoa não entra mais.

### 4.2 Estender, encerrar ou tornar permanente

Nos acessos provisórios aparecem os botões:

- **+7 dias** — soma 7 dias ao prazo. Se já tinha vencido, conta 7 dias a partir de agora, e a pessoa volta a entrar;
- **Encerrar agora** — o acesso acaba na hora;
- **∞** (infinito) — transforma em acesso **permanente**.

### 4.3 O que a pessoa vê quando o prazo acaba

Ao abrir o sistema, ela vê a tela **"Seu acesso provisório terminou"**, com a data e a hora do fim e a orientação de pedir a um Administrador para estender. A conta **não é apagada**: se você estender o prazo, ela volta a entrar normalmente.

O bloqueio vale **no próprio banco de dados**, não só na tela. Depois do prazo, nenhum dado é mostrado para essa pessoa, por nenhum caminho.

### 4.4 Regras

- **Administrador nunca é provisório**, para o sistema não correr o risco de ficar sem nenhum Administrador. Para quem só vai avaliar, use outro perfil (por exemplo, **Visualizador**).
- Quem já usava o sistema antes desta função continua com acesso **permanente**.

---

## 5. Perguntas frequentes

**Desativar apaga o usuário?**
Não. A pessoa perde o acesso, mas tudo o que ela fez continua na auditoria. É possível reativar a qualquer momento.

**Por que não consigo mudar meu próprio perfil de Administrador?**
Porque você é o último Administrador ativo. Promova outra pessoa antes.

**Onde vejo o que um usuário alterou?**
Na aba **Usuários**, clique em **Ver atividades** na linha dele.

**Mandei o convite, mas o e-mail não chegou. E agora?**
Peça para a pessoa conferir o spam. O serviço de e-mail tem um limite de envios por hora: se aparecer o aviso de limite, espere alguns minutos e envie de novo.

**O acesso provisório venceu, mas a pessoa ainda precisa usar. Preciso convidar de novo?**
Não. Na aba **Usuários**, clique em **+7 dias** na linha dela. Ela volta a entrar na hora.
