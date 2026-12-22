# Unidades

## Objetivo

Cadastro e consulta de unidades por condomínio, com condôminos/responsáveis financeiros e acesso ao histórico de débitos e atendimentos.

## Conexões

- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md) — linha `unidades`
- **Módulos relacionados:** [condominios](condominios.md), [debitos](debitos.md), [atendimentos](atendimentos.md), [auditoria](auditoria.md)
- **Dados:** `unit`, `responsible_party`, `unit_responsible_party` em [banco.md](../banco.md); tipos em `src/data/catalogo.ts`
- **Regras globais:** [regra-negocio.md](../regra-negocio.md)

## Rotas e telas

- `/unidades` — `src/app/(pages)/unidades/page.tsx` — listagem em abas **Por condomínio** (padrão) e **Geral** no padrão `ListagemRecorteTabs` (`UnidadesVisaoListagemTabs`), com importar/exportar na mesma faixa da inadimplência; painéis recolhíveis alinhados ao relatório de inadimplência (`unidades-por-condominio-lista.tsx`: ícone circular primário, grade do cabeçalho, linhas `inadimplenciaDebitoRowClassName`); no cabeçalho de cada painel, **Prazo inadimplência: N dias** (ou padrão 60) conforme `delinquencyTrackingDays` do condomínio; filtros; CRUD em `Sheet`; consulta em `UnidadeDetalheSheet`; **Importar** / **Exportar** (`showImport` + `onExport`; Importar exige `importacoes.criar`)
- Agrupamento: `src/components/unidades/unidades-por-condominio-lista.tsx`, `unidades-visao-listagem-tabs.tsx`
- Atalhos: `/debitos?unidade={id}`, `/atendimentos?unidade={id}`, `/atendimentos?novo=1&unidade={id}`; desde **Condomínios** (aba Por condomínio): `/unidades?condominio={condominioId}&editar={unidadeId}` (sheet de edição) e `&consultar={unidadeId}` (detalhe); `&novo=1` abre cadastro novo com condomínio pré-selecionado

## Perfis e permissões

| Ação | Módulo / ação |
| --- | --- |
| Ver listagem e detalhe | `unidades.ler` |
| Criar | `unidades.criar` |
| Importar (atalho na listagem) | `importacoes.criar` |
| Editar unidade e vínculos | `unidades.editar` |
| Excluir (sem histórico) | `unidades.excluir` |

Escopo por condomínio (listagens `/unidades` e contagem em `/condominios`): advogado vê apenas unidades dos condomínios em que está vinculado; atendente vê **todas** as unidades dos condomínios **Ativos** da carteira (não só as atribuídas ao RE); administradora vê todos. A carteira vigente (`escopoUnidades`) continua restrita à atribuição RE na fila, distribuição e indicadores operacionais.

Dados pessoais de responsáveis (CPF/CNPJ, telefone, e-mail, endereço) só são retornados completos para quem pode editar unidades, criar atendimentos ou gerir usuários. Demais perfis recebem campos mascarados na API.

## Dados e persistência

Protótipo em memória (`src/data/catalogo.ts`), com mutações validadas no servidor via API. Identificador primário da unidade: `id` numérico; unicidade operacional: `identificacao` + `condominio_id`.

Campos da unidade: condomínio, identificação, bloco, tipo, status cadastral (`Ativa`/`Inativa`), situação de cobrança (`Sem cobrança` no cadastro novo; `Em cobrança`, `Em acordo`, `Notificada`, `Ajuizada`, `Quitada`). Prescrição jurídica não é atributo da unidade — ver classificação por débito em [debitos.md](debitos.md).

Vínculos: `unit_responsible_party` com tipo (`Proprietario`, `Inquilino`, …) e flag `principal` (responsável financeiro principal).

## API e contratos

Todas exigem cookie de sessão (`lc_session`).

| Método | Path | Permissão | Descrição |
| --- | --- | --- | --- |
| GET | `/api/unidades` | `ler` | Lista unidades no escopo do usuário |
| POST | `/api/unidades` | `criar` | Cria unidade; body: `condominioId`, `identificacao`, `bloco`, `tipo`, `status`, `situacao?` |
| GET | `/api/unidades/:id` | `ler` | Detalhe, vínculos, resumo de débitos/atendimentos |
| GET | `/api/unidades/:id/historico` | `unidades.ler` **ou** `atendimentos.ler` | Linha do tempo consolidada (T12); atendente só com unidade na carteira vigente |
| GET | `/api/unidades/:id/periodos-inadimplencia` | `unidades.ler` | Períodos em que a unidade ficou inadimplente (T24) |
| PATCH | `/api/unidades/:id` | `editar` | Atualiza cadastro (preserva histórico) |
| DELETE | `/api/unidades/:id` | `excluir` | Remove só se não houver vínculos/débitos/atendimentos (409 caso contrário) |
| POST | `/api/unidades/:id/vinculos` | `editar` | Vincula responsável existente ou novo |
| PATCH | `/api/unidades/:id/vinculos/:vinculoId` | `editar` | Atualiza vínculo e dados do responsável |
| DELETE | `/api/unidades/:id/vinculos/:vinculoId` | `editar` | Remove vínculo |

