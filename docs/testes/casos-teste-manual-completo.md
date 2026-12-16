---
title: "Casos de teste manuais — Cobrança condominial"
subtitle: "Roteiro completo para homologação por perfil"
version: "1.0"
date: "2026-12-12"
---

# Casos de teste manuais — Cobrança condominial

Documento para **testes exploratórios e regressão manual** da aplicação. Complementa a automação (`npm test`) e o roteiro resumido [roteiro-qa-t21.md](./roteiro-qa-t21.md).

## Como usar este documento

1. Marque cada caso com: **OK**, **FALHA**, **BLOQ** (bloqueado), **N/A**.
2. Em falhas, registre: data, navegador, perfil (código RE), URL, passo e captura de tela.
3. **Não** anote senhas reais de produção nem dados pessoais de clientes nas evidências.

### Legenda de prioridade

| Prioridade | Significado |
| --- | --- |
| **P0** | Bloqueia operação ou segurança — testar antes de qualquer release |
| **P1** | Fluxo principal do negócio |
| **P2** | Cenários alternativos, validações e UX |
| **P3** | Borda, cosmético ou dependente de integração externa |

### Perfis e credenciais de demonstração (seed local)

| Código | Cargo na UI | Senha demo | Escopo típico |
| --- | --- | --- | --- |
| MILENA | Administradora | 12345 | Carteira completa |
| RAQUEL / TASSIA | Atendente | 12345 | Carteira vigente (RE) |
| ADRYELLE | Advogado(a) | 12345 | Condomínios vinculados ao nome no cadastro |

Matriz normativa: [matriz-permissoes-por-cargo.md](../modulos/matriz-permissoes-por-cargo.md).

### Pré-requisitos gerais

| Item | Verificação |
| --- | --- |
| Ambiente | `npm run dev` em `http://localhost:3000` (ou URL de homologação) |
| Banco | `npx prisma migrate dev` e `npx prisma db seed` aplicados |
| Navegadores sugeridos | Chrome/Edge (desktop) + uma sessão mobile ou janela estreita (~390px) |
| Dados | Usar condomínios/unidades/débitos do seed ou importação de teste |

---

## 1. Autenticação, sessão e conta

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-AUTH-001 | P0 | Todos | Login válido | 1. Abrir `/login`. 2. Informar código e senha corretos. 3. Entrar. | Redireciona para `/` ou `from` permitido; menu lateral conforme cargo; nome/RE visível. |
| CT-AUTH-002 | P0 | Todos | Login inválido | Código inexistente ou senha errada. | Mensagem de erro; permanece em `/login`; sem cookie de sessão. |
| CT-AUTH-003 | P0 | Todos | Logout | Menu conta → Sair. | Sessão encerrada; rotas internas redirecionam para `/login`. |
| CT-AUTH-004 | P1 | Todos | Sessão persistida | Login → fechar aba → reabrir app (mesmo dia). | Permanece logado (cookie ~7 dias) ou pede login conforme política do ambiente. |
| CT-AUTH-005 | P1 | Todos | Deep link sem sessão | Acessar `/debitos` sem login. | Redireciona para `/login` com retorno seguro após autenticar. |
| CT-AUTH-006 | P1 | Atendente | `from` sem permissão | Login com `?from=/usuarios`. | Não abre colaboradores; cai em início ou primeira rota permitida. |
| CT-AUTH-007 | P1 | Inativo | Usuário desativado | Desativar colaborador em `/usuarios`; tentar login. | Login recusado; mensagem adequada. |
| CT-AUTH-008 | P2 | Admin | Reativar colaborador | Reativar mesmo usuário. | Login OK; **mesmo RE** preservado. |
| CT-AUTH-009 | P2 | Todos | Página Conta | `/conta` — alterar dados permitidos. | Apenas campos autorizados; RE imutável na UI. |
| CT-AUTH-010 | P3 | Todos | Hint localhost | Em dev, ler dica na tela de login. | Lista códigos demo sem expor senha de produção. |

---

