import { tiposPessoa, tiposVinculo, type Responsavel } from "@/data/catalogo";
import { normalizarCabecalhoPlanilha } from "@/lib/importacao-centro/normalizacao";
import {
  aplicarNormalizacaoRegistro,
  ehDocumentoProvisorioImportacaoContato,
  normalizarCpfCnpjImportacao,
  telefoneSomenteDigitosParaGravacao,
} from "@/lib/importacao-centro/normalizacao-campos";
import {
  condominioNoRelatorioCombina,
  mapTipoVinculoPdf,
} from "@/lib/importacoes/contatos-unidades/interpretar-relatorio-contatos";
import type {
  ResponsavelVinculoImportPayload,
  ResumoImportacaoResponsaveis,
  ResultadoLinhaImportacaoResponsavel,
} from "@/shared/types/spreadsheet-import";

function normalizarCabecalho(valor: string) {
  return normalizarCabecalhoPlanilha(valor);
}

const mapaCabecalho: Record<string, string> = {
  unidade: "identificacao",
  identificacao: "identificacao",
  identificação: "identificacao",
  bloco: "bloco",
  condominio: "condominioNome",
  condomínio: "condominioNome",
  nome: "nome",
  "cpf cnpj": "cpfCnpj",
  "cpf/cnpj": "cpfCnpj",
  cpf: "cpfCnpj",
  telefone: "telefone",
  email: "email",
  "e-mail": "email",
  tipo: "tipoRelatorio",
  "tipo vinculo": "tipoRelatorio",
  "tipo vínculo": "tipoRelatorio",
  endereco: "endereco",
  endereço: "endereco",
  principal: "principal",
};

export function resolverCondominioIdContato(
  condominioNomeRaw: string | undefined,
  condominios: Array<{ id: number; nome: string }>,
): number | null {
  const nome = condominioNomeRaw?.trim();
  if (!nome) return condominios.length === 1 ? condominios[0]!.id : null;
  const alvo = normalizarCabecalho(nome);
  const exato = condominios.find((item) => normalizarCabecalho(item.nome) === alvo);
  if (exato) return exato.id;
  const parcial = condominios.find((item) => condominioNoRelatorioCombina(nome, item.nome));
  return parcial?.id ?? null;
}

export function partesUnidadeContato(identificacao: string): Array<{ bloco: string; apto: string }> {
  const t = identificacao.trim();
  const espaco = t.match(/^(\d{2,6})\s+(\d{1,4})$/);
  if (espaco) return [{ bloco: espaco[1]!, apto: espaco[2]! }];
  const hifen = t.match(/^(\d{2,6})-(\d{1,4})$/);
  if (hifen) return [{ bloco: hifen[1]!, apto: hifen[2]! }];
  return [{ bloco: "", apto: t }];
}

/**
 * Formato de cadastro para unidade nova a partir do relatório de contatos.
 * Usa `bloco-apto` quando há bloco numérico, para não colidir com o mesmo apto em outro bloco.
 */
export function camposNovaUnidadeContato(
  identificacaoRaw: string,
  blocoInformado: string,
): { identificacao: string; bloco: string } {
  const partes = partesUnidadeContato(identificacaoRaw);
  const parte = partes[0]!;
  const bloco = blocoInformado.trim() || parte.bloco;
  const apto = parte.apto.trim();
  if (!apto) {
    return { identificacao: identificacaoRaw.trim(), bloco };
  }
  if (bloco && /^\d{2,6}$/.test(bloco) && /^\d{1,4}$/.test(apto)) {
    return { identificacao: `${bloco}-${apto}`, bloco };
  }
  return { identificacao: apto, bloco };
}

export function resolverUnidadeIdContato(
  condominioId: number,
  identificacao: string,
  blocoInformado: string,
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string }>,
): number | null {
  const candidatos: Array<{ bloco: string; identificacao: string }> = [];
  const partes = partesUnidadeContato(identificacao);
  for (const parte of partes) {
    const bloco = blocoInformado.trim() || parte.bloco;
    const apto = parte.apto;
    candidatos.push({ bloco, identificacao: apto });
    candidatos.push({ bloco, identificacao: `${parte.bloco}-${apto}` });
    candidatos.push({ bloco: "", identificacao: `${parte.bloco}-${apto}` });
    candidatos.push({ bloco, identificacao: `${parte.bloco} ${apto}` });
    candidatos.push({ bloco: "", identificacao: `${parte.bloco} ${apto}` });
  }

  for (const item of candidatos) {
    const idNorm = item.identificacao.trim().toLocaleLowerCase("pt-BR");
    const blocoNorm = item.bloco.trim().toLocaleLowerCase("pt-BR");
    const matches = unidades.filter(
      (u) =>
        u.condominioId === condominioId && u.identificacao.trim().toLocaleLowerCase("pt-BR") === idNorm,
    );
    if (matches.length === 0) continue;
    if (blocoNorm) {
      const comBloco = matches.find((u) => (u.bloco ?? "").trim().toLocaleLowerCase("pt-BR") === blocoNorm);
      if (comBloco) return comBloco.id;
    }
    if (matches.length === 1) return matches[0]!.id;
  }
  return null;
}

function parsePrincipal(valor: string | undefined): boolean {
  const texto = (valor ?? "").trim().toLocaleLowerCase("pt-BR");
  return ["sim", "s", "1", "true", "verdadeiro", "principal"].includes(texto);
}

function parseTipoPessoa(doc: string): Responsavel["tipoPessoa"] {
  const digitos = doc.replace(/\D/g, "");
  return digitos.length > 11 ? "Juridica" : "Fisica";
}

