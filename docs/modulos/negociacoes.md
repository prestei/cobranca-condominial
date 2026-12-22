# Negociações (propostas, acordos, parcelas e pagamentos — T15 / T16)

## Objetivo

Registrar tratativas de negociação vinculadas à unidade e aos débitos pertinentes, com histórico auditado. **Proposta não equivale a pagamento recebido.** Após acordo confirmado (T15), acompanhar parcelas previstas e pagamentos informados ou confirmados (T16), sem marcar acordo como “quebrado” sem regra oficial.

## Conexões

- **Requisitos:** `TICKETS_CURSOR_DANIEL_JORGE.md` — T15, T16
- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md)
- **Módulos relacionados:** [atendimentos](atendimentos.md), [unidades](unidades.md), [debitos](debitos.md), [auditoria](auditoria.md), [notificacoes](notificacoes.md)
- **Dados:** `PropostaNegociacao`, `ParcelaAcordo`, `PagamentoAcordo` em `catalogo.ts`; tabelas em [banco.md](../banco.md)
- **Regras globais:** [regra-negocio.md](../regra-negocio.md) — § Negociação e pagamentos
- **Decisões pendentes:** [DECISOES_PENDENTES.md](../DECISOES_PENDENTES.md)

## Rotas e telas

| Onde | Descrição |
| --- | --- |
| **`/negociacoes`** | Tela exclusiva **sem tabela**: painel `NegociacoesPainel` (carteira em cards + detalhe fixo no desktop), `FiltrosSection` + `FilterBar` (busca textual e condomínio; respeita `escopoCondominios`), abas **Por condomínio** / **Geral** no padrão `ListagemRecorteTabs` (`NegociacoesVisaoListagemTabs`, ícone em círculo primário e sublinhado ativo), `NegociacoesPorCondominioLista` (acordeão por condomínio com cabeçalho alinhado ao relatório de inadimplência) e visão Geral (grade paginada), chips de status no hero (**Pendentes**, **Em análise**, **Aceita**, **Recusada**, **Cancelada**, **Quitadas**), indicador **Etapas pendentes** (sem chip duplicado), `PropostaNegociacaoCard` com selo da etapa em aberto, alerta **Confirmação pendente** no topo do detalhe (com **Decisão da proposta** quando **Em análise**), checklist `AcordoEtapasBlock` — **Advogado:** botão **Assumir juridicamente** quando a negociação exige intervenção (`juridico.editar`); **demais perfis:** link «Encaminhar p/ jurídico» (`juridico.criar`); `PropostaNegociacaoDetalheConteudo`, sheet mobile (`PropostaDetalheSheet`), **Novo** (`NegociacaoNovaPropostaSheet`) |
| Fila de cobranças | Ação **Proposta** por unidade → `PropostaNegociacaoSheet` |
| Histórico da unidade | Botão **Proposta** no sheet de linha do tempo |
| Acordo confirmado | Bloco **Acompanhamento do acordo** no sheet (parcelas + pagamentos) |
| Linha do tempo (T12) | Negociação, pagamentos de acordo, alerta de potencial descumprimento |

Query útil: `?proposta=<uuid>` abre o detalhe; `?novo=1` abre o sheet de nova proposta.

Arquivos: `src/app/(pages)/negociacoes/page.tsx`, `src/components/negociacoes/proposta-detalhe-sheet.tsx`, `negociacao-nova-proposta-sheet.tsx`, `proposta-negociacao-sheet.tsx`, `acordo-acompanhamento-block.tsx`, `src/lib/negociacoes/*`, `src/lib/acordos/*`.

## Perfis e permissões

Reutiliza o módulo **atendimentos** (palitagem na mesma carteira):

| Ação | Permissão |
| --- | --- |
| Listar propostas / parcelas / pagamentos | `atendimentos.ler` **ou** `negociacoes.ler` |
| Registrar proposta, parcela ou pagamento | `atendimentos.criar` / `negociacoes.criar` |
| Confirmar acordo (`Aceita`) | `negociacoes.confirmar` (fábrica: Administrador, Advogado e Atendente) |
| Recusar proposta (`Recusada`) | `negociacoes.recusar` |
| Cancelar proposta (`Cancelada`) | `negociacoes.cancelar` |
| Corrigir parcela / pagamento | `atendimentos.editar` **ou** `negociacoes.editar` |
| Concluir etapa do acordo (2–6) | `atendimentos.criar` **ou** `negociacoes.criar` **ou** `negociacoes.editar` |
| Configurar alçada por advogado | `usuarios.criar` (administradora) — `PATCH /api/negociacoes/regras-advogado` |

