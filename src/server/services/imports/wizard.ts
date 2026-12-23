import { origensDebito } from "@/data/catalogo";
import { extensoesPermitidas, type ModuloImportacaoArquivo } from "@/lib/importacoes/limites";

// Constantes literais — evita importar adaptadores/servidor (catalogo-store) no wizard cliente.
const FORMATO_IMPORTACAO_CONDOMINIOS_V1 = "planilha-condominios-v1";
const FORMATO_IMPORTACAO_UNIDADES_V1 = "planilha-unidades-v1";
const FORMATO_IMPORTACAO_RESPONSAVEIS_V1 = "planilha-responsaveis-v1";
const FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1 = "relatorio-contatos-unidades-v1";
const FORMATO_IMPORTACAO_DEBITOS_V1 = "planilha-inadimplencia-v1";

export type ModuloWizardImportacao = ModuloImportacaoArquivo;

export const MODULOS_WIZARD_IMPORTACAO: ModuloWizardImportacao[] = [
  "debitos",
  "contatos-unidades",
  "condominios",
  "unidades",
  "responsaveis",
];

export type ConfigWizardImportacao = {
  tituloSheet: string;
  tituloBotao: string;
  formato: string;
  descricaoArquivo: string;
  accept: string;
  origens: readonly string[];
  origemPadraoCarteira: string;
  apiBase: string;
  suportaCorrecaoPrevia: boolean;
};

const ORIGEM_CARTEIRA = "Exportação da carteira";

const CONFIG: Record<ModuloWizardImportacao, ConfigWizardImportacao> = {
  "contatos-unidades": {
    tituloSheet: "Importar contatos das unidades",
    tituloBotao: "Importar contatos",
    formato: FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1,
    descricaoArquivo:
      "PDF do relatório Contatos das unidades (Gestão Condominial). Atualiza telefone, e-mail e vínculos nos responsáveis já cadastrados.",
    accept: ".pdf,application/pdf",
    origens: [ORIGEM_CARTEIRA, "Outra administradora"],
    origemPadraoCarteira: ORIGEM_CARTEIRA,
    apiBase: "/api/importacoes/contatos-unidades",
    suportaCorrecaoPrevia: true,
  },
  debitos: {
    tituloSheet: "Importar inadimplência",
    tituloBotao: "Importar inadimplência",
    formato: FORMATO_IMPORTACAO_DEBITOS_V1,
    descricaoArquivo:
      "CSV (;), XLSX, XLS ou PDF com colunas Unidade, Condomínio, Referência, Vencimento e valor. Condomínio, unidade e responsável ausentes são cadastrados automaticamente nos módulos certos.",
    accept:
      ".csv,.xls,.xlsx,.pdf,.txt,text/csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    origens: origensDebito,
    origemPadraoCarteira: "PDF",
    apiBase: "/api/importacoes/debitos",
    suportaCorrecaoPrevia: true,
  },
  condominios: {
    tituloSheet: "Importar condomínios",
    tituloBotao: "Importar condomínios",
    formato: FORMATO_IMPORTACAO_CONDOMINIOS_V1,
    descricaoArquivo:
      "CSV (;) ou XLS/XLSX com colunas Nome e Advogados. PDF/planilha de inadimplência também é aceito: o sistema redireciona e grava cada dado no cadastro certo.",
    accept: extensoesPermitidas("condominios")
      .concat([
        "text/csv",
        "application/pdf",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ])
      .join(","),
    origens: [ORIGEM_CARTEIRA, "Outra administradora"],
    origemPadraoCarteira: ORIGEM_CARTEIRA,
    apiBase: "/api/importacoes/condominios",
    suportaCorrecaoPrevia: false,
  },
  unidades: {
    tituloSheet: "Importar unidades",
    tituloBotao: "Importar unidades",
    formato: FORMATO_IMPORTACAO_UNIDADES_V1,
    descricaoArquivo:
      "CSV (;) ou XLS/XLSX com Unidade, Condomínio e Tipo.",
    accept: extensoesPermitidas("unidades")
      .concat([
        "text/csv",
        "application/pdf",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ])
      .join(","),
    origens: [ORIGEM_CARTEIRA, "Outra administradora"],
    origemPadraoCarteira: ORIGEM_CARTEIRA,
    apiBase: "/api/importacoes/unidades",
    suportaCorrecaoPrevia: false,
  },
  responsaveis: {
    tituloSheet: "Importar responsáveis",
    tituloBotao: "Importar responsáveis",
    formato: FORMATO_IMPORTACAO_RESPONSAVEIS_V1,
    descricaoArquivo:
      "CSV (;) ou XLS/XLSX com Condomínio, Unidade, Nome, CPF/CNPJ e Tipo de vínculo.",
    accept: extensoesPermitidas("responsaveis")
      .concat([
        "text/csv",
        "application/pdf",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ])
      .join(","),
    origens: [ORIGEM_CARTEIRA, "Outra administradora"],
    origemPadraoCarteira: ORIGEM_CARTEIRA,
    apiBase: "/api/importacoes/responsaveis",
    suportaCorrecaoPrevia: false,
  },
};

