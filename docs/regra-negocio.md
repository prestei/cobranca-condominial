# Regras de negócio — Painel jurídico de cobrança condominial

## Objetivo

Criar um controle de pagamento e dívidas de proprietários de vários condomínios, onde o escritório de advocacia é responsável por gerenciar e tratar, de forma judicial ou extrajudicial, os proprietários inadimplentes.

Palitagem e painel de inadimplência são **um único sistema**. Compartilham condomínio, unidade, colaborador e o débito da unidade. O atendimento é o registro da cobrança daquela unidade. Não existe um cadastro separado de processo de cobrança.

---

## 1. Entendimento do negócio

### Qual problema esse sistema resolve?

Automatiza e organiza o processo do escritório de advocacia responsável pela cobrança extrajudicial/judicial de proprietários de imóveis inadimplentes de um grupo de **35 condomínios** atendidos pelo escritório. O objetivo principal é ter **controle e rastreabilidade** sobre todo o fluxo de cobrança, levantar dados de atendimentos e gerar relatórios completos com dados externos e internos.

### Acesso e sessão

- Cada colaborador entra com **código e senha** próprios (`/login`).
- A sessão é mantida em cookie HTTP-only assinado no servidor (7 dias); sem sessão válida, as telas internas redirecionam para o login.
- Após o login, o parâmetro `from` só é honrado se o cargo tiver permissão de **ver** naquele módulo; caso contrário o destino é o início (ou a primeira área liberada).
- Colaboradores, cargos e permissões são persistidos no **PostgreSQL** (`role` / `"user"`). Reinício ou deploy não pode apagar usuários: a fonte da verdade não é memória nem arquivo `.data`.
- Atendimentos, importações e auditoria registram o **ID do colaborador logado**, não um atendente escolhido na tela.

### Quem vai usar o sistema?

O sistema é voltado para colaboradores do escritório, divididos por permissões:

| Perfil | Descrição |
|--------|-----------|
| **Administrador** (usuário mestre — Milena, no momento atual) | Gestão do projeto e operação |
| **Advogados** | Visualização por grupo de condomínios |
| **Atendentes** | Responsáveis pela cobrança |

### Quem é o usuário principal?

- **Administrador:** gestão do projeto e operação; cadastros; acompanhamento da equipe; relatórios; exportações e correções.
- **Atendentes:** registrar tentativas de cobrança; acompanhamentos de retorno; consulta de atendimentos; importar inadimplência no escopo da carteira.
- **Advogados:** consultar relatórios e históricos dos condomínios sob sua responsabilidade.

### Qual é o objetivo principal do sistema?

Organizar e ter controle sobre todo o fluxo de cobrança que o escritório de advocacia realiza com inadimplentes de diversos condomínios (cobrança extrajudicial/judicial).

A ideia principal tem como objetivo identificar os seguintes pontos:

- Quem realizou a cobrança;
- Quando ela foi realizada;
- Qual condomínio e unidade foram envolvidas;
- Qual meio de cobrança foi utilizado;
- Se o condomínio retornou;
- Qual o motivo da pendência;
- Se foi solicitado um retorno;
- Quando o próximo contato deverá acontecer;
- Qual é o histórico de cobranças daquela unidade.

### O que acontece hoje sem o sistema?

Fluxo não organizado, anotações em papéis, planilhas grandes e sem conferência confiável. Falta de controle no atendimento. Além disso, não há gráficos e relatórios importantes para apresentação em assembleia.

### Qual resultado o cliente espera obter?

- Sistema acessível por **computador e celular**, em que cada atendente registra em poucos cliques cada tentativa de cobrança.
- Geração de **gráficos** para a administradora e para os advogados.
- Busca automática, na **Superlógica** e nos sistemas das demais administradoras, dos débitos em aberto de cada condomínio atendido. Com isso, o painel deve mostrar, **sem trabalho manual**, a situação atualizada da inadimplência.

---

## 2. Fluxo principal

### Qual é o fluxo completo do usuário, do início ao fim?

**Módulo:** Sistema de palitagem e acompanhamento das cobranças.

#### Admin

- Login → resumo geral com métricas e KPIs importantes
- Gerenciar os condomínios
- Gerenciar colaboradores
- Acompanhar cobranças
- Acompanhar produtividade de atendentes
- Acesso à auditoria do sistema

**Resumo:** Tudo — cadastros de condomínios, atendentes e motivos; relatórios de toda a equipe; exportações; corrigir registros (com histórico da alteração).

#### Atendente

- Login → resumo geral com métricas e KPIs importantes; alerta de atendimento
- Registrar/gerenciar seus atendimentos
- Confirmar acordo nas propostas **Em análise** (`negociacoes.confirmar`)
- Importar inadimplência (upload, prévia, correção e aprovação): carteira vigente **e** cadastros auxiliares provisionados pelo arquivo (condomínio/unidade novos); sem excluir histórico de importação

