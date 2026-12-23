import { createHash } from "node:crypto";
import {
  textoPareceContatosComRotuloEmpreendimentoAposUnidade,
  textoPareceRelatorioContatosUnidades,
} from "@/lib/importacoes/contatos-unidades/detectar-layout-relatorio-pdf";
import { removerRotuloEmpreendimentoPrefixoNome } from "@/lib/importacoes/rotulo-empreendimento-relatorio-pdf";
import { extrairTextoPdfContatos } from "@/lib/importacoes/contatos-unidades/extrair-texto-pdf";
import type { PerfilLayoutContatosUnidadesIa } from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";
import {
  ESTILOS_UNIDADE_CONTATOS_IA,
  PERFIL_CONTATOS_PADRAO,
  PERFIL_CONTATOS_ROTULO_EMPREENDIMENTO,
  type EstiloUnidadeContatosIa,
} from "@/lib/importacoes/contatos-unidades/perfil-layout-contatos-unidades-ia";
import { normalizarCabecalhoPlanilha } from "@/lib/importacao-centro/normalizacao";
import type { InconsistenciaValidacao } from "@/lib/importacao-centro/motor-validacao/types";
import { criarInconsistencia } from "@/lib/importacao-centro/motor-validacao/registro";

export const FORMATO_IMPORTACAO_RELATORIO_CONTATOS_UNIDADES_V1 = "relatorio-contatos-unidades-v1";

export const FORMATO_IMPORTACAO_RELATORIO_CONTATOS_IA_ESTRUTURA_V1 = "relatorio-contatos-unidades-ia-estrutura-v1";

export type OpcoesInterpretacaoContatosUnidades = {
  perfilLayout?: PerfilLayoutContatosUnidadesIa;
  origemPerfilIa?: boolean;
};

export type ResultadoInterpretacaoContatosUnidades = {
  formato: string;
  condominioNome: string;
  linhas: LinhaRelatorioContatoUnidade[];
  paginas: number;
  matriz: string[][];
  inconsistencias: InconsistenciaValidacao[];
};

export const CABECALHO_MATRIZ_CONTATOS_UNIDADES = [
  "Condomínio",
  "Unidade",
  "Bloco",
  "Nome",
  "CPF/CNPJ",
  "Telefone",
  "E-mail",
  "Tipo",
  "Endereço",
  "Principal",
  "Página",
  "Linha relatório",
] as const;

export type LinhaRelatorioContatoUnidade = {
  pagina: number;
  linhaRelatorio: number;
  condominioNome: string;
  unidade: string;
  bloco: string;
  nome: string;
  cpfCnpj: string;
  telefone: string;
  email: string;
  tipoRelatorio: string;
  tipoVinculo: string;
  endereco: string;
  principal: string;
};

const REGEX_CONDOMINIO_CABECALHO = /^[A-Z0-9]+\s+(.+?)\s*\(\d+\)\s*$/i;
/** Bloco + apto (`001 01`), código pontuado (`130.1`) ou unidade simples (`001`). */
const REGEX_UNIDADE_BLOCO_APTO = /^(\d{2,6})\s+(\d{1,4})\b/;
const REGEX_UNIDADE_PONTUADA = /^(\d{1,6}\.\d{1,4})\b/;
const REGEX_UNIDADE_SIMPLES = /^(\d{2,6})\b/;
const REGEX_EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const REGEX_CPF_FORMATADO = /\b(\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2})\b/;
const REGEX_CNPJ_FORMATADO = /\b(\d{2}[.\s]?\d{3}[.\s]?\d{3}[/\s]?\d{4}[-\s]?\d{2})\b/;
const REGEX_TELEFONE =
  /(?:\+?55\s*)?(?:\(?0?\d{2}\)?\s*)?\d{4,5}[-\s]?\d{4}|\(\d{2,3}\)\s*\d{4,5}-\d{4}/g;
const REGEX_TIPO =
  /\b(Propriet[aá]ri[oaó]|Dependente|Residente|Empregado|Imobili[aá]ria)\b/i;

