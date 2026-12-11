import { montarPayloadContato } from "@/lib/importacoes/contatos-unidades/importar-matriz";
import {
  ehDocumentoProvisorioImportacaoContato,
  telefoneSomenteDigitosParaGravacao,
} from "@/lib/importacao-centro/normalizacao-campos";
import type { ResponsavelVinculoImportPayload } from "@/shared/types/spreadsheet-import";

export const CAMPOS_CORRIGIVEIS_PREVIA_CONTATOS = new Set([
  "nome",
  "telefone",
  "email",
  "cpfCnpj",
  "tipoRelatorio",
  "condominioNome",
  "identificacao",
  "bloco",
  "endereco",
]);

export type ContextoCorrecaoPreviaContatos = {
  condominios: Array<{ id: number; nome: string }>;
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string }>;
};

export type CorrecaoCampoPreviaAplicada = {
  campo: string;
  valorOriginal: string;
  valorCorrigido: string;
};

export type ResultadoAplicarCorrecoesContatos = {
  payload?: ResponsavelVinculoImportPayload;
  erroParse?: string;
  aplicadas: CorrecaoCampoPreviaAplicada[];
  erros: string[];
};

export function campoCorrigivelPreviaContatos(campo: string): boolean {
  return CAMPOS_CORRIGIVEIS_PREVIA_CONTATOS.has(campo);
}

function celulaDadosOriginais(dados: Record<string, string> | undefined, ...chaves: string[]): string {
  if (!dados) return "";
  for (const chave of chaves) {
    const valor = dados[chave]?.trim();
    if (valor && valor !== "—") return valor;
  }
  return "";
}

export function valoresBaseCorrecaoContato(
  payload: ResponsavelVinculoImportPayload | undefined,
  dadosOriginais: Record<string, string> | undefined,
  contexto: ContextoCorrecaoPreviaContatos,
): Record<string, string> {
  const valores: Record<string, string> = {
    identificacao: celulaDadosOriginais(dadosOriginais, "unidade", "identificacao", "identificação"),
    bloco: celulaDadosOriginais(dadosOriginais, "bloco"),
    condominioNome: celulaDadosOriginais(dadosOriginais, "condominio", "condomínio"),
    nome: celulaDadosOriginais(dadosOriginais, "nome"),
    cpfCnpj: celulaDadosOriginais(dadosOriginais, "cpf/cnpj", "cpf cnpj", "cpf"),
    telefone: celulaDadosOriginais(dadosOriginais, "telefone"),
    email: celulaDadosOriginais(dadosOriginais, "email", "e-mail"),
    endereco: celulaDadosOriginais(dadosOriginais, "endereco", "endereço"),
    tipoRelatorio: celulaDadosOriginais(dadosOriginais, "tipo", "tipo vinculo", "tipo vínculo"),
    principal: celulaDadosOriginais(dadosOriginais, "principal"),
  };

  if (!payload) return valores;

  const unidade = contexto.unidades.find((item) => item.id === payload.unidadeId);
  const condominio = unidade
    ? contexto.condominios.find((item) => item.id === unidade.condominioId)
    : undefined;

  valores.nome = payload.responsavel.nome.trim() || valores.nome;
  valores.telefone = payload.responsavel.telefone.trim() || valores.telefone;
  valores.email = payload.responsavel.email.trim() || valores.email;
  valores.endereco = payload.responsavel.endereco.trim() || valores.endereco;
  const doc = payload.responsavel.cpfCnpj.trim();
  if (doc && !ehDocumentoProvisorioImportacaoContato(doc)) {
    valores.cpfCnpj = doc;
  } else if (!valores.cpfCnpj) {
    valores.cpfCnpj = doc;
  }
  valores.tipoRelatorio = (payload.tipoRelatorio ?? payload.tipoVinculo).trim() || valores.tipoRelatorio;
  valores.principal = payload.principal ? "Sim" : valores.principal || "Não";
  if (unidade) {
    valores.identificacao = unidade.identificacao.trim() || valores.identificacao;
    valores.bloco = (unidade.bloco ?? "").trim() || valores.bloco;
  }
  if (condominio) {
    valores.condominioNome = condominio.nome.trim() || valores.condominioNome;
  }
  return valores;
}

export function valorAtualCampoContato(valores: Record<string, string>, campo: string): string {
  return (valores[campo] ?? "").trim();
}

export function aplicarCorrecoesPayloadContatosUnidades(
  payload: ResponsavelVinculoImportPayload | undefined,
  dadosOriginais: Record<string, string> | undefined,
  correcoes: Record<string, string>,
  contexto: ContextoCorrecaoPreviaContatos,
): ResultadoAplicarCorrecoesContatos {
  const erros: string[] = [];
  const aplicadas: CorrecaoCampoPreviaAplicada[] = [];
  const valores = valoresBaseCorrecaoContato(payload, dadosOriginais, contexto);

  for (const [campo, valorBruto] of Object.entries(correcoes)) {
    if (!campoCorrigivelPreviaContatos(campo)) {
      erros.push(`O campo "${campo}" não pode ser corrigido neste módulo.`);
      continue;
    }

    const valorOriginal = valorAtualCampoContato(valores, campo);
    const trimmed = valorBruto.trim();

    if (campo === "email" || campo === "telefone" || campo === "bloco" || campo === "endereco") {
      const valorCorrigido =
        campo === "telefone" ? telefoneSomenteDigitosParaGravacao(trimmed) || trimmed : trimmed;
      if (valorCorrigido === valorOriginal) continue;
      valores[campo] = valorCorrigido;
      aplicadas.push({ campo, valorOriginal, valorCorrigido });
      continue;
    }

    if (!trimmed) {
      erros.push(`Informe um valor para ${campo}.`);
      continue;
    }

    if (trimmed === valorOriginal) continue;

    valores[campo] = trimmed;
    aplicadas.push({ campo, valorOriginal, valorCorrigido: trimmed });
  }

  if (aplicadas.length === 0 && erros.length === 0) {
    return { payload, aplicadas, erros };
  }
  if (erros.length > 0) {
    return { payload, aplicadas, erros };
  }

  const montado = montarPayloadContato(valores, contexto.condominios, contexto.unidades);
  return {
    payload: montado.payload,
    erroParse: montado.erro,
    aplicadas,
    erros,
  };
}