**Escopo na listagem:** o advogado enxerga propostas dos condomínios em que seu nome consta em **Advogados responsáveis** (todos os advogados da lista, não apenas quem é o `advogado_responsavel_id` da proposta). O filtro é aplicado no servidor (`listarPropostasNegociacao` / `propostaVisivelParaUsuario`); a UI não restringe de novo por ID do advogado na proposta.

## API

### Propostas (T15)

| Método | Path | Permissão | Descrição |
| --- | --- | --- | --- |
| GET | `/api/propostas` | `atendimentos.ler` | Query: `unidadeId`, `condominioId`, `status` |
| POST | `/api/propostas` | `atendimentos.criar` | Nova proposta — status **Em análise** |
| GET | `/api/propostas/[id]` | `atendimentos.ler` | Detalhe |
| PATCH | `/api/propostas/[id]` | Status: `negociacoes.confirmar` / `recusar` / `cancelar` conforme destino. Conteúdo (**Em análise** ou **Aceita**): `negociacoes.editar` ou `atendimentos.editar` | Status; `termosAprovados` obrigatório se **Aceita**. Ajuste: `valorProposto`, `valorEntrada`, `debitoIds`, `quantidadeParcelas`, `observacoes` |
| GET | `/api/propostas/[id]/minuta` | `negociacoes.ler` | Modelo resolvido e URL do Google Docs |
| GET | `/api/propostas/[id]/minuta/download` | `negociacoes.ler` ou `atendimentos.ler` | Termo DOCX/PDF (`formato=docx` padrão; proposta **Aceita**, etapa de envio) |
| GET/POST | `/api/propostas/[id]/minuta/assinatura-clicksign` | `negociacoes.ler` ou `atendimentos.ler` | Etapa 2: envia **um** PDF da minuta à Clicksign; devolve links do condômino e do escritório ([clicksign.md](clicksign.md)) |
| POST | `/api/propostas/[id]/assumir-juridicamente` | Perfil **advogado** + `juridico.editar` + `negociacoes.ler` | Registra advogado e data/hora da assunção, cria `legal_case_referral` (**Encaminhado**) e grava vínculo na proposta — **não** altera status do acordo |
| POST | `/api/propostas/[id]/etapas` | `atendimentos.criar` **ou** `negociacoes.criar` **ou** `negociacoes.editar` | Body `{ step }` — conclui a etapa operacional atual (2–6) na ordem; etapa 1 é o **Confirmar acordo** |

### Parcelas e pagamentos (T16)

| Método | Path | Permissão | Descrição |
| --- | --- | --- | --- |
| GET | `/api/propostas/[id]/parcelas` | `atendimentos.ler` | Proposta **Aceita**: parcelas + `resumo`; caso contrário `200` com `{ parcelas: [], resumo: null }` (sem 409 na leitura) |
| POST | `/api/propostas/[id]/parcelas` | `atendimentos.criar` ou `negociacoes.criar` ou `editar` no módulo equivalente | Body: `{ parcelas: [{ numero, valorPrevisto, vencimentoEm }] }` — só proposta **Aceita** |
| GET | `/api/propostas/[id]/pagamentos` | `atendimentos.ler` | Pagamentos + `resumo` |
| POST | `/api/propostas/[id]/pagamentos` | `atendimentos.criar` | Body: `parcelaId`, `valor`, `dataPagamento`, `referenciaComprovante?`, `confirmacao?` (`Informado` \| `Confirmado`) |
| PATCH | `/api/parcelas-acordo/[id]` | `atendimentos.editar` | Correção auditada: `valorPrevisto`, `vencimentoEm` |
| PATCH | `/api/pagamentos-acordo/[id]` | `atendimentos.editar` | Correção auditada: valor, data, referência, confirmação |

Regras: `src/lib/negociacoes/service.ts`, `src/lib/acordos/service.ts`, cálculos em `src/lib/acordos/resumo.ts`.

## Regras de negócio

### Proposta (T15)

