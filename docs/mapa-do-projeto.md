# Mapa do projeto

**Hub central:** liga requisitos, módulos, telas, dados, regras e integrações. Toda implementação deve **manter este mapa e os links entre pontos atualizados** (ver skill `dev` em `.agents/skills/dev/SKILL.md`).

## Como navegar a documentação

```mermaid
flowchart TB
  PO[proposta-oficial.md<br/>escopo e requisitos]
  RN[regra-negocio.md<br/>perfis e regras globais]
  MAP[mapa-do-projeto.md<br/>este arquivo]
  MOD[modulos/*.md<br/>um arquivo por módulo]
  BN[banco.md<br/>tabelas e ER]
  DS[design-system.md<br/>UI global]
  ST[stack.md<br/>tecnologia e env]

  PO --> RN
  PO --> MOD
  RN --> MOD
  MAP --> MOD
  MAP --> BN
  MAP --> RN
  MOD --> BN
  MOD --> RN
  MOD --> DS
  MOD --> ST
  BN --> MOD
```

| Ponto de partida | Use quando |
| --- | --- |
| [Proposta oficial](proposta-oficial.md) | Entender *o quê* o cliente pediu (Projeto 1 palitagem, Projeto 2 inadimplência) |
| [Regras de negócio](regra-negocio.md) | Perfis, permissões, fluxos transversais, princípio “um sistema só” |
| [Módulos](modulos/README.md) | Detalhe por área funcional (rotas, fluxos, API) |
| [Banco](banco.md) | Tabelas, FKs, entidades persistidas |
| [Design system](design-system.md) | Componentes e padrões de tela |
| [Stack](stack.md) | Next.js, dependências, variáveis de ambiente |

---

## Visão do produto (dois projetos, um sistema)

```mermaid
flowchart LR
  subgraph P1 [Projeto 1 — Palitagem]
    AT[atendimentos]
  end
  subgraph P2 [Projeto 2 — Inadimplência]
    IMP[importacoes]
    INT[integracao-superlogica]
    DEB[debitos]
  end
  subgraph CAD [Cadastro compartilhado]
    CON[condominios]
    UNI[unidades]
    USR[usuarios]
    CAR[cargos]
  end
  subgraph OPS [Operação e governança]
    DASH[dashboard]
    REL[relatorios]
    AUD[auditoria]
  end

  INT --> IMP
  IMP --> DEB
  CON --> UNI
  UNI --> DEB
  UNI --> AT
  DEB --> AT
  CON --> AT
  USR --> AT
  CAR --> USR
  AT --> REL
  DEB --> REL
  AT --> DASH
  DEB --> DASH
  USR --> AUD
```

**Princípio:** não há “processo de cobrança” separado — [atendimentos](modulos/atendimentos.md) registra cobrança sobre [unidade](modulos/unidades.md) / [débito](modulos/debitos.md) do [condomínio](modulos/condominios.md). Ver [regra-negocio.md](regra-negocio.md).

---

## Mapa módulo → código → dados → documentos

Atualizar esta tabela quando criar rota, tela, tipo em `catalogo`, tabela no banco ou endpoint.

