import { agoraIso, type ParcelaAcordo, type PropostaNegociacao } from "@/data/catalogo";
import { writeAuditLog } from "@/lib/db/repositories/audit-repository";
import {
  createAgreementInstallment,
  listAgreementInstallmentsByProposal,
  listAgreementPayments,
  updateAgreementInstallment,
} from "@/lib/db/repositories/negotiation-repository";
import {
  datasVencimentoMensais,
  distribuirValorEmParcelas,
  parcelasCoerentesComValorAcordado,
  centavosMonetarios,
  valorLiquidoParaParcelamento,
} from "@/lib/negociacoes/parcelamento";

/** Primeiro vencimento quando o operador não informa data ao confirmar ou ao gerar o cronograma depois. */
export function primeiroVencimentoPadraoAcordo(proposta: PropostaNegociacao): string {
  const iso = (proposta.acordoConfirmadoEm || proposta.criadoEm).slice(0, 10);
  const [ano, mes, dia] = iso.split("-").map(Number);
  const base = new Date(ano, mes - 1, dia);
  base.setMonth(base.getMonth() + 1);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Gera o cronograma completo após confirmação do acordo, se ainda não existir parcela. */
export async function gerarCronogramaParcelasPadrao(
  userId: number,
  proposta: PropostaNegociacao,
  primeiroVencimento: string,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  const existentes = await listAgreementInstallmentsByProposal(proposta.id);
  if (parcelasAtivasOrdenadas(existentes).length > 0) return;

  const quantidade = proposta.quantidadeParcelas;
  if (!quantidade || quantidade < 1) return;

  const valorParcelavel = valorLiquidoParaParcelamento(proposta.valorProposto, proposta.valorEntrada);
  const valores = distribuirValorEmParcelas(valorParcelavel, quantidade);
  const vencimentos = datasVencimentoMensais(primeiroVencimento, quantidade);

  const somaCent = valores.reduce((sum, item) => sum + centavosMonetarios(item), 0);
  if (!parcelasCoerentesComValorAcordado(somaCent, centavosMonetarios(valorParcelavel))) {
    throw new Error("INSTALLMENT_SUM_MISMATCH");
  }

  for (let index = 0; index < valores.length; index++) {
    const valorPrevisto = valores[index] ?? "0.00";
    const numero = index + 1;
  const vencimentoEm = vencimentos[index] ?? primeiroVencimento;
    const id = crypto.randomUUID();
    await createAgreementInstallment({
      id,
      propostaId: proposta.id,
      condominioId: proposta.condominioId,
      unidadeId: proposta.unidadeId,
      numero,
      valorPrevisto,
      vencimentoEm,
      criadoEm: agoraIso(),
      criadoPorId: userId,
      canceladoEm: "",
    });
    await writeAuditLog({
      entity: "agreement_installment",
      recordId: id,
      action: "INSERT",
      previousData: "",
      newData: JSON.stringify({ propostaId: proposta.id, numero, automatico: true }),
      changedFields: "proposta_id, numero, valor_previsto, vencimento_em",
      userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }
}

export class CronogramaAcordoError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function cancelarParcelaRecalculo(
  userId: number,
  parcela: ParcelaAcordo,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  const atualizado: ParcelaAcordo = { ...parcela, canceladoEm: agoraIso() };
  const salvo = await updateAgreementInstallment(atualizado);
  await writeAuditLog({
    entity: "agreement_installment",
    recordId: salvo.id,
    action: "UPDATE",
    previousData: JSON.stringify({ canceladoEm: "" }),
    newData: JSON.stringify({ canceladoEm: salvo.canceladoEm, recalculoProposta: true }),
    changedFields: "cancelado_em",
    userId,
    ip: meta?.ip,
    userAgent: meta?.userAgent,
  });
}

function parcelasAtivasOrdenadas(todas: ParcelaAcordo[]): ParcelaAcordo[] {
  return todas.filter((item) => !item.canceladoEm?.trim()).sort((a, b) => a.numero - b.numero);
}

/** Redistribui valores previstos das parcelas ativas após alteração de valor, entrada ou quantidade. */
export async function recalcularValoresParcelasAtivas(
  userId: number,
  proposta: PropostaNegociacao,
  meta?: { ip?: string; userAgent?: string },
): Promise<void> {
  if (proposta.status !== "Aceita") return;

  const quantidade = proposta.quantidadeParcelas;
  if (!quantidade || quantidade < 1) return;

  let valorParcelavel: string;
  try {
    valorParcelavel = valorLiquidoParaParcelamento(proposta.valorProposto, proposta.valorEntrada);
  } catch {
    throw new CronogramaAcordoError(
      "A entrada deve ser menor ou igual ao valor negociado e deixar saldo para parcelar.",
      400,
    );
  }

  const parcelavelCent = centavosMonetarios(valorParcelavel);
  if (parcelavelCent <= 0) {
    throw new CronogramaAcordoError("Com essa entrada, não há saldo restante para distribuir nas parcelas.", 400);
  }

  let parcelas = parcelasAtivasOrdenadas(await listAgreementInstallmentsByProposal(proposta.id));
  if (parcelas.length === 0) {
    await gerarCronogramaParcelasPadrao(
      userId,
      proposta,
      primeiroVencimentoPadraoAcordo(proposta),
      meta,
    );
    parcelas = parcelasAtivasOrdenadas(await listAgreementInstallmentsByProposal(proposta.id));
    if (parcelas.length === 0) {
      throw new CronogramaAcordoError(
        "Não foi possível gerar o cronograma de parcelas. Revise valor, entrada e quantidade de parcelas.",
        500,
      );
    }
    return;
  }

  const pagamentos = (await listAgreementPayments()).filter((item) => item.propostaId === proposta.id);
  for (const parcela of parcelas) {
    const temConfirmado = pagamentos.some(
      (pag) => pag.parcelaId === parcela.id && pag.confirmacao === "Confirmado",
    );
    if (temConfirmado) {
      throw new CronogramaAcordoError(
        "Não é possível recalcular parcelas com pagamento confirmado. Ajuste manualmente ou estorne antes.",
        409,
      );
    }
  }

  const valores = distribuirValorEmParcelas(valorParcelavel, quantidade);
  const somaCent = valores.reduce((sum, item) => sum + centavosMonetarios(item), 0);
  if (!parcelasCoerentesComValorAcordado(somaCent, parcelavelCent)) {
    throw new CronogramaAcordoError("Não foi possível distribuir o saldo nas parcelas.", 500);
  }

  for (const parcela of parcelas.filter((item) => item.numero > quantidade)) {
    await cancelarParcelaRecalculo(userId, parcela, meta);
  }

  parcelas = parcelasAtivasOrdenadas(await listAgreementInstallmentsByProposal(proposta.id));
  const porNumero = new Map(parcelas.map((item) => [item.numero, item]));
  const refVencimento =
    porNumero.get(1)?.vencimentoEm ?? parcelas[0]?.vencimentoEm ?? new Date().toISOString().slice(0, 10);
  const vencimentos = datasVencimentoMensais(refVencimento, quantidade);

  for (let numero = 1; numero <= quantidade; numero++) {
    if (porNumero.has(numero)) continue;
    const valorPrevisto = valores[numero - 1] ?? "0.00";
    const vencimentoEm = vencimentos[numero - 1] ?? refVencimento;
    const id = crypto.randomUUID();
    await createAgreementInstallment({
      id,
      propostaId: proposta.id,
      condominioId: proposta.condominioId,
      unidadeId: proposta.unidadeId,
      numero,
      valorPrevisto,
      vencimentoEm,
      criadoEm: agoraIso(),
      criadoPorId: userId,
      canceladoEm: "",
    });
    await writeAuditLog({
      entity: "agreement_installment",
      recordId: id,
      action: "INSERT",
      previousData: "",
      newData: JSON.stringify({ propostaId: proposta.id, numero, automatico: true, recalculoProposta: true }),
      changedFields: "proposta_id, numero, valor_previsto, vencimento_em",
      userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }

  parcelas = parcelasAtivasOrdenadas(await listAgreementInstallmentsByProposal(proposta.id));
  const alvo = parcelas.filter((item) => item.numero >= 1 && item.numero <= quantidade);
  if (alvo.length === 0) return;

  if (alvo.length !== valores.length) {
    throw new CronogramaAcordoError(
      "A quantidade de parcelas no cronograma não coincide com a proposta. Ajuste as parcelas antes de recalcular.",
      409,
    );
  }

  for (let index = 0; index < alvo.length; index++) {
    const parcela = alvo[index]!;
    const valorPrevisto = valores[index] ?? "0.00";
    if (parcela.valorPrevisto === valorPrevisto) continue;
    const anterior = parcela.valorPrevisto;
    const salvo = await updateAgreementInstallment({ ...parcela, valorPrevisto });
    await writeAuditLog({
      entity: "agreement_installment",
      recordId: salvo.id,
      action: "UPDATE",
      previousData: JSON.stringify({ valorPrevisto: anterior }),
      newData: JSON.stringify({ valorPrevisto: salvo.valorPrevisto, recalculoProposta: true }),
      changedFields: "valor_previsto",
      userId,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }
}
