# Usuários

## Objetivo

Gestão de colaboradores, login individual, código RE para todos os colaboradores e vínculo advogado ↔ condomínio. Autoria de atendimentos vem da sessão autenticada; identificação operacional usa o RE.

## Conexões

- **Mapa:** [mapa-do-projeto.md](../mapa-do-projeto.md) — linha `usuarios`
- **Módulos relacionados:** [cargos](cargos.md), [atendimentos](atendimentos.md), [auditoria](auditoria.md), [condominios](condominios.md)
- **Dados:** `user` / `role` em [banco.md](../banco.md) e PostgreSQL (`src/lib/db/identity-pg.ts`); tipo `Usuario` em `src/data/catalogo.ts` (cache de processo hidratado do banco)
- **Migração RE (histórico):** [historico-codigo-re-usuarios.md](historico-codigo-re-usuarios.md)
- **Stack:** [stack.md](../stack.md) — `AUTH_SECRET`, cookies de sessão

## Rotas e telas

- `/login` — `src/app/(pages)/login/page.tsx` — entrada com código e senha (`PasswordInput` com mostrar/ocultar); layout split (fundo `public/bg-split.jpg`, painel institucional à esquerda em `lg+`, card escuro com logo oficial à direita)
- `/usuarios` (menu **Colaboradores**) — `src/app/(pages)/usuarios/page.tsx` — abas **Por cargo** / **Geral** (`ColaboradoresVisaoListagemTabs`) com importar/exportar na mesma faixa da inadimplência; abaixo delas, barra de situação **Todos** / **Ativos** / **Inativos** (`ColaboradoresSituacaoTabs`, `ListagemRecorteTabs` card); listagem por cargo em acordeão (`ColaboradoresPorCargoLista`); CRUD, RE e condomínios do advogado (sheet)

## Perfis e permissões

Perfis via `cargo` / `role` — regras detalhadas em [regra-negocio.md](../regra-negocio.md). A sessão carrega `userId`, `email`, `nome` e `cargoId`. Login e `GET /api/auth/session` também devolvem `permissoes` resolvidas no servidor a partir do cargo (não ficam no JWT). Autorização por módulo e ação (`ler`, `criar`, `editar`, `excluir`, `exportar`) conforme [cargos.md](cargos.md) e `src/lib/permissions/`.

## Dados e persistência

Modelo lógico em `docs/banco.md` (`user`, `role`). Colaboradores e senhas (bcrypt) vivem no **PostgreSQL**; o CRUD em `/usuarios` grava no banco antes de atualizar o cache de processo. Login valida com `buscarUsuarioPorCodigoLoginPg` + `verifyPassword` (bloqueia `ativo === false`). Sem `DATABASE_URL` em produção o servidor não sobe.

## Código RE

| Regra | Detalhe |
| --- | --- |
| Formato | `RE-` + cinco dígitos, a partir de `RE-10000` |
| Quem recebe | **Todo** colaborador (Administrador, Atendente, Advogado e demais cargos) |
| Geração | `src/lib/colaboradores/re-sequencia.ts` + mutex em `reservarCodigoRe` |
| Frontend | Não envia nem altera `codigoRe`; sheet não tem campo de código de login |
| Login | O RE passa a ser o código de acesso (`codigo` = `codigoRe` na geração); login legado ainda é aceito |
| Imutabilidade | RE não muda em edição, desativação, reativação ou troca de cargo |
| Inativo | RE permanece alocado; atendente inativo não aparece em listas operacionais de RE da carteira |

Helpers: `codigoReDoUsuario`, `identificadorColaboradorPorId`, `listarAtendentesComRe` em `src/lib/colaboradores/re.ts`.

## API e contratos

### Autenticação

| Método | Path | Body | Resposta |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | `{ codigo, password }` | `200` `{ user, permissoes }` ou `401` `{ error }` |
| POST | `/api/auth/logout` | — | `200` `{ ok: true }` |
| GET | `/api/auth/session` | — | `200` `{ user: SessionUser \| null, permissoes: PermissoesCargo \| null }` |

Cookie: `lc_session`, HTTP-only, `SameSite=Lax`, duração 7 dias.

### Colaboradores (`src/lib/usuarios/service.ts`)

Permissões: `usuarios.ler` (listar), `usuarios.criar`, `usuarios.editar`, `usuarios.excluir`. Respostas **não** incluem `senha`.

