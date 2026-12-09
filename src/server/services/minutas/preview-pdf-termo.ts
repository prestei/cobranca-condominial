import type { Cadastros, Debito, PropostaNegociacao } from "@/data/catalogo";
import { prisma } from "@/lib/db/prisma";
import { gerarPdfMinutaHtml, gerarPdfTermoAcordo } from "@/lib/minutas/gerar-pdf-termo-acordo";
import { montarContextoPdfTermoAcordo } from "@/lib/minutas/contexto-pdf-termo";
import { sanitizarHtmlMinuta } from "@/lib/minutas/sanitize-html";
import { conteudoMinutaEPlaceholder, resolverHtmlMinuta } from "@/lib/minutas/template-termo-padrao-html";

const PREVIEW_DEBITO_IDS = [9001, 9002, 9003, 9004] as const;

function debitoPreview(parcial: Pick<Debito, "id" | "referencia" | "descricao" | "dataVencimento" | "valorOriginal" | "juros" | "multa" | "correcao" | "valorAtualizado" | "identificadorExterno">): Debito {
  return {
    id: parcial.id,
    condominioId: 1,
    unidadeId: 1,
    referencia: parcial.referencia,
    descricao: parcial.descricao,
    dataVencimento: parcial.dataVencimento,
    valor: parcial.valorOriginal,
    valorOriginal: parcial.valorOriginal,
    multa: parcial.multa,
    juros: parcial.juros,
    correcao: parcial.correcao,
    valorAtualizado: parcial.valorAtualizado,
    status: "Em aberto",
    dataPagamento: "",
    valorPago: "0",
    origem: "PDF",
    identificadorExterno: parcial.identificadorExterno,
    atualizadoEm: "",
    fonteValores: "importacao",
    situacaoInadimplencia: "Ativa",
    usuarioPrescricaoId: null,
    prescritoEm: "",
    justificativaPrescricao: "",
    situacaoOperacional: "Em aberto",
    situacaoOperacionalAlteradaEm: "",
    usuarioSituacaoOperacionalId: null,
  };
}

/** Prévia com HTML editável, PDF com marcadores ou layout padrão (dados de exemplo). */
export async function gerarPdfPreviewTermoAcordo(
  minutaId?: string,
  conteudoHtmlRascunho?: string,
): Promise<Buffer> {
  const proposta: PropostaNegociacao = {
    id: "preview-minuta",
    condominioId: 1,
    unidadeId: 1,
    usuarioId: 1,
    criadoEm: "",
    status: "Aceita",
    valorProposto: "2719.69",
    valorEntrada: "453.29",
    observacoes: "",
    debitoIds: [...PREVIEW_DEBITO_IDS],
    quantidadeParcelas: 5,
    valorParcela: "453.28",
    primeiroVencimento: "2026-12-07",
    atendimentoId: null,
    formaPagamentoEntrada: "Boleto",
    formaPagamentoParcelas: "Boleto",
    statusDocumentacao: "",
    atualizadoEm: "",
  };

  const cadastros = {
    condominios: [
      {
        id: 1,
        nome: "CONDOMÍNIO RESERVA HUMAITÁ",
        cnpj: "15.959.123/0001-91",
        endereco: "Rua Example, 100 — Feira de Santana-BA",
        ativo: true,
        criadoEm: "",
        quantidadeUnidades: 1,
        quantidadeBlocos: 1,
        logoUrl: "",
        administradoraId: null,
        sincronizadoEm: "",
      },
    ],
    unidades: [
      {
        id: 1,
        condominioId: 1,
        identificador: "132",
        bloco: "A",
        fracoes: "0",
        proprietarioNome: "TAINA BARBOSA DO NASCIMENTO",
        proprietarioDocumento: "055.227.885-30",
        proprietarioEndereco: "Rua das Flores, 50 — Feira de Santana-BA",
        ativo: true,
        criadoEm: "",
      },
    ],
    debitos: [
      debitoPreview({
        id: 9001,
        referencia: "06/2024",
        descricao: "Taxa condominial",
        dataVencimento: "2024-06-20",
        valorOriginal: "450.00",
        juros: "12.00",
        multa: "9.00",
        correcao: "8.00",
        valorAtualizado: "479.00",
        identificadorExterno: "001",
      }),
      debitoPreview({
        id: 9002,
        referencia: "07/2024",
        descricao: "Taxa condominial",
        dataVencimento: "2024-07-20",
        valorOriginal: "450.00",
        juros: "10.00",
        multa: "9.00",
        correcao: "7.00",
        valorAtualizado: "476.00",
        identificadorExterno: "002",
      }),
      debitoPreview({
        id: 9003,
        referencia: "08/2024",
        descricao: "Taxa condominial",
        dataVencimento: "2024-08-20",
        valorOriginal: "450.00",
        juros: "8.00",
        multa: "9.00",
        correcao: "6.00",
        valorAtualizado: "473.00",
        identificadorExterno: "003",
      }),
      debitoPreview({
        id: 9004,
        referencia: "09/2024",
        descricao: "Taxa condominial",
        dataVencimento: "2024-09-20",
        valorOriginal: "450.00",
        juros: "6.00",
        multa: "9.00",
        correcao: "5.00",
        valorAtualizado: "470.00",
        identificadorExterno: "004",
      }),
    ],
    usuarios: [],
    colaboradores: [],
    cargos: [],
    negociacoes: [proposta],
    parcelasAcordo: [],
    pagamentosAcordo: [],
    atribuicoesCobranca: [],
    importacoes: [],
    auditoria: [],
    notificacoesInternas: [],
    notificacaoFalhas: [],
  } as Cadastros;

  const ctx = montarContextoPdfTermoAcordo({
    proposta,
    cadastros,
    primeiroVencimento: "2026-12-07",
  });

  const rascunho = conteudoHtmlRascunho?.trim();
  if (rascunho && !conteudoMinutaEPlaceholder(rascunho)) {
    return gerarPdfMinutaHtml(sanitizarHtmlMinuta(rascunho), ctx);
  }

  const row = minutaId
    ? await prisma.agreementMinutaTemplate.findUnique({ where: { id: minutaId } })
    : await prisma.agreementMinutaTemplate.findFirst({ where: { isDefault: true } });
  if (!row) throw new Error("Minuta não encontrada.");

  if (!conteudoMinutaEPlaceholder(row.contentHtml)) {
    return gerarPdfMinutaHtml(resolverHtmlMinuta(row.contentHtml), ctx);
  }

  return gerarPdfTermoAcordo(ctx);
}