## 2. Permissões, cargos e acesso negado

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-PERM-001 | P0 | Atendente | Menu restrito | Login RAQUEL; conferir menu. | Sem Colaboradores, Cargos, Auditoria, Jurídico (gestão), Relatórios admin completos conforme matriz. |
| CT-PERM-002 | P0 | Advogado | Menu advogado | Login ADRYELLE. | Jurídico, Negociações, Relatórios; sem Importações/Usuários se matriz assim definir. |
| CT-PERM-003 | P0 | Admin | Menu completo | Login MILENA. | Operação com Colaboradores, Cargos, Auditoria, Importações, Minutas. |
| CT-PERM-004 | P0 | Atendente | URL proibida | Navegar manualmente para `/usuarios`. | `/acesso-negado` ou 403 na API; sem dados sensíveis. |
| CT-PERM-005 | P0 | Atendente | API bloqueada | DevTools: `GET /api/cargos` com sessão atendente. | HTTP 403. |
| CT-PERM-006 | P1 | Admin | Editar cargo | `/cargos` → alterar permissão de um módulo → salvar. | JSON persistido; usuário precisa novo login para refletir JWT (validar comportamento documentado). |
| CT-PERM-007 | P1 | Admin | Restaurar padrão | `/cargos` → Restaurar padrão de fábrica. | Volta matriz de `seeds.ts`; confirmação se houver. |
| CT-PERM-008 | P2 | Admin | Criar cargo customizado | Novo cargo com subset de permissões; atribuir a usuário teste. | Menu e botões respeitam flags `ler/criar/editar/excluir/exportar`. |
| CT-PERM-009 | P1 | Advogado | Escopo condomínio | Abrir unidade **fora** dos condomínios vinculados (URL direta se souber ID). | Bloqueio ou lista vazia; sem vazamento de PII. |
| CT-PERM-010 | P1 | Atendente | Escopo carteira | Ver unidade **sem** atribuição ao RE logado. | Não aparece na fila; detalhe bloqueado se acessado por URL. |

---

## 3. Início (Dashboard) — por perfil

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-DASH-001 | P0 | Admin | Painel administrativo | `/` como MILENA. | KPIs carteira, fila resumo, gráficos, retornos equipe; valores pt-BR. |
| CT-DASH-002 | P0 | Atendente | Painel atendente | `/` como RAQUEL. | Saudação, KPIs do dia, próximos retornos, ações rápidas; **sem** gráficos admin. |
| CT-DASH-003 | P0 | Advogado | Painel advogado | `/` como ADRYELLE. | Condomínios no escopo, alertas propostas, resumo jurídico/negociações. |
| CT-DASH-004 | P1 | Atendente | Atalho Atender retorno | Clicar **Atender** em retorno pendente. | Abre `/atendimentos` com unidade/caso correto. |
| CT-DASH-005 | P1 | Atendente | Agendar atendimento | Ação **Agendar atendimento** na home. | Sheet global; grava com autor = RE logado. |
| CT-DASH-006 | P1 | Admin | Busca global | Campo busca na home; termo de unidade/RE conhecido. | Resultados por categoria; só escopo permitido. |
| CT-DASH-007 | P1 | Admin | Exportar da home | Export CSV/XLS de listagem autorizada com filtros. | Arquivo coerente; auditoria registrada; sem dados fora do escopo. |
| CT-DASH-008 | P2 | Todos | Estado carregamento/erro | Simular rede lenta ou API indisponível. | Skeleton/erro amigável; sem tela branca. |
| CT-DASH-009 | P2 | Todos | Responsivo | Redimensionar para mobile. | Layout usável; menu acessível. |
| CT-DASH-010 | P3 | Sem permissão | Sem `dashboard.ler` | Cargo custom sem ler início. | `/acesso-negado` ou redirecionamento. |

---

