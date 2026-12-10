import type { DebitoImportRow } from "@/lib/importacoes/importar-debitos-planilha";
import {
  resolverCondominioIdImportacaoDebitos,
  resolverUnidadeIdImportacaoDebitos,
} from "@/lib/importacoes/importar-debitos-planilha";
import {
  normalizarCodigoIdentificacaoImportacao,
  normalizarDataImportacao,
  normalizarNomeImportacao,
  normalizarValorMonetarioImportacao,
} from "@/lib/importacao-centro/normalizacao-campos";

export const CAMPOS_CORRIGIVEIS_PREVIA_DEBITOS = new Set([
  "valorOriginal",
  "multa",
  "juros",
  "correcao",
  "honorarios",
  "valorAtualizado",
  "referencia",
  "dataVencimento",
  "descricao",
  "responsavel",
  "condominioNome",
  "unidadeIdentificacao",
]);

export type ContextoCorrecaoPreviaDebitos = {
  condominios: Array<{ id: number; nome: string; identificadorExterno: string }>;
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string; status: string }>;
};

export function campoCorrigivelPreviaDebitos(campo: string): boolean {
  return CAMPOS_CORRIGIVEIS_PREVIA_DEBITOS.has(campo);
}

export function valorAtualCampoDebito(
  row: DebitoImportRow,
  campo: string,
  contexto?: ContextoCorrecaoPreviaDebitos,
): string {
  if (campo === "valorOriginal") return row.valorOriginal || row.valor;
  if (campo === "responsavel") return row.metaOrigem?.responsavel?.trim() ?? "";
  if (campo === "condominioNome") {
    const condominio = contexto?.condominios.find((item) => item.id === row.condominioId);
    return condominio?.nome.trim() ?? "";
  }
  if (campo === "unidadeIdentificacao") {
    const unidade = contexto?.unidades.find((item) => item.id === row.unidadeId);
    return unidade?.identificacao.trim() ?? "";
  }
  if (campo in row) return String((row as Record<string, string>)[campo] ?? "");
  return "";
}

export type ResultadoAplicarCorrecoesDebitos = {
  payload: DebitoImportRow;
  aplicadas: CorrecaoCampoPreviaAplicada[];
  erros: string[];
};

export type CorrecaoCampoPreviaAplicada = {
  campo: string;
  valorOriginal: string;
  valorCorrigido: string;
};

const CAMPOS_MONETARIOS = new Set(["valorOriginal", "multa", "juros", "correcao", "honorarios", "valorAtualizado"]);

export function aplicarCorrecoesPayloadDebitos(
  payload: DebitoImportRow,
  correcoes: Record<string, string>,
  opcoes?: { contexto?: ContextoCorrecaoPreviaDebitos },
): ResultadoAplicarCorrecoesDebitos {
  const erros: string[] = [];
  const aplicadas: CorrecaoCampoPreviaAplicada[] = [];
  const proximo: DebitoImportRow = {
    ...payload,
    metaOrigem: payload.metaOrigem ? { ...payload.metaOrigem } : undefined,
  };

  for (const [campo, valorBruto] of Object.entries(correcoes)) {
    if (!campoCorrigivelPreviaDebitos(campo)) {
      erros.push(`O campo "${campo}" não pode ser corrigido neste módulo.`);
      continue;
    }

    const valorOriginal = valorAtualCampoDebito(proximo, campo, opcoes?.contexto);
    const trimmed = valorBruto.trim();
    if (!trimmed) {
      erros.push(`Informe um valor para ${campo}.`);
      continue;
    }

    if (CAMPOS_MONETARIOS.has(campo)) {
      const normalizado = normalizarValorMonetarioImportacao(valorBruto, {
        obrigatorio: false,
        valorSeVazio: "0.00",
      });
      if (normalizado.erro || normalizado.normalizado === null) {
        erros.push(normalizado.erro ?? `Valor inválido para ${campo}.`);
        continue;
      }
      const valorCorrigido = normalizado.normalizado;
      if (valorCorrigido === valorOriginal) continue;

      if (campo === "valorOriginal") {
        proximo.valorOriginal = valorCorrigido;
      } else if (campo === "valorAtualizado") {
        proximo.valorAtualizado = valorCorrigido;
        proximo.valor = valorCorrigido;
      } else {
        (proximo as Record<string, string>)[campo] = valorCorrigido;
      }

      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    if (campo === "dataVencimento") {
      const data = normalizarDataImportacao(valorBruto, { obrigatorio: true, mensagemVazio: "Informe o vencimento." });
      if (data.erro || !data.normalizado) {
        erros.push(data.erro ?? "Vencimento inválido.");
        continue;
      }
      const valorCorrigido = data.normalizado;
      if (valorCorrigido === valorOriginal) continue;
      proximo.dataVencimento = valorCorrigido;
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    if (campo === "descricao") {
      const nome = normalizarNomeImportacao(valorBruto);
      const valorCorrigido = nome.normalizado ?? trimmed;
      if (valorCorrigido === valorOriginal) continue;
      proximo.descricao = valorCorrigido;
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    if (campo === "referencia") {
      const valorCorrigido = trimmed;
      if (valorCorrigido === valorOriginal) continue;
      proximo.referencia = valorCorrigido;
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    if (campo === "responsavel") {
      const nome = normalizarNomeImportacao(valorBruto);
      const valorCorrigido = nome.normalizado ?? trimmed;
      if (valorCorrigido === valorOriginal) continue;
      proximo.metaOrigem = {
        ...(proximo.metaOrigem ?? { interpretacaoSegura: true }),
        responsavel: valorCorrigido,
      };
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    const contexto = opcoes?.contexto;
    if (campo === "condominioNome") {
      if (!contexto) {
        erros.push("Contexto indisponível para corrigir o condomínio.");
        continue;
      }
      const condominioId = resolverCondominioIdImportacaoDebitos(
        { condominioNome: valorBruto },
        contexto.condominios,
        { unidades: contexto.unidades },
      );
      if (condominioId == null) {
        erros.push("Condomínio não encontrado com o nome informado.");
        continue;
      }
      if (condominioId === proximo.condominioId) continue;
      const condominioResolvido = contexto.condominios.find((item) => item.id === condominioId);
      const valorCorrigido = condominioResolvido?.nome.trim() || trimmed;
      proximo.condominioId = condominioId;
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    if (campo === "unidadeIdentificacao") {
      if (!contexto) {
        erros.push("Contexto indisponível para corrigir a unidade.");
        continue;
      }
      const identNorm = normalizarCodigoIdentificacaoImportacao(valorBruto);
      const codigoUnidade = identNorm.normalizado ?? trimmed;
      const { unidadeId, erro: erroUnidade } = resolverUnidadeIdImportacaoDebitos(
        proximo.condominioId,
        codigoUnidade,
        undefined,
        contexto.unidades,
      );
      if (erroUnidade || unidadeId == null) {
        erros.push(erroUnidade ?? "Unidade não encontrada.");
        continue;
      }
      if (unidadeId === proximo.unidadeId) continue;
      const unidadeResolvida = contexto.unidades.find((item) => item.id === unidadeId);
      const valorCorrigido = unidadeResolvida?.identificacao.trim() || codigoUnidade;
      proximo.unidadeId = unidadeId;
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }
  }

  return { payload: proximo, aplicadas, erros };
}