Erros comuns: `400` validação, `403` escopo/permissão, `409` duplicidade ou exclusão bloqueada.

Implementação: `src/lib/unidades/service.ts`, `src/lib/historico-unidade/service.ts`, rotas em `src/app/api/unidades/`; UI: `UnidadeDetalheSheet`, `HistoricoLinhaTempo`, `HistoricoUnidadeSheet` (fila).

## Fluxos principais

1. Listar → filtrar → **Consultar** (detalhe + histórico resumido) ou **Editar** / **Novo**; **Importar** na barra da tabela (`showImport` + `importacoes.criar`) abre `/importacoes?modulo=unidades&abrir=1` — CSV/XLS (colunas mínimas: Unidade, Condomínio, Tipo) ou PDF de inadimplência redirecionado ao módulo efetivo
2. **Novo:** etapa 1 (dados da unidade) → **Continuar** → etapa 2 (responsável opcional) → **Salvar** (cria unidade e vínculo quando informado)
3. No detalhe: vincular proprietário/responsável financeiro; **linha do tempo** da cobrança; ir a débitos ou atendimentos filtrados
4. Inativar unidade (`status` = `Inativa`) mantém vínculos e histórico
5. Alterações registradas em `audit_log` via `registrarAuditoria`

## Regras de negócio

- Unidade exige condomínio válido e dentro do escopo do usuário
- Sem duplicidade de identificação no mesmo condomínio
- CPF/CNPJ não é identificador da unidade; usado apenas em `responsible_party`
- Exclusão física bloqueada quando há histórico operacional
- Coluna **Situações** e **Dias em atraso** derivam de débitos **Pendente/Vencido** em aberto (`unidadeComDebitoOperacional` em `src/data/catalogo.ts`): **Inadimplente** quando há saldo em aberto, exceto **Quitada** ou **Unidade prescrita** (rótulo próprio). **Aguardando débitos** só para unidade na fila operacional sem débito em aberto. Importação/cadastro de débito ainda promove **Sem cobrança** → **Em cobrança** no servidor; a listagem não depende só da situação cadastral para exibir inadimplência.

## Integrações

Nenhuma direta; importações futuras podem criar unidades e vínculos (ver [importacoes](importacoes.md)).

## Estados de interface

Ao abrir `/unidades`, a listagem sincroniza com `GET /api/unidades` (escopo e permissões no servidor; resposta inclui `unidades`, `vinculos` e `responsaveis` do recorte) e mescla no catálogo do cliente via `sincronizarUnidadesDoServidor` + responsáveis; também recarrega débitos (`GET /api/debitos`) para exibir valores em aberto após importação. Colunas de desktop (visão **Geral**): Unidade, Condomínio, Responsável, Cadastro, Dias em atraso, **Situações** (Em dia, Inadimplente, Inadimplência prescrita, Aguardando débitos) e **Débito** (somente valor em aberto ou `—`). Na visão **Por condomínio**, as colunas são Unidade, Responsável, Cadastro, Dias em atraso, Situações e Débito. A situação de cobrança cadastral (`Em cobrança`, `Quitada`, etc.) permanece no filtro **Cobrança** e no formulário da unidade. Layout alinhado às demais telas de carteira: `PageHeader` com descrição, quatro indicadores (`CardMetric` + `CardMetricRow`) sobre o recorte filtrado, seção **Filtros** com `FilterBar`, tabela responsiva com exportação/importação, paginação de 20. Loading no detalhe (`UnidadeDetalheSheet`), validação no formulário, toasts de erro da API, `EmptyState` na listagem.

## Pendências e decisões

- Persistência PostgreSQL (depende de T02): API já centraliza regras para migração
- Negociações/acordos na linha do tempo: eventos **Negociação** (T15 — ver [negociacoes.md](negociacoes.md)); parcelas/pagamentos (T16+)