| Slug | Rota | Tela (`src/app`) | Doc módulo | Tipos mock (`src/data/catalogo.ts`) | Tabelas (`docs/banco.md`) | Módulos relacionados |
| --- | --- | --- | --- | --- | --- | --- |
| dashboard | `/` | `page.tsx`, `components/dashboard/*`, `GET /api/dashboard` | [dashboard.md](modulos/dashboard.md) | agregados (serviço `src/lib/dashboard/service.ts`) | — | atendimentos, debitos, relatorios, juridico |
| atendimentos | `/atendimentos`, `/minha-agenda` | `atendimentos/page.tsx`, `minha-agenda/page.tsx`, `fila-cobrancas-panel.tsx` (roteamento por perfil), `fila-gestao-admin-panel.tsx`, `atendimento-operacao-view.tsx`, `fila-por-grupos-lista.tsx`, `agenda-historico-visual.tsx` | [atendimentos.md](modulos/atendimentos.md) | `Atendimento`, `AtribuicaoCobranca`, `PropostaNegociacao`, `ParcelaAcordo`, `PagamentoAcordo` | `service_ticket`, `collection_assignment`, `negotiation_proposal`, `negotiation_proposal_debt`, `agreement_installment`, `agreement_payment`, `debt`, `user`, `unit` | condominios, unidades, debitos, [negociacoes](modulos/negociacoes.md), usuarios; API `/api/fila`, `/api/atendimentos`, `/api/propostas`, `/api/propostas/:id/parcelas`, `/api/propostas/:id/pagamentos`, `/api/distribuicao/*` |
| debitos | `/debitos` | `debitos/page.tsx` | [debitos.md](modulos/debitos.md) | `Debito` | `debt`, `unit`, `condominium` | unidades, importacoes, atendimentos, relatorios; API `/api/debitos`, `/api/debitos/indicadores`, `src/lib/debitos/*` |
| juridico | `/juridico` | `juridico/page.tsx`, `encaminhamento-juridico-sheet.tsx`, `juridico-por-grupos-lista.tsx` | [juridico.md](modulos/juridico.md) | `EncaminhamentoJuridico`, `DocumentoJuridico` | `legal_case_referral`, `legal_document` | condominios, unidades, debitos, atendimentos (fila/histórico); API `/api/juridico/encaminhamentos`, `src/lib/juridico/*` |
| negociacoes | `/negociacoes` | `negociacoes/page.tsx`, `proposta-detalhe-sheet.tsx`, `negociacao-nova-proposta-sheet.tsx`, `acordo-acompanhamento-block.tsx`, `acordo-etapas-block.tsx` | [negociacoes.md](modulos/negociacoes.md) | `PropostaNegociacao`, `ParcelaAcordo`, `PagamentoAcordo` | `negotiation_proposal`, `negotiation_proposal_debt`, `lawyer_negotiation_rule`, `agreement_installment`, `agreement_payment` | atendimentos, unidades, debitos, juridico, [notificacoes](modulos/notificacoes.md); API `/api/propostas`, `/api/propostas/:id/parcelas`, `/api/propostas/:id/pagamentos`, `/api/propostas/:id/etapas`, `src/lib/negociacoes/*`, `src/lib/acordos/*` |
| condominios | `/condominios` | `condominios/page.tsx` | [condominios.md](modulos/condominios.md) | `Condominio` | `condominium` | unidades, debitos, atendimentos; API `/api/condominios`, `src/lib/condominios/*` |
| unidades | `/unidades` | `unidades/page.tsx`, `unidades-por-condominio-lista.tsx`, `components/unidades/unidade-detalhe-sheet.tsx` | [unidades.md](modulos/unidades.md) | `Unidade`, `Responsavel`, `Vinculo` | `unit`, `responsible_party`, `unit_responsible_party` | condominios, debitos, atendimentos; API `/api/unidades` |
| importacoes | `/importacoes` | `importacoes/page.tsx`; menu Análise (Administradora) e Operação (Atendente); atalho **Importar** in-place em `/debitos`, `/condominios`, `/unidades` e fila `/atendimentos` | [importacoes.md](modulos/importacoes.md) | `Importacao`, `Debito` | `import`, `debt` | integracao-superlogica, debitos, unidades, condominios; API `/api/importacoes`, `POST /api/importacoes/arquivo` (Ticket 03), `/api/importacoes/{debitos,condominios,unidades,responsaveis}/*`, centro `src/lib/importacao-centro/*` (Ticket 02), `normalizacao-campos.ts` (Ticket 04), motor `motor-validacao/` (Ticket 05), `src/lib/importacoes/*` |
| relatorios | `/relatorios`, `/relatorios/produtividade` | `relatorios/page.tsx`, `relatorios/produtividade/page.tsx`, `GET /api/relatorios/opcoes`, `GET /api/relatorios/produtividade`, `GET /api/relatorios/export`, `src/lib/relatorios/*` | [relatorios.md](modulos/relatorios.md) | agregados (serviço) | várias (leitura) | atendimentos, debitos, condominios, negociacoes, distribuição (carteira RE) |
| indicadores | — (tela removida) | API apenas: `GET /api/indicadores`, `src/lib/indicadores/*` | [indicadores.md](modulos/indicadores.md) | agregados (serviço) | leitura (débitos/atendimentos) | relatorios, debitos, atendimentos, fila, juridico |
| usuarios | `/login`, `/usuarios` | `login/page.tsx`, `usuarios/page.tsx` | [usuarios.md](modulos/usuarios.md) | `Usuario`; sessão `useAuth` | `user` | cargos, atendimentos, auditoria; API `/api/usuarios`, `src/lib/usuarios/*`, `/api/auth/*` |
| cargos | `/cargos`, `/acesso-negado` | `cargos/page.tsx`, `lib/permissions/*`, `middleware.ts` | [cargos.md](modulos/cargos.md) | `Cargo` | `role` | usuarios, auditoria; API `/api/cargos`, `src/lib/cargos/*` |
| minutas | `/minutas` | `minutas/page.tsx`, `components/minutas/*` | [minutas.md](modulos/minutas.md) | — (API `MinutaTemplate`) | `agreement_minuta_template`, `negotiation_proposal.minuta_html` | negociacoes; API `/api/minutas`, `/api/propostas/:id/minuta` |
| auditoria | `/auditoria` | `auditoria/page.tsx` | [auditoria.md](modulos/auditoria.md) | `Auditoria` | `audit_log` (futuro PG) | todos os módulos com mutação; API `GET /api/auditoria`, `src/lib/auditoria/*` |
| notificacoes | `/notificacoes` (sino no header) | `notificacoes/page.tsx`, `hooks/use-notificacoes.ts`, `hooks/use-firebase-push.ts` | [notificacoes.md](modulos/notificacoes.md) | `NotificacaoInterna`, `NotificacaoFalha` | `internal_notification`, `notification_failure`, `user_push_token` | atendimentos (T11), distribuição (T09), dashboard (T18); API `/api/notificacoes/*`, FCM opcional |
| notificacoes | `/notificacoes` (sino no header) | `notificacoes/page.tsx`, `hooks/use-notificacoes.ts` | [notificacoes.md](modulos/notificacoes.md) | `NotificacaoInterna`, `NotificacaoFalha` | `internal_notification`, `notification_failure` | atendimentos (T11), distribuição (T09), dashboard (T18); API `/api/notificacoes/*` |
| ajuda-assistente | botão fixo (global) | `assistente-flutuante.tsx`, `src/lib/ajuda/assistant-*`, OpenRouter | [ajuda-assistente.md](modulos/ajuda-assistente.md) | — | — | manual `/ajuda`, permissões (`cargos`), `docs/modulos/*`; API `POST /api/ajuda/assistente` |
| integracao-superlogica | — | (a definir em `src/lib` / API) | [integracao-superlogica.md](modulos/integracao-superlogica.md) | `origensDebito` | `debt`, `import` | importacoes, debitos |
| integracao-whatsapp | `/disparos-whatsapp` | `disparos-whatsapp/page.tsx` | [integracao-whatsapp.md](modulos/integracao-whatsapp.md) | lote/item disparo | `whatsapp_disparo_lote`, `whatsapp_disparo_item` | debitos, unidades, atendimentos (sem palitagem auto); API interna `/api/integracao-whatsapp/*`; gateway M2M `/api/integrations/v1/whatsapp/*` → assistente |

