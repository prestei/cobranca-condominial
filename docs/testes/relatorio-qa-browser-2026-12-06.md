# Relatório QA — browser + API (rigoroso)

**Data:** 2026-12-06  
**Ambiente:** `npm run dev` em `http://localhost:3000`, PostgreSQL (`DATABASE_URL` em `.env`)  
**Perfis demo:** MILENA (admin), RAQUEL (atendente), ADRYELLE (advogado) — senha demo `12345`  
**Classificação:** **REPROVADO** (bloqueio em fluxos core + build de produção)

---

## Resumo executivo

| Métrica | Valor |
| --- | --- |
| Fluxos browser/API exercitados | ~35 |
| Passaram | 28 |
| Falharam | 7 |
| Bloqueados por crash de página | 2 módulos críticos |

O sistema **não está OK** para uso real da operação: **Inadimplência (`/debitos`)** e **Atendimentos (`/atendimentos`)** retornam **HTTP 500** e overlay de erro no browser. O **`npm run build`** falha pelo mesmo motivo (`node:async_hooks` no bundle cliente). Login, dashboard admin, cadastros, jurídico, negociações, importações, relatórios, auditoria e permissões por perfil funcionam na maior parte dos cenários testados.

---

## Evidências — autenticação (browser)

| Cenário | Resultado |
| --- | --- |
| Senha incorreta | Alerta «Código ou senha incorretos.» — **OK** |
| MILENA + senha demo | Redireciona para `/`, painel administrativo — **OK** |
| Logout (menu conta → Sair) | Sessão encerrada, `/login` acessível — **OK** |
| RAQUEL + senha demo | Dashboard atendente («Boa tarde, Raquel»), menu sem Colaboradores/Cargos — **OK** |
| RAQUEL em `/usuarios` | `/acesso-negado?modulo=usuarios` — **OK** |
| Rota protegida sem sessão | `307` → `/login?from=...`; API `401` — **OK** |

---

## Evidências — páginas (HTTP com sessão admin)

| Rota | HTTP | Observação browser |
| --- | --- | --- |
| `/` | 200 | Dashboard admin com KPIs e gráficos |
| `/debitos` | **500** | Turbopack runtime error |
| `/atendimentos` | **500** | Turbopack runtime error |
| `/condominios` | 200 | Listagem, filtros, sheet «Novo», confirmação ao sair com dados |
| `/unidades` | 200 | Título «Unidades» |
| `/usuarios` | 200 | «Colaboradores» |
| `/cargos` | 200 | «Cargos» |
| `/juridico` | 200 | «Jurídico» |
| `/negociacoes` | 200 | «Negociações» |
| `/importacoes` | 200 | «Importações» |
| `/relatorios` | 200 | «Relatórios» |
| `/relatorios/produtividade` | 200 | Carrega (sem `h1` no HTML inicial) |
| `/auditoria` | 200 | «Histórico de alterações» |
| `/notificacoes` | 200 | «Notificações internas» |
| `/minha-agenda` | 200 | «Minha agenda» |
| `/ajuda` | 200 | «Ajuda e suporte» |

---

## Roteiro T21 HTTP (`node src/test/e2e-t21-http.mjs`)

**15/18 passaram.** Detalhes em [relatorio-e2e-t21-2026-12-06.md](relatorio-e2e-t21-2026-12-06.md).

| Falha | Severidade | Nota |
| --- | --- | --- |
| Distribuir / redistribuir unidade (RAQUEL) | MÉDIA | API não concluiu atribuição no cenário E2E |
| Registrar atendimento | MÉDIA | «Unidade fora do seu escopo de acesso.» — provável desalinhamento carteira/unidade do script vs seed após dados criados no run |

---

## `npm test` (integração)