| Método | Path | Body | Resposta |
| --- | --- | --- | --- |
| GET | `/api/usuarios` | — | `200` `{ usuarios: UsuarioPublico[] }` |
| POST | `/api/usuarios` | `{ codigo, cargoId, nome, telefone, email, senha, ativo?, condominioIds?, id? }` | `201` `{ usuario }` — RE gerado para todo colaborador |
| PATCH | `/api/usuarios/:id` | `{ codigo, cargoId, nome, telefone, email, senha?, ativo?, condominioIds? }` | `200` `{ usuario }` |
| PATCH | `/api/usuarios/:id/situacao` | `{ ativo: boolean }` | `200` `{ usuario }` |
| DELETE | `/api/usuarios/:id` | — | `200` `{ ok: true }` — bloqueado se houver atendimento, importação ou auditoria |

`condominioIds` (advogado): sincroniza o nome do colaborador na lista `advogados` de cada condomínio (`src/lib/usuarios/advogado-condominios.ts`).

Sincronização cliente: `src/lib/usuarios/sync-cliente.ts` (`garantirUsuariosPersistidosNoServidor` na abertura de `/usuarios`).

## Fluxos principais

1. **Login:** usuário envia código e senha → API valida no cadastro (ativo) → grava `ultimo_acesso_em` no colaborador → cookie de sessão → redirecionamento. Se a URL trouxe `?from=/rota` sem permissão de **ver** naquele módulo (ex.: colaborador com `from=/cargos`), o cliente usa `destinoSeguroAposLogin` e cai no início (`/`) ou na primeira rota liberada — não na tela de acesso negado.
2. **Cadastro:** POST `/api/usuarios` → servidor reserva próximo RE → resposta exibe `codigoRe` (toast na UI).
3. **Desativar:** PATCH `/api/usuarios/:id/situacao` com `{ ativo: false }` → login bloqueado; RE mantido.
4. **Advogado:** marcar condomínios no sheet → atualiza vínculos no cadastro de condomínios.

## Regras de negócio

- Login individual com senha; autoria de atendimentos pelo colaborador logado (não escolhível manualmente).
- Perfil com `usuarios.editar` (Administradora no seed) pode alterar nome, cargo, telefone, e-mail, situação, condomínios (advogado) e senha. Na edição, senha vazia preserva a atual; senha preenchida é rehashed no servidor (`PATCH /api/usuarios/:id`).
- Senha inicial de demonstração: `12345` para os usuários de exemplo (hash em `catalogo.ts`).
- Login: colaboradores usam o **código RE** (ou login legado do seed). `buscarUsuarioPorCodigoLogin` aceita `codigo` ou `codigoRe`. **E-mail opcional** no cadastro/edição pela administradora; quando informado, deve ser válido e único entre colaboradores com e-mail preenchido.
- RE é o login e o identificador operacional de todo colaborador; **não** é senha.

## Integrações

Nenhuma.

## Estados de interface

- Login: carregando, erro de credencial, envio.
- Listagem (`/usuarios`): cabeçalho (descrição + **Novo**), `FilterBar` (busca e cargo), bloco único (card) com abas **Todos** / **Ativos** / **Inativos** e **Exportar** / **Importar** no topo, tabela com colunas alinhadas à esquerda (**Nome**, **Cargo**, **Situação**, **Contato** e **Último acesso**) (avatar + `RE - …` sob o nome), badge de situação com ponto, contato (e-mail com ícone), último acesso (data do login ou `—` se nunca autenticou), ações centralizadas; exportação CSV/XLS/PDF do recorte filtrado; paginação `1–n de total colaboradores` (20 por página). Listagem respeita o recorte após **Filtrar** e a aba de situação. Ao abrir, sincroniza colaboradores e cargos com a API.
- Listagem: gestão administrativa exibe **nome** completo; RE sob o nome (todos os colaboradores). Coluna **Ação** fixa à direita (menu editar/desativar/excluir).
- Sheet: sem campo de código de login nem edição de RE (RE é gerado no cadastro e usado como login); Contato + E-mail na mesma linha; **Senha** e **Confirmar senha** na mesma linha (`PasswordInput` com alternância mostrar/ocultar); demais campos editáveis pela administradora, inclusive **nova senha** (opcional na edição, com `SheetHelpText`) e situação; checkboxes de condomínio para advogado; `Input`/`Select` com `icon` à esquerda.

## Pendências e decisões

- Migrar `user`, `ativo` e `codigo_re` para PostgreSQL (UNIQUE em `codigo_re`).
- Recuperação de senha e política de bloqueio por tentativas.
