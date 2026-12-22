import { grupoDebito } from "@/data/catalogo";
import { saudacaoHorarioDisparoWhatsapp } from "@/shared/constants/disparo-whatsapp-mensagem";

export type VariaveisTemplateDisparo = Record<string, string>;

function formatarMesAnoVencimento(dataVencimento: string) {
  const partes = dataVencimento.trim().split("-");
  if (partes.length < 2) return "";
  const [ano, mes] = partes;
  return `${mes}/${ano}`;
}

/** Competência do débito (referência administrativa); senão, mês/ano do vencimento. */
function mesAnoCompetenciaDisparo(referencia: string, dataVencimento: string) {
  const ref = referencia.trim();
  if (/^\d{1,2}\/\d{4}$/.test(ref)) return ref;
  return formatarMesAnoVencimento(dataVencimento);
}

function rotuloTipoLancamento(descricaoDebito: string) {
  const grupo = grupoDebito(descricaoDebito);
  if (grupo === "Acordo") return "parcelas de acordo";
  if (grupo === "Cota ordinária" || grupo === "Taxa extra") return "taxas condominiais";
  const texto = descricaoDebito.trim();
  return texto || "taxas condominiais";
}

export function montarVariaveisDisparo(params: {
  nomeTitular: string;
  nomeCondominio: string;
  rotuloUnidade: string;
  diasAtraso: number;
  referenciaDebito: string;
  descricaoDebito: string;
  dataVencimento: string;
}): VariaveisTemplateDisparo {
  const primeiroNome = params.nomeTitular.trim().split(/\s+/)[0] ?? "";
  return {
    saudacao: saudacaoHorarioDisparoWhatsapp(),
    nome: primeiroNome || "condômino",
    condominio: params.nomeCondominio.trim(),
    unidade: params.rotuloUnidade.trim(),
    dias_atraso: String(Math.max(0, params.diasAtraso)),
    referencia_debito: params.referenciaDebito.trim(),
    descricao_debito: params.descricaoDebito.trim(),
    mes_ano_vencimento: mesAnoCompetenciaDisparo(params.referenciaDebito, params.dataVencimento),
    tipo_lancamento: rotuloTipoLancamento(params.descricaoDebito),
  };
}

function textoVariavelDisparoMeta(vars: Record<string, string>, chave: string): string {
  const direto = vars[chave]?.trim();
  if (direto) return direto.slice(0, 1024);
  if (chave === "nome_negociador") {
    const legado = vars.nome_atendente?.trim();
    if (legado) return legado.slice(0, 1024);
  }
  return "";
}

export function montarComponentsMeta(
  variaveisOrdem: string[],
  vars: Record<string, string>,
): Record<string, unknown>[] {
  const parameters = variaveisOrdem.map((chave) => ({
    type: "text",
    text: textoVariavelDisparoMeta(vars, chave),
  }));
  if (parameters.length === 0) return [];
  return [{ type: "body", parameters }];
}