# E2E T21 — 2026-12-06 (run 1796589708123)

Base: http://127.0.0.1:3000

**Total:** 18 | **Passou:** 15 | **Falhou:** 3

| ID | Cenário | Status | Detalhe |
| --- | --- | --- | --- |
| 01 | Login MILENA | PASSOU | administradora |
| 01 | Login RAQUEL | PASSOU | atendente |
| 01 | Login ADRYELLE | PASSOU | advogado |
| 02 | POST condomínio | PASSOU | id=3 |
| 02 | POST unidade | PASSOU | id=5 |
| 03 | RE novo atendente | PASSOU | RE-10006 |
| 04 | Distribuir unidade (RAQUEL) | FALHOU |  |
| 05 | Registrar atendimento | FALHOU | Unidade fora do seu escopo de acesso. |
| 04 | Redistribuir unidade | FALHOU | RE-10001 |
| JUR | Encaminhamento jurídico | PASSOU | Encaminhado |
| JUR | Advogado lista jurídico | PASSOU | count=1 |
| 10 | Importação inválida (prévia) | PASSOU | Corpo da requisição inválido. |
| 11 | PATCH débito | PASSOU | id=1 |
| 11 | Auditoria após PATCH | PASSOU | registros=11 |
| 08 | Advogado unidade permitida | PASSOU | status=200 |
| 08 | Advogado unidade proibida | PASSOU | status=404 |
| 09 | Produtividade admin | PASSOU |  |
| 09 | Produtividade atendente bloqueado | PASSOU | status=403 |

## Falhas

- 04 Distribuir unidade (RAQUEL): 
- 05 Registrar atendimento: Unidade fora do seu escopo de acesso.
- 04 Redistribuir unidade: RE-10001