export function configWizardImportacao(modulo: ModuloWizardImportacao): ConfigWizardImportacao {
  return CONFIG[modulo];
}

export function moduloWizardValido(valor: string): valor is ModuloWizardImportacao {
  return MODULOS_WIZARD_IMPORTACAO.includes(valor as ModuloWizardImportacao);
}

import { normalizarCabecalhoPlanilha } from "@/lib/importacao-centro/normalizacao";
import type { ModuloImportacaoArquivo } from "@/lib/importacoes/limites";

const ROTULO_MODULO: Record<ModuloImportacaoArquivo, string> = {
  debitos: "inadimplência (débitos)",
  "contatos-unidades": "contatos das unidades",
  condominios: "condomínios",
  unidades: "unidades",
  responsaveis: "responsáveis",
};

export function rotuloModuloImportacao(modulo: ModuloImportacaoArquivo): string {
  return ROTULO_MODULO[modulo];
}

function cabecalhosMatriz(matriz: string[][]): string[] {
  if (!matriz[0]?.length) return [];
  return matriz[0].map((celula) => normalizarCabecalhoPlanilha(celula ?? ""));
}

function tem(...valores: string[]) {
  const set = new Set(valores);
  return (cols: string[]) => cols.some((c) => set.has(c));
}

const temUnidade = tem("unidade", "identificacao", "identificação");
const temCondominio = tem(
  "condominio",
  "condomínio",
  "condominio id",
  "identificador condominio",
  "identificador condomínio",
);
const temReferencia = tem("referencia", "referência");
const temVencimento = tem("vencimento", "data vencimento");
const temValor = tem("valor", "valor atualizado", "total", "valor original");
const temNome = tem("nome");
const temAdvogados = tem("advogados", "advogado");
const temTipoUnidade = tem("tipo");
const temCpf = tem("cpf", "cpf cnpj", "cpf/cnpj", "documento");
const temResponsavel = tem("responsavel", "responsável");

/**
 * Infere o módulo real pelo conteúdo já lido (matriz / metadados de PDF).
 * Relatório de inadimplência (PDF ou planilha completa) → sempre `debitos`,
 * que por sua vez provisiona condomínio, unidade e responsável nos cadastros certos.
 */
export function detectarModuloImportacaoPorConteudo(input: {
  moduloSolicitado: ModuloImportacaoArquivo;
  matriz?: string[][];
  metadadosRelatorio?: MetadadosRelatorioInadimplenciaLido;
}): ModuloImportacaoArquivo {
  if (input.metadadosRelatorio?.tipo === FORMATO_IMPORTACAO_CONTATOS_UNIDADES_V1) {
    return "contatos-unidades";
  }
  if (input.metadadosRelatorio?.tipo) {
    return "debitos";
  }

  const cols = cabecalhosMatriz(input.matriz ?? []);
  if (cols.length === 0) return input.moduloSolicitado;

  const pareceDebitos =
    temUnidade(cols) &&
    temCondominio(cols) &&
    temReferencia(cols) &&
    temVencimento(cols) &&
    temValor(cols);
  if (pareceDebitos) return "debitos";

  const pareceResponsaveis = temUnidade(cols) && temCondominio(cols) && temNome(cols) && temCpf(cols);
  if (pareceResponsaveis) return "responsaveis";

  const pareceUnidades = temUnidade(cols) && temCondominio(cols) && temTipoUnidade(cols) && !temReferencia(cols);
  if (pareceUnidades) return "unidades";

  const pareceCondominios =
    temNome(cols) &&
    (temAdvogados(cols) || cols.includes("identificador externo") || cols.includes("administradora")) &&
    !temUnidade(cols);
  if (pareceCondominios) return "condominios";

  // Planilha de inadimplência às vezes traz Responsável sem todas as colunas mínimas
  // ainda assim, se tem unidade+condomínio+valores, trata como débitos.
  if (temUnidade(cols) && temCondominio(cols) && temValor(cols) && (temResponsavel(cols) || temReferencia(cols))) {
    return "debitos";
  }

  return input.moduloSolicitado;
}

export function mensagemModuloCorrigido(
  solicitado: ModuloImportacaoArquivo,
  efetivo: ModuloImportacaoArquivo,
): string | undefined {
  if (solicitado === efetivo) return undefined;
  return `O arquivo parece ser de ${rotuloModuloImportacao(efetivo)}. Vamos importar nesse destino — condomínio, unidade, responsável e débitos vão cada um para o cadastro certo.`;
}