**Épico central de importação (Fase 1 — auditoria T01):** [MATRIZ_AUDITORIA_IMPORTACAO_FASE1_T01.md](MATRIZ_AUDITORIA_IMPORTACAO_FASE1_T01.md).

**Shell de navegação:** menu lateral em `src/components/layout/workspace-shell.tsx` (rotas acima).

**Layout do App Router:** páginas em `src/app/(pages)/` (route group — **não** altera URLs); API em `src/app/api/`; `layout.tsx` e service worker na raiz de `src/app/`; tema (`globals.css`) e fontes em `src/styles/`; ícones e `manifest.webmanifest` em `public/`.

**Autenticação:** `src/proxy.ts`, `src/lib/auth/*`, `src/app/api/auth/*`, `src/context/auth-context.tsx`. Rotas da aplicação exigem cookie `lc_session`, exceto `/login` e `/api/auth/*`.

**Estado em memória (protótipo):** `getCadastros` / `set*` em `src/data/catalogo.ts` — substituir por API/PostgreSQL conforme [stack.md](stack.md) e skill `dev`.

---

## Rastreio requisito → módulo

| Trecho da proposta | Módulos |
| --- | --- |
| §2 Palitagem / registro de atendimento | atendimentos, condominios, unidades, usuarios |
| T08 Fila de cobranças | `/atendimentos` (tela única), `/api/fila`, debitos, unidades |
| T09 Distribuição / redistribuição | painel na fila, `/api/distribuicao/*` (+ automática), `collection_assignment` |
| T10 Registrar tentativa de cobrança | atendimentos (sheet palitagem), `/api/atendimentos`, `service_ticket` |
| T11 Agenda e conclusão de retorno | filtro Retorno em `/atendimentos`, `/api/retornos`, `POST …/concluir-retorno`, campos `retorno_concluido_*` em `service_ticket` |
| T12 Histórico completo da unidade | unidades (`UnidadeDetalheSheet`), atendimentos (fila → `HistoricoUnidadeSheet`), `/api/unidades/:id/historico`, `src/lib/historico-unidade/service.ts` |
| T13 Importação de inadimplência | `/importacoes` (wizard), atalho **Importar** em `/debitos`, `/api/importacoes/debitos/preview`, `/api/importacoes/debitos/confirmar`, `debitos`, unidades, condomínios |
| T14 Gestão de débitos e inadimplência | `/debitos`, `/api/debitos`, `/api/debitos/indicadores`, quitação de unidade, `src/lib/debitos/*`, importacoes |
| T15 Proposta de negociação e acordo | `/negociacoes` e `/atendimentos` (confirmação nas duas), `/api/propostas`, `PropostaNegociacaoSheet`, `PropostaDetalheSheet`, `src/lib/negociacoes/*`, linha do tempo, [negociacoes.md](modulos/negociacoes.md) |
| T16 Parcelas, pagamentos e acordos | `/api/propostas/:id/parcelas`, `/api/propostas/:id/pagamentos`, `AcordoAcompanhamentoBlock`, `src/lib/acordos/*`, `agreement_installment`, `agreement_payment`, [negociacoes.md](modulos/negociacoes.md) |
| T17 Encaminhamento jurídico | `/juridico`, `/api/juridico/encaminhamentos`, `EncaminhamentoJuridicoSheet`, linha do tempo, [juridico.md](modulos/juridico.md) |
| §2.2 Permissões | cargos, usuarios, [regra-negocio.md](regra-negocio.md) |
| §2.5 Alertas de retorno | atendimentos, dashboard, [notificacoes](modulos/notificacoes.md) (T34) |
| Relatórios e gráficos | relatorios, atendimentos, debitos |
| Projeto 2 / Superlógica | integracao-superlogica, importacoes, debitos |
| Cadastro condomínios e unidades | condominios, unidades |
| Correção com histórico | auditoria, atendimentos |