**Resumo:** Registrar atendimentos; ver atendimentos do dia e agenda de retornos; marcar retorno como feito; confirmar acordo; importar inadimplência (carteira + provisionamento).

#### Advogado

- Login → resumo geral com métricas e KPIs importantes
- Acompanhar e registrar atendimentos (palitagem) nos condomínios vinculados (`atendimentos.ler/criar/editar`)
- Consultar relatórios e histórico dos condomínios sob sua responsabilidade
- Em **Negociações**, analisar, ajustar e decidir propostas (**Em análise**) nos condomínios vinculados, conforme `negociacoes.ler`, `editar`, `confirmar`, `recusar` e `cancelar` no cargo

---

## 3. Funcionalidades

### Dashboard

- Rota `/` carrega `GET /api/dashboard` (`dashboard.ler`); layout e métricas variam por perfil (administradora, atendente, advogado), sempre com escopo validado no servidor.
- **Administradora:** carteira completa — inadimplência (totais deduplicados, faixas, condomínios, advogados responsáveis), resumo da fila de cobranças, operação dos últimos 7 dias, retornos pendentes (identificação por RE na tabela).
- **Atendente:** home com resumo do dia (pendentes, fila, contatos de hoje, taxa de resposta), próximos retornos com atalho **Atender** (uma linha por unidade; retornos extras da mesma unidade aparecem como contagem), ações rápidas (**Agendar atendimento**, ver agenda, abrir fila); **Minha agenda** (`/minha-agenda`) com visual de agenda do histórico de palitagens dia a dia (somente autoria do login) e CTA **Agendar** por dia vazio; fila da carteira (atribuição vigente).
- **Advogado:** menu lateral dedicado (rotina: início, atendimentos, jurídico, negociações, notificações; carteira; relatórios); início com saudação, alertas de propostas em análise, parcelas vencidas e encaminhamentos; condomínios vinculados, indicadores de débitos no escopo, ranking por condomínio, resumo de encaminhamentos e negociações no escopo; em `/juridico`, lista plana dos próprios encaminhamentos (sem visão “por advogados” da gestão).
- Valores monetários formatados em pt-BR; estados de carregamento, erro e ausência de dados; sem metas ou pontuações inventadas.
- **Busca global e exportação da carteira (T35):** busca textual na home (`GET /api/dashboard/busca`) com resultados por categoria (RE, condomínio, unidade, cobrança, atendimento), respeitando escopo e permissões; exportação CSV/XLS no servidor (`GET /api/dashboard/export`) das listagens autorizadas (fila ou atendimentos) com os **mesmos filtros** do dashboard, colunas conforme perfil (valores monetários só com `debitos.ler`), data/hora de geração, limite de volume e registro em auditoria — sem dados de carteira de outros colaboradores fora do escopo.

### Colaboradores e permissões

- Cadastro de colaboradores em `/usuarios` (somente perfil com `usuarios.criar` / `usuarios.editar`, em geral Administradora).
- **Código RE:** todo colaborador recebe identificador sequencial `RE-10000`, `RE-10001`, … gerado **no servidor** na criação; imutável; único no cadastro; inativos mantêm o RE reservado (não reutilizado). O RE é o login de acesso (`codigo` = `codigoRe` na geração) e o identificador operacional. Telas operacionais (fila, retornos, distribuição, relatórios por RE) usam o RE dos atendentes na carteira; demais perfis também exibem o próprio RE no cadastro e na conta.
- Ativação/desativação: inativo não autentica; reativação restaura o mesmo RE.
- Advogados: vínculo aos condomínios via lista `advogados` no cadastro do condomínio (nome do colaborador), editável no sheet do colaborador.
- Cargos e permissões configuráveis pelo administrador: para cada módulo do sistema, o cargo define se pode **ver**, **criar**, **editar**, **excluir** e, em relatórios, **exportar** (matriz em `/cargos`, persistida em `role.permissao_json`). Referência dos três cargos de fábrica: [matriz-permissoes-por-cargo.md](modulos/matriz-permissoes-por-cargo.md).
- Controle de acesso: menu e rotas respeitam permissão de **ver**; botões de mutação respeitam criar/editar/excluir/exportar. Sem permissão de ver → página `/acesso-negado`.

### Condomínios e unidades

