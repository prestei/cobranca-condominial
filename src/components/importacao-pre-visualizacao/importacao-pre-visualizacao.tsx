"use client";

import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { Building2, DoorOpen, Trash2 } from "lucide-react";
import {
  inadimplenciaRelatorioEmbeddedTableContainerClassName,
  inadimplenciaRelatorioEmbeddedTableHeaderClassName,
  inadimplenciaRelatorioUnitIconClassName,
  inadimplenciaRelatorioUnitSpacerRowClassName,
  inadimplenciaUnitDebitoRowClassName,
  inadimplenciaUnitGroupRowClassName,
  inadimplenciaUnitSubtotalRowClassName,
} from "@/components/ui/list-group-accordion";
import { formatarMoeda } from "@/data/catalogo";
import { Alert } from "@/components/ui/alert";
import { Icon } from "@/components/ui/icon";
import { Pagination } from "@/components/ui/pagination";

/** Conferência de importação: mais linhas por página que o padrão das listagens (20). */
const PAGE_SIZE_PREVIA_IMPORTACAO = 100;
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CelulaEdicaoImportacaoPrevia } from "@/components/importacao-pre-visualizacao/celula-edicao-importacao-previa";
import { colunasPreVisualizacaoPorModulo } from "@/components/importacao-pre-visualizacao/config-modulos";
import type {
  DadosCabecalhoPreVisualizacao,
  LinhaPreVisualizacaoImportacaoUi,
} from "@/components/importacao-pre-visualizacao/types";
import type { LinhaPreVisualizacaoSerializada } from "@/shared/types/import-preview";
import {
  indicadorLinhaPreVisualizacao,
  linhaJaNaBase,
  valoresEditadosDaLinha,
} from "@/shared/lib/importacao";
import type { PreviewImportacaoModulo } from "@/shared/types/preview-importacao-modulo";
import type {
  PreviewImportacaoDebitos,
  ResultadoAtribuirCondominioPreviewDebitos,
  ResultadoCorrecaoPreviewDebitos,
} from "@/shared/types/debitos-import-preview";
import { DateInput } from "@/components/ui/date-input";
import { FormField, Input, Select } from "@/components/ui/input";
import { useCadastros } from "@/context/cadastros-context";
import { useToast } from "@/components/ui/toast";

function mapLinhasUi(
  linhas: LinhaPreVisualizacaoSerializada[],
  ignoradas: ReadonlySet<number>,
): LinhaPreVisualizacaoImportacaoUi[] {
  return linhas.map((item) => ({
    ...item,
    indicador: indicadorLinhaPreVisualizacao(item),
    jaNaBase: linhaJaNaBase(item),
    ignoradoPeloUsuario: ignoradas.has(item.linha),
    valoresEditados: valoresEditadosDaLinha(item),
  }));
}

const indicadorDotClass: Record<string, string> = {
  valido: "bg-status-success",
  atencao: "bg-badge-secondary-emphasis",
  erro: "bg-status-critical",
};

const indicadorDotTitulo: Record<string, string> = {
  valido: "Válido",
  atencao: "Atenção — confira a linha",
  erro: "Erro",
};

const indicadorDotJaNaBaseClass = "bg-slate-500";
const indicadorDotJaNaBaseTitulo =
  "Já na base — mesma unidade e dados idênticos (categoria, competência, vencimento, valores e status); não será gravado de novo.";

function classeIndicadorDotLinha(linha: LinhaPreVisualizacaoImportacaoUi): string {
  if (linha.jaNaBase) return indicadorDotJaNaBaseClass;
  return indicadorDotClass[linha.indicador];
}

function tituloIndicadorDotLinha(linha: LinhaPreVisualizacaoImportacaoUi): string {
  if (linha.jaNaBase) return indicadorDotJaNaBaseTitulo;
  return indicadorDotTitulo[linha.indicador] ?? linha.indicador;
}

function responsavelGrupoUnidadePrevia(linha: LinhaPreVisualizacaoImportacaoUi): string | null {
  const responsavel = linha.resumo?.responsavel?.trim();
  if (responsavel && responsavel !== "—") return responsavel;
  return null;
}