- Vinculada à unidade, autor e débitos da mesma unidade.
- **Valor proposto:** no sheet da fila (`PropostaNegociacaoSheet`) e em **Novo** (`NegociacaoNovaPropostaSheet`), o campo abre com a soma dos **saldos atualizados** dos débitos vinculados (`valorAtualizado`, senão `valor`, senão `valorOriginal`) — original + multa/juros/correção, não o valor original da parcela. A lista mostra o saldo e, quando diferente, o original; o total selecionado acompanha a soma. Recalcula ao ligar ou desligar um débito. O operador pode alterar o valor (desconto) antes de registrar; a alçada continua no servidor.
- **Entrada (R$):** opcional nos mesmos formulários e no `PropostaEdicaoSheet`; máscara de moeda; o saldo parcelável é **valor proposto − entrada** (indicativo de parcela quando há quantidade de parcelas). Validação no cliente e no `POST`/`PATCH` de propostas.
- Estados: **Em análise**, **Aceita**, **Recusada**, **Cancelada**.
- **Aceita** grava termos e origem do acordo; não baixa débito nem registra pagamento. Decisões **Em análise** usam flags do cargo em `role.permissao_json`: `negociacoes.confirmar`, `negociacoes.recusar`, `negociacoes.cancelar` (matriz em `/cargos`). Padrão de fábrica: **Administrador** e **Advogado** com as três; **Atendente** com `negociacoes.confirmar` (recusar e cancelar só se a gestão marcar). Consultar e ajustar proposta usam `negociacoes.ler` / `negociacoes.editar` (advogado já tem no seed). **Em análise** fica em `/atendimentos` e em `/negociacoes`; o atendente confirma no card da linha do tempo, no sheet da proposta ou em Negociações. Débitos vinculados só passam a situação operacional **Em negociação** no **Aceita** — isso não tira o caso da fila enquanto a proposta está em análise. Com proposta **Aceita** ou unidade em acordo, o caso **sai** de `/atendimentos`, da agenda de retornos e de **Próximos atendimentos** — acompanhamento só em `/negociacoes` (`unidadeEmNegociacaoOperacional`). Ao confirmar o acordo, a `collection_assignment` vigente é encerrada (`encerrar-carteira-vigente.ts`). O **atendente autor** da proposta continua vendo e acompanhando o acordo em `/negociacoes` (e pode registrar parcelas/pagamentos) mesmo sem carteira vigente na unidade (`escopo-atendente-autor.ts`).
- **Alçada do advogado:** ao registrar ou aprovar, o servidor valida desconto máximo (`lawyer_negotiation_rule`, padrão 30%) e quantidade máxima de parcelas (padrão 24) do advogado principal do condomínio. Administradora ignora limites.
- **Responsáveis:** `valores_definidos_por_id` (registro), `valores_aprovados_por_id` (confirmação), `advogado_responsavel_id` (condomínio).
- **Detalhe:** valores original/atualizado da dívida, desconto, quantidade de parcelas; ao confirmar (**Aceita**) com quantidade definida, gera o cronograma (`primeiroVencimento` opcional — padrão: um mês após a confirmação). Se ainda não houver parcelas, editar a proposta aceita (quantidade/valores) também gera o cronograma.
- **Passo a passo do atendimento:** seis etapas sequenciais em `src/shared/lib/agreement-pipeline.ts` — (1) Atendimento e acordo, (2) Envio dos documentos (termo + boleto de honorários), (3) Confirmação (termo assinado e honorários pagos), (4) Boletos do condomínio, (5) Encaminhamento ao grupo de desistências e homologações, (6) Homologação. A etapa 1 conclui ao **Aceita**; as demais exigem `POST /api/propostas/:id/etapas` sem pular ordem. Recusada/Cancelada encerra o fluxo. A etapa atual em aberto gera aviso in-app (`acordo_etapa_pendente` / lembrete diário) ao autor da proposta, ao advogado responsável e à administração. Cards, indicador **Etapas pendentes** no hero e o checklist `AcordoEtapasBlock` mostram o que falta.

### Acordo — parcelas e pagamentos (T16)