## 4. Colaboradores (`/usuarios`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-USR-001 | P0 | Admin | Listar colaboradores | Abrir `/usuarios`. | Tabela com RE, cargo, status. |
| CT-USR-002 | P0 | Admin | Criar atendente | Novo → preencher obrigatórios → salvar. | RE gerado `RE-#####` sequencial; código login = RE ou regra do sistema. |
| CT-USR-003 | P0 | Admin | RE único | Criar dois atendentes. | REs distintos; sem duplicata na listagem. |
| CT-USR-004 | P1 | Admin | Vincular advogado a condomínios | Editar advogado → marcar condomínios. | `advogados` no condomínio refletem nome; escopo ADRYELLE atualiza. |
| CT-USR-005 | P1 | Admin | Desativar / reativar | Toggle inativo. | Inativo não loga; ativo restaura mesmo RE. |
| CT-USR-006 | P1 | Admin | Editar cargo do usuário | Trocar cargo de teste. | Permissões após novo login conforme cargo. |
| CT-USR-007 | P2 | Admin | Validação campos | Salvar sem campos obrigatórios. | Erros inline; nada gravado. |
| CT-USR-008 | P2 | Admin | Excluir (se permitido) | Excluir usuário sem histórico crítico. | Regra de negócio respeitada ou bloqueio com mensagem. |
| CT-USR-009 | P0 | Atendente | Acesso negado | Tentar `/usuarios`. | Bloqueado. |

---

## 5. Condomínios (`/condominios`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-CON-001 | P1 | Admin | Criar condomínio | Novo: nome, ao menos um advogado, salvar. | Aparece na lista. |
| CT-CON-002 | P1 | Admin | ID externo único | Dois condomínios com mesmo ID externo. | Segundo rejeitado. |
| CT-CON-003 | P1 | Admin | Prazo inadimplência (T02) | Editar `delinquencyTrackingDays` (ex.: 45). | Salvo; painel débitos usa prazo na classificação. |
| CT-CON-004 | P1 | Admin | Valor emitido mensal | Informar `issued_amount` para mês corrente. | % inadimplência por valor calculado em `/debitos`. |
| CT-CON-005 | P1 | Admin | Inativar condomínio | Inativar. | Unidades/débitos/histórico preservados; some de recortes operacionais conforme regra. |
| CT-CON-006 | P1 | Admin | Excluir com dependências | Tentar excluir com unidades ou histórico. | Bloqueado. |
| CT-CON-007 | P1 | Atendente | Escopo carteira | Listar condomínios. | Só condomínios com unidades na carteira vigente. |
| CT-CON-008 | P1 | Advogado | Escopo advogado | Listar. | Só condomínios vinculados. |
| CT-CON-009 | P2 | Admin | Atalho importar | Botão Importar → `/importacoes?modulo=condominios`. | Wizard abre módulo correto. |
| CT-CON-010 | P2 | Admin | Auditoria | Alterar nome; conferir `/auditoria`. | Evento com autor RE/nome admin. |

---

## 6. Unidades (`/unidades`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-UNI-001 | P1 | Admin | Criar unidade | Condomínio + identificação única. | Listagem; situação **Sem cobrança** padrão. |
| CT-UNI-002 | P1 | Admin | Duplicata identificação | Mesma identificação no mesmo condomínio. | Erro de validação. |
| CT-UNI-003 | P1 | Admin | Responsável financeiro | Adicionar responsável; marcar principal. | Vínculo `principal` correto. |
| CT-UNI-004 | P1 | Todos* | Detalhe e histórico (T12) | Abrir sheet da unidade → aba histórico/linha do tempo. | Eventos cronológicos: atendimentos, propostas, atribuições, pagamentos. |
| CT-UNI-005 | P1 | Atendente | Escopo | Unidade fora da carteira. | Não listada ou bloqueio no detalhe. |
| CT-UNI-006 | P1 | Admin | Promover para cobrança | Cadastrar débito pendente/vencido manual. | Unidade → **Em cobrança**; entra na fila. |
| CT-UNI-007 | P1 | Admin | Quitada | Confirmar quitação da unidade (API/UI débitos). | Coluna débito **Em dia**; sai da fila ativa. |
| CT-UNI-008 | P2 | Advogado | Mascaramento PII | Ver responsáveis sem permissão operacional. | Dados mascarados. |
| CT-UNI-009 | P2 | Admin | Inativar unidade | Inativar. | Histórico preservado; fora da fila. |
| CT-UNI-010 | P2 | Admin | Períodos inadimplência | Detalhe → períodos (se disponível na UI). | Coerente com API `periodos-inadimplencia`. |