Ao implementar um item da [proposta-oficial.md](proposta-oficial.md), atualizar o módulo correspondente **e** esta tabela se surgir novo vínculo.

---

## Fluxo de dados (cadastro → débito → cobrança)

```mermaid
sequenceDiagram
  participant ADM as Administradora
  participant IMP as importacoes
  participant EXT as Superlógica
  participant DEB as debitos
  participant UNI as unidades
  participant AT as atendimentos
  participant REL as relatorios

  ADM->>IMP: envia arquivo / dispara sync
  IMP->>EXT: integracao-superlogica
  EXT-->>IMP: débitos e responsáveis
  IMP->>DEB: persiste debt
  IMP->>UNI: atualiza unit / vínculos
  AT->>UNI: escolhe unidade
  AT->>DEB: contexto inadimplência
  AT->>AT: service_ticket
  REL->>DEB: indicadores
  REL->>AT: produtividade
```

---

## Checklist ao encerrar qualquer implementação

1. [ ] `docs/modulos/<slug>.md` atualizado, incluindo seção **Conexões**
2. [ ] `docs/regra-negocio.md` / `docs/banco.md` / `docs/stack.md` se aplicável
3. [ ] **Esta página:** linha na tabela “Mapa módulo → código → dados” se mudou rota, arquivo, tabela ou dependência
4. [ ] Links entre documentos bidirecionais (módulo aponta para banco/regra; mapa reflete o módulo)
5. [ ] `docs/modulos/README.md` se módulo novo

Implementação sem mapa e conexões documentadas = **entrega incompleta**.