function documentoProvisorioContato(nome: string, unidade: string): string {
  const digest = createHash("sha256").update(`${nome}|${unidade}`).digest("hex").slice(0, 12);
  return `IMPORT-CONT-${digest}`;
}

function extrairCondominioNome(texto: string): string {
  for (const linha of texto.split(/\r?\n/)) {
    const match = linha.trim().match(REGEX_CONDOMINIO_CABECALHO);
    if (match?.[1]) return match[1].trim();
  }
  return "";
}

function linhaIgnoravel(linha: string): boolean {
  const t = linha.trim();
  if (!t) return true;
  if (/nome\/telefone\/celular/i.test(t)) return true;
  if (/contatos das unidades/i.test(t)) return true;
  if (/^\s*unidade\s+nome/i.test(t)) return true;
  if (/p[áa]gina\s+\d+\s+de\s+\d+/i.test(t)) return true;
  if (/^CONDOM[IÍ]NIO RESIDENCIAL/i.test(t) && t.length > 40) return true;
  if (/@/.test(t) && /\dem\s+\d{2}\/\d{2}\/\d{4}/.test(t)) return true;
  if (/^\s*cpf\/cnpj\s+e-mail/i.test(t)) return true;
  if (/^\s*fra[cç][aã]o\s*$/i.test(t)) return true;
  return false;
}

function colapsarEspacos(valor: string): string {
  return valor.replace(/\s+/g, " ").trim();
}

function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