\*Conforme `unidades.ler` e escopo.

---

## 7. Inadimplência / Débitos (`/debitos`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-DEB-001 | P0 | Todos* | Listagem e data-base | Abrir painel; conferir data-base no topo. | Lista filtrada; dias de atraso usam data-base. |
| CT-DEB-002 | P1 | Admin | Seções T29 | Alternar **Em aberto**, **Em negociação**, **Quitadas**, **Prescritas**, **Histórico**. | Cada débito em uma seção; indicadores sem duplicar `identificador_externo`. |
| CT-DEB-003 | P1 | Admin | Cadastro manual débito | Novo débito pendente com valores. | Gravado; `fonte_valores` manual se editado depois. |
| CT-DEB-004 | P1 | Admin | Situação Pago | Marcar Pago com data e valor pagamento obrigatórios. | Campos gravados; quitação automática T28 se unidade sem mais dívidas operacionais. |
| CT-DEB-005 | P1 | Admin | Prescrição T08 | Classificar débito como prescrito com justificativa. | Sai da cobrança operacional; permanece em **Prescritas**; auditoria. |
| CT-DEB-006 | P1 | Admin | Edição manual valores | Alterar valor atualizado. | `audit_log`; não recalcula juros automaticamente. |
| CT-DEB-007 | P1 | Atendente | Somente leitura | Tentar criar/editar débito. | Botões ausentes ou bloqueio. |
| CT-DEB-008 | P1 | Admin | Indicadores painel | Conferir totais vs. soma visual de linhas filtradas. | Coerência na data-base. |
| CT-DEB-009 | P1 | Admin | % inadimplência | Condomínio filtrado sem valor emitido. | % valor exibe "—". |
| CT-DEB-010 | P2 | Admin | Atalho importar | Importar inadimplência. | Wizard débitos com data-base. |
| CT-DEB-011 | P2 | Admin | Confirmar quitação unidade | Ação quitação administrativa. | Unidade **Quitada**; histórico intacto. |
| CT-DEB-012 | P2 | Advogado | Escopo | Filtrar condomínio fora do escopo. | Sem linhas ou bloqueio. |

---

## 8. Importações (`/importacoes` e atalhos)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-IMP-001 | P0 | Admin | Wizard 4 etapas — débitos | Arquivo válido (CSV/XLSX/PDF fixture) → Prévia → Aprovação → Resultado. | Quantidades lidas/importadas/atualizadas; histórico `import`. |
| CT-IMP-002 | P0 | Atendente | Importar na carteira | RAQUEL importa débitos do escopo. | Permitido; aprovação bloqueia linhas fora do escopo. |
| CT-IMP-003 | P0 | Todos* | Linhas inválidas | Arquivo com erros de validação. | Erros na prévia; **nenhuma** linha inválida gravada. |
| CT-IMP-004 | P1 | Admin | Reimportar mesmo arquivo (hash) | Confirmar mesmo SHA-256. | Não duplica débitos. |
| CT-IMP-005 | P1 | Admin | Provisionamento cadastro | Arquivo com condomínio/unidade/responsável novos. | Prévia provisiona; confirmação promove unidade para **Em cobrança**. |
| CT-IMP-006 | P1 | Admin | Data-base ausente no arquivo | Preencher manualmente na conferência. | Persistida na importação e no painel. |
| CT-IMP-007 | P1 | Admin | Módulo condomínios | Aba condomínios completo. | Grava só após aprovação explícita. |
| CT-IMP-008 | P1 | Admin | Módulo unidades | Idem unidades. | Validação identificação única. |
| CT-IMP-009 | P1 | Admin | Módulo responsáveis | Idem responsáveis. | Duplicidades detectadas. |
| CT-IMP-010 | P1 | Admin | Correção prévia (débitos) | Corrigir célula na conferência. | Normalizado antes de validar; avisos vs erros. |
| CT-IMP-011 | P2 | Admin | Arquivo vazio | Upload vazio. | Erro claro; sem processoId órfão. |
| CT-IMP-012 | P2 | Admin | Arquivo > 15 MiB | Upload grande. | Rejeitado. |
| CT-IMP-013 | P2 | Admin | Formato inválido | `.txt` disfarçado. | Rejeitado na recepção. |
| CT-IMP-014 | P1 | Admin | Distribuição pós-importação | Com distribuição automática ativa, importar novas inadimplências sem RE. | Atribuição conforme estratégia ou ao RE do importador atendente. |
| CT-IMP-015 | P2 | Atendente | Sem excluir histórico | Tentar excluir importação sem `importacoes.excluir`. | Ação indisponível. |

