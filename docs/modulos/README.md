# Módulos do sistema

Documentação **por módulo funcional**. Cada implementação ou alteração relevante deve atualizar o arquivo do módulo afetado, as **conexões** com outros pontos e o [**mapa do projeto**](../mapa-do-projeto.md) (ver skill `dev` em `.agents/skills/dev/SKILL.md`).

| Módulo | Documento | Rota |
| --- | --- | --- |
| Dashboard | [dashboard.md](dashboard.md) | `/` |
| Condomínios | [condominios.md](condominios.md) | `/condominios` |
| Unidades | [unidades.md](unidades.md) | `/unidades` |
| Débitos | [debitos.md](debitos.md) | `/debitos` |
| Atendimentos (palitagem) | [atendimentos.md](atendimentos.md) | `/atendimentos` |
| Negociações (propostas T15 / parcelas T16) | [negociacoes.md](negociacoes.md) | (sheet na fila / histórico) |
| Jurídico (encaminhamento T17) | [juridico.md](juridico.md) | `/juridico` |
| Importações | [importacoes.md](importacoes.md) | `/importacoes` |
| Relatórios | [relatorios.md](relatorios.md) | `/relatorios` |
| Indicadores | [indicadores.md](indicadores.md) | — (tela removida; API) |
| Usuários | [usuarios.md](usuarios.md) | `/usuarios` |
| Cargos / perfis | [cargos.md](cargos.md) | `/cargos` |
| Minutas de acordo | [minutas.md](minutas.md) | `/minutas` |
| Clicksign (assinatura da minuta) | [clicksign.md](clicksign.md) | config. em `/minutas`; envio na negociação |
| Auditoria | [auditoria.md](auditoria.md) | `/auditoria` |
| Notificações internas | [notificacoes.md](notificacoes.md) | `/notificacoes` (sino no header) |
| Assistente de ajuda (IA) | [ajuda-assistente.md](ajuda-assistente.md) | botão fixo (global) + `/api/ajuda/assistente` |
| Integração Superlógica | [integracao-superlogica.md](integracao-superlogica.md) | (backend / jobs) |
| Integração WhatsApp | [integracao-whatsapp.md](integracao-whatsapp.md) | `/disparos-whatsapp` |

Documentos marcados com link ainda podem estar em esboço — criar ou completar na primeira implementação do módulo.