- Parcelas e pagamentos só para proposta **Aceita**; ligados à proposta e à unidade.
- **Previsto:** valor e vencimento da parcela (`agreement_installment`).
- **Informado / Confirmado:** nível do pagamento registrado (`agreement_payment`). Pagamento **Informado** não quita parcela nem reduz saldo confirmado.
- **Pendente / Paga / Vencida / Cancelada:** status calculado (quitação só com pagamentos **Confirmados** ≥ valor previsto; cancelamento sem pagamento confirmado).
- **Integridade:** soma das parcelas ativas = valor negociado − entrada (±1 centavo); ao editar proposta **Aceita**, o cronograma existente é recalculado (valores e quantidade, sem parcelas com pagamento confirmado). A entrada conta no **Total recebido** do resumo quando o acordo está **Aceita**. Pagamento confirmado duplicado na mesma parcela é rejeitado.
- **Potencial descumprimento:** indício quando há parcela **Vencida** sem quitação confirmada — **não** equivale a “acordo quebrado” (regra oficial pendente).
- **Carteira vs. histórico quitado (`/negociacoes`):** proposta **Aceita** com **saldo restante zero** (pagamentos **Confirmados**, mesma regra de `calcularResumoAcordo`) é tratada como acordo quitado. O chip **Pendentes** (padrão) lista a carteira em aberto (exclui quitadas); chips por status (**Em análise**, **Aceita**, etc.) refinam dentro dessa carteira; **Quitadas** mostra só o histórico quitado. Na aba **Por condomínio** com **Pendentes**, os acordeões de condomínio abrem expandidos. Indicadores do painel consideram apenas propostas **não** quitadas.
- **Assunção jurídica (advogado):** botão **Assumir juridicamente** só quando `negociacaoExigeIntervencaoAdvogado` — **Em análise**; acordo **Aceita** com parcelas vencidas ou potencial descumprimento. Uma assunção por proposta (`legal_assumption_at`). O histórico da negociação permanece; o acordo **não** é cancelado automaticamente.
- **Saldo restante (T25):** ao confirmar acordo, o sistema grava snapshot financeiro por débito em `negotiation_proposal_debt` (valor original registrado, valor negociado alocado, desconto, pago confirmado e saldo restante) e atualiza o **valor atualizado exibido** no painel `/debitos` sem nova importação. Pagamentos **Confirmados** recalculam o saldo; **Informado** não conta. Importação não sobrescreve `valor_original` nem `valor_atualizado` de débitos em acordo formalizado (`Aceita`). Histórico em `negotiation_proposal_debt_financial_change` e `audit_log` (`debt`).
- Correções administrativas geram `audit_log` com estado anterior (`agreement_installment`, `agreement_payment`).

### Encaminhamento e recusa (T26)

- `POST /api/propostas` grava a proposta **Em análise**, define `negotiation_queue_at` (aparece em `/negociacoes`) e **mantém** a carteira do atendente na fila de `/atendimentos` até a confirmação do acordo.
- **Recusada:** remove da fila de negociação, reabre `collection_assignment` para o atendente autor (quando cabível), recalcula situação operacional dos débitos para **Em aberto** (valores persistidos inalterados até formalização **Aceita**).
- `POST /api/propostas/:id/proximo-passo` permanece opcional para **Encaminhar para análise** (advogado ou jurídico), com confirmação, `idempotency_key` e registro em `negotiation_next_step_decision`.

## Fluxos

1. Atendente registra proposta (caso segue em Atendimentos e em Negociações) → confirma o acordo com termos textuais na fila ou em `/negociacoes` (etapa 1).
2. Equipe marca, na ordem, envio dos documentos (gerar/baixar minuta e opcionalmente **Enviar para Clicksign** na etapa 2), confirmação de assinatura/honorários, envio dos boletos do condomínio, encaminhamento ao grupo e homologação.
3. Operador define parcelas (cronograma previsto) no bloco de acompanhamento.
4. Registra pagamentos por parcela, classificando **Informado** ou **Confirmado**.
5. Linha do tempo exibe pagamentos de acordo, etapas concluídas e alerta de potencial descumprimento quando aplicável.

## Estados de interface

- Resumo: acordado, pago confirmado, pago informado, saldo (confirmado).
- Badges de parcela: Pendente, Paga, Vencida, Cancelada.
- **Registrar pagamento:** campo **Confirmação** (`Informado` | `Confirmado`), padrão **Confirmado**; só Confirmado quita parcela e atualiza “Total recebido”.
- Registros antigos só **Informado** exibem ação **Confirmar recebimento** na linha da parcela (`PATCH /api/parcelas-acordo/:id` com `{ confirmarRecebimento: true }`).
- Aviso **Potencial descumprimento** (não “acordo quebrado”).
- **Confirmação pendente** no topo do detalhe (`Alert` warning): proposta **Em análise** mostra o alerta com o botão **Confirmar proposta** à direita, que abre o sheet (`PropostaEdicaoSheet`, `intent=confirm`) com termos, 1º vencimento, confirmar, recusar e cancelar conforme o cargo. Acordo **Aceita** com etapa em aberto mostra o alerta com o rótulo da etapa atual.

## Pendências e decisões

Quebra oficial de acordo, tolerância de atraso, estorno, abatimento, fonte confiável para **Confirmado** e impacto no saldo de débitos — ver [DECISOES_PENDENTES.md](../DECISOES_PENDENTES.md).