| Suíte | Resultado |
| --- | --- |
| `fuso-operacional.test.ts` | 6/6 **OK** |
| `fluxos-permissoes.integracao.test.ts` | **Falha** — `server-only` ao importar cadeia de imports |
| `conferencia-indicadores.integracao.test.ts` | **Falha** — mesmo tema |
| `notificacoes.integracao.test.ts` | **5/5 falhas** — notificações não criadas (`0 !== 1`) |

---

## `npm run build`

**Falhou** — Turbopack: `Failed to write app endpoint /atendimentos/page` — `node:async_hooks` não suportado no chunk do browser.

---

## Bugs registrados

### BUG-001 — Inadimplência e Atendimentos inacessíveis (UI + build)

- **Severidade:** CRÍTICA  
- **Rotas:** `/debitos`, `/atendimentos`  
- **Sintoma:** HTTP 500; overlay «An unexpected Turbopack error occurred».  
- **Log dev:** `does not support external modules (request: node:async_hooks)`.  
- **Causa provável (cadeia de import):** componentes `"use client"` importam `@/lib/fila/fila-helpers` e módulos `@/lib/debitos/*` mapeados para `src/server/services/*`; `fila-helpers` importa `permissoesDoUsuarioId` de `@/lib/permissions/access`, que puxa `request-catalog-state` (`node:async_hooks`).  
- **Arquivos envolvidos:** `src/server/services/queue/fila-helpers.ts`, `src/server/services/permissions/access.ts`, `src/server/database/request-catalog-state.ts`, `src/app/(pages)/debitos/page.tsx`, `src/app/(pages)/atendimentos/page.tsx`.  
- **Correção sugerida:** extrair helpers puros (sem `access`/`request-catalog`) para `src/shared/` e reservar `permissoesDoUsuarioId` só para servidor/API.

### BUG-002 — Distribuição / atendimento E2E (API)

- **Severidade:** MÉDIA  
- **Cenários:** T21-04, T21-05 no script HTTP.  
- **Impacto:** fluxo operacional principal não validado ponta a ponta neste run.

### BUG-003 — Suíte `npm test` instável

- **Severidade:** MÉDIA (CI/regressão)  
- **Detalhe:** imports `server-only` em testes Node; notificações sem dados esperados no PostgreSQL.

### BUG-004 — `next dev --webpack` quebra login

- **Severidade:** ALTA (DX)  
- **Sintoma:** `instrumentation.ts` puxa `firebase-admin` para o bundle cliente; `/login` 500.  
- **Nota:** não substitui Turbopack para validar produção até corrigir BUG-001.

---

## Fluxos aprovados (amostra)

- Login/logout e mensagem de erro de credencial  
- Dashboard administrador e dashboard atendente  
- Condomínios: listagem, filtros, abrir/fechar sheet com confirmação  
- Colaboradores, cargos, jurídico, negociações, importações, relatórios, auditoria, ajuda, notificações (admin)  
- Jurídico: encaminhamento + listagem advogado (API T21)  
- Advogado: escopo unidade permitida 200 / proibida 404 (API)  
- Produtividade: admin OK, atendente 403 (API)  
- PATCH débito + registro em auditoria (API)  
- Bloqueio de rota por permissão (`/acesso-negado`)

---

## Recomendações (ordem)

1. **Corrigir BUG-001** (separar código cliente/servidor na fila e inadimplência) e revalidar `/debitos`, `/atendimentos` e `npm run build`.  
2. Reexecutar roteiro T21 browser após (1), incluindo distribuição e registrar contato.  
3. Ajustar testes de integração (`env -u DATABASE_URL` onde aplicável; mocks para `server-only`).  
4. Isolar `firebase-admin` de `instrumentation` no grafo do cliente se for manter suporte webpack.

---

## Limitações desta sessão

- Não foi feita varredura responsiva (mobile/tablet) em todas as telas.  
- Pagamentos, Firebase push e OpenRouter não testados (opcionais no `.env`).  
- E2E criou condomínio/unidade de teste no banco (`Condomínio E2E-...`) — dados de demonstração aumentados.