---

## 9. Atendimentos e fila (`/atendimentos`, `/minha-agenda`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-ATD-001 | P0 | Atendente | Fila escopada | Login RAQUEL; abrir fila. | Só unidades com `collection_assignment` ao RE. |
| CT-ATD-002 | P0 | Atendente | Registrar palitagem | Selecionar unidade → registrar contato (WhatsApp/telefone). | Novo `service_ticket`; autor = RE logado; histórico atualizado. |
| CT-ATD-003 | P0 | Atendente | Agendar retorno | Registrar com data próxima ação. | Aparece em retornos/agenda. |
| CT-ATD-004 | P0 | Atendente | Concluir retorno | `POST` via UI: concluir retorno pendente. | `retorno_concluido`; histórico preserva agendamento original. |
| CT-ATD-005 | P1 | Atendente | Chips filtros | **Período**, **Sem retorno**, **Atrasados**. | Lista filtra corretamente. |
| CT-ATD-006 | P1 | Atendente | Retorno hoje na URL | `/atendimentos?retorno=hoje`. | Filtro Hoje aplicado. |
| CT-ATD-007 | P1 | Atendente | Minha agenda | `/minha-agenda` — visual dia a dia. | Só autoria do login; CTA agendar em dia vazio. |
| CT-ATD-008 | P1 | Admin | Visão gestão | Abas Por condomínio / Por atendente / Geral. | KPIs, paginação servidor na Geral. |
| CT-ATD-009 | P0 | Admin | Distribuir manual | Selecionar unidades → atribuir RE. | Nova `collection_assignment`; anterior encerrada. |
| CT-ATD-010 | P1 | Admin | Distribuição em lote inválida | Lote com uma unidade inválida. | **Atômico**: nenhuma alteração. |
| CT-ATD-011 | P1 | Admin | Configurar distribuição automática | Abrir config → salvar estratégia ativa → Distribuir agora. | Unidades sem RE recebem atribuição. |
| CT-ATD-012 | P1 | Advogado | Palitagem no escopo | Registrar em condomínio vinculado. | Permitido sem restrição de carteira RE. |
| CT-ATD-013 | P1 | Todos | Unidade quitada | Após quitação, buscar na fila. | Não listada. |
| CT-ATD-014 | P1 | Todos | Acordo confirmado | Após proposta Aceita confirmada. | Unidade sai da fila atendimentos. |
| CT-ATD-015 | P2 | Atendente | Atalhos WhatsApp/E-mail | Clicar no painel do caso. | Abre canal esperado (deeplink/mailto). |
| CT-ATD-016 | P2 | Admin | Redirecionamentos legados | `/fila`, `/distribuicao`. | Redirecionam para `/atendimentos`. |

---

