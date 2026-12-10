# Jurídico — encaminhamento e acompanhamento (T17)

## Objetivo

Registrar encaminhamentos de cobrança para análise jurídica, associar advogado responsável conforme o condomínio e acompanhar status, observações e metadados de documentos. **Não ajuíza ações nem envia documentos a tribunais automaticamente.**

## Conexões

- **Requisitos:** `TICKETS_CURSOR_DANIEL_JORGE.md` — T17
- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md)
- **Módulos relacionados:** [condominios](condominios.md), [unidades](unidades.md), [debitos](debitos.md), [atendimentos](atendimentos.md), [auditoria](auditoria.md)
- **Dados:** `EncaminhamentoJuridico`, `DocumentoJuridico` em `catalogo.ts`; tabelas em [banco.md](../banco.md)
- **Regras globais:** [regra-negocio.md](../regra-negocio.md) — § Jurídico e gestão
- **Decisões pendentes:** [DECISOES_PENDENTES.md](../DECISOES_PENDENTES.md) — estados oficiais, checklist documental, campos processuais

## Rotas e telas

| Onde | Descrição |
| --- | --- |
| `/juridico` | **Administradora:** abas **Por advogados** (padrão) e **Geral** no padrão `ListagemRecorteTabs` (`JuridicoVisaoListagemTabs`); listagem agrupada com acordeão alinhado à inadimplência (`JuridicoPorGruposLista`). **Advogado:** KPIs, filtros, **Kanban** (4 colunas); em **Em processo**, **Finalizar caso** → **Arquivado** (sai do board; contagem em KPI **Finalizados**); sheet com abas **Resumo** / **Ação** / **Documentos** (linha do tempo da unidade permanece na fila de atendimentos e no histórico de unidades); **Salvar ação** no rodapé |
| Fila de cobranças | Ação **Jurídico** por unidade |
| Histórico da unidade (T12) | Botão **Jurídico** e eventos na linha do tempo |

Arquivos: `src/app/(pages)/juridico/page.tsx`, `src/components/juridico/juridico-visao-listagem-tabs.tsx`, `src/components/juridico/juridico-advogado-hero.tsx`, `src/components/juridico/juridico-advogado-painel.tsx`, `src/components/juridico/juridico-kanban-card.tsx`, `src/components/juridico/encaminhamento-juridico-detalhe-sheet.tsx`, `src/components/juridico/encaminhamento-juridico-acao-form.tsx`, `src/components/juridico/encaminhamento-juridico-documentos-tab.tsx`, `src/components/juridico/encaminhamento-juridico-painel-detalhe.tsx`, `src/components/juridico/encaminhamento-juridico-sheet.tsx`, `src/components/juridico/juridico-por-grupos-lista.tsx`, `src/lib/juridico/kanban-colunas.ts`, `src/lib/juridico/etapas-advogado.ts`, `src/lib/juridico/service.ts`.

## Perfis e permissões

Módulo **`juridico`** (`src/lib/permissions/modulos.ts`):

| Ação | Administradora | Advogado | Atendente |
| --- | --- | --- | --- |
| Ver listagem / detalhe / documentos | Sim | Sim (condomínios vinculados; sem pendentes) | Não (consulta só no sheet da fila) |
| Solicitar encaminhamento | Sim (direto como **Encaminhado**) | Sim (direto como **Encaminhado**, condomínios vinculados) | Sim (**Aguardando aprovação**) |
| Aprovar ou rejeitar solicitação | Sim | Não | Não |
| Atualizar status, observações, documentos | Sim | Sim (escopo; após aprovação) | Não |

Escopo de condomínio: `escopoCondominios` — advogado vê apenas condomínios em que consta em `advogados`.

## API

| Método | Path | Permissão | Descrição |
| --- | --- | --- | --- |
| GET | `/api/juridico/encaminhamentos` | `juridico.ler` | Query: `unidadeId`, `condominioId`, `status`, `advogado` |
| POST | `/api/juridico/encaminhamentos` | `juridico.criar` | Nova solicitação — atendente: **Aguardando aprovação**; gestão: **Encaminhado** |
| GET | `/api/juridico/encaminhamentos/[id]` | `juridico.ler` | Detalhe (+ documentos se `ler`) |
| PATCH | `/api/juridico/encaminhamentos/[id]` | `juridico.editar` | `status`, `advogadoResponsavel`, `observacoes` |
| GET | `/api/juridico/encaminhamentos/[id]/documentos` | `juridico.ler` | Lista de metadados |
| POST | `/api/juridico/encaminhamentos/[id]/documentos` | `juridico.editar` | `multipart/form-data` campo `arquivo` (upload); JSON legado (metadados) |
| GET | `/api/juridico/encaminhamentos/[id]/documentos/[docId]/arquivo` | `juridico.ler` | Download do anexo |

Regras: `src/lib/juridico/service.ts`. Histórico da unidade: `src/lib/historico-unidade/service.ts` (tipo `encaminhamento_juridico`).

## Regras de negócio

- Advogado responsável deve constar no vínculo do condomínio (`advogados`).
- Débitos opcionais no encaminhamento; snapshot em `debitoIds` e `resumoContexto`.
- **Aprovação:** atendente registra com status **Aguardando aprovação**; apenas administradora aprova (**Encaminhado**) ou rejeita (**Rejeitado**). Uma solicitação pendente por unidade.
- Advogado não vê solicitações pendentes nem rejeitadas na listagem.
- Transições de status controladas no servidor (estados provisórios em `statusEncaminhamentoJuridico`).
- Documentos: metadados apenas; acesso via API exige `juridico.ler`.
- Alterações auditadas em `audit_log` (`legal_case_referral`, `legal_document`).
- Histórico extrajudicial (palitagem, propostas, etc.) permanece intacto.

## Fluxos

1. **Solicitar** — atendente na fila → sheet → POST com **Aguardando aprovação**.
2. **Aprovar / rejeitar** — administradora em `/juridico` ou sheet da fila → PATCH para **Encaminhado** ou **Rejeitado** (encaminhamento direto pela gestão nasce **Encaminhado**).
3. **Acompanhar** — advogado em `/juridico` ou sheet → PATCH status/observações; POST documentos.
4. **Consultar histórico** — linha do tempo da unidade inclui encaminhamento e alterações auditadas.
