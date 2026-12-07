# Decisões pendentes

Registro de requisitos que dependem de aprovação antes de implementação completa. Ver também `TICKETS_CURSOR_DANIEL_JORGE.md`.

| Tema | Status | Notas |
| --- | --- | --- |
| **Prazo de inadimplência** quando o condomínio não configura dias | Definido | Padrão **60 dias** (`LIMITE_AMIGAVEL_DIAS`); contagem por débito na data-base do painel. |
| Algoritmo de **distribuição automática** da carteira (rodízio, carga, condomínio, volume ou outro) | Implementado (protótipo) | Quatro estratégias em `executarDistribuicaoAutomatica`; config em memória até persistência PostgreSQL. |
| Regra de **entrada automática** na cobrança ao importar débitos | Parcial | Importação de inadimplência e cadastro/edição manual de débito **Pendente/Vencido** promovem unidade em **Sem cobrança** ou **Quitada** → **Em cobrança**; demais transições (ex.: sair da fila sem quitação formal) seguem manuais. |
| **Formato(s) oficial(is)** de relatório por administradora (PDF, Excel proprietário, colunas) | Parcial | T13 entrega `planilha-inadimplencia-v1` (CSV/XLS genérico). PDF: Gestão Condominial / Daniel Jorge (`relatorio-inadimplencia-gestao-v1`) e Inadimplência com composição / Superlógica (`relatorio-inadimplencia-composicao-v1`). Demais administradoras ainda sem leitor próprio. |
| **Política de atualização** quando o saldo da fonte difere do cadastro | Pendente | T13 atualiza só com identificador externo ou equivalência explícita; não sobrescreve manual sem ID. |
| **Débitos que desaparecem** do arquivo da administradora | Pendente | T13 não cancela nem exclui débitos ausentes na importação. |
| **Proposta / acordo (T15):** campos obrigatórios além de valor e débitos; fluxo de aprovação; entrada; quantidade de parcelas na proposta; juros/descontos; transição automática da unidade para **Em acordo** | Pendente | T15 entrega registro, status auditados e termos textuais ao aceitar. |
| **Parcelas / pagamentos (T16):** regra de quebra; tolerância de atraso; estorno; abatimento; cálculo oficial do saldo de débitos; fonte confiável para **Confirmado** | Pendente | T16 entrega parcelas previstas, pagamentos Informado/Confirmado, saldo do acordo (confirmado), potencial descumprimento e auditoria; não marca “acordo quebrado” nem baixa débito automaticamente. |
| **Jurídico (T17):** estados oficiais; checklist de documentos; campos processuais; permissões finas de edição; integrações judiciais; armazenamento de arquivos | Parcial | T17 entrega encaminhamento, status provisórios, advogado por condomínio, metadados de documentos, escopo por perfil, linha do tempo e auditoria; sem ajuizamento automático nem upload tribunal. |