## 10. Negociações (`/negociacoes`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-NEG-001 | P0 | Atendente | Nova proposta | Na fila ou negociações: criar proposta com débitos. | Status **Em análise**; valor proposto = soma saldos; unidade **permanece** na fila. |
| CT-NEG-002 | P0 | Atendente | Confirmar acordo | Proposta em análise → confirmar com termos. | **Aceita**; encerra carteira; débitos **Em negociação**. |
| CT-NEG-003 | P0 | Advogado | Recusar proposta | Proposta em análise no escopo → recusar. | **Recusada**; unidade volta à cobrança conforme regra. |
| CT-NEG-004 | P1 | Advogado | Ajustar proposta | Editar valor/observações em análise. | Auditado; limites `lawyer_negotiation_rule` respeitados. |
| CT-NEG-005 | P1 | Admin | Ignorar alçada | Criar proposta acima do limite advogado. | Admin pode; advogado bloqueado se acima. |
| CT-NEG-006 | P1 | Todos* | Parcelas T16 | Proposta aceita → cadastrar parcelas. | Listadas em detalhe; totais coerentes. |
| CT-NEG-007 | P1 | Todos* | Pagamento informado vs confirmado | Registrar pagamento Informado; depois Confirmado. | Saldo acordo só com confirmados; T28 quita quando aplicável. |
| CT-NEG-008 | P1 | Todos* | Etapas acordo (6 passos) | Concluir etapas em ordem via UI. | Não pula ordem; alertas **Etapas pendentes** até concluir. |
| CT-NEG-009 | P1 | Advogado | Assumir juridicamente | Ação em proposta elegível. | Encaminhamento jurídico **Encaminhado**; acordo não cancelado. |
| CT-NEG-010 | P2 | Atendente | Cancelar (se permissão) | Cancelar em análise sem `cancelar` no cargo. | Bloqueado. |
| CT-NEG-011 | P2 | Todos | Filtro Quitadas | Acordo totalmente pago (confirmados). | Só aparece com filtro **Quitadas**. |
| CT-NEG-012 | P2 | Todos | Próximo passo opcional | Usar fluxo `proximo-passo` se exposto na UI. | Decisão única registrada no histórico. |

---

## 11. Jurídico (`/juridico`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-JUR-001 | P0 | Atendente | Solicitar encaminhamento | Criar solicitação para unidade na carteira. | Status **Aguardando aprovação**. |
| CT-JUR-002 | P0 | Admin | Aprovar | PATCH aprovar → **Encaminhado**. | Advogado passa a ver caso. |
| CT-JUR-003 | P1 | Admin | Rejeitar | Rejeitar solicitação. | **Rejeitado**; atendente notificado se aplicável. |
| CT-JUR-004 | P1 | Admin | Encaminhamento direto | Criar já **Encaminhado**. | Visível ao advogado do condomínio. |
| CT-JUR-005 | P1 | Advogado | Lista escopo | ADRYELLE em `/juridico`. | Somente casos aprovados no escopo; lista plana (sem visão por advogados admin). |
| CT-JUR-006 | P1 | Atendente | Duplicata pendente | Segunda solicitação mesma unidade pendente. | Bloqueado (uma pendente por unidade). |
| CT-JUR-007 | P2 | Advogado | Documentos metadados | Anexar/registrar documento se UI disponível. | Exige `juridico.ler`; sem upload tribunal. |
| CT-JUR-008 | P2 | Atendente | API jurídico | `GET /api/juridico` como atendente. | 403. |

---

## 12. Relatórios (`/relatorios`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-REL-001 | P1 | Admin | Hub relatórios | Abrir `/relatorios`. | Opções: produtividade, retornos, efetividade, carteira. |
| CT-REL-002 | P0 | Admin | Produtividade por RE | Filtrar RE e período; conferir tabela e gráfico. | Dados só do filtro; nomes na UI. |
| CT-REL-003 | P1 | Admin | Exportar CSV/XLS | Export com `relatorios.exportar`. | UTF-8 BOM; colunas coerentes; metadados geração. |
| CT-REL-004 | P1 | Advogado | Export no escopo | Exportar como ADRYELLE. | Sem condomínios fora do vínculo. |
| CT-REL-005 | P2 | Atendente | Acesso relatórios | Tentar `/relatorios`. | Bloqueado se sem permissão. |
| CT-REL-006 | P2 | Todos | URL legada | `/relatorios/produtividade` ou query antiga. | Redireciona para hub atual. |
| CT-REL-007 | P2 | Admin | Retornos / efetividade | Gerar cada relatório com filtros. | Sem dados ilustrativos fake. |