/** Cabeçalho do grupo: usa a primeira linha da unidade que tiver responsável (não só a primeira linha do bloco). */
function responsavelGrupoUnidadeNasLinhas(
  linhas: LinhaPreVisualizacaoImportacaoUi[],
  indiceGlobal: number,
): string | null {
  const chave = chaveUnidadeGrupo(linhas[indiceGlobal]!);
  let fallback: string | null = null;
  for (let j = indiceGlobal; j < linhas.length; j += 1) {
    if (chaveUnidadeGrupo(linhas[j]!) !== chave) break;
    const responsavel = responsavelGrupoUnidadePrevia(linhas[j]!);
    if (!responsavel) continue;
    if (!fallback) fallback = responsavel;
    const tipo = (linhas[j]!.resumo?.tipo ?? linhas[j]!.resumo?.tipoVinculo ?? "").toLocaleLowerCase("pt-BR");
    if (tipo.includes("propriet")) return responsavel;
  }
  return fallback;
}

/** Fundos opacos nas sticky — `bg-inherit` + zebra translúcida deixava referência/unidade atravessarem “Linha”. */
const stickyCellBg =
  "bg-surface-card group-even/row:bg-surface-container-low group-hover/row:bg-primary-subtle";
const stickyStatusClass = `sticky left-0 z-[3] w-10 min-w-10! max-w-10! ${stickyCellBg}`;
/** w-24: cabeçalho “Linha” completo — w-14 + truncate do fitContainer virava “Li…”. */
const stickyLinhaClass = `sticky left-10 z-[3] w-24 min-w-24! max-w-24! tabular-nums font-medium ${stickyCellBg} shadow-[4px_0_8px_-4px_rgba(18,33,58,0.18)]`;
const stickyHeadStatusClass = "sticky left-0 z-[4] w-10 min-w-10! max-w-10! bg-surface-card";
const stickyHeadLinhaClass =
  "sticky left-10 z-[4] w-24 min-w-24! max-w-24! overflow-visible! text-clip! whitespace-nowrap bg-surface-card shadow-[4px_0_8px_-4px_rgba(18,33,58,0.18)]";
/** Mesmo cabeçalho verde do relatório Em aberto (`/debitos`) — colunas fixas com `z` acima do corpo. */
const stickyHeadStatusClassInadimplencia =
  "sticky left-0 z-[11] w-10 min-w-10! max-w-10! !bg-primary-container";
const stickyHeadLinhaClassInadimplencia =
  "sticky left-10 z-[11] w-24 min-w-24! max-w-24! overflow-visible! text-clip! whitespace-nowrap !bg-primary-container tabular-nums shadow-[4px_0_8px_-4px_rgba(18,33,58,0.18)]";

/** Mesmo padrão de `TableActionsCell` (design-system). */
const acoesLinhaCellEmbutidaClassName = "w-14 shrink-0 whitespace-nowrap bg-inherit px-sm";
const acoesLinhaCellScrollClassName =
  "w-14 shrink-0 whitespace-nowrap border-l border-border-subtle/30 bg-surface-card px-sm sticky right-0 z-[1] group-hover/row:bg-gold-subtle/25";

/** Código da unidade para agrupamento (aceita legado "Condomínio · MB-0102"). */
function chaveUnidadeGrupo(linha: LinhaPreVisualizacaoImportacaoUi): string {
  const bruto = linha.resumo?.unidade?.trim();
  if (!bruto || bruto === "—") return "—";
  const separador = bruto.lastIndexOf(" · ");
  if (separador >= 0) {
    const codigo = bruto.slice(separador + 3).trim();
    if (codigo) return codigo;
  }
  return bruto;
}

/** Mantém a ordem de aparição das unidades no arquivo e agrupa as linhas de cada uma. */
function ordenarLinhasAgrupadasPorUnidade(
  linhas: LinhaPreVisualizacaoImportacaoUi[],
): LinhaPreVisualizacaoImportacaoUi[] {
  const ordemUnidades: string[] = [];
  const porUnidade = new Map<string, LinhaPreVisualizacaoImportacaoUi[]>();
  for (const item of linhas) {
    const chave = chaveUnidadeGrupo(item);
    if (!porUnidade.has(chave)) {
      ordemUnidades.push(chave);
      porUnidade.set(chave, []);
    }
    porUnidade.get(chave)!.push(item);
  }
  return ordemUnidades.flatMap((chave) => porUnidade.get(chave)!);
}

type TotaisUnidadePreviaImportacao = {
  valorOriginal: number;
  juros: number;
  multa: number;
  correcao: number;
  honorarios: number;
  total: number;
};

function textoResumoLinhaPrevia(linha: LinhaPreVisualizacaoImportacaoUi, chave: string): string {
  return (linha.resumo?.[chave] ?? "").trim();
}

function valorBrutoLinhaPrevia(
  linha: LinhaPreVisualizacaoImportacaoUi,
  chaveResumo: string,
  chaveEditado?: string,
): string {
  const editado = chaveEditado ? linha.valoresEditados?.[chaveEditado]?.trim() : "";
  if (editado) return editado;
  return textoResumoLinhaPrevia(linha, chaveResumo);
}

