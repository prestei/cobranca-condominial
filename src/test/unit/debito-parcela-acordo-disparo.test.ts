import assert from "node:assert/strict";
import test from "node:test";
import type { Debito } from "@/data/catalogo";
import { rotuloTipoLancamentoDisparoWhatsapp } from "@/lib/integracao-whatsapp/montar-variaveis";

function debito(partial: Partial<Debito> & Pick<Debito, "descricao">): Debito {
  return {
    id: 1,
    unidadeId: 1,
    condominioId: 1,
    referencia: "01/2026",
    dataVencimento: "2026-02-10",
    valor: "100",
    valorOriginal: "100",
    status: "Vencido",
    situacaoOperacional: "Em aberto",
    ...partial,
  } as Debito;
}

test("rotuloTipoLancamentoDisparoWhatsapp — misto taxas e acordo na unidade", () => {
  const lista = [
    debito({ id: 1, descricao: "Cotas do Mês" }),
    debito({ id: 2, descricao: "Acordo" }),
  ];
  assert.equal(
    rotuloTipoLancamentoDisparoWhatsapp("Cotas do Mês", lista),
    "taxas condominiais e parcelas de acordo",
  );
});

test("rotuloTipoLancamentoDisparoWhatsapp — só acordo", () => {
  const lista = [debito({ descricao: "ACORDO EXTRAJUDICIAL" })];
  assert.equal(rotuloTipoLancamentoDisparoWhatsapp("Juros", lista), "parcelas de acordo");
});