- Cadastro de condomínios (`/condominios`, `GET|POST /api/condominios`, `PATCH|DELETE /api/condominios/:id`): nome obrigatório, ao menos um advogado responsável, identificador externo único quando informado; inativação preserva unidades, débitos e atendimentos; exclusão só sem unidades nem histórico de cobrança. Escopo: advogado vê condomínios em que está vinculado; **atendente** vê apenas condomínios/unidades da **carteira vigente** (atribuição `collection_assignment` ativa); administradora vê a carteira completa. Mutações registradas em `audit_log`.
- **Prazo de inadimplência por condomínio (T02):** campo opcional `delinquencyTrackingDays` (`condominium.delinquency_tracking_days`) — inteiro ≥ 1; perfil com `condominios.editar` altera no cadastro. Sem valor configurado, o sistema usa **60 dias** (`LIMITE_AMIGAVEL_DIAS`). A contagem usa **dias de atraso** do débito (vencimento → data-base do painel); alterar o prazo **não** muda vencimento nem valores financeiros. Indicadores e painel `/debitos` comparam cada débito ao prazo do seu condomínio; estados de interface: dentro do prazo, próximo do limite (dia anterior ao término), prazo atingido e prazo ultrapassado. Lógica em `src/lib/inadimplencia/delinquency-tracking.ts`.
- **Percentuais de inadimplência:** **% (valor)** = valor original vencido e não pago com vencimento no mês da data-base ÷ valor total emitido nesse mês × 100. **% (unidades)** = unidades com débito vencido na data-base ÷ total de unidades do recorte × 100. O valor emitido é informado no cadastro do condomínio (`issued_amounts_json`, mês a mês) ou no painel `/debitos` com um condomínio filtrado (`PATCH /api/condominios/:id` `{ yearMonth, issuedAmount }`). Sem o emitido do mês o % por valor aparece como "—"; o sistema não inventa o denominador. Fórmulas em `src/lib/debitos/percentual-inadimplencia.ts`.
- **Alertas de prazo de inadimplência (T03):** rotina automática (job horário + gatilho ao listar notificações) identifica débitos **em aberto** de unidades na fila operacional e compara o atraso ao prazo do condomínio. Antecedências configuráveis pela administração (`GET/PATCH /api/notificacoes/alertas-prazo-inadimplencia`, chave `app_setting.alertas_prazo_inadimplencia`; padrão **15, 7 e 3** dias antes do término), mais alertas específicos de **prazo atingido** e **prazo ultrapassado**. Destinatário: atendente da carteira vigente; sem RE, encaminha à **administração** (perfil com `usuarios.criar`). Notificação in-app (T34) com condomínio, unidade, débito, prazo, data-base, dias transcorridos/restantes, status e responsável; idempotência por débito + marco + prazo vigente (`inadimplencia_prazo:…`); histórico em `internal_notification`. Não altera situação financeira da unidade.
- **Disparo WhatsApp (integração assistente):** com `disparo_whatsapp.ativo`, job horário monta fila em `/disparos-whatsapp` para unidades cujo débito atingiu ou ultrapassou o **prazo de inadimplência do condomínio** (padrão 60 dias). Envio só após revisão pela perfil com `disparos_whatsapp.editar`, via **template Meta** aprovado no assistente; idempotência `whatsapp_disparo:…:prazo` (não reenvia após `enviado`). Não registra palitagem nem atendimento automaticamente — ver [integracao-whatsapp.md](modulos/integracao-whatsapp.md).
- Responsável jurídico (advogados no cadastro do condomínio)
- Cadastro de unidades
- Proprietários e responsáveis financeiros
- Histórico da unidade

**Unidades (T06):** identificação única por condomínio (`identificacao` + condomínio); inativação preserva débitos, atendimentos e vínculos; exclusão só sem histórico. Responsável financeiro principal marcado no vínculo (`principal`). Situação de cobrança **Sem cobrança** é o padrão ao criar unidade (fora da fila de inadimplência; badge neutro na coluna Cobrança). **Em cobrança**, **Em acordo**, **Notificada** e **Ajuizada** entram na fila operacional. **Quitada** tira a unidade da fila: na listagem, coluna Débito exibe **Em dia** (verde) mesmo que existam débitos históricos consultáveis. A transição **Sem cobrança** ou **Quitada** → **Em cobrança** ocorre na **confirmação** da importação de inadimplência e ao **cadastrar ou editar** débito **operacional** em situação **Pendente** ou **Vencido** (`promoverUnidadeParaCobrancaSeDebitoEmAberto`); débitos classificados como **Inadimplência prescrita** não promovem a unidade. A prescrição jurídica vive no **débito** (`debt.situacao_inadimplencia`), não na unidade; a coluna Situações em `/unidades` pode exibir **Inadimplência prescrita** quando há débito prescrito em aberto, sem débito operacional. Demais gatilhos operacionais seguem em [DECISOES_PENDENTES.md](DECISOES_PENDENTES.md). API `/api/unidades` valida permissão e escopo de condomínio no servidor. Dados pessoais de responsáveis mascarados para perfis sem necessidade operacional (ex.: advogado em consulta).

### Inadimplência