function valorNumericoLinhaPrevia(bruto: string): number {
  const trimmed = bruto.trim();
  if (!trimmed || trimmed === "—") return 0;
  const direto = Number(trimmed);
  if (Number.isFinite(direto)) return direto;
  const normalizado = trimmed.replace(/\./g, "").replace(",", ".");
  const parseado = Number(normalizado);
  return Number.isFinite(parseado) ? parseado : 0;
}

function somarTotaisUnidadePreviaImportacao(
  linhas: LinhaPreVisualizacaoImportacaoUi[],
): TotaisUnidadePreviaImportacao {
  return linhas.reduce<TotaisUnidadePreviaImportacao>(
    (acc, item) => {
      const valorOriginal = valorBrutoLinhaPrevia(item, "valorOriginal", "valorOriginal");
      const valorFallback = valorBrutoLinhaPrevia(item, "valor", "valor");
      const totalLinha = valorBrutoLinhaPrevia(item, "total", "valorAtualizado");
      const valorBase =
        valorNumericoLinhaPrevia(valorOriginal) || valorNumericoLinhaPrevia(valorFallback);
      return {
        valorOriginal: acc.valorOriginal + valorBase,
        juros: acc.juros + valorNumericoLinhaPrevia(valorBrutoLinhaPrevia(item, "juros", "juros")),
        multa: acc.multa + valorNumericoLinhaPrevia(valorBrutoLinhaPrevia(item, "multa", "multa")),
        correcao: acc.correcao + valorNumericoLinhaPrevia(valorBrutoLinhaPrevia(item, "correcao", "correcao")),
        honorarios:
          acc.honorarios + valorNumericoLinhaPrevia(valorBrutoLinhaPrevia(item, "honorarios")),
        total: acc.total + valorNumericoLinhaPrevia(totalLinha),
      };
    },
    { valorOriginal: 0, juros: 0, multa: 0, correcao: 0, honorarios: 0, total: 0 },
  );
}

function moedaTotaisUnidadePrevia(valor: number): string {
  return formatarMoeda(String(valor));
}

/** Pagina por ~`tamanhoAlvo` linhas sem separar débitos da mesma unidade (cabeçalho + linhas juntos). */
function paginarLinhasPreviaImportacao(
  linhas: LinhaPreVisualizacaoImportacaoUi[],
  tamanhoAlvo: number,
  agruparPorUnidade: boolean,
): LinhaPreVisualizacaoImportacaoUi[][] {
  if (linhas.length === 0) return [[]];

  if (!agruparPorUnidade) {
    const paginas: LinhaPreVisualizacaoImportacaoUi[][] = [];
    for (let inicio = 0; inicio < linhas.length; inicio += tamanhoAlvo) {
      paginas.push(linhas.slice(inicio, inicio + tamanhoAlvo));
    }
    return paginas;
  }

  const grupos: LinhaPreVisualizacaoImportacaoUi[][] = [];
  let grupoAtual: LinhaPreVisualizacaoImportacaoUi[] = [];
  let chaveAnterior: string | null = null;
  for (const item of linhas) {
    const chave = chaveUnidadeGrupo(item);
    if (chaveAnterior !== null && chave !== chaveAnterior && grupoAtual.length > 0) {
      grupos.push(grupoAtual);
      grupoAtual = [];
    }
    grupoAtual.push(item);
    chaveAnterior = chave;
  }
  if (grupoAtual.length > 0) grupos.push(grupoAtual);

  const paginas: LinhaPreVisualizacaoImportacaoUi[][] = [];
  let pagina: LinhaPreVisualizacaoImportacaoUi[] = [];
  for (const grupo of grupos) {
    if (pagina.length > 0 && pagina.length + grupo.length > tamanhoAlvo) {
      paginas.push(pagina);
      pagina = [];
    }
    pagina.push(...grupo);
  }
  if (pagina.length > 0) paginas.push(pagina);
  return paginas.length > 0 ? paginas : [[]];
}

export type ImportacaoPreVisualizacaoProps = {
  cabecalho: DadosCabecalhoPreVisualizacao;
  linhas: LinhaPreVisualizacaoSerializada[];
  sessaoPreviaId?: string;
  hashArquivo: string;
  onPreviewAtualizado?: (preview: PreviewImportacaoModulo) => void;
  linhasIgnoradas?: number[];
  /** Linhas que o usuário marcou para ignorar na conferência (não serão gravadas). */
  onLinhasIgnoradasChange?: (linhas: number[]) => void;
  /** Sem `importacoes.editar` o usuário só consulta a prévia. */
  permissaoCorrigir?: boolean;
  podeContinuarAprovacao?: boolean;
  motivoBloqueioContinuar?: string;
  /** Conferência de débitos: edição da data-base (mesmo padrão dos demais campos do fluxo). */
  onDataBaseChange?: (value: string) => void;
  /** PDF sem condomínio no cabeçalho — exibe seletor em vez de bloquear a etapa. */
  exigeCondominioManual?: boolean;
};

