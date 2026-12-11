import { formatarMoeda } from "@/data/catalogo";
import type { ColunaPreVisualizacaoImportacao } from "@/components/importacao-pre-visualizacao/types";
import type { LinhaPreVisualizacaoImportacaoUi } from "@/components/importacao-pre-visualizacao/types";
import { mesclarResumoLinhaImportacao } from "@/lib/importacao-centro/adaptadores/debitos-resumo";
import { montarResumoContatoDeDadosOriginais } from "@/lib/importacao-centro/adaptadores/contatos-unidades-resumo";
import { diasAtrasoLinhaPrevia } from "@/lib/importacoes/dias-atraso-linha-previa";

function moeda(valor: string | undefined): string {
  const bruto = (valor ?? "").trim();
  if (!bruto || bruto === "—") return "—";
  return formatarMoeda(bruto);
}

function texto(resumo: Record<string, string> | undefined, chave: string): string {
  const valor = resumo?.[chave]?.trim();
  return valor && valor.length > 0 ? valor : "—";
}

function resumoContatosPrevia(linha: LinhaPreVisualizacaoImportacaoUi): Record<string, string> {
  return mesclarResumoLinhaImportacao(
    linha.resumo,
    linha.validacao?.dadosOriginais,
    montarResumoContatoDeDadosOriginais,
  );
}

function textoContatos(linha: LinhaPreVisualizacaoImportacaoUi, chave: string): string {
  return texto(resumoContatosPrevia(linha), chave);
}

export const ROTULO_MODULO_IMPORTACAO: Record<string, string> = {
  debitos: "Inadimplência",
  "contatos-unidades": "Contatos das unidades",
  condominios: "Condomínios",
  unidades: "Unidades",
  responsaveis: "Responsáveis",
};

export const COLUNAS_PRE_VISUALIZACAO_DEBITOS: ColunaPreVisualizacaoImportacao[] = [
  {
    id: "condominio",
    rotulo: "Condomínio",
    className: "min-w-[8.5rem] max-w-[11rem]",
    valor: (l) => texto(l.resumo, "condominio"),
    editavel: true,
    campoNormalizado: "condominioNome",
  },
  {
    id: "unidade",
    rotulo: "Unidade",
    className: "min-w-[5.5rem] whitespace-nowrap",
    valor: (l) => texto(l.resumo, "unidade"),
    editavel: true,
    campoNormalizado: "unidadeIdentificacao",
  },
  {
    id: "responsavel",
    rotulo: "Responsável",
    className: "min-w-[8rem] max-w-[12rem]",
    valor: (l) => texto(l.resumo, "responsavel"),
    editavel: true,
    campoNormalizado: "responsavel",
  },
  {
    id: "categoria",
    rotulo: "Categoria",
    className: "min-w-[6rem] max-w-[9rem]",
    valor: (l) => texto(l.resumo, "categoria"),
    editavel: true,
    campoNormalizado: "descricao",
  },
  {
    id: "referencia",
    rotulo: "Referência",
    className: "min-w-[4.5rem] whitespace-nowrap",
    valor: (l) => texto(l.resumo, "referencia"),
    editavel: true,
    campoNormalizado: "referencia",
  },
  {
    id: "vencimento",
    rotulo: "Vencimento",
    className: "min-w-[5.5rem] whitespace-nowrap",
    valor: (l) => texto(l.resumo, "vencimento"),
    editavel: true,
    campoNormalizado: "dataVencimento",
  },
];

function colunaDiasAtrasoPrevia(dataBase: string | undefined): ColunaPreVisualizacaoImportacao {
  return {
    id: "diasAtraso",
    rotulo: "Dias em atraso",
    alinhamento: "right",
    className: "min-w-[5.5rem] whitespace-nowrap tabular-nums",
    valor: (l) => diasAtrasoLinhaPrevia(l, dataBase),
  };
}

const COLUNAS_PRE_VISUALIZACAO_DEBITOS_FINANCEIRAS: ColunaPreVisualizacaoImportacao[] = [
  {
    id: "valorOriginal",
    rotulo: "Valor original",
    alinhamento: "right",
    className: "min-w-[6.5rem] whitespace-nowrap",
    valor: (l) => moeda(l.valoresEditados?.valorOriginal ?? texto(l.resumo, "valorOriginal")),
    editavel: true,
    campoNormalizado: "valorOriginal",
  },
  {
    id: "juros",
    rotulo: "Juros",
    alinhamento: "right",
    className: "min-w-[5rem] whitespace-nowrap",
    valor: (l) => moeda(l.valoresEditados?.juros ?? texto(l.resumo, "juros")),
    editavel: true,
    campoNormalizado: "juros",
  },
  {
    id: "multa",
    rotulo: "Multa",
    alinhamento: "right",
    className: "min-w-[5rem] whitespace-nowrap",
    valor: (l) => moeda(l.valoresEditados?.multa ?? texto(l.resumo, "multa")),
    editavel: true,
    campoNormalizado: "multa",
  },
  {
    id: "correcao",
    rotulo: "Correção",
    alinhamento: "right",
    className: "min-w-[5.5rem] whitespace-nowrap",
    valor: (l) => moeda(l.valoresEditados?.correcao ?? texto(l.resumo, "correcao")),
    editavel: true,
    campoNormalizado: "correcao",
  },
  {
    id: "honorarios",
    rotulo: "Honorários",
    alinhamento: "right",
    className: "min-w-[5.5rem] whitespace-nowrap",
    valor: (l) => moeda(l.valoresEditados?.honorarios ?? texto(l.resumo, "honorarios")),
    editavel: true,
    campoNormalizado: "honorarios",
  },
  {
    id: "total",
    rotulo: "Total",
    alinhamento: "right",
    className: "min-w-[6rem] whitespace-nowrap font-medium",
    valor: (l) => moeda(l.valoresEditados?.total ?? texto(l.resumo, "total")),
    editavel: true,
    campoNormalizado: "valorAtualizado",
  },
];