---

## 13. Notificações (`/notificacoes` e sino)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-NOT-001 | P1 | Atendente | Atribuição carteira | Após redistribuição para RAQUEL. | Notificação in-app; contagem no sino. |
| CT-NOT-002 | P1 | Atendente | Retorno atrasado | Débito com retorno vencido. | Alerta retorno atrasado (job/polling). |
| CT-NOT-003 | P1 | Admin | Alertas prazo inadimplência T03 | Débito próximo do prazo do condomínio. | Notificação com marcos 15/7/3 dias e prazo atingido. |
| CT-NOT-004 | P2 | Todos | Marcar lida | Abrir notificação. | Estado atualizado. |
| CT-NOT-005 | P2 | Admin | Config alertas prazo | `GET/PATCH` alertas (se UI em notificações/conta). | Persistência em `app_setting`. |
| CT-NOT-006 | P3 | Todos | Som / lembrete browser | Conceder permissão; disparar notificação com aba em foco. | Comportamento conforme T34 (sem WhatsApp push externo). |

---

## 14. Disparo WhatsApp (`/disparos-whatsapp`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-WPP-001 | P1 | Admin | Montar fila elegível | Unidade com débito além do prazo condomínio; atualizar painel. | Item na fila de disparo. |
| CT-WPP-002 | P1 | Admin | Revisar e enviar | Aprovar disparo com template (integração assistente ativa). | Status enviado; idempotência — não reenvia. |
| CT-WPP-003 | P2 | Atendente | Acesso módulo | Menu Disparo de cobrança. | Conforme permissão `disparos_whatsapp`. |
| CT-WPP-004 | P2 | Todos | Sem palitagem automática | Após envio. | **Não** cria atendimento automaticamente. |
| CT-WPP-005 | P3 | Admin | Integração desligada | `disparo_whatsapp.ativo` false. | Fila vazia ou mensagem de indisponibilidade. |

---

## 15. Minutas (`/minutas`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-MIN-001 | P1 | Admin | Cadastrar template padrão | Link Google Docs em minuta padrão. | Salvo em `agreement_minuta_template`. |
| CT-MIN-002 | P1 | Admin | Template por condomínio | Override por condomínio. | Resolução usa o mais específico. |
| CT-MIN-003 | P1 | Todos* | Abrir minuta na negociação | Botão Minuta em proposta aceita. | Abre Docs resolvido; variáveis preenchidas conforme regras. |
| CT-MIN-004 | P2 | Atendente | Sem permissão minutas | Acessar `/minutas`. | Bloqueado se cargo restrito. |

---

## 16. Auditoria (`/auditoria`)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-AUD-001 | P1 | Admin | Consultar log | Filtrar por período e entidade débito. | Eventos de edição com RE em *Quem fez*. |
| CT-AUD-002 | P1 | Admin | Sem exclusão | Tentar apagar evento na UI. | Impossível (somente leitura). |
| CT-AUD-003 | P2 | Admin | Filtro colaborador | Filtrar por RE específico. | Só ações daquele RE. |
| CT-AUD-004 | P0 | Atendente | Acesso | `/auditoria`. | Bloqueado. |

---

## 17. Ajuda e assistente

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-AJU-001 | P2 | Todos | Central ajuda | `/ajuda` e guias. | Conteúdo carrega; links internos OK. |
| CT-AJU-002 | P2 | Todos | Mapa processo | `/ajuda/mapa-processo`. | Diagrama/navegação utilizável. |
| CT-AJU-003 | P3 | Todos | Assistente flutuante | Pergunta sobre permissão de importação. | Resposta coerente ou fallback; `POST /api/ajuda/assistente` sem expor segredos. |