**Importação (T13 / épico / Ticket 02):** todas as abas (débitos, condomínios, unidades, responsáveis) usam o **pipeline central** em `src/lib/importacao-centro` — leitura, normalização, validação, duplicidades, conferência, aprovação, persistência e histórico. A aba só importa via adaptador registrado (`previewImportacaoPorModulo` / `confirmarImportacaoPorModulo`); regras específicas (incluindo `politicaAprovacao`) ficam no adaptador, não no orquestrador. A gravação de linhas só ocorre após aprovação. **Motor de validação (Ticket 05):** todo registro é classificado em `valido`, `atencao` ou `erro` por regras estruturais, cadastrais, relacionais, financeiras e de negócio; avisos não bloqueiam; erros impedem a linha; o motor não persiste cadastro. Fluxo em `/importacoes` com prévia obrigatória (`POST /api/importacoes/debitos/preview` e equivalentes por módulo) e confirmação (`…/confirmar`). **Permissões (Ticket 12):** mapeamento em `src/lib/importacoes/permissoes.ts` — consultar histórico (`ler`), iniciar envio e prévia (`criar`), corrigir na conferência e aprovar gravação (`editar`); validação no servidor e na UI; aprovação bloqueada para registros fora do escopo de condomínio do usuário. **Atendente** (`role.permissao_json` via migration `2026-11-12-atendente-permissao-importacoes.sql`): `importacoes.ler/criar/editar` — menu **Importações** e atalho **Importar** em Inadimplência/fila; exclusão de histórico só com `importacoes.excluir` (Administradora). Campos da planilha são **normalizados** antes das validações (Ticket 04 — `aplicarNormalizacaoRegistro` em `src/lib/importacao-centro/normalizacao-campos.ts`), com `original` e `normalizado` distintos; vazio, ambiguidade e falha de interpretação são sinalizados (`normalizacao.campo_ambiguo`, `normalizacao.interpretacao_rejeitada`) **sem inventar** valores ausentes nem mapear classificação desconhecida para um valor fictício. Mapeamento de condomínio/unidade por nome, ID ou identificador externo do condomínio + identificação da unidade (bloco quando necessário). **Na importação de inadimplência**, condomínio, unidade e responsável ausentes no cadastro são **criados automaticamente** na prévia (`provisionarCadastrosImportacaoDebitos`) para permitir vincular os débitos e o responsável financeiro da unidade; unidade nova fica em **Sem cobrança** até a confirmação, quando os débitos gravados promovem a unidade para **Em cobrança**; a operação é idempotente e **não sobrescreve** demais campos/vínculos já existentes (responsável sem CPF no PDF recebe documento provisório `IMPORT-…`); módulos dedicados de condomínios/unidades/responsáveis permanecem para planilha só de cadastro. Linhas inválidas não gravam; reimportação do mesmo arquivo (hash SHA-256) não duplica débitos; débitos manuais sem identificador externo não são sobrescritos; débitos ausentes do arquivo **não** são cancelados. **Data-base:** no PDF de inadimplência, `Data Base` (ou `Inadimplência até`) é a data a que se referem os valores. O campo aparece **fixo no topo da conferência** (abaixo das etapas) e **logo abaixo do título de `/debitos`**, editável; a data confirmada fica gravada na importação e alimenta o painel — dias de atraso = essa data menos o vencimento de cada cobrança. Sem a data no arquivo, o usuário preenche o campo; o padrão do painel é hoje. Histórico em `import` com quantidades lidas, importadas, atualizadas e erros. Formato genérico `planilha-inadimplencia-v1` (CSV, XLS XML, XLSX). Recebimento em `POST /api/importacoes/arquivo`: valida extensão, MIME, assinatura, tamanho (15 MiB), quantidade máxima de linhas (50.000) e gera `processoId` UUID em armazenamento temporário antes da prévia. PDF aceito quando há texto extraível; layouts proprietários sem texto — pendente.

- Integração com administradoras (Superlógica e leitores futuros)
- **Gestão de débitos (T14):** listagem em `/debitos` via `GET /api/debitos` (escopo e permissão no servidor). Valores exibidos são os persistidos; indicadores na data-base somam `valor_atualizado` **sem duplicar** o mesmo `identificador_externo`. Campos `fonte_valores` (`origem` | `manual`) e `atualizado_em` distinguem importação de correção manual; alterações manuais geram `audit_log`. O sistema **não recalcula** juros, multa ou correção ausentes na origem. No cadastro manual, **data do pagamento** e **valor pago** são obrigatórios apenas com situação **Pago**; demais situações gravam esses campos vazios (validação na API).
- **Prescrição (T08):** classificação **Inadimplência prescrita** é manual, por débito, com justificativa e auditoria (`usuario_prescricao_id`, `prescrito_em`); exige `debitos.editar`. Débitos prescritos **permanecem** com valores e histórico consultáveis, mas **não** entram na cobrança operacional nem nos gráficos de unidades devedoras; código `PRESCRITA` normaliza para o rótulo canônico. Uma unidade pode ter débitos prescritos e ativos simultaneamente. Migração converte unidades legadas `Unidade prescrita` para débitos em aberto prescritos e reajusta a situação da unidade.
- **Seções da tela de inadimplência (T29):** cinco recortes — **Em aberto**, **Em negociação**, **Quitadas**, **Prescritas** e **Histórico** — classificam o mesmo débito em **exatamente uma** categoria operacional na data-base do painel (`painel-situacao.ts`). Indicadores por seção somam valores sem duplicar `identificadorExterno`. Quitadas e prescritas não retornam à lista ativa automaticamente. Histórico da unidade (períodos + linha do tempo) exige unidade selecionada nos filtros.
- **Status da inadimplência por débito (T24):** situação operacional persistida em `debt.situacao_operacional` — **Em aberto**, **Em negociação** (débito vinculado a proposta **Aceita**), **Quitada**, **Prescrita**. Distinta da situação de cobrança da unidade (`unit.situacao`). Proposta **Em análise** não marca o débito nem tira a unidade de `/atendimentos`. Quitadas e prescritas **não** entram nas filas operacionais nem nas consultas de inadimplência ativa; permanecem consultáveis em **Quitadas**, **Prescritas** e **Histórico** em `/debitos`. Alterações geram `debt_operational_situation_change` e `audit_log` (autor e data). Períodos de inadimplência da unidade em `unit_delinquency_period` (`GET /api/unidades/:id/periodos-inadimplencia`); nova inadimplência abre período sem apagar o anterior. Importação e pagamento **não** excluem registros nem atendimentos.
- Controle dos débitos (manual + importado)
- Identificação de inadimplentes
- **Quitação:** `POST /api/debitos/unidade/{id}/confirmar-quitacao` marca a unidade como `Quitada` (fora da fila); atendimentos e débitos históricos permanecem.
- Regra de entrada na cobrança (pendente)
- Atualização dos valores (importação atualiza só com ID externo ou equivalência; demais casos em DECISOES_PENDENTES)

### Fila de cobranças (T08)

- Integrada à tela `/atendimentos`; atalho `/fila` redireciona para essa rota.
- Lista unidades em cobrança ativa via `GET /api/fila`. Unidade com acordo confirmado (proposta **Aceita** com `acordo_confirmado_em`) não aparece na fila; carteira vigente encerrada na confirmação do acordo.
- **Situação na fila:** coluna operacional **Novo** → **Em cobrança** (após atribuição por RE) → **Em negociação** (proposta encaminhada ou acordo formalizado / débito em negociação), calculada no servidor; filtro `situacao` aceita esses três valores.
- **Atendente:** layout operação **master–detail** (fila lateral + painel com linha do tempo, concluir retorno e registrar contato); somente unidades com atribuição vigente ao seu RE; chips **Período**, **Sem retorno** e **Atrasados**; atalhos **WhatsApp** / **E-mail** no painel do caso.
- **Administradora:** visão de gestão com KPIs, filtros e abas **Por condomínio** (padrão), **Por atendente** e **Geral**; painéis recolhíveis nas visões agrupadas; tabela plana e paginação no servidor na visão Geral; seleção em lote e distribuição por RE; coluna RE responsável nas tabelas.
- **Advogado:** `atendimentos.ler/criar/editar` — fila e palitagem nos condomínios vinculados (sem restrição à carteira RE do atendente); pode encaminhar ao jurídico direto (`juridico.criar`, status **Encaminhado**).
- Quitada / inativa cadastral não entra na fila; histórico permanece na aba Registros e em unidades.
- Regra de **quando** o débito entra em cobrança: pendente de aprovação (fora do T08).

### Distribuição de cobranças (T09)

- **Distribuição** integrada à fila em `/atendimentos`; atalho `/distribuicao` redireciona para `/atendimentos`.
- Apenas perfil com permissão de gestão de equipe (`usuarios.criar` no seed = Administradora) distribui ou redistribui.
- Atribuição manual por **RE** do atendente; interface operacional exibe RE, não nome pessoal.
- Cada mudança gera novo registro em `collection_assignment`; vigência anterior recebe `encerrado_em`, `anterior_atendente_id` e motivo quando informado.
- A cobrança passa a aparecer na carteira do novo RE e deixa de ser vigente para o anterior; **atendimentos (`service_ticket`) mantêm o autor original**.
- Distribuição em lote é **atômica**: se alguma unidade falhar na validação, nenhuma alteração é aplicada.
- Produtividade e relatórios históricos contam ações pelo autor do registro, não pelo responsável atual da carteira.
- Distribuição **automática** (Administradora): configuração em memória (`GET/PATCH /api/distribuicao/automatica`); ao **salvar** com opção ativa, o sistema executa `POST /api/distribuicao/automatica/executar` para atribuir cobranças sem RE. Regras: **carga equilibrada**, **por condomínio**, **por volume** e **rodízio** (detalhes em `descricaoEstrategiaDistribuicaoAutomatica` no serviço).
- **Novas inadimplências:** na **confirmação** da importação de débitos, unidades que entram em **Em cobrança** (ou recebem débitos novos/atualizados) e ainda estão **sem RE** são distribuídas automaticamente **se** a opção estiver ativada (`dispararDistribuicaoAutomaticaSeAtivada`). Se o autor da importação for **atendente com RE**, o lote é atribuído a ele (para a fila não ficar vazia na carteira de quem importou); caso contrário, usa a estratégia vigente.
- **Job a cada 5 minutos:** com a opção ativa, `agendarDistribuicaoAutomaticaPeriodica` (via `instrumentation`) verifica a fila e atribui RE às cobranças ainda sem responsável (`src/lib/distribuicao/job-periodico.ts`).