const COLUNAS_PRE_VISUALIZACAO_CONDOMINIOS: ColunaPreVisualizacaoImportacao[] = [
  { id: "nome", rotulo: "Nome", valor: (l) => texto(l.resumo, "nome") },
  { id: "identificador", rotulo: "ID externo", valor: (l) => texto(l.resumo, "identificadorExterno") },
];

const COLUNAS_PRE_VISUALIZACAO_UNIDADES: ColunaPreVisualizacaoImportacao[] = [
  { id: "condominio", rotulo: "Condomínio", valor: (l) => texto(l.resumo, "condominio") },
  { id: "unidade", rotulo: "Unidade", valor: (l) => texto(l.resumo, "unidade") },
  { id: "bloco", rotulo: "Bloco", valor: (l) => texto(l.resumo, "bloco") },
];

const COLUNAS_PRE_VISUALIZACAO_RESPONSAVEIS: ColunaPreVisualizacaoImportacao[] = [
  { id: "condominio", rotulo: "Condomínio", valor: (l) => texto(l.resumo, "condominio") },
  { id: "unidade", rotulo: "Unidade", valor: (l) => texto(l.resumo, "unidade") },
  { id: "responsavel", rotulo: "Responsável", valor: (l) => texto(l.resumo, "responsavel") },
  { id: "documento", rotulo: "CPF/CNPJ", valor: (l) => texto(l.resumo, "documento") },
  { id: "vinculo", rotulo: "Vínculo", valor: (l) => texto(l.resumo, "tipoVinculo") },
];

const COLUNAS_PRE_VISUALIZACAO_CONTATOS: ColunaPreVisualizacaoImportacao[] = [
  {
    id: "condominio",
    rotulo: "Condomínio",
    valor: (l) => l.valoresEditados?.condominioNome?.trim() || textoContatos(l, "condominio"),
    editavel: true,
    campoNormalizado: "condominioNome",
  },
  {
    id: "unidade",
    rotulo: "Unidade",
    valor: (l) => l.valoresEditados?.identificacao?.trim() || textoContatos(l, "unidade"),
    editavel: true,
    campoNormalizado: "identificacao",
  },
  {
    id: "responsavel",
    rotulo: "Nome",
    valor: (l) => l.valoresEditados?.nome?.trim() || textoContatos(l, "responsavel"),
    editavel: true,
    campoNormalizado: "nome",
  },
  {
    id: "telefone",
    rotulo: "Telefone",
    valor: (l) => l.valoresEditados?.telefone?.trim() || textoContatos(l, "telefone"),
    editavel: true,
    campoNormalizado: "telefone",
  },
  {
    id: "email",
    rotulo: "E-mail",
    valor: (l) => l.valoresEditados?.email?.trim() || textoContatos(l, "email"),
    editavel: true,
    campoNormalizado: "email",
  },
  {
    id: "tipo",
    rotulo: "Tipo",
    valor: (l) => l.valoresEditados?.tipoRelatorio?.trim() || textoContatos(l, "tipo"),
    editavel: true,
    campoNormalizado: "tipoRelatorio",
  },
  {
    id: "documento",
    rotulo: "CPF/CNPJ",
    valor: (l) => l.valoresEditados?.cpfCnpj?.trim() || textoContatos(l, "documento"),
    editavel: true,
    campoNormalizado: "cpfCnpj",
  },
];

export function colunasPreVisualizacaoPorModulo(
  modulo: string,
  dataBase?: string,
): ColunaPreVisualizacaoImportacao[] {
  if (modulo === "debitos") {
    return [
      ...COLUNAS_PRE_VISUALIZACAO_DEBITOS,
      colunaDiasAtrasoPrevia(dataBase),
      ...COLUNAS_PRE_VISUALIZACAO_DEBITOS_FINANCEIRAS,
    ];
  }
  if (modulo === "condominios") return COLUNAS_PRE_VISUALIZACAO_CONDOMINIOS;
  if (modulo === "unidades") return COLUNAS_PRE_VISUALIZACAO_UNIDADES;
  if (modulo === "responsaveis") return COLUNAS_PRE_VISUALIZACAO_RESPONSAVEIS;
  if (modulo === "contatos-unidades") return COLUNAS_PRE_VISUALIZACAO_CONTATOS;
  return [
    {
      id: "resumo",
      rotulo: "Resumo",
      valor: (l) => {
        const partes = Object.entries(l.resumo ?? {})
          .slice(0, 4)
          .map(([k, v]) => `${k}: ${v}`);
        return partes.length > 0 ? partes.join(" · ") : "—";
      },
    },
  ];
}