---

## 18. Conta, layout e UX transversal

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-UX-001 | P2 | Todos | Navegação lateral | Clicar cada item do menu do perfil. | Rota correta; item ativo destacado. |
| CT-UX-002 | P2 | Todos | Acesso negado amigável | `/acesso-negado`. | Mensagem clara; link para início ou login. |
| CT-UX-003 | P2 | Todos | Tabelas grandes | Paginação e ordenação em listagens admin. | Performance aceitável; sem travar UI. |
| CT-UX-004 | P2 | Todos | Sheets/modais | Abrir/fechar com ESC e botão fechar. | Foco e scroll do body corretos. |
| CT-UX-005 | P3 | Todos | Service worker / PWA | Instalar ou recarregar offline parcial. | Comportamento documentado em stack (se aplicável). |

---

## 19. Segurança e integridade (manual)

| ID | Pri | Perfil | Cenário | Passos | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| CT-SEC-001 | P0 | Atendente | IDOR unidade | Alterar ID na URL da API de histórico. | 403/404; sem dados. |
| CT-SEC-002 | P0 | Todos | Cookie session | Inspecionar cookie `lc_session`. | HttpOnly; não acessível via `document.cookie` JS trivial. |
| CT-SEC-003 | P1 | Atendente | Forjar autor atendimento | Tentar POST atendimento com outro atendente no body. | Servidor ignora/força autor = sessão. |
| CT-SEC-004 | P1 | Atendente | Aprovar importação fora escopo | Manipular payload aprovação (DevTools). | Servidor rejeita linhas fora do escopo. |
| CT-SEC-005 | P2 | Todos | XSS básico | Inserir `<script>` em campo texto observação. | Escapado na renderização. |

---

## 20. Regressão rápida por perfil (smoke — ~30 min)

Execute na ordem antes de homologar um release:

### Administradora (MILENA)

- [ ] CT-AUTH-001, CT-DASH-001, CT-ATD-009, CT-IMP-001, CT-DEB-002, CT-NEG-002, CT-JUR-002, CT-REL-003, CT-AUD-001

### Atendente (RAQUEL)

- [ ] CT-AUTH-001, CT-DASH-002, CT-ATD-001, CT-ATD-002, CT-ATD-004, CT-NEG-001, CT-NEG-002, CT-IMP-002, CT-PERM-004

### Advogado (ADRYELLE)

- [ ] CT-AUTH-001, CT-DASH-003, CT-PERM-009, CT-JUR-005, CT-NEG-003, CT-REL-004, CT-ATD-012

---

## 21. Matriz de cobertura módulo × perfil

| Módulo | Admin | Atendente | Advogado |
| --- | :---: | :---: | :---: |
| Login / Conta | ✓ | ✓ | ✓ |
| Dashboard | ✓ | ✓ | ✓ |
| Colaboradores / Cargos | ✓ | — | — |
| Condomínios / Unidades | ✓ | leitura/escopo | leitura/escopo |
| Débitos | ✓ | leitura | leitura/escopo |
| Importações | ✓ | ✓ | — |
| Atendimentos / Agenda | ✓ | ✓ | ✓ |
| Negociações | ✓ | ✓ | ✓ |
| Jurídico | ✓ | solicitar | ✓ |
| Relatórios | ✓ | — | ✓ |
| Notificações | ✓ | ✓ | ✓ |
| Disparo WhatsApp | ✓ | conforme cargo | conforme cargo |
| Minutas | ✓ | — | — |
| Auditoria | ✓ | — | — |
| Ajuda | ✓ | ✓ | ✓ |

---

## 22. Referências

- [regra-negocio.md](../regra-negocio.md)
- [mapa-do-projeto.md](../mapa-do-projeto.md)
- [roteiro-qa-t21.md](./roteiro-qa-t21.md)
- [relatorio-360-perfis-2026-11-13.md](./relatorio-360-perfis-2026-11-13.md)

---

*Documento gerado para homologação manual — projeto cobranca-condominial.*