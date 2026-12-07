/** Rótulos e faixas de atraso do dashboard (seguros para o bundle do cliente). */

export const FAIXAS_ATRASO_DASHBOARD_ATENDENTE = [
  { id: "ate_30", label: "Até 30 dias", min: 0, max: 30 },
  { id: "de_31_60", label: "De 31 a 60 dias", min: 31, max: 60 },
  { id: "de_61_90", label: "De 61 a 90 dias", min: 61, max: 90 },
  { id: "acima_90", label: "Acima de 90 dias", min: 91, max: Number.POSITIVE_INFINITY },
] as const;

export type FaixaAtrasoDashboardId = (typeof FAIXAS_ATRASO_DASHBOARD_ATENDENTE)[number]["id"];

function deslocarDias(dataIso: string, dias: number) {
  const data = new Date(`${dataIso}T12:00:00`);
  data.setDate(data.getDate() + dias);
  const pad = (parte: number) => String(parte).padStart(2, "0");
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;
}

/** Intervalo de vencimento que corresponde à faixa na data-base (para filtros em `/debitos`). */
export function vencimentoParaFaixaDashboard(faixaId: FaixaAtrasoDashboardId, dataBase: string) {
  const faixa = FAIXAS_ATRASO_DASHBOARD_ATENDENTE.find((item) => item.id === faixaId);
  if (!faixa) return null;
  if (faixa.max === Number.POSITIVE_INFINITY) {
    return { vencimentoAte: deslocarDias(dataBase, -faixa.min) };
  }
  const vencimentoAte = deslocarDias(dataBase, -faixa.min);
  const vencimentoDe = deslocarDias(dataBase, -faixa.max);
  return { vencimentoDe, vencimentoAte };
}

export type CategoriaPendenciaId =
  | "hoje"
  | "atrasadas"
  | "proximos_retornos"
  | "aguardando_resposta"
  | "sem_movimentacao"
  | "prioritarias";

export type TipoPendenciaId = CategoriaPendenciaId;

export const ROTULO_TIPO_PENDENCIA: Record<TipoPendenciaId, string> = {
  prioritarias: "Prioritária",
  atrasadas: "Atrasada",
  hoje: "Hoje",
  proximos_retornos: "Próximo retorno",
  aguardando_resposta: "Aguardando resposta",
  sem_movimentacao: "Sem movimentação",
};

export const CATEGORIAS_PENDENCIA: { id: CategoriaPendenciaId | "pendentes"; rotulo: string }[] = [
  { id: "pendentes", rotulo: "Pendentes" },
  { id: "hoje", rotulo: "Pendências de hoje" },
  { id: "atrasadas", rotulo: "Pendências atrasadas" },
  { id: "proximos_retornos", rotulo: "Próximos retornos" },
  { id: "aguardando_resposta", rotulo: "Aguardando resposta" },
  { id: "sem_movimentacao", rotulo: "Sem movimentação" },
  { id: "prioritarias", rotulo: "Pendências prioritárias" },
];