export function ImportacaoPreVisualizacao({
  cabecalho,
  linhas,
  sessaoPreviaId,
  hashArquivo,
  onPreviewAtualizado,
  linhasIgnoradas,
  onLinhasIgnoradasChange,
  permissaoCorrigir = true,
  podeContinuarAprovacao = true,
  motivoBloqueioContinuar,
  onDataBaseChange,
  exigeCondominioManual = false,
}: ImportacaoPreVisualizacaoProps) {
  const dataBaseFieldId = useId();
  const condominioFieldId = useId();
  const cadastros = useCadastros();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [ignoradas, setIgnoradas] = useState<Set<number>>(() => new Set(linhasIgnoradas ?? []));
  const [salvandoCorrecao, setSalvandoCorrecao] = useState(false);
  const [atribuindoCondominio, setAtribuindoCondominio] = useState(false);
  const [condominioSelecionadoId, setCondominioSelecionadoId] = useState("");

  const condominiosOrdenados = useMemo(
    () =>
      [...cadastros.condominios].sort((a, b) =>
        a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
      ),
    [cadastros.condominios],
  );

  useEffect(() => {
    if (linhasIgnoradas === undefined) return;
    setIgnoradas(new Set(linhasIgnoradas));
  }, [linhasIgnoradas]);

  useEffect(() => {
    if (!exigeCondominioManual) setCondominioSelecionadoId("");
  }, [exigeCondominioManual]);

  const exibirColunaExcluir = permissaoCorrigir;
  const colSpanColunasFixas = exibirColunaExcluir ? 3 : 2;

  function alternarIgnorarLinha(numeroLinha: number) {
    setIgnoradas((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(numeroLinha)) proximo.delete(numeroLinha);
      else proximo.add(numeroLinha);
      onLinhasIgnoradasChange?.([...proximo].sort((a, b) => a - b));
      return proximo;
    });
  }
  const [celulaAtiva, setCelulaAtiva] = useState<{ linha: number; colunaId: string } | null>(null);

  const colunas = useMemo(
    () => colunasPreVisualizacaoPorModulo(cabecalho.moduloDestino, cabecalho.dataBase),
    [cabecalho.moduloDestino, cabecalho.dataBase],
  );

  const linhasUi = useMemo(() => mapLinhasUi(linhas, ignoradas), [linhas, ignoradas]);

  const agruparPorUnidade =
    cabecalho.moduloDestino === "debitos" || cabecalho.moduloDestino === "contatos-unidades";
  const subtotalFinanceiroPorUnidade = cabecalho.moduloDestino === "debitos";

  const colunasVisiveis = useMemo(
    () =>
      colunas.filter((coluna) => {
        if (coluna.ocultarNaTabela) return false;
        if (!agruparPorUnidade) return true;
        if (coluna.id === "unidade" || coluna.id === "condominio") return false;
        if (
          cabecalho.moduloDestino !== "contatos-unidades" &&
          coluna.id === "responsavel"
        ) {
          return false;
        }
        return true;
      }),
    [colunas, agruparPorUnidade, cabecalho.moduloDestino],
  );

  const linhasOrdenadas = useMemo(
    () => (agruparPorUnidade ? ordenarLinhasAgrupadasPorUnidade(linhasUi) : linhasUi),
    [linhasUi, agruparPorUnidade],
  );

  const contagemPorUnidade = useMemo(() => {
    if (!agruparPorUnidade) return new Map<string, number>();
    const map = new Map<string, number>();
    for (const item of linhasOrdenadas) {
      const chave = chaveUnidadeGrupo(item);
      map.set(chave, (map.get(chave) ?? 0) + 1);
    }
    return map;
  }, [linhasOrdenadas, agruparPorUnidade]);

  const totaisPorUnidade = useMemo(() => {
    if (!agruparPorUnidade) return new Map<string, TotaisUnidadePreviaImportacao>();
    const porChave = new Map<string, LinhaPreVisualizacaoImportacaoUi[]>();
    for (const item of linhasOrdenadas) {
      const chave = chaveUnidadeGrupo(item);
      const lista = porChave.get(chave) ?? [];
      lista.push(item);
      porChave.set(chave, lista);
    }
    const totais = new Map<string, TotaisUnidadePreviaImportacao>();
    for (const [chave, linhasUnidade] of porChave) {
      const elegiveis = linhasUnidade.filter(
        (linha) => !linha.ignoradoPeloUsuario && linha.situacao !== "erro",
      );
      totais.set(chave, somarTotaisUnidadePreviaImportacao(elegiveis));
    }
    return totais;
  }, [linhasOrdenadas, agruparPorUnidade]);

  const paginas = useMemo(
    () => paginarLinhasPreviaImportacao(linhasOrdenadas, PAGE_SIZE_PREVIA_IMPORTACAO, agruparPorUnidade),
    [linhasOrdenadas, agruparPorUnidade],
  );

  const pageCount = Math.max(1, paginas.length);
  const currentPage = Math.min(page, pageCount);
  const pageRows = paginas[currentPage - 1] ?? [];

  const offsetGlobalPrimeiraLinhaPagina = useMemo(() => {
    let offset = 0;
    for (let indice = 0; indice < currentPage - 1; indice += 1) {
      offset += paginas[indice]?.length ?? 0;
    }
    return offset;
  }, [paginas, currentPage]);

  function unidadeLinhaAnteriorNoIndice(indiceNaPagina: number): string | null {
    if (indiceNaPagina > 0) return chaveUnidadeGrupo(pageRows[indiceNaPagina - 1]!);
    if (currentPage <= 1) return null;
    const paginaAnterior = paginas[currentPage - 2];
    const ultima = paginaAnterior?.[paginaAnterior.length - 1];
    if (!ultima) return null;
    return chaveUnidadeGrupo(ultima);
  }

  async function atribuirCondominioRelatorio(condominioId: string): Promise<void> {
    if (!permissaoCorrigir) return;
    if (!condominioId) return;
    if (!sessaoPreviaId?.trim() || !hashArquivo?.trim()) {
      toast({
        variant: "error",
        title: "Sessão indisponível",
        description: "Valide o arquivo novamente para informar o condomínio.",
      });
      return;
    }
    setAtribuindoCondominio(true);
    try {
      const response = await fetch("/api/importacoes/debitos/preview/atribuir-condominio", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessaoPreviaId,
          hashArquivo,
          condominioId: Number(condominioId),
        }),
      });
      const body = (await response.json()) as ResultadoAtribuirCondominioPreviewDebitos & { error?: string };
      if (!response.ok || !body.preview) {
        toast({
          variant: "error",
          title: "Condomínio não atribuído",
          description: body.error ?? "Verifique o condomínio selecionado.",
        });
        return;
      }
      onPreviewAtualizado?.(body.preview);
      toast({
        variant: "success",
        title: "Condomínio informado",
        description: "As linhas foram revalidadas com o condomínio selecionado.",
      });
    } catch {
      toast({ variant: "error", title: "Erro de rede", description: "Não foi possível atribuir o condomínio." });
    } finally {
      setAtribuindoCondominio(false);
    }
  }

  async function salvarEdicoes(linha: number, valores: Record<string, string>): Promise<boolean> {
    if (!permissaoCorrigir) return false;
    if (!sessaoPreviaId?.trim()) {
      toast({
        variant: "error",
        title: "Sessão indisponível",
        description: "Valide o arquivo novamente para corrigir linhas na prévia.",
      });
      return false;
    }
    if (!hashArquivo?.trim()) {
      toast({
        variant: "error",
        title: "Arquivo sem identificação",
        description: "Valide o arquivo novamente para corrigir linhas na prévia.",
      });
      return false;
    }
    if (Object.keys(valores).length === 0) {
      toast({
        variant: "error",
        title: "Nada para corrigir",
        description: "Informe ao menos um valor antes de aplicar a correção.",
      });
      return false;
    }
    setSalvandoCorrecao(true);
    try {
      const moduloDestino = cabecalho.moduloDestino?.trim() || "debitos";
      const response = await fetch(`/api/importacoes/${moduloDestino}/preview/corrigir`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessaoPreviaId,
          hashArquivo,
          linha,
          campos: valores,
        }),
      });
      const body = (await response.json()) as ResultadoCorrecaoPreviewDebitos & {
        error?: string;
        correcaoAceita?: boolean;
      };
      if (!response.ok || !body.preview) {
        toast({
          variant: "error",
          title: "Correção não aplicada",
          description: body.error ?? "Verifique os valores informados.",
        });
        return false;
      }
      onPreviewAtualizado?.(body.preview);
      toast({
        variant: body.correcaoAceita ? "success" : "warning",
        title: body.correcaoAceita ? "Linha revalidada" : "Correção parcial",
        description: body.correcaoAceita
          ? "Os totais e a validação foram atualizados."
          : "Ainda há inconsistências nesta linha.",
      });
      return true;
    } catch {
      toast({ variant: "error", title: "Erro de rede", description: "Não foi possível salvar a correção." });
      return false;
    } finally {
      setSalvandoCorrecao(false);
    }
  }

  return (
    <div className="flex flex-col gap-lg">
      {cabecalho.arquivoJaImportado ? (
        <Alert variant="warning" title="Arquivo já importado">
          Este arquivo já foi gravado anteriormente. A confirmação não duplicará registros já existentes.
        </Alert>
      ) : null}

      {cabecalho.moduloDestino === "debitos" && onDataBaseChange ? (
        <FormField
          label="Data-base"
          htmlFor={dataBaseFieldId}
          required
          className="ml-auto w-full max-w-[200px]"
        >
          <DateInput
            id={dataBaseFieldId}
            value={cabecalho.dataBase ?? ""}
            onChange={onDataBaseChange}
          />
        </FormField>
      ) : null}

      {exigeCondominioManual ? (
        <Alert variant="warning" title="Condomínio não identificado no relatório">
          O PDF não trouxe o nome do condomínio no cabeçalho. Selecione abaixo para aplicar a todas as linhas desta
          importação.
        </Alert>
      ) : null}

      {exigeCondominioManual && permissaoCorrigir ? (
        <FormField label="Condomínio" htmlFor={condominioFieldId} required>
          <Select
            id={condominioFieldId}
            icon={Building2}
            value={condominioSelecionadoId}
            disabled={atribuindoCondominio || salvandoCorrecao}
            onChange={(event) => {
              const valor = event.target.value;
              setCondominioSelecionadoId(valor);
              void atribuirCondominioRelatorio(valor);
            }}
          >
            <option value="">Selecione o condomínio</option>
            {condominiosOrdenados.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </Select>
        </FormField>
      ) : null}

      <section className="flex flex-col gap-md">
        <Table
          className={agruparPorUnidade ? "text-body-sm" : "min-w-[72rem] text-body-sm"}
          showExport={false}
          fitContainer={agruparPorUnidade}
          containerClassName={
            agruparPorUnidade ? inadimplenciaRelatorioEmbeddedTableContainerClassName : undefined
          }
        >
          {agruparPorUnidade ? (
            <colgroup>
              <col className="w-10" />
              <col className="w-24" />
              {colunasVisiveis.map((coluna) => (
                <col key={coluna.id} />
              ))}
              {exibirColunaExcluir ? <col className="w-14" /> : null}
            </colgroup>
          ) : null}
            <TableHeader
              className={
                agruparPorUnidade
                  ? inadimplenciaRelatorioEmbeddedTableHeaderClassName
                  : "sticky top-0 z-[2] bg-surface-card"
              }
            >
              <TableRow
                className={
                  agruparPorUnidade ? "border-0 hover:bg-transparent" : "border-b border-border-subtle"
                }
              >
                <TableHead
                  className={agruparPorUnidade ? stickyHeadStatusClassInadimplencia : stickyHeadStatusClass}
                />
                <TableHead
                  className={agruparPorUnidade ? stickyHeadLinhaClassInadimplencia : stickyHeadLinhaClass}
                >
                  Linha
                </TableHead>
                {colunasVisiveis.map((coluna) => (
                  <TableHead
                    key={coluna.id}
                    className={[
                      coluna.className,
                      coluna.alinhamento === "right" ? "text-right" : undefined,
                      agruparPorUnidade ? undefined : "bg-surface-card text-label text-on-surface-variant",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {coluna.rotulo}
                  </TableHead>
                ))}
                {exibirColunaExcluir ? (
                  <TableHead
                    actions
                    className={agruparPorUnidade ? "!border-0 !bg-primary-container !text-on-primary" : undefined}
                  />
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.length === 0 ? (
                <TableEmpty colSpan={colunasVisiveis.length + colSpanColunasFixas}>
                  Nenhum registro na prévia.
                </TableEmpty>
              ) : (
                pageRows.map((item, indiceNaPagina) => {
                  const unidadeAtual = chaveUnidadeGrupo(item);
                  const unidadeAnterior = unidadeLinhaAnteriorNoIndice(indiceNaPagina);
                  const exibirCabecalhoGrupo = agruparPorUnidade && unidadeAtual !== unidadeAnterior;
                  const condominioGrupo = item.resumo?.condominio?.trim();
                  const qtdGrupo = contagemPorUnidade.get(unidadeAtual) ?? 0;
                  const colSpanTotal = colunasVisiveis.length + colSpanColunasFixas;
                  const precisaEspacoAntesGrupo = exibirCabecalhoGrupo && unidadeAnterior !== null;
                  const indiceGlobalLinha = offsetGlobalPrimeiraLinhaPagina + indiceNaPagina;
                  const responsavelGrupo = responsavelGrupoUnidadeNasLinhas(linhasOrdenadas, indiceGlobalLinha);
                  const condominioExibir =
                    condominioGrupo && condominioGrupo !== "—" ? condominioGrupo : null;
                  const proximaUnidadeNaPagina =
                    indiceNaPagina + 1 < pageRows.length
                      ? chaveUnidadeGrupo(pageRows[indiceNaPagina + 1]!)
                      : null;
                  const fimGrupoUnidadeNaPagina =
                    agruparPorUnidade && unidadeAtual !== proximaUnidadeNaPagina;
                  const totaisUnidade = totaisPorUnidade.get(unidadeAtual);

                  return (
                    <Fragment key={item.linha}>
                      {precisaEspacoAntesGrupo ? (
                        <TableRow
                          key={`espaco-${unidadeAtual}-${indiceNaPagina}`}
                          className={inadimplenciaRelatorioUnitSpacerRowClassName}
                          aria-hidden
                        >
                          <TableCell colSpan={colSpanTotal} />
                        </TableRow>
                      ) : null}
                      {exibirCabecalhoGrupo ? (
                        <TableRow
                          key={`grupo-${unidadeAtual}-${indiceNaPagina}`}
                          className={inadimplenciaUnitGroupRowClassName}
                        >
                          <TableCell colSpan={colSpanTotal} className="max-w-0 py-sm text-left">
                            <div className="flex min-w-0 items-center justify-between gap-sm">
                              <div className="flex min-w-0 items-center gap-sm">
                                <span className={inadimplenciaRelatorioUnitIconClassName} aria-hidden>
                                  <Icon icon={DoorOpen} size="sm" />
                                </span>
                                <div className="min-w-0">
                                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-sm gap-y-0">
                                    <span className="text-body-md font-semibold text-on-surface">
                                      Unidade {unidadeAtual}
                                    </span>
                                    {condominioExibir ? (
                                      <>
                                        <span className="text-body-sm text-on-surface-variant" aria-hidden>
                                          ·
                                        </span>
                                        <span
                                          className="min-w-0 truncate text-body-sm font-medium text-on-surface-variant"
                                          title={condominioExibir}
                                        >
                                          {condominioExibir}
                                        </span>
                                      </>
                                    ) : null}
                                  </div>
                                  {responsavelGrupo ? (
                                    <span
                                      className="mt-xs block truncate text-body-sm font-normal text-on-surface-variant"
                                      title={responsavelGrupo}
                                    >
                                      {responsavelGrupo}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                              <span className="shrink-0 text-body-sm text-on-surface-variant">
                                {qtdGrupo} registro{qtdGrupo === 1 ? "" : "s"}
                              </span>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                      <TableRow
                        className={[
                          "align-top",
                          agruparPorUnidade
                            ? inadimplenciaUnitDebitoRowClassName
                            : "even:bg-surface-container-low hover:bg-primary-subtle",
                          item.ignoradoPeloUsuario ? "opacity-60" : undefined,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <TableCell className={stickyStatusClass}>
                          <span
                            className={`inline-block size-2.5 rounded-full shadow-sm ${classeIndicadorDotLinha(item)}`}
                            title={tituloIndicadorDotLinha(item)}
                            aria-label={tituloIndicadorDotLinha(item)}
                          />
                        </TableCell>
                        <TableCell className={stickyLinhaClass}>{item.linha}</TableCell>
                        {colunasVisiveis.map((coluna) => {
                          const valor = coluna.valor(item);
                          const titulo = typeof valor === "string" ? valor : undefined;
                          const colunaEditavelInline = Boolean(coluna.editavel && coluna.campoNormalizado);
                          const celulaEmEdicao =
                            celulaAtiva?.linha === item.linha && celulaAtiva.colunaId === coluna.id;
                          return (
                          <TableCell
                            key={coluna.id}
                            className={[
                              coluna.className,
                              coluna.alinhamento === "right" ? "text-right tabular-nums" : undefined,
                              "relative z-0 max-w-[12rem]",
                              colunaEditavelInline ? "min-w-[6rem] max-w-[14rem]" : "truncate",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            title={colunaEditavelInline ? undefined : titulo}
                          >
                            <CelulaEdicaoImportacaoPrevia
                              linha={item}
                              coluna={coluna}
                              valorExibido={valor}
                              editavel={colunaEditavelInline}
                              permissaoCorrigir={permissaoCorrigir}
                              salvandoCampo={salvandoCorrecao}
                              celulaAtiva={celulaEmEdicao}
                              onAtivar={() => setCelulaAtiva({ linha: item.linha, colunaId: coluna.id })}
                              onDesativar={() =>
                                setCelulaAtiva((atual) =>
                                  atual?.linha === item.linha && atual.colunaId === coluna.id ? null : atual,
                                )
                              }
                              onSalvar={(numeroLinha, campos) => salvarEdicoes(numeroLinha, campos)}
                            />
                          </TableCell>
                          );
                        })}
                        {exibirColunaExcluir ? (
                          <TableCell
                            align="center"
                            className={
                              agruparPorUnidade
                                ? acoesLinhaCellEmbutidaClassName
                                : acoesLinhaCellScrollClassName
                            }
                            onClick={(event) => event.stopPropagation()}
                          >
                            <div className="flex justify-center">
                              <button
                                type="button"
                                className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-status-critical transition-colors hover:bg-surface-subtle hover:text-error focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass"
                                onClick={() => alternarIgnorarLinha(item.linha)}
                                aria-label={
                                  item.ignoradoPeloUsuario
                                    ? `Desfazer exclusão da linha ${item.linha}`
                                    : `Excluir linha ${item.linha} da importação`
                                }
                              >
                                <Icon icon={Trash2} size="sm" aria-hidden />
                              </button>
                            </div>
                          </TableCell>
                        ) : null}
                      </TableRow>
                      {fimGrupoUnidadeNaPagina && subtotalFinanceiroPorUnidade && totaisUnidade ? (
                        <TableRow
                          key={`subtotal-${unidadeAtual}-${item.linha}`}
                          className={inadimplenciaUnitSubtotalRowClassName}
                        >
                          <TableCell className={stickyStatusClass} />
                          <TableCell className={stickyLinhaClass} />
                          {colunasVisiveis.map((coluna) => {
                            if (coluna.id === "categoria") {
                              return (
                                <TableCell
                                  key={coluna.id}
                                  className="whitespace-nowrap text-left text-body-sm font-semibold text-on-surface-variant"
                                >
                                  Total da unidade
                                </TableCell>
                              );
                            }
                            const totaisColuna: Record<string, number> = {
                              valorOriginal: totaisUnidade.valorOriginal,
                              juros: totaisUnidade.juros,
                              multa: totaisUnidade.multa,
                              correcao: totaisUnidade.correcao,
                              honorarios: totaisUnidade.honorarios,
                              total: totaisUnidade.total,
                            };
                            const soma = totaisColuna[coluna.id];
                            if (soma !== undefined) {
                              return (
                                <TableCell
                                  key={coluna.id}
                                  className={[
                                    coluna.className,
                                    "text-right tabular-nums whitespace-nowrap font-semibold",
                                  ]
                                    .filter(Boolean)
                                    .join(" ")}
                                >
                                  {moedaTotaisUnidadePrevia(soma)}
                                </TableCell>
                              );
                            }
                            if (coluna.id === "diasAtraso") {
                              return (
                                <TableCell key={coluna.id} className="text-on-surface-variant">
                                  —
                                </TableCell>
                              );
                            }
                            return <TableCell key={coluna.id} />;
                          })}
                          {exibirColunaExcluir ? (
                            <TableCell
                              align="center"
                              className={
                                agruparPorUnidade
                                  ? acoesLinhaCellEmbutidaClassName
                                  : acoesLinhaCellScrollClassName
                              }
                            />
                          ) : null}
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        {linhasOrdenadas.length > 0 ? (
          <Pagination
            page={currentPage}
            total={linhasOrdenadas.length}
            pageSize={PAGE_SIZE_PREVIA_IMPORTACAO}
            pageCount={pageCount}
            range={
              pageRows.length > 0
                ? {
                    from: offsetGlobalPrimeiraLinhaPagina + 1,
                    to: offsetGlobalPrimeiraLinhaPagina + pageRows.length,
                  }
                : { from: 0, to: 0 }
            }
            onPageChange={setPage}
          />
        ) : null}
      </section>

      {!podeContinuarAprovacao && motivoBloqueioContinuar && !exigeCondominioManual ? (
        <Alert variant="warning" title="Conferência concluída — próximo passo bloqueado">
          {motivoBloqueioContinuar}
        </Alert>
      ) : null}

    </div>
  );
}