export function montarPayloadContato(
  valores: Record<string, string | undefined>,
  condominios: Array<{ id: number; nome: string }>,
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string }>,
): {
  payload?: ResponsavelVinculoImportPayload;
  erro?: string;
  camposNormalizados: Record<string, import("@/lib/importacao-centro/normalizacao-campos").ResultadoNormalizacao<string>>;
} {
  const camposNormalizados = aplicarNormalizacaoRegistro({
    identificacao: { tipo: "codigo", raw: valores.identificacao },
    bloco: { tipo: "codigo", raw: valores.bloco },
    condominioNome: { tipo: "nome", raw: valores.condominioNome },
    nome: { tipo: "nome", raw: valores.nome },
    cpfCnpj: { tipo: "cpfCnpj", raw: valores.cpfCnpj, obrigatorio: false },
    telefone: { tipo: "telefone", raw: valores.telefone },
    email: { tipo: "email", raw: valores.email },
    endereco: { tipo: "nome", raw: valores.endereco },
    tipoRelatorio: { tipo: "categoria", raw: valores.tipoRelatorio },
  });

  const condominioId = resolverCondominioIdContato(valores.condominioNome, condominios);
  if (!condominioId) {
    return { erro: "Condomínio inválido ou fora do escopo.", camposNormalizados };
  }

  const identificacao = camposNormalizados.identificacao.normalizado ?? "";
  if (!identificacao) {
    return { erro: "Informe a identificação da unidade.", camposNormalizados };
  }

  const bloco = camposNormalizados.bloco.vazio ? "" : (camposNormalizados.bloco.normalizado ?? "");
  const unidadeId = resolverUnidadeIdContato(condominioId, identificacao, bloco, unidades);
  if (!unidadeId) {
    return { erro: "Unidade não encontrada no condomínio informado.", camposNormalizados };
  }

  const nome = camposNormalizados.nome.normalizado ?? "";
  if (!nome) {
    return { erro: "Informe o nome do responsável.", camposNormalizados };
  }

  const cpfInformado = valores.cpfCnpj?.trim() ?? "";
  const cpfNormalizado = cpfInformado
    ? normalizarCpfCnpjImportacao(cpfInformado, { obrigatorio: false })
    : null;
  const docFinal =
    cpfNormalizado && !cpfNormalizado.erro && cpfNormalizado.normalizado
      ? cpfNormalizado.normalizado
      : ehDocumentoProvisorioImportacaoContato(cpfInformado)
        ? cpfInformado
        : camposNormalizados.cpfCnpj.normalizado || valores.cpfCnpj || "";

  if (!docFinal) {
    return { erro: "Não foi possível identificar o responsável.", camposNormalizados };
  }

  const tipoRelatorio = (valores.tipoRelatorio ?? "").trim();
  let tipoVinculo = tiposVinculo.includes(tipoRelatorio as (typeof tiposVinculo)[number])
    ? tipoRelatorio
    : mapTipoVinculoPdf(tipoRelatorio || "Dependente");
  if (!tiposVinculo.includes(tipoVinculo as (typeof tiposVinculo)[number])) {
    tipoVinculo = "Inquilino";
  }

  const email = camposNormalizados.email.erro ? "" : (camposNormalizados.email.normalizado ?? "");
  const telefone = telefoneSomenteDigitosParaGravacao(
    camposNormalizados.telefone.normalizado ?? valores.telefone,
  );

  return {
    camposNormalizados,
    payload: {
      unidadeId,
      tipoVinculo: tipoVinculo as (typeof tiposVinculo)[number],
      tipoRelatorio: tipoRelatorio || undefined,
      principal: parsePrincipal(valores.principal) || tipoVinculo === "Proprietario",
      responsavel: {
        nome,
        cpfCnpj: docFinal,
        tipoPessoa: parseTipoPessoa(docFinal),
        telefone,
        email,
        endereco: camposNormalizados.endereco.normalizado ?? "",
        observacoes: "",
      },
    },
  };
}

export function interpretarMatrizContatosUnidades(
  matriz: string[][],
  condominios: Array<{ id: number; nome: string }>,
  unidades: Array<{ id: number; condominioId: number; identificacao: string; bloco: string }>,
): ResumoImportacaoResponsaveis {
  if (matriz.length === 0) {
    return { linhas: [], importaveis: [] };
  }

  const cabecalho = matriz[0]!.map((cell) => normalizarCabecalho(cell));
  const indicePorCampo: Record<string, number> = {};
  cabecalho.forEach((coluna, indice) => {
    const campo = mapaCabecalho[coluna];
    if (campo && indicePorCampo[campo] === undefined) {
      indicePorCampo[campo] = indice;
    }
  });

  const linhas: ResultadoLinhaImportacaoResponsavel[] = [];
  const importaveis: ResponsavelVinculoImportPayload[] = [];

  for (let i = 1; i < matriz.length; i += 1) {
    const linhaBruta = matriz[i]!;
    const vazia = linhaBruta.every((cell) => !cell?.trim());
    if (vazia) continue;

    const valores: Record<string, string | undefined> = {};
    for (const [campo, indice] of Object.entries(indicePorCampo)) {
      valores[campo] = linhaBruta[indice]?.trim();
    }

    const { payload, erro, camposNormalizados } = montarPayloadContato(valores, condominios, unidades);
    const registro: ResultadoLinhaImportacaoResponsavel = { linha: i + 1, camposNormalizados };
    if (erro) {
      registro.erro = erro;
    } else if (payload) {
      registro.payload = payload;
      importaveis.push(payload);
    }
    linhas.push(registro);
  }

  return { linhas, importaveis };
}