### Palitagem

- Lista de unidades com débito vencido
- Registro do atendimento pelo colaborador logado (`POST /api/atendimentos`): autor e data/hora gerados no servidor; autoria amarrada ao RE do login
- Cada tentativa é um novo registro em `service_ticket`; não sobrescreve tentativas anteriores
- Atendente só registra cobrança em unidade da sua carteira vigente; administradora registra no escopo geral
- Unidade deve pertencer ao condomínio selecionado no formulário
- Histórico de contatos da unidade (detalhe da unidade e aba Registros)
- **Linha do tempo consolidada (T12):** `GET /api/unidades/:id/historico` agrega tentativas (`service_ticket`), propostas de negociação (`negotiation_proposal`, T15), conclusão de retornos, atribuições/redistribuições (`collection_assignment`), pagamentos de débitos e correções auditadas (`audit_log` em atendimento/unidade/proposta). Ordem cronológica; cada evento indica atendente por **RE** ou perfil (Administradora/Advogado). Escopo por condomínio; atendente consulta só unidades da carteira vigente; advogado via `unidades.ler`. Eventos não são apagados por quitação, inativação ou redistribuição.
- Meios: WhatsApp, telefone, e-mail e demais canais do catálogo
- Resposta Sim/Não e motivo da pendência (catálogo) quando houve contato
- Agendamento de retorno (data e próxima ação)
- **Agendar atendimento:** sheet global (`AgendarAtendimentoProvider` em `Providers`) com `atendimentos.criar` — unidades, débitos, detalhe/histórico da unidade, `/minha-agenda`, home do atendente e central de pendências; na fila de cobranças o fluxo é registrar contato (palitagem), não o atalho de agendar; grava `service_ticket` com `data_proxima_acao` via `POST /api/atendimentos`
- Agenda de retornos (T11): chip **Período** na fila `/atendimentos` (atalhos e De/Até; `?retorno=hoje` abre em Hoje); API `GET /api/retornos` permanece para integrações; conclusão na fila via `POST /api/atendimentos/[id]/concluir-retorno` (preserva agendamento original; histórico permanece)
- **Notificações internas (T34):** central no sino do header e em `/notificacoes` — atribuição/transferência de carteira, atendimentos e movimentações, retornos (agendado, próximo, atrasado, lembrete do dia), alteração de situação da unidade, pendências da central T30 e **etapas pendentes do acordo** (passo a passo do atendimento). Destinatário: carteira vigente, autor da proposta, advogado responsável ou administração; idempotência por evento; atualização automática no cliente (polling). Com Firebase configurado, **push web** replica os mesmos alertas para atendentes, advogados com `negociacoes.ler` e administração; registro do dispositivo vale para qualquer perfil com `dashboard.ler` no workspace. Falhas in-app vão para `notification_failure` sem bloquear fluxos; falha de push só remove token inválido. WhatsApp, SMS e e-mail **desativados** até aprovação. Detalhes: [modulos/notificacoes.md](modulos/notificacoes.md)
- Atendente conclui retornos só da carteira vigente; administradora acompanha por RE
- Situação da unidade: em cobrança, em acordo, notificada, ajuizada ou quitada

### Negociação e pagamentos

- **Propostas de negociação (T15):** registro via `/api/propostas` e sheet **Proposta** (fila / histórico da unidade). Vincula unidade, autor, valor proposto, observações e débitos (`debitoIds`). Na UI, o valor proposto já nasce com a soma dos **saldos atualizados** dos débitos vinculados (original + encargos) e recalcula se a seleção mudar (ainda editável para desconto). Status: Em análise, Aceita, Recusada, Cancelada. **Em análise** permanece na fila de `/atendimentos` (carteira vigente) **e** em `/negociacoes`; o atendente confirma o acordo no card da linha do tempo, no sheet da proposta ou em `/negociacoes` (`negociacoes.confirmar`). A unidade só sai de Atendimentos ao **Aceita** (encerra `collection_assignment`). Confirmar (`negociacoes.confirmar`), recusar (`negociacoes.recusar`) e cancelar (`negociacoes.cancelar`) vêm do JSON do cargo — sem checagem fixa de perfil no código. Padrão de fábrica: **Atendente** confirma acordo (`confirmar`); **Advogado** consulta, ajusta (`ler` / `editar`) e decide propostas (`confirmar`, `recusar`, `cancelar`) no escopo dos condomínios vinculados, além da **Administradora** (as três decisões). Recusar e cancelar no Atendente só se a gestão marcar em `/cargos`. Confirmar exige `termosAprovados` textuais e grava origem (`acordo_confirmado_*`); **não** baixa débito nem registra pagamento. **Alçada na criação:** limites por advogado (`lawyer_negotiation_rule`); administradora ignora limites. Alterações auditadas (`negotiation_proposal`, `lawyer_negotiation_rule`). **Assumir juridicamente:** perfil advogado (`juridico.editar`) em `/negociacoes` quando a negociação exige intervenção (proposta **Em análise** ou acordo **Aceita** com atraso/descumprimento); `POST /api/propostas/:id/assumir-juridicamente` grava `legal_assumption_*`, abre encaminhamento **Encaminhado** no módulo Jurídico e **não** cancela o acordo.
- **Próximo passo após negociação (T26):** ao registrar a proposta, a unidade **não** sai de Atendimentos. `POST /api/propostas` grava **Em análise**, marca `negotiation_queue_at` (aparece em `/negociacoes`) e **mantém** a `collection_assignment`. O atendente confirma o acordo em `/atendimentos` (card da linha do tempo ou sheet da proposta) ou em `/negociacoes`. `POST /api/propostas/:id/proximo-passo` permanece opcional: encaminhar também a Negociações (sem encerrar a carteira), continuar o atendimento, ou encaminhar para análise (advogado / jurídico — este último encerra a carteira). Uma decisão por proposta (`negotiation_next_step_decision`); autor e RE no histórico (T12) e `audit_log`.
- **Parcelas e pagamentos de acordo (T16):** após proposta **Aceita**, parcelas previstas em `/api/propostas/:id/parcelas` e pagamentos em `/api/propostas/:id/pagamentos`. Pagamento **Informado** ≠ recebimento confirmado; quitação de parcela e saldo do acordo usam apenas pagamentos **Confirmados** (regra de saldo de débitos e fonte de confirmação: decisão pendente). Potencial descumprimento = parcela vencida sem quitação confirmada — **não** rotular acordo como quebrado sem regra aprovada. Correções auditadas em `agreement_installment` e `agreement_payment`. Detalhes: [modulos/negociacoes.md](modulos/negociacoes.md).
- **Histórico de acordos quitados em `/negociacoes`:** proposta **Aceita** com saldo do acordo zerado por pagamentos **Confirmados** sai da carteira operacional do painel e só reaparece com o filtro **Quitadas** (histórico de visualização). Os KPIs do painel ignoram acordos já quitados.
- **Minutas de acordo:** vínculo de modelo em `/minutas` (padrão ou por condomínio). Na negociação, **Minuta** gera **PDF** (layout do escritório); versão salva fica em `minuta_pdf` da proposta. Detalhes: [modulos/minutas.md](modulos/minutas.md).
- **Passo a passo do atendimento:** todo acordo em `/negociacoes` segue seis etapas na ordem — atendimento e acordo; envio do termo e do boleto de honorários; confirmação de assinatura e pagamento dos honorários; envio dos boletos do condomínio; encaminhamento do termo assinado e da identidade ao grupo de desistências e homologações; confirmação da homologação. Enquanto a etapa atual não for concluída, o sistema mantém aviso in-app (e lembrete no dia), alerta **Confirmação pendente** no topo do detalhe da proposta, selo no card e o chip **Etapas pendentes**. A etapa 1 fecha com **Aceita**; as demais são registradas em `POST /api/propostas/:id/etapas` sem pular ordem. Recusa ou cancelamento encerra o fluxo. Detalhes: [modulos/negociacoes.md](modulos/negociacoes.md).
- **Atualização financeira na inadimplência (T25):** ao formalizar negociação (**Aceita**), vincula débitos com snapshot (original, negociado, desconto, parcelamento); situação operacional do débito **Em negociação**; painel `/debitos` exibe saldo restante e proposta sem reimportação. Pagamentos confirmados no acordo atualizam saldo (proporcional entre débitos vinculados); duplicidade de pagamento confirmado é rejeitada; alterações auditadas. O **valor original** do débito não é alterado.
- **Quitação automática (T28):** após obrigações financeiras **confirmadas** (pagamento **Confirmado** no acordo, ou débito manual/importado com `status` **Pago**, `data_pagamento` e `valor_pago` persistidos), o servidor marca `situacao_operacional` **Quitada**, registra `debt_settlement` (valor quitado, proposta quando houver, responsável pela confirmação, situação da unidade antes/depois) e reavalia a unidade consultando **todos** os débitos — só tira da fila (`Sem cobrança`, listagem **Em dia**) quando não restar inadimplência operacional ativa. Acordo formalizado **sem** pagamento confirmado **não** quita. Reavaliação dispara em quitação de débito, inclusão/edição/importação de débito, pagamento confirmado no acordo e correção administrativa; lógica em `src/lib/debitos/settlement-sync.ts`. `POST …/confirmar-quitacao` (manual) permanece distinto e pode marcar **Quitada** administrativamente.

### Jurídico e gestão

- **Encaminhamento jurídico (T17):** **Atendente** identifica o caso e solicita via `POST /api/juridico/encaminhamentos` (`juridico.criar`) — nasce **Aguardando aprovação**. **Administradora** aprova (**Encaminhado**) ou rejeita (**Rejeitado**) via `PATCH`; encaminhamento direto pela gestão nasce **Encaminhado**. Uma solicitação pendente por unidade. Advogado só vê casos após aprovação. Campos: unidade, condomínio, autor, advogado do condomínio, débitos opcionais e contexto. Acompanhamento em `/juridico` e sheet na fila; status em `statusEncaminhamentoJuridico`; regras em `src/lib/juridico/service.ts`. Documentos (metadados) exigem `juridico.ler`. Linha do tempo (T12) e `audit_log`. **Não** ajuíza nem envia a tribunais automaticamente. Checklist e integrações: [DECISOES_PENDENTES.md](DECISOES_PENDENTES.md).
- Análise para cobrança judicial (fluxo manual fora do sistema)
- Documentos da cobrança (metadados internos; upload/armazenamento oficial pendente)
- **Relatórios (T19):** hub `/relatorios` (produtividade por colaborador, retornos, efetividade, carteira). **Produtividade por colaborador** é o relatório operacional completo (volume, taxa de resposta, horários, comparativos e listas), com nomes de colaborador na UI/exportação. Filtros respeitam `escopoCondominios` e permissões; exportação via `GET /api/relatorios/export` exige `relatorios.exportar`. CSV UTF-8 com BOM; XLS via XML SpreadsheetML (padrão do projeto). Sem dados ilustrativos na UI. URLs legadas `?relatorio=equipe`, `?aba=cobranca` e `/relatorios/produtividade` redirecionam para `?relatorio=produtividade`.
- **Conferência de indicadores (T35):** catálogo e fórmulas em `docs/modulos/conferencia-indicadores.md` e `src/lib/indicadores/catalogo-oficial.ts`. Consulta de referência: `GET /api/indicadores/conferencia`. Separação RE autor / carteira atual / carteira na data; propostas canceladas ou recusadas fora de negociações; meta com data/hora de geração e filtros no dashboard, indicadores e produtividade. Taxa de resposta e eficiência apenas como referência operacional (não oficial).
- Relatórios por condomínio / advogado / RE (administradora)
- Histórico completo das ações
- Auditoria das alterações

### Auditoria (consulta)

- **Quem consulta:** perfil com permissão `auditoria.ler` (Administradora no seed padrão).
- **Como:** tela `/auditoria` e `GET /api/auditoria` (somente leitura).
- **Gravação:** automática via `registrarAuditoria` nos serviços de API após INSERT/UPDATE/DELETE; sanitização centralizada (sem senhas/tokens); não há exclusão de eventos pela interface.
- **Consulta:** filtros por período, colaborador/RE, entidade e tipo de ação em `GET /api/auditoria`; atendentes identificados por **RE** na coluna *Quem fez*.
- Detalhes por entidade e contrato: [modulos/auditoria.md](modulos/auditoria.md).

---

## 4. Dados

Pontos a definir e documentar:

- Quais são as principais entidades do sistema?
- Quais informações precisam ser armazenadas?
- Como essas informações se relacionam?
- Quem cria cada informação?
- Quem pode alterá-la?
- O que acontece quando ela é excluída?

---

## 6. Regras de negócio

Essa é uma das partes mais importantes. Pontos a detalhar:

- Quais regras o sistema precisa seguir?
- Existem cálculos automáticos?
- Existem limites?
- Existem condições do tipo “se X, então Y”?
- O que acontece quando uma condição não é atendida?
- Existem regras diferentes dependendo do usuário, status ou situação?

---

## 7. Integrações

Pontos a definir:

- O sistema conversa com outros sistemas?
- Quais APIs são utilizadas?
- Quais dados entram e saem?
- O que acontece se uma integração estiver indisponível?
- Existem pagamentos, WhatsApp, e-mail, marketplaces, bancos etc.?

**Integrações mencionadas no escopo:**

- Superlógica e sistemas das demais administradoras (débitos em aberto)
- Canais de cobrança: WhatsApp, telefone e e-mail

---

## 8. Exceções

Responder: **“O que acontece se o usuário fizer algo que não deveria?”**

Também considerar:

- E se faltar uma informação?
- E se houver dados duplicados?
- E se uma operação falhar?
- E se a API externa estiver fora do ar?
- E se o usuário fechar a página no meio do processo?