function cpfDigitoVerificadorValido(digitos: string): boolean {
  if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false;
  const calc = (base: string, pesoInicial: number) => {
    let soma = 0;
    for (let i = 0; i < base.length; i += 1) {
      soma += Number(base[i]) * (pesoInicial - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = calc(digitos.slice(0, 9), 10);
  const d2 = calc(digitos.slice(0, 10), 11);
  return d1 === Number(digitos[9]) && d2 === Number(digitos[10]);
}

function cnpjDigitoVerificadorValido(digitos: string): boolean {
  if (digitos.length !== 14 || /^(\d)\1{13}$/.test(digitos)) return false;
  const calc = (base: string, pesos: number[]) => {
    let soma = 0;
    for (let i = 0; i < base.length; i += 1) {
      soma += Number(base[i]) * (pesos[i] ?? 0);
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calc(digitos.slice(0, 12), pesos1);
  const d2 = calc(digitos, pesos2);
  return d1 === Number(digitos[12]) && d2 === Number(digitos[13]);
}

/** Celular/fixo brasileiro também tem 10–11 dígitos — não confundir com CPF. */
function pareceTelefoneBrasil(digitos: string): boolean {
  if (digitos.length !== 10 && digitos.length !== 11) return false;
  const ddd = Number(digitos.slice(0, 2));
  if (ddd < 11 || ddd > 99) return false;
  if (digitos.length === 11 && digitos[2] === "9") return true;
  if (digitos.length === 10 && digitos[2]! >= "2" && digitos[2]! <= "5") return true;
  return false;
}

function removerTrechosTelefone(texto: string): string {
  let saida = texto;
  for (const match of texto.matchAll(REGEX_TELEFONE)) {
    saida = saida.replace(match[0], " ");
  }
  return saida;
}

/** Extrai CPF/CNPJ do bloco do relatório sem capturar telefone como documento. */
export function extrairDocumentoFiscalContato(texto: string): string | null {
  const cnpjFormatado = texto.match(REGEX_CNPJ_FORMATADO);
  if (cnpjFormatado?.[1]) {
    const digitos = somenteDigitos(cnpjFormatado[1]);
    if (digitos.length === 14 && cnpjDigitoVerificadorValido(digitos)) return digitos;
  }

  const cpfFormatado = texto.match(REGEX_CPF_FORMATADO);
  if (cpfFormatado?.[1]) {
    const digitos = somenteDigitos(cpfFormatado[1]);
    if (digitos.length === 11 && cpfDigitoVerificadorValido(digitos)) return digitos;
  }

  const semTelefones = removerTrechosTelefone(texto);

  for (const match of semTelefones.matchAll(/\b(\d{14})\b/g)) {
    const digitos = match[1]!;
    if (cnpjDigitoVerificadorValido(digitos)) return digitos;
  }

  for (const match of semTelefones.matchAll(/\b(\d{11})\b/g)) {
    const digitos = match[1]!;
    if (pareceTelefoneBrasil(digitos)) continue;
    if (cpfDigitoVerificadorValido(digitos)) return digitos;
  }

  return null;
}

function limparEnderecoContato(texto: string, documentoDigitos: string | null): string {
  let resto = texto;
  resto = resto.replace(REGEX_EMAIL, " ");
  if (documentoDigitos && documentoDigitos.length >= 11) {
    resto = resto.replace(new RegExp(documentoDigitos, "g"), " ");
  }
  resto = resto.replace(REGEX_CNPJ_FORMATADO, " ");
  resto = resto.replace(REGEX_CPF_FORMATADO, " ");
  resto = removerTrechosTelefone(resto);
  resto = resto.replace(/\s+\d+,\d{2}\s*$/g, " ");
  resto = resto.replace(/\s+0\s*$/g, " ");
  return colapsarEspacos(resto);
}

/** Remove zero de longa distância (ex.: (075) → 75) e formata para exibição na matriz. */
export function normalizarTelefoneRelatorioContato(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  let digitos = trimmed.replace(/\D/g, "");
  if (digitos.startsWith("55") && digitos.length >= 12) {
    digitos = digitos.slice(2);
  }
  while (digitos.length > 11 && digitos.startsWith("0")) {
    digitos = digitos.slice(1);
  }
  if (digitos.length === 10 || digitos.length === 11) {
    const ddd = digitos.slice(0, 2);
    const resto = digitos.slice(2);
    if (resto.length === 9) {
      return `(${ddd}) ${resto.slice(0, 5)}-${resto.slice(5)}`;
    }
    if (resto.length === 8) {
      return `(${ddd}) ${resto.slice(0, 4)}-${resto.slice(4)}`;
    }
  }
  return trimmed;
}

function digitosTelefoneBrasil(raw: string): string {
  let digitos = raw.replace(/\D/g, "");
  if (digitos.startsWith("55") && digitos.length >= 12) digitos = digitos.slice(2);
  while (digitos.length > 11 && digitos.startsWith("0")) digitos = digitos.slice(1);
  return digitos;
}

function ehCelularBrasilDigitos(digitos: string): boolean {
  return digitos.length === 11 && digitos[2] === "9";
}

function telefonesUnicosRelatorio(linha: string): string[] {
  const encontrados = [...linha.matchAll(REGEX_TELEFONE)]
    .map((m) => normalizarTelefoneRelatorioContato(m[0].trim()))
    .filter((item) => {
      const dig = digitosTelefoneBrasil(item);
      if (!dig) return false;
      if (pareceTelefoneBrasil(dig)) return true;
      if (dig.length === 10 || dig.length === 11) return true;
      if (cpfDigitoVerificadorValido(dig) || cnpjDigitoVerificadorValido(dig)) return false;
      return dig.length >= 10 && dig.length <= 11;
    });
  return [...new Set(encontrados.filter(Boolean))];
}

/** Um número por contato — preferência por celular; gravação só em `telefone` no cadastro. */
function extrairTelefoneRelatorio(linha: string): string {
  const unicos = telefonesUnicosRelatorio(linha);
  if (unicos.length === 0) return "";
  for (const item of unicos) {
    if (ehCelularBrasilDigitos(digitosTelefoneBrasil(item))) return item;
  }
  return unicos[0]!;
}

export function mapTipoVinculoPdf(tipo: string): string {
  const t = tipo.trim().toLocaleLowerCase("pt-BR");
  if (t.startsWith("propriet")) return "Proprietario";
  if (t.startsWith("imobili")) return "Administrador";
  if (t.startsWith("sindic")) return "Sindico";
  return "Inquilino";
}

/** A coluna Tipo vem depois do nome; usa a última ocorrência para não confundir com o nome. */
function encontrarTipoRelatorioNaLinha(linha: string): RegExpMatchArray | null {
  const re = new RegExp(REGEX_TIPO.source, "gi");
  let ultimo: RegExpMatchArray | null = null;
  for (const match of linha.matchAll(re)) {
    ultimo = match;
  }
  return ultimo;
}

function extrairUnidadeDoInicioNome(
  nome: string,
  estilos: readonly EstiloUnidadeContatosIa[] = ESTILOS_UNIDADE_CONTATOS_IA,
): {
  unidade: string;
  bloco: string;
  nome: string;
} | null {
  for (const estilo of estilos) {
    if (estilo === "bloco_apto") {
      const blocoApto = nome.match(REGEX_UNIDADE_BLOCO_APTO);
      if (blocoApto) {
        return {
          bloco: blocoApto[1]!,
          unidade: `${blocoApto[1]} ${blocoApto[2]}`,
          nome: colapsarEspacos(nome.slice(blocoApto[0].length)),
        };
      }
    } else if (estilo === "pontuada") {
      const pontuada = nome.match(REGEX_UNIDADE_PONTUADA);
      if (pontuada) {
        return {
          bloco: "",
          unidade: pontuada[1]!,
          nome: colapsarEspacos(nome.slice(pontuada[0].length)),
        };
      }
    } else if (estilo === "simples_rotulo_empreendimento") {
      const simples = nome.match(REGEX_UNIDADE_SIMPLES);
      if (simples) {
        const aposUnidade = colapsarEspacos(nome.slice(simples[0].length));
        return {
          bloco: "",
          unidade: simples[1]!,
          nome: removerRotuloEmpreendimentoPrefixoNome(aposUnidade),
        };
      }
    } else if (estilo === "simples") {
      const simples = nome.match(REGEX_UNIDADE_SIMPLES);
      if (simples) {
        return {
          bloco: "",
          unidade: simples[1]!,
          nome: colapsarEspacos(nome.slice(simples[0].length)),
        };
      }
    }
  }
  return null;
}

function extrairCamposDaLinhaComTipo(
  linha: string,
  unidadeFallback: string,
  estilosUnidade: readonly EstiloUnidadeContatosIa[],
): {
  unidade: string;
  bloco: string;
  unidadeNova: boolean;
  nome: string;
  tipoPdf: string;
  resto: string;
} | null {
  const matchTipo = encontrarTipoRelatorioNaLinha(linha);
  if (!matchTipo?.[1]) return null;
  const tipoPdf = matchTipo[1];
  const antes = linha.slice(0, matchTipo.index ?? 0);
  const depois = linha.slice((matchTipo.index ?? 0) + matchTipo[0].length);

  let unidade = unidadeFallback;
  let bloco = "";
  let unidadeNova = false;
  let nome = colapsarEspacos(antes);
  const unidadeNoNome = extrairUnidadeDoInicioNome(nome, estilosUnidade);
  if (unidadeNoNome) {
    bloco = unidadeNoNome.bloco;
    unidade = unidadeNoNome.unidade;
    nome = unidadeNoNome.nome;
    unidadeNova = true;
  }

  return {
    unidade,
    bloco,
    unidadeNova,
    nome,
    tipoPdf,
    resto: depois,
  };
}

function restoPareceLinhaContato(resto: string): boolean {
  const t = colapsarEspacos(resto);
  if (!t) return true;
  if (/^registro\b/i.test(t)) return false;
  if (/^\d{5}-?\d{3}\b/.test(t)) return false;
  if (/^BA\s*-/i.test(t)) return false;
  return true;
}

function linhaPareceNovoContatoRelatorio(
  linha: string,
  unidadeFallback: string,
  estilosUnidade: readonly EstiloUnidadeContatosIa[],
): boolean {
  const campos = extrairCamposDaLinhaComTipo(linha, unidadeFallback, estilosUnidade);
  return Boolean(campos?.nome && restoPareceLinhaContato(campos.resto));
}

function indentacaoLinha(linha: string): number {
  return linha.match(/^\s*/)?.[0].length ?? 0;
}

function fragmentoNomeContinuacao(linha: string, indentacaoMaxFragmentoNome: number): string {
  const trimmed = linha.trim();
  if (!trimmed) return "";
  if (indentacaoLinha(linha) > indentacaoMaxFragmentoNome) return "";
  if (/^registro\b/i.test(trimmed) || /^\d{5}-?\d{3}\b/.test(trimmed) || /^BA\s*-/i.test(trimmed)) {
    return "";
  }
  if (/^[\d(+]/.test(trimmed) && extrairTelefoneRelatorio(trimmed)) return "";
  const esquerda = trimmed.split(/\s{2,}/)[0] ?? trimmed;
  const semEndereco = esquerda.replace(/\s+registro\b.*$/i, "").trim();
  if (!/[A-Za-zÀ-ÿ]/.test(semEndereco)) return "";
  return colapsarEspacos(semEndereco);
}

function linhaPareceContinuacaoEndereco(linha: string, indentacaoContinuacaoEndereco: number): boolean {
  const trimmed = linha.trim();
  if (!trimmed) return false;
  if (/^registro\b/i.test(trimmed) || /^\d{5}-?\d{3}\b/.test(trimmed) || /^BA\s*-/i.test(trimmed)) {
    return true;
  }
  return indentacaoLinha(linha) > indentacaoContinuacaoEndereco;
}

export function interpretarTextoRelatorioContatosUnidades(
  texto: string,
  paginas = 1,
  opcoes?: OpcoesInterpretacaoContatosUnidades,
): ResultadoInterpretacaoContatosUnidades {
  const perfil = opcoes?.perfilLayout ?? PERFIL_CONTATOS_PADRAO;
  const estilosUnidade = perfil.estilosUnidadeInicioNome;
  const condominioNome = extrairCondominioNome(texto);
  const registros: LinhaRelatorioContatoUnidade[] = [];
  const inconsistencias: InconsistenciaValidacao[] = [];
  const blocos = texto.split("\f");
  let linhaRelatorio = 0;
  let unidadeAtual = "";
  let blocoAtual = "";

  for (let indicePagina = 0; indicePagina < blocos.length; indicePagina += 1) {
    const pagina = indicePagina + 1;
    const linhas = blocos[indicePagina]!.split(/\r?\n/);

    for (let i = 0; i < linhas.length; i += 1) {
      const linha = linhas[i] ?? "";
      if (linhaIgnoravel(linha)) continue;

      const campos = extrairCamposDaLinhaComTipo(linha, unidadeAtual, estilosUnidade);
      if (!campos || !campos.nome || !restoPareceLinhaContato(campos.resto)) continue;

      if (campos.unidadeNova) {
        unidadeAtual = campos.unidade;
        blocoAtual = campos.bloco;
      }
      if (!unidadeAtual) continue;

      linhaRelatorio += 1;

      let nome = campos.nome;
      let telefoneLinha = "";
      let blocoTexto = campos.resto;
      while (i + 1 < linhas.length) {
        const prox = linhas[i + 1] ?? "";
        if (!prox.trim()) break;
        if (
          linhaIgnoravel(prox) ||
          linhaPareceNovoContatoRelatorio(prox, unidadeAtual, estilosUnidade)
        ) {
          break;
        }

        const fragmentoNome = fragmentoNomeContinuacao(prox, perfil.indentacaoMaxFragmentoNome);
        const telefoneProx = extrairTelefoneRelatorio(prox);
        if (fragmentoNome) {
          nome = colapsarEspacos(`${nome} ${fragmentoNome}`);
          blocoTexto = `${blocoTexto} ${prox.trim()}`;
          i += 1;
          continue;
        }
        if (telefoneProx) {
          if (!telefoneLinha) telefoneLinha = prox.trim();
          blocoTexto = `${blocoTexto} ${prox.trim()}`;
          i += 1;
          continue;
        }
        if (linhaPareceContinuacaoEndereco(prox, perfil.indentacaoContinuacaoEndereco)) {
          blocoTexto = `${blocoTexto} ${prox.trim()}`;
          i += 1;
          continue;
        }
        break;
      }

      const documentoExtraido = extrairDocumentoFiscalContato(blocoTexto);
      const emailMatch = blocoTexto.match(REGEX_EMAIL);
      const fonteTelefone = telefoneLinha.trim()
        ? telefoneLinha
        : limparEnderecoContato(blocoTexto, documentoExtraido);
      const telefone = extrairTelefoneRelatorio(fonteTelefone);
      const cpfCnpj = documentoExtraido ?? documentoProvisorioContato(nome, unidadeAtual);
      const email = emailMatch?.[0] ?? "";
      const endereco = limparEnderecoContato(campos.resto, documentoExtraido);

      registros.push({
        pagina,
        linhaRelatorio,
        condominioNome,
        unidade: unidadeAtual,
        bloco: blocoAtual,
        nome,
        cpfCnpj,
        telefone,
        email,
        tipoRelatorio: campos.tipoPdf.trim(),
        tipoVinculo: mapTipoVinculoPdf(campos.tipoPdf),
        endereco,
        principal: mapTipoVinculoPdf(campos.tipoPdf) === "Proprietario" ? "Sim" : "Não",
      });
    }
  }

  const matriz: string[][] = [[...CABECALHO_MATRIZ_CONTATOS_UNIDADES]];
  for (const item of registros) {
    matriz.push([
      item.condominioNome,
      item.unidade,
      item.bloco,
      item.nome,
      item.cpfCnpj,
      item.telefone,
      item.email,
      item.tipoRelatorio,
      item.endereco,
      item.principal,
      String(item.pagina),
      String(item.linhaRelatorio),
    ]);
  }

  if (opcoes?.origemPerfilIa) {
    inconsistencias.push(
      criarInconsistencia({
        categoria: "estrutural",
        severidade: "atencao",
        codigo: "estrutural.perfil_layout_ia",
        mensagem:
          "Layout de contatos classificado por IA (amostra do início do PDF); leitura integral com parsers determinísticos. Confira na conferência.",
      }),
    );
  }

  const formato = opcoes?.origemPerfilIa
    ? FORMATO_IMPORTACAO_RELATORIO_CONTATOS_IA_ESTRUTURA_V1
    : FORMATO_IMPORTACAO_RELATORIO_CONTATOS_UNIDADES_V1;

  return {
    formato,
    condominioNome,
    linhas: registros,
    paginas: paginas || blocos.length || 1,
    matriz,
    inconsistencias,
  };
}

function perfilLayoutContatosParaTexto(texto: string): PerfilLayoutContatosUnidadesIa {
  if (textoPareceContatosComRotuloEmpreendimentoAposUnidade(texto)) {
    return PERFIL_CONTATOS_ROTULO_EMPREENDIMENTO;
  }
  return PERFIL_CONTATOS_PADRAO;
}

export async function interpretarPdfContatosUnidades(buffer: Buffer) {
  const { texto, paginas } = await extrairTextoPdfContatos(buffer);
  if (!textoPareceRelatorioContatosUnidades(texto)) return null;
  return interpretarTextoRelatorioContatosUnidades(texto, paginas, {
    perfilLayout: perfilLayoutContatosParaTexto(texto),
  });
}

export function condominioNoRelatorioCombina(nomeRelatorio: string, nomeCadastro: string): boolean {
  const a = normalizarCabecalhoPlanilha(nomeRelatorio);
  const b = normalizarCabecalhoPlanilha(nomeCadastro);
  return a.length > 0 && (a === b || a.includes(b) || b.